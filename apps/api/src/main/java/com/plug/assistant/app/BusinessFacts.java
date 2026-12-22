package com.plug.assistant.app;

import com.plug.booking.app.BookingQueries;
import com.plug.booking.app.BookingService;
import com.plug.business.app.BusinessDirectory;
import com.plug.catalog.app.CatalogService;
import com.plug.identity.app.UserService;
import com.plug.inventory.app.InventoryService;
import com.plug.messaging.app.Formats;
import com.plug.ordering.app.DropService;
import com.plug.ordering.app.OrderQueries;
import com.plug.shared.money.Money;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * The numbers the assistant may talk about, gathered from the business's own data only. Everything the model sees is
 * built here, so it can never be handed another business's records.
 */
@Component
public class BusinessFacts {

    public record Regular(UUID customerId, String name, int visits, LocalDate lastVisit) {}

    public record Week(LocalDate start, LocalDate end, long takings, String currency, int bookings, int orders, int noShows,
                       long previousTakings, Integer changePercent, String busiestDay, String quietSlot, List<Regular> lapsedRegulars) {}

    private final BusinessDirectory directory;
    private final BookingQueries bookings;
    private final BookingService booking;
    private final OrderQueries orders;
    private final CatalogService catalog;
    private final DropService drops;
    private final InventoryService inventory;
    private final UserService users;
    private final Clock clock;

    public BusinessFacts(BusinessDirectory directory, BookingQueries bookings, BookingService booking, OrderQueries orders, CatalogService catalog, DropService drops,
                         InventoryService inventory, UserService users, Clock clock) {
        this.directory = directory;
        this.bookings = bookings;
        this.booking = booking;
        this.orders = orders;
        this.catalog = catalog;
        this.drops = drops;
        this.inventory = inventory;
        this.users = users;
        this.clock = clock;
    }

