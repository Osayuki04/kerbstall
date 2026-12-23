package com.plug.assistant.app;

import com.plug.booking.app.BookingQueries;
import com.plug.business.app.BusinessDirectory;
import com.plug.ordering.app.OrderQueries;
import com.plug.shared.error.ApiException;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * B22 insights: bookings or orders in a week, month or year, compared with the one before, how many clients came back,
 * the busiest days and where the bookings came from. Built from the business's own records only.
 */
@Service
public class InsightsService {

    public record Day(String key, String label, int count) {}

    public record Source(String key, String label, int count, int percent) {}

    public record Insights(String period, LocalDate from, LocalDate to, String periodLabel, String previousLabel, String currency,
                           int bookings, int bookingsChange, int orders, int ordersChange, long takings, long previousTakings,
                           int repeatPercent, int repeatChangePoints, List<Day> busiestDays, String busiestDay, List<Source> sources) {}

    private final BusinessDirectory directory;
    private final BookingQueries bookings;
    private final OrderQueries orders;
    private final Clock clock;

    public InsightsService(BusinessDirectory directory, BookingQueries bookings, OrderQueries orders, Clock clock) {
        this.directory = directory;
        this.bookings = bookings;
        this.orders = orders;
        this.clock = clock;
    }

    private record Range(LocalDate from, LocalDate to) {}

    private record Tally(int bookings, int orders, int customers, int repeatCustomers, int[] byWeekday, Map<String, Integer> sources) {
        int visits() { return bookings + orders; }
        int repeatPercent() { return customers == 0 ? 0 : Math.round(repeatCustomers * 100f / customers); }
    }

    public Insights insights(UUID businessId, String period) {
        var b = directory.get(businessId);
        ZoneId zone = b.zone();
        LocalDate today = LocalDate.now(clock.withZone(zone));
        Range now;
        Range before;
        String label;
        String previousLabel;
        switch (period == null ? "month" : period) {
            case "week" -> {
                LocalDate monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
                now = new Range(monday, monday.plusWeeks(1));
                before = new Range(monday.minusWeeks(1), monday);
                label = "This week";
                previousLabel = "last week";
            }
            case "month" -> {
                LocalDate first = today.withDayOfMonth(1);
                now = new Range(first, first.plusMonths(1));
                before = new Range(first.minusMonths(1), first);
                label = first.getMonth().getDisplayName(TextStyle.FULL, Locale.UK);
                previousLabel = before.from().getMonth().getDisplayName(TextStyle.FULL, Locale.UK);
            }
            case "year" -> {
                LocalDate first = today.withDayOfYear(1);
                now = new Range(first, first.plusYears(1));
                before = new Range(first.minusYears(1), first);
                label = String.valueOf(first.getYear());
                previousLabel = String.valueOf(first.getYear() - 1);
            }
            default -> throw ApiException.badRequest("bad-period", "Period must be week, month or year.");
        }

        Tally current = tally(businessId, zone, now);
        Tally previous = tally(businessId, zone, before);
        long takings = takings(businessId, zone, now);
        long previousTakings = takings(businessId, zone, before);

        List<Day> days = new ArrayList<>();
        int best = -1;
        String busiest = null;
        for (DayOfWeek d : DayOfWeek.values()) {
            int n = current.byWeekday()[d.getValue() - 1];
            days.add(new Day(d.getDisplayName(TextStyle.NARROW, Locale.UK), d.getDisplayName(TextStyle.FULL, Locale.UK), n));
            if (n > best && n > 0) { best = n; busiest = d.getDisplayName(TextStyle.FULL, Locale.UK); }
        }

        int total = current.visits();
        List<Source> sources = new ArrayList<>();
        for (var e : List.of(Map.entry("link", "Your booking link"), Map.entry("search", "Search on Kerbstall"),
                             Map.entry("returning", "Returning clients"), Map.entry("manual", "Added by you"))) {
            int n = current.sources().getOrDefault(e.getKey(), 0);
            if (n == 0 && "manual".equals(e.getKey())) continue;
            sources.add(new Source(e.getKey(), e.getValue(), n, total == 0 ? 0 : Math.round(n * 100f / total)));
        }

        return new Insights(period == null ? "month" : period, now.from(), now.to().minusDays(1), label, previousLabel, b.currency(),
            current.bookings(), current.bookings() - previous.bookings(), current.orders(), current.orders() - previous.orders(),
            takings, previousTakings, current.repeatPercent(), current.repeatPercent() - previous.repeatPercent(),
            days, busiest, sources);
    }

    private long takings(UUID businessId, ZoneId zone, Range r) {
        Instant from = r.from().atStartOfDay(zone).toInstant();
        Instant to = r.to().atStartOfDay(zone).toInstant();
        return bookings.stats(businessId, from, to).value() + orders.stats(businessId, from, to).takings();
    }

    private Tally tally(UUID businessId, ZoneId zone, Range r) {
        Instant from = r.from().atStartOfDay(zone).toInstant();
        Instant to = r.to().atStartOfDay(zone).toInstant();
        int[] byDay = new int[7];
        Map<String, Integer> sources = new HashMap<>();
        Map<String, Integer> seen = new HashMap<>();
        Set<String> cameBack = new HashSet<>();
        int nBookings = 0;
        int nOrders = 0;
        for (var v : bookings.visits(businessId, from, to)) {
            nBookings++;
            count(v.source(), v.returning(), v.isoWeekday(), v.who(), byDay, sources, seen, cameBack);
        }
        for (var v : orders.visits(businessId, zone.getId(), from, to)) {
            nOrders++;
            count(v.source(), v.returning(), v.isoWeekday(), v.who(), byDay, sources, seen, cameBack);
        }
        for (var e : seen.entrySet()) if (e.getValue() > 1) cameBack.add(e.getKey());
        return new Tally(nBookings, nOrders, seen.size(), cameBack.size(), byDay, sources);
    }

    private static void count(String source, boolean returning, int isoWeekday, String who, int[] byDay, Map<String, Integer> sources,
                              Map<String, Integer> seen, Set<String> cameBack) {
        byDay[Math.max(0, Math.min(6, isoWeekday - 1))]++;
        seen.merge(who, 1, Integer::sum);
        if (returning) cameBack.add(who);
        String key = returning ? "returning" : switch (source) {
            case "marketplace" -> "search";
            case "manual" -> "manual";
            default -> "link";
        };
        sources.merge(key, 1, Integer::sum);
    }
}
