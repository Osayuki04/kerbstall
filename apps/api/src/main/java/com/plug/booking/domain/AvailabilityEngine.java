package com.plug.booking.domain;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.TreeSet;

/**
 * Pure availability calculation for one staff member. No I/O, so it can be property-tested.
 *
 * <p>Rules:
 * <ul>
 *   <li>Shifts are wall-clock times in the location's time zone. An end at or before the start runs past midnight.</li>
 *   <li>A DST gap moves a wall-clock time forward (as {@link ZonedDateTime#of} does); in an overlap the earlier
 *       offset is used. Steps are 15 real minutes from the shift's opening instant, so a shift that loses an hour
 *       to DST has four fewer starts.</li>
 *   <li>The service itself must finish before the shift closes. The buffer (clean-up time) may run past closing,
 *       but must not overlap anything busy.</li>
 *   <li>Busy periods are existing appointments that hold time (held, pending payment, confirmed; their end already
 *       includes their own buffer) and time off.</li>
 *   <li>Starts must be at least {@code minNotice} after {@code now} and no later than {@code latest}.</li>
 *   <li>A start belongs to the local date it starts on; only dates in {@code [from, to]} are returned.</li>
 * </ul>
 */
public final class AvailabilityEngine {
    public static final Duration STEP = Duration.ofMinutes(15);

    private AvailabilityEngine() {}

    public record Shift(int isoWeekday, LocalTime start, LocalTime end) {
        public boolean crossesMidnight() { return !end.isAfter(start); }
    }

    public record Busy(Instant start, Instant end) {
        boolean overlaps(Instant s, Instant e) { return start.isBefore(e) && s.isBefore(end); }
    }

    public record Request(ZoneId zone, List<Shift> shifts, List<Busy> busy, Duration duration, Duration buffer,
                          LocalDate from, LocalDate to, Instant now, Duration minNotice, Instant latest) {}

    /** Opening intervals (as instants) for shifts starting on local dates from {@code from - 1} to {@code to}. */
    static List<Busy> openings(Request r) {
        List<Busy> out = new ArrayList<>();
        for (LocalDate d = r.from().minusDays(1); !d.isAfter(r.to()); d = d.plusDays(1)) {
            int weekday = d.getDayOfWeek().getValue();
            for (Shift s : r.shifts()) {
                if (s.isoWeekday() != weekday) continue;
                Instant open = ZonedDateTime.of(d, s.start(), r.zone()).toInstant();
                Instant close = ZonedDateTime.of(s.crossesMidnight() ? d.plusDays(1) : d, s.end(), r.zone()).toInstant();
                if (close.isAfter(open)) out.add(new Busy(open, close));
            }
        }
        out.sort(Comparator.comparing(Busy::start));
        return out;
    }

    public static List<Instant> slots(Request r) {
        Instant earliest = r.now().plus(r.minNotice());
        Duration block = r.duration().plus(r.buffer());
        List<Busy> busy = r.busy().stream().sorted(Comparator.comparing(Busy::start)).toList();
        TreeSet<Instant> out = new TreeSet<>();
        for (Busy open : openings(r)) {
            for (Instant t = open.start(); !t.plus(r.duration()).isAfter(open.end()); t = t.plus(STEP)) {
                if (t.isBefore(earliest)) continue;
                if (r.latest() != null && t.isAfter(r.latest())) break;
                LocalDate localDate = t.atZone(r.zone()).toLocalDate();
                if (localDate.isBefore(r.from()) || localDate.isAfter(r.to())) continue;
                Instant end = t.plus(block);
                boolean free = true;
                for (Busy b : busy) {
                    if (!b.start().isBefore(end)) break;
                    if (b.overlaps(t, end)) {
                        free = false;
                        break;
                    }
                }
                if (free) out.add(t);
            }
        }
        return new ArrayList<>(out);
    }

    /** True when {@code start} is one of the slots, i.e. a booking at that time is allowed. */
    public static boolean isAvailable(Request r, Instant start) {
        return slots(r).contains(start);
    }
}