    /** Monday of the last full week in the business's time zone. */
    public LocalDate lastWeekStart(UUID businessId) {
        ZoneId zone = directory.get(businessId).zone();
        return LocalDate.now(clock.withZone(zone)).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).minusWeeks(1);
    }

    public Week week(UUID businessId, LocalDate monday) {
        var b = directory.get(businessId);
        ZoneId zone = b.zone();
        Instant from = monday.atStartOfDay(zone).toInstant();
        Instant to = monday.plusWeeks(1).atStartOfDay(zone).toInstant();
        Instant prevFrom = monday.minusWeeks(1).atStartOfDay(zone).toInstant();
        var thisWeek = bookings.stats(businessId, from, to);
        var lastWeek = bookings.stats(businessId, prevFrom, from);
        var ordersNow = orders.stats(businessId, from, to);
        var ordersBefore = orders.stats(businessId, prevFrom, from);
        long takings = thisWeek.value() + ordersNow.takings();
        long previous = lastWeek.value() + ordersBefore.takings();
        Integer change = previous == 0 ? null : (int) Math.round((takings - previous) * 100.0 / previous);

        String busiest = thisWeek.bookingsByWeekday().entrySet().stream().max(Map.Entry.comparingByValue())
            .map(e -> dayName(e.getKey())).orElse(null);

        // Quiet slot over the last four weeks: the open weekday with fewest bookings, and the quieter half of the day.
        var month = bookings.stats(businessId, monday.minusWeeks(3).atStartOfDay(zone).toInstant(), to);
        List<Integer> openDays = directory.locationHours(directory.mainLocation(businessId).id()).stream()
            .map(BusinessDirectory.Shift::weekday).distinct().toList();
        String quiet = null;
        if (month.total() >= 4 && !openDays.isEmpty()) {
            DayOfWeek day = openDays.stream().map(DayOfWeek::of)
                .min(Comparator.comparing((DayOfWeek d) -> month.bookingsByWeekday().getOrDefault(d, 0)).thenComparing(DayOfWeek::getValue))
                .orElseThrow();
            int mornings = month.bookingsByHour().entrySet().stream().filter(e -> e.getKey() < 12).mapToInt(Map.Entry::getValue).sum();
            int afternoons = month.total() - mornings;
            quiet = dayName(day) + (mornings <= afternoons ? " mornings" : " afternoons");
        }

        List<Regular> lapsed = new ArrayList<>();
        var stats = bookings.lapsedRegulars(businessId, 6);
        var contacts = users.contacts(stats.stream().map(BookingQueries.ClientStats::customerId).toList());
        for (var s : stats) {
            var c = contacts.get(s.customerId());
            lapsed.add(new Regular(s.customerId(), c == null || c.firstName() == null ? "A regular" : c.firstName(), s.visits(),
                s.lastVisit() == null ? null : s.lastVisit().atZone(zone).toLocalDate()));
        }
        return new Week(monday, monday.plusDays(6), takings, b.currency(), thisWeek.total(), ordersNow.orders(), thisWeek.noShows(),
            previous, change, busiest, quiet, lapsed);
    }

    static String dayName(DayOfWeek d) { return d.getDisplayName(TextStyle.FULL, Locale.UK); }

    /** "£1,180 from 42 bookings, up 12%". */
    public static String headline(Week w) {
        StringBuilder sb = new StringBuilder(Money.display(w.takings(), w.currency())).append(" from ");
        List<String> parts = new ArrayList<>();
        if (w.bookings() > 0 || w.orders() == 0) parts.add(w.bookings() + (w.bookings() == 1 ? " booking" : " bookings"));
        if (w.orders() > 0) parts.add(w.orders() + (w.orders() == 1 ? " order" : " orders"));
        sb.append(String.join(" and ", parts));
        if (w.changePercent() != null && w.changePercent() != 0) {
            sb.append(w.changePercent() > 0 ? ", up " : ", down ").append(Math.abs(w.changePercent())).append('%');
        }
        return sb.toString();
    }

    /** Plain-text snapshot for prompts. */
    public String snapshot(UUID businessId) {
        var b = directory.get(businessId);
        ZoneId zone = b.zone();
        Week w = week(businessId, lastWeekStart(businessId));
        StringBuilder sb = new StringBuilder();
        sb.append("Business: ").append(b.name()).append(" (").append(b.type()).append(", ").append(String.join(", ", b.categories())).append(")\n");
        sb.append("Currency: ").append(b.currency()).append("\n");
        sb.append("Last full week (").append(w.start()).append(" to ").append(w.end()).append("): ").append(headline(w)).append("\n");
        sb.append("No-shows last week: ").append(w.noShows()).append("\n");
        if (w.busiestDay() != null) sb.append("Busiest day last week: ").append(w.busiestDay()).append("\n");
        if (w.quietSlot() != null) sb.append("Quietest time over the last four weeks: ").append(w.quietSlot()).append("\n");
        sb.append("Regulars who have not booked in 6+ weeks: ").append(w.lapsedRegulars().size()).append("\n");
        var services = catalog.services(businessId, true);
        if (!services.isEmpty()) {
            sb.append("Services:\n");
            services.stream().limit(30).forEach(s -> sb.append("- ").append(s.name()).append(": ")
                .append(s.priceFrom() ? "from " : "").append(Money.display(s.price(), s.currency())).append(", ").append(s.durationMin()).append(" min\n"));
        }
        var products = catalog.products(businessId, true);
        if (!products.isEmpty()) {
            sb.append("Menu / products:\n");
            products.stream().limit(30).forEach(p -> sb.append("- ").append(p.name()).append(": ").append(Money.display(p.price(), p.currency())).append("\n"));
        }
        var hours = directory.locationHours(directory.mainLocation(businessId).id());
        if (!hours.isEmpty()) {
            Map<String, List<String>> byDay = new LinkedHashMap<>();
            for (var h : hours) byDay.computeIfAbsent(dayName(DayOfWeek.of(h.weekday())), k -> new ArrayList<>()).add(h.start() + "–" + h.end());
            sb.append("Opening hours: ");
            byDay.forEach((d, p) -> sb.append(d).append(' ').append(String.join(", ", p)).append("; "));
            sb.append("\n");
        }
        for (var d : drops.live(businessId)) {
            int left = d.items().stream().mapToInt(DropService.DropItemView::qtyLeft).sum();
            sb.append("Live drop: ").append(d.title()).append(", ").append(left).append(" plates left, order by ")
                .append(Formats.when(d.orderCutoff(), zone)).append("\n");
        }
        var low = inventory.stock(businessId, null).stream().filter(s -> s.low() || s.soldOut()).limit(10).toList();
        if (!low.isEmpty()) {
            sb.append("Low or sold-out stock: ");
            sb.append(String.join(", ", low.stream().map(s -> s.name() + " (" + s.qty() + " left)").toList())).append("\n");
        }
        booking.nextAvailable(businessId).ifPresent(t -> sb.append("Next free slot: ").append(Formats.when(t, zone)).append("\n"));
        return sb.toString();
    }

    /** The coming seven days, day by day, for "plan my week". */
    public String nextSevenDays(UUID businessId) {
        var b = directory.get(businessId);
        ZoneId zone = b.zone();
        LocalDate today = LocalDate.now(clock.withZone(zone));
        Instant from = today.atStartOfDay(zone).toInstant();
        Instant to = today.plusDays(7).atStartOfDay(zone).toInstant();
        var upcoming = bookings.calendar(businessId, from, to, null, Optional.empty());
        Map<LocalDate, List<String>> byDay = new LinkedHashMap<>();
        for (int i = 0; i < 7; i++) byDay.put(today.plusDays(i), new ArrayList<>());
        for (var v : upcoming) {
            if (!"confirmed".equals(v.status()) && !"pending_payment".equals(v.status())) continue;
            byDay.computeIfAbsent(v.start().atZone(zone).toLocalDate(), k -> new ArrayList<>())
                .add(Formats.time(v.start(), zone) + " " + (v.service() == null ? "booking" : v.service().name()));
        }
        Map<Integer, List<BusinessDirectory.Shift>> hours = new LinkedHashMap<>();
        for (var h : directory.locationHours(directory.mainLocation(businessId).id())) hours.computeIfAbsent(h.weekday(), k -> new ArrayList<>()).add(h);
        StringBuilder sb = new StringBuilder();
        byDay.forEach((day, items) -> {
            sb.append(dayName(day.getDayOfWeek())).append(' ').append(day).append(": ");
            if (!hours.containsKey(day.getDayOfWeek().getValue())) sb.append("closed");
            else sb.append(items.isEmpty() ? "nothing booked" : items.size() + " booked (" + String.join(", ", items) + ")");
            sb.append("\n");
        });
        for (var d : drops.forBusiness(businessId)) {
            if (d.orderCutoff() != null && d.orderCutoff().isAfter(from) && d.orderCutoff().isBefore(to)) {
                sb.append("Drop: ").append(d.title()).append(" (").append(d.status()).append("), order by ").append(Formats.when(d.orderCutoff(), zone)).append("\n");
            }
        }
        return sb.toString();
    }
}
