package com.plug.booking.app;

import com.plug.booking.domain.Appointment;
import com.plug.booking.domain.AppointmentRepository;
import com.plug.business.app.BusinessDirectory;
import com.plug.shared.error.ApiException;
import com.plug.shared.spi.CustomerRelationship;
import java.sql.Timestamp;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Read models over appointments: customer bookings, the business calendar, today, clients and insights. */
@Service
@Transactional(readOnly = true)
public class BookingQueries implements CustomerRelationship {

    public record DaySummary(LocalDate date, int bookings, long value, String currency, List<BookingViews.BookingView> schedule,
                             BookingViews.BookingView nextUp, int awaitingPayment) {}

    public record ClientStats(UUID customerId, int visits, int noShows, int cancellations, long spend, Instant lastVisit,
                              Instant nextVisit) {}

    public record WeekStats(Map<DayOfWeek, Integer> bookingsByWeekday, Map<Integer, Integer> bookingsByHour, int total,
                            int noShows, long value) {}

    private final AppointmentRepository appointments;
    private final BookingViews views;
    private final BusinessDirectory directory;
    private final JdbcClient jdbc;

    public BookingQueries(AppointmentRepository appointments, BookingViews views, BusinessDirectory directory, JdbcClient jdbc) {
        this.appointments = appointments;
        this.views = views;
        this.directory = directory;
        this.jdbc = jdbc;
    }

    // ---- customer (C14, C15) ----

    public List<BookingViews.BookingView> mine(UUID customerId, boolean upcoming) {
        Instant now = Instant.now();
        List<Appointment> list = appointments.findByCustomerIdOrderByStartAtDesc(customerId).stream()
            .filter(a -> a.status != Appointment.Status.held)
            .filter(a -> upcoming
                ? a.endAt.isAfter(now) && (a.status == Appointment.Status.confirmed || a.status == Appointment.Status.pending_payment)
                : !(a.endAt.isAfter(now) && (a.status == Appointment.Status.confirmed || a.status == Appointment.Status.pending_payment)))
            .toList();
        if (upcoming) list = list.reversed();
        return views.many(list, false);
    }

    public BookingViews.BookingView forCustomer(UUID id, UUID customerId) {
        Appointment a = appointments.findById(id).filter(x -> customerId.equals(x.customerId)).orElseThrow(() -> ApiException.notFound("Booking"));
        return views.one(a, false);
    }

    /** Appointment facts reviews need: who, which business, and whether it happened. */
    public Optional<Map<String, Object>> reviewable(UUID appointmentId, UUID customerId) {
        return appointments.findById(appointmentId)
            .filter(a -> customerId.equals(a.customerId) && a.status == Appointment.Status.completed)
            .map(a -> Map.of("businessId", a.businessId, "serviceId", a.serviceId));
    }

    // ---- business (B11–B14) ----

    public List<BookingViews.BookingView> calendar(UUID businessId, Instant from, Instant to, UUID staffId, Optional<UUID> onlyStaff) {
        return views.many(appointments.forBusiness(businessId, from, to).stream()
            .filter(a -> a.status != Appointment.Status.held)
            .filter(a -> staffId == null || a.staffId.equals(staffId))
            .filter(a -> onlyStaff.isEmpty() || a.staffId.equals(onlyStaff.get()))
            .toList(), true);
    }

