package com.plug.booking.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.plug.booking.domain.AvailabilityEngine.Busy;
import com.plug.booking.domain.AvailabilityEngine.Request;
import com.plug.booking.domain.AvailabilityEngine.Shift;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import net.jqwik.api.Arbitraries;
import net.jqwik.api.Arbitrary;
import net.jqwik.api.Combinators;
import net.jqwik.api.Example;
import net.jqwik.api.ForAll;
import net.jqwik.api.Property;
import net.jqwik.api.Provide;
import net.jqwik.api.constraints.IntRange;

/**
 * Property tests for the availability engine: whatever the hours, bookings, buffers, time zone or DST change,
 * every slot it offers must be bookable and nothing it offers may clash.
 */
class AvailabilityEngineProperties {
    static final List<ZoneId> ZONES = List.of(ZoneId.of("Europe/London"), ZoneId.of("Africa/Lagos"), ZoneId.of("Africa/Accra"));
    /** Dates around both UK clock changes in 2026 and 2027, plus ordinary dates. */
    static final List<LocalDate> DATES = List.of(
        LocalDate.of(2026, 3, 28), LocalDate.of(2026, 3, 29), LocalDate.of(2026, 10, 24), LocalDate.of(2026, 10, 25),
        LocalDate.of(2027, 3, 28), LocalDate.of(2027, 10, 31), LocalDate.of(2026, 6, 15), LocalDate.of(2026, 12, 31));

    record Case(Request request) {}

    @Provide
    Arbitrary<Case> cases() {
        Arbitrary<ZoneId> zone = Arbitraries.of(ZONES);
        Arbitrary<LocalDate> from = Arbitraries.of(DATES);
        Arbitrary<Integer> days = Arbitraries.integers().between(0, 2);
        Arbitrary<List<Shift>> shifts = shift().list().ofMinSize(1).ofMaxSize(6);
        Arbitrary<Integer> duration = Arbitraries.of(15, 30, 45, 60, 90, 120, 180, 240, 360);
        Arbitrary<Integer> buffer = Arbitraries.of(0, 0, 5, 10, 15, 30);
        Arbitrary<List<int[]>> busy = Combinators.combine(Arbitraries.integers().between(-24 * 60, 4 * 24 * 60),
                Arbitraries.integers().between(5, 300)).as((s, l) -> new int[] {s, l}).list().ofMaxSize(8);
        return Combinators.combine(zone, from, days, shifts, duration, buffer, busy).as((z, f, d, sh, du, bu, bz) -> {
            Instant base = f.atStartOfDay(z).toInstant();
            List<Busy> b = new ArrayList<>();
            for (int[] x : bz) b.add(new Busy(base.plusSeconds(x[0] * 60L), base.plusSeconds((x[0] + x[1]) * 60L)));
            return new Case(new Request(z, sh, b, Duration.ofMinutes(du), Duration.ofMinutes(bu), f, f.plusDays(d),
                base.minus(Duration.ofDays(30)), Duration.ZERO, null));
        });
    }

    Arbitrary<Shift> shift() {
        Arbitrary<LocalTime> time = Arbitraries.integers().between(0, 95).map(q -> LocalTime.of(q / 4, (q % 4) * 15));
        return Combinators.combine(Arbitraries.integers().between(1, 7), time, time).as(Shift::new);
    }

    @Property(tries = 2000)
    void everySlotFitsInsideAShift(@ForAll("cases") Case c) {
        Request r = c.request();
        List<Busy> openings = AvailabilityEngine.openings(r);
        for (Instant s : AvailabilityEngine.slots(r)) {
            Instant end = s.plus(r.duration());
            assertThat(openings).as("slot %s must sit inside an opening", s)
                .anyMatch(o -> !s.isBefore(o.start()) && !end.isAfter(o.end()));
        }
    }

    @Property(tries = 2000)
    void noSlotClashesWithBusyTimeIncludingBuffer(@ForAll("cases") Case c) {
        Request r = c.request();
        for (Instant s : AvailabilityEngine.slots(r)) {
            Instant end = s.plus(r.duration()).plus(r.buffer());
            assertThat(r.busy()).noneMatch(b -> b.overlaps(s, end));
        }
    }

    @Property(tries = 2000)
    void slotsAreSortedUniqueAndOnFifteenMinuteStepsFromOpening(@ForAll("cases") Case c) {
        Request r = c.request();
        List<Instant> slots = AvailabilityEngine.slots(r);
        for (int i = 1; i < slots.size(); i++) assertThat(slots.get(i)).isAfter(slots.get(i - 1));
        List<Busy> openings = AvailabilityEngine.openings(r);
        for (Instant s : slots) {
            assertThat(openings).anyMatch(o -> !s.isBefore(o.start())
                && Duration.between(o.start(), s).toMinutes() % 15 == 0
                && Duration.between(o.start(), s).toSeconds() % 60 == 0);
        }
    }

    @Property(tries = 1000)
    void slotsStartOnRequestedLocalDates(@ForAll("cases") Case c) {
        Request r = c.request();
        for (Instant s : AvailabilityEngine.slots(r)) {
            LocalDate d = s.atZone(r.zone()).toLocalDate();
            assertThat(d).isBetween(r.from(), r.to());
        }
    }

    @Property(tries = 1000)
    void removingBusyTimeNeverRemovesSlots(@ForAll("cases") Case c) {
        Request r = c.request();
        Request free = new Request(r.zone(), r.shifts(), List.of(), r.duration(), r.buffer(), r.from(), r.to(), r.now(), r.minNotice(), r.latest());
        assertThat(AvailabilityEngine.slots(free)).containsAll(AvailabilityEngine.slots(r));
    }