    public BookingViews.BookingView forBusiness(UUID businessId, UUID id) {
        Appointment a = appointments.findById(id).filter(x -> x.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Booking"));
        return views.one(a, true);
    }

    /**
     * B13: bookings waiting to be accepted, ones waiting for payment, and those accepted or declined in the last
     * week, newest first. The app splits them into New, Accepted and Declined.
     */
    public List<BookingViews.BookingView> requests(UUID businessId) {
        Instant since = Instant.now().minusSeconds(7 * 24 * 3600);
        return views.many(appointments.forBusiness(businessId, Instant.now().minusSeconds(3600), Instant.now().plusSeconds(400L * 24 * 3600)).stream()
            .filter(a -> a.status == Appointment.Status.pending_payment
                || (a.status == Appointment.Status.confirmed && (a.acceptedAt == null || a.createdAt.isAfter(since)))
                || (a.status == Appointment.Status.cancelled && "business".equals(a.cancelledBy) && a.createdAt.isAfter(since)))
            .sorted(java.util.Comparator.comparing((Appointment a) -> a.createdAt).reversed())
            .toList(), true);
    }

    public DaySummary day(UUID businessId, LocalDate date, Optional<UUID> onlyStaff) {
        var b = directory.get(businessId);
        ZoneId zone = b.zone();
        Instant from = date.atStartOfDay(zone).toInstant();
        Instant to = date.plusDays(1).atStartOfDay(zone).toInstant();
        List<BookingViews.BookingView> schedule = calendar(businessId, from, to, null, onlyStaff).stream()
            .filter(v -> !v.status().equals("cancelled")).toList();
        long value = schedule.stream().filter(v -> !v.status().equals("no_show")).mapToLong(BookingViews.BookingView::total).sum();
        Instant now = Instant.now();
        var next = schedule.stream().filter(v -> v.status().equals("confirmed") && v.end().isAfter(now)).findFirst().orElse(null);
        int awaiting = (int) schedule.stream().filter(v -> v.status().equals("pending_payment")).count();
        int count = (int) schedule.stream().filter(v -> !v.status().equals("pending_payment")).count();
        return new DaySummary(date, count, value, b.currency(), schedule, next, awaiting);
    }

    // ---- clients (B15, B34) ----

    public List<ClientStats> clientStats(UUID businessId) {
        return jdbc.sql("""
            SELECT customer_id,
                   count(*) FILTER (WHERE status = 'completed') AS visits,
                   count(*) FILTER (WHERE status = 'no_show') AS no_shows,
                   count(*) FILTER (WHERE status = 'cancelled' AND cancelled_by = 'customer') AS cancellations,
                   coalesce(sum(price - discount) FILTER (WHERE status = 'completed'), 0) AS spend,
                   max(start_at) FILTER (WHERE status = 'completed') AS last_visit,
                   min(start_at) FILTER (WHERE status = 'confirmed' AND start_at > now()) AS next_visit
            FROM appointment WHERE business_id = :b AND customer_id IS NOT NULL
            GROUP BY customer_id""")
            .param("b", businessId)
            .query((rs, i) -> new ClientStats(rs.getObject("customer_id", UUID.class), rs.getInt("visits"), rs.getInt("no_shows"),
                rs.getInt("cancellations"), rs.getLong("spend"), instant(rs.getTimestamp("last_visit")), instant(rs.getTimestamp("next_visit"))))
            .list();
    }

    /** One row per client (app customer, or walk-in guest by phone) for the CRM (B15, B34). */
    public record Activity(UUID customerId, String guestPhone, String guestName, int visits, int noShows, long spend,
                           Instant lastVisit, Instant nextVisit) {}

    public List<Activity> clientActivity(UUID businessId) { return clientActivity(businessId, null); }

    /** @param locationId only visits at this location, or null for all. */
    public List<Activity> clientActivity(UUID businessId, UUID locationId) {
        return jdbc.sql("""
            SELECT customer_id, CASE WHEN customer_id IS NULL THEN guest_phone END AS phone, max(guest_name) AS guest_name,
                   count(*) FILTER (WHERE status = 'completed') AS visits,
                   count(*) FILTER (WHERE status = 'no_show') AS no_shows,
                   coalesce(sum(price - discount) FILTER (WHERE status = 'completed'), 0) AS spend,
                   max(start_at) FILTER (WHERE status = 'completed') AS last_visit,
                   min(start_at) FILTER (WHERE status = 'confirmed' AND start_at > now()) AS next_visit
            FROM appointment
            WHERE business_id = :b AND (customer_id IS NOT NULL OR guest_phone IS NOT NULL)
              AND (CAST(:l AS uuid) IS NULL OR location_id = CAST(:l AS uuid))
            GROUP BY 1, 2""")
            .param("b", businessId).param("l", locationId)
            .query((rs, i) -> new Activity(rs.getObject("customer_id", UUID.class), rs.getString("phone"), rs.getString("guest_name"),
                rs.getInt("visits"), rs.getInt("no_shows"), rs.getLong("spend"), instant(rs.getTimestamp("last_visit")),
                instant(rs.getTimestamp("next_visit"))))
            .list();
    }

    /** Who a booking was for and where it came from, for the CRM and story-link counters. */
    public record Attribution(UUID id, UUID businessId, UUID customerId, String guestName, String guestPhone, UUID storyLinkId, long value) {}

    public Optional<Attribution> attribution(UUID appointmentId) {
        return appointments.findById(appointmentId)
            .map(a -> new Attribution(a.id, a.businessId, a.customerId, a.guestName, a.guestPhone, a.storyLinkId, a.total()));
    }

    /** Walk-in history for a client without the app. */
    public List<BookingViews.BookingView> historyForPhone(UUID businessId, String phone) {
        return views.many(appointments.findByBusinessIdAndGuestPhoneOrderByStartAtDesc(businessId, phone), true);
    }

    public List<BookingViews.BookingView> history(UUID businessId, UUID customerId) {
        return views.many(appointments.findByBusinessIdAndCustomerIdOrderByStartAtDesc(businessId, customerId), true);
    }

    /** Customers with 3+ visits whose last visit was more than {@code weeks} weeks ago and nothing booked. */
    public List<ClientStats> lapsedRegulars(UUID businessId, int weeks) {
        Instant cutoff = Instant.now().minusSeconds(weeks * 7L * 24 * 3600);
        return clientStats(businessId).stream()
            .filter(c -> c.visits() >= 3 && c.lastVisit() != null && c.lastVisit().isBefore(cutoff) && c.nextVisit() == null)
            .toList();
    }

    public WeekStats stats(UUID businessId, Instant from, Instant to) {
        var b = directory.get(businessId);
        Map<DayOfWeek, Integer> byDay = new java.util.EnumMap<>(DayOfWeek.class);
        Map<Integer, Integer> byHour = new java.util.TreeMap<>();
        int total = 0;
        int noShows = 0;
        long value = 0;
        for (Appointment a : appointments.forBusiness(businessId, from, to)) {
            if (a.status == Appointment.Status.no_show) noShows++;
            if (!EnumSet.of(Appointment.Status.confirmed, Appointment.Status.completed).contains(a.status)) continue;
            var local = a.startAt.atZone(b.zone());
            byDay.merge(local.getDayOfWeek(), 1, Integer::sum);
            byHour.merge(local.getHour(), 1, Integer::sum);
            total++;
            value += a.total();
        }
        return new WeekStats(byDay, byHour, total, noShows, value);
    }

    /** One confirmed or completed visit, for B22 insights: where it came from and whether the client had been before. */
    public record Visit(String source, boolean returning, int isoWeekday, String who) {}

    public List<Visit> visits(UUID businessId, Instant from, Instant to) {
        String tz = directory.get(businessId).zone().getId();
        return jdbc.sql("""
            SELECT a.source,
                   EXISTS (SELECT 1 FROM appointment p
                           WHERE p.business_id = a.business_id AND p.id <> a.id AND p.status IN ('confirmed','completed')
                             AND p.start_at < a.start_at
                             AND ((a.customer_id IS NOT NULL AND p.customer_id = a.customer_id)
                               OR (a.customer_id IS NULL AND a.guest_phone IS NOT NULL AND p.guest_phone = a.guest_phone))) AS returning,
                   extract(isodow FROM a.start_at AT TIME ZONE :tz)::int AS dow,
                   COALESCE(a.customer_id::text, a.guest_phone, a.id::text) AS who
            FROM appointment a
            WHERE a.business_id = :b AND a.status IN ('confirmed','completed') AND a.start_at >= :f AND a.start_at < :t""")
            .param("b", businessId).param("tz", tz).param("f", Timestamp.from(from)).param("t", Timestamp.from(to))
            .query((rs, i) -> new Visit(rs.getString("source"), rs.getBoolean("returning"), rs.getInt("dow"), rs.getString("who")))
            .list();
    }

    // ---- jobs read these ----

    public record Reminder(UUID appointmentId, UUID businessId, UUID customerId, Instant start, UUID serviceId) {}

    public List<Reminder> startingBetween(Instant from, Instant to) {
        return appointments.confirmedStartingBetween(from, to).stream()
            .filter(a -> a.customerId != null)
            .map(a -> new Reminder(a.id, a.businessId, a.customerId, a.startAt, a.serviceId)).toList();
    }

    /** Completed visits that ended in [from, to) where the customer has nothing booked since. */
    public List<Reminder> dueForRebook(Instant from, Instant to) {
        return jdbc.sql("""
            SELECT a.id, a.business_id, a.customer_id, a.start_at, a.service_id FROM appointment a
            WHERE a.status = 'completed' AND a.customer_id IS NOT NULL AND a.end_at >= :f AND a.end_at < :t
              AND NOT EXISTS (SELECT 1 FROM appointment n WHERE n.business_id = a.business_id AND n.customer_id = a.customer_id
                              AND n.start_at > a.start_at AND n.status IN ('confirmed','completed','pending_payment'))""")
            .param("f", Timestamp.from(from)).param("t", Timestamp.from(to))
            .query((rs, i) -> new Reminder(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class),
                rs.getTimestamp(4).toInstant(), rs.getObject(5, UUID.class)))
            .list();
    }