    @Property(tries = 1000)
    void minimumNoticeIsRespected(@ForAll("cases") Case c, @ForAll @IntRange(min = 0, max = 2 * 24 * 60) int noticeMin,
                                  @ForAll @IntRange(min = 0, max = 3 * 24 * 60) int nowOffsetMin) {
        Request r = c.request();
        Instant now = r.from().atStartOfDay(r.zone()).toInstant().plusSeconds(nowOffsetMin * 60L);
        Request withNotice = new Request(r.zone(), r.shifts(), r.busy(), r.duration(), r.buffer(), r.from(), r.to(), now,
            Duration.ofMinutes(noticeMin), r.latest());
        for (Instant s : AvailabilityEngine.slots(withNotice)) assertThat(s).isAfterOrEqualTo(now.plus(Duration.ofMinutes(noticeMin)));
    }

    @Property(tries = 500)
    void aBookedSlotIsNoLongerOffered(@ForAll("cases") Case c) {
        Request r = c.request();
        List<Instant> slots = AvailabilityEngine.slots(r);
        if (slots.isEmpty()) return;
        Instant taken = slots.get(slots.size() / 2);
        List<Busy> busy = new ArrayList<>(r.busy());
        busy.add(new Busy(taken, taken.plus(r.duration()).plus(r.buffer())));
        Request after = new Request(r.zone(), r.shifts(), busy, r.duration(), r.buffer(), r.from(), r.to(), r.now(), r.minNotice(), r.latest());
        List<Instant> remaining = AvailabilityEngine.slots(after);
        assertThat(remaining).doesNotContain(taken);
        // No remaining slot may overlap the new booking either.
        for (Instant s : remaining) {
            assertThat(s.plus(r.duration()).plus(r.buffer()).isAfter(taken) && s.isBefore(taken.plus(r.duration()).plus(r.buffer()))).isFalse();
        }
    }

    // ---- worked examples ----

    static final ZoneId LONDON = ZoneId.of("Europe/London");

    private static Request day(LocalDate d, Shift shift, int duration, int buffer, List<Busy> busy) {
        return new Request(LONDON, List.of(shift), busy, Duration.ofMinutes(duration), Duration.ofMinutes(buffer), d, d,
            Instant.parse("2020-01-01T00:00:00Z"), Duration.ZERO, null);
    }

    @Example
    void springForwardDayHasFourFewerStartsInANightShift() {
        // 29 March 2026: clocks go 01:00 -> 02:00. A 00:00–04:00 shift is three real hours long.
        LocalDate dst = LocalDate.of(2026, 3, 29);
        LocalDate normal = LocalDate.of(2026, 3, 22);
        Shift night = new Shift(7, LocalTime.MIDNIGHT, LocalTime.of(4, 0));
        int onDst = AvailabilityEngine.slots(day(dst, night, 60, 0, List.of())).size();
        int onNormal = AvailabilityEngine.slots(day(normal, night, 60, 0, List.of())).size();
        assertThat(onNormal).isEqualTo(13);
        assertThat(onDst).isEqualTo(onNormal - 4);
    }

    @Example
    void fallBackDayHasFourMoreStartsAndNoDuplicates() {
        // 25 October 2026: 01:00–02:00 happens twice.
        LocalDate dst = LocalDate.of(2026, 10, 25);
        Shift night = new Shift(7, LocalTime.MIDNIGHT, LocalTime.of(4, 0));
        List<Instant> slots = AvailabilityEngine.slots(day(dst, night, 60, 0, List.of()));
        assertThat(slots).hasSize(17).doesNotHaveDuplicates();
    }

    @Example
    void crossMidnightShiftOffersStartsAfterMidnight() {
        // A Friday 20:00–02:00 shift; ask for Saturday only: starts 00:00, 00:15 ... 01:00 for a 60-minute service.
        LocalDate saturday = LocalDate.of(2026, 6, 13);
        Request r = new Request(LONDON, List.of(new Shift(5, LocalTime.of(20, 0), LocalTime.of(2, 0))), List.of(),
            Duration.ofMinutes(60), Duration.ZERO, saturday, saturday, Instant.parse("2020-01-01T00:00:00Z"), Duration.ZERO, null);
        List<Instant> slots = AvailabilityEngine.slots(r);
        assertThat(slots).hasSize(5);
        assertThat(slots.getFirst()).isEqualTo(ZonedDateTime.of(saturday, LocalTime.MIDNIGHT, LONDON).toInstant());
        assertThat(slots.getLast()).isEqualTo(ZonedDateTime.of(saturday, LocalTime.of(1, 0), LONDON).toInstant());
    }

    @Example
    void bufferMayRunPastClosingButNotIntoTheNextBooking() {
        LocalDate d = LocalDate.of(2026, 6, 15); // Monday
        Shift shift = new Shift(1, LocalTime.of(9, 0), LocalTime.of(12, 0));
        List<Instant> slots = AvailabilityEngine.slots(day(d, shift, 60, 15, List.of()));
        assertThat(slots.getLast()).isEqualTo(ZonedDateTime.of(d, LocalTime.of(11, 0), LONDON).toInstant());

        Instant tenThirty = ZonedDateTime.of(d, LocalTime.of(10, 30), LONDON).toInstant();
        List<Instant> withBooking = AvailabilityEngine.slots(day(d, shift, 60, 15, List.of(new Busy(tenThirty, tenThirty.plusSeconds(3600)))));
        // 09:15 would end at 10:15 + 15 min buffer = 10:30: fine. 09:30 would run its buffer into 10:30: not offered.
        assertThat(withBooking).contains(ZonedDateTime.of(d, LocalTime.of(9, 15), LONDON).toInstant())
            .doesNotContain(ZonedDateTime.of(d, LocalTime.of(9, 30), LONDON).toInstant());
    }
}