    /** True if the customer booked this business again after an abandoned attempt. */
    public boolean bookedSince(UUID businessId, UUID customerId, Instant since) {
        return jdbc.sql("""
            SELECT count(*) FROM appointment WHERE business_id = :b AND customer_id = :c AND created_at > :s
              AND status IN ('confirmed','completed','pending_payment')""")
            .param("b", businessId).param("c", customerId).param("s", Timestamp.from(since)).query(Integer.class).single() > 0;
    }

    public Optional<Reminder> reminder(UUID appointmentId) {
        return appointments.findById(appointmentId)
            .map(a -> new Reminder(a.id, a.businessId, a.customerId, a.startAt, a.serviceId));
    }

    /** Service name per appointment, for labelling reviews ("Knotless braids"). */
    public Map<UUID, String> serviceNames(java.util.Collection<UUID> appointmentIds) {
        Map<UUID, String> out = new java.util.HashMap<>();
        if (appointmentIds.isEmpty()) return out;
        jdbc.sql("SELECT a.id, s.name FROM appointment a JOIN service s ON s.id = a.service_id WHERE a.id IN (:ids)")
            .param("ids", appointmentIds).query((rs, i) -> out.put(rs.getObject(1, UUID.class), rs.getString(2))).list();
        return out;
    }

    public Optional<String> status(UUID appointmentId) { return appointments.findById(appointmentId).map(a -> a.status.name()); }

    @Override
    public int visits(UUID businessId, UUID customerId) {
        return (int) appointments.countForCustomer(businessId, customerId, EnumSet.of(Appointment.Status.confirmed, Appointment.Status.completed));
    }

    private static Instant instant(Timestamp t) { return t == null ? null : t.toInstant(); }
}
