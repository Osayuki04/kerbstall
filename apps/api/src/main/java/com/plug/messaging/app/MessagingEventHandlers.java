package com.plug.messaging.app;

import com.plug.booking.app.BookingQueries;
import com.plug.booking.app.BookingViews;
import com.plug.business.app.BusinessDirectory;
import com.plug.ordering.app.OrderQueries;
import com.plug.ordering.app.OrderViews;
import com.plug.shared.events.Events;
import com.plug.shared.money.Money;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Turns what happens in the other modules into messages. Each handler runs after the event's transaction has
 * committed, in a transaction of its own: a problem sending a text can never undo a booking or an order.
 */
@Component
public class MessagingEventHandlers {
    private static final Logger log = LoggerFactory.getLogger(MessagingEventHandlers.class);

    private final Notifier notifier;
    private final AutomationService automations;
    private final BookingQueries bookings;
    private final OrderQueries orders;
    private final BusinessDirectory directory;
    private final JdbcClient jdbc;
    private final Clock clock;
    private final String web;

    public MessagingEventHandlers(Notifier notifier, AutomationService automations, BookingQueries bookings, OrderQueries orders,
                                  BusinessDirectory directory, JdbcClient jdbc, Clock clock, @Value("${plug.public-web-url}") String web) {
        this.notifier = notifier;
        this.automations = automations;
        this.bookings = bookings;
        this.orders = orders;
        this.directory = directory;
        this.jdbc = jdbc;
        this.clock = clock;
        this.web = web;
    }

    private void safely(String what, Runnable r) {
        try {
            r.run();
        } catch (RuntimeException e) {
            log.error("Could not queue {} notifications: {}", what, e.toString());
        }
    }

    // ---- bookings ----

    private Map<String, Object> bookingParams(BookingViews.BookingView v) {
        ZoneId zone = ZoneId.of(v.business().timezone());
        var p = new java.util.HashMap<String, Object>();
        p.put("business", v.business().name());
        p.put("service", v.service().name());
        p.put("when", Formats.when(v.start(), zone));
        p.put("time", Formats.time(v.start(), zone));
        p.put("link", web + "/bookings/" + v.id());
        if (v.customer() != null && v.customer().name() != null) p.put("customer", v.customer().name());
        if (v.location() != null && v.location().address() != null && !v.location().mobile()) p.put("address", v.location().address());
        return p;
    }

    /** Owner plus the staff member doing the appointment. */
    private Set<UUID> businessPeople(UUID businessId, UUID staffId) {
        return directory.staff(businessId).stream()
            .filter(s -> s.active() && s.userId() != null && ("owner".equals(s.role()) || s.id().equals(staffId)))
            .map(BusinessDirectory.StaffInfo::userId).collect(Collectors.toCollection(LinkedHashSet::new));
    }

    private Set<String> withPush(Set<String> channels) {
        Set<String> out = new LinkedHashSet<>(channels);
        out.add("push");
        return out;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.AppointmentConfirmed e) {
        safely("booking confirmed", () -> {
            var v = bookings.forBusiness(e.businessId(), e.appointmentId());
            var p = bookingParams(v);
            if (e.customerId() != null) {
                Set<String> channels = automations.enabled(e.businessId(), "receipt_sms_email")
                    ? withPush(automations.channels(e.businessId(), "receipt_sms_email")) : Set.of("push");
                notifier.enqueue(Notifier.to(e.customerId()).template("appointment_confirmed").business(e.businessId()).params(p)
                    .channels(channels).topic("reminders").ref("appointment", v.id()).dedupe("confirmed:" + v.id() + ":" + v.start().getEpochSecond()).feed());
                scheduleReminders(v, p, e.customerId());
            }
            for (UUID u : businessPeople(e.businessId(), v.staff() == null ? null : v.staff().id())) {
                notifier.enqueue(Notifier.to(u).template("business_new_booking").business(e.businessId()).params(p)
                    .param("customer", v.customer() == null ? "A client" : v.customer().name())
                    .channels("push").topic("bookings").ref("appointment", v.id()).category("new_booking").dedupe("biz-booking:" + v.id() + ":" + u).feed());
            }
        });
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.AppointmentAccepted e) {
        if (e.customerId() == null) return;
        safely("booking accepted", () -> {
            var v = bookings.forBusiness(e.businessId(), e.appointmentId());
            notifier.enqueue(Notifier.to(e.customerId()).template("appointment_accepted").business(e.businessId()).params(bookingParams(v))
                .channels(withPush(automations.channels(e.businessId(), "receipt_sms_email"))).topic("reminders").ref("appointment", v.id())
                .dedupe("accepted:" + v.id()).feed());
        });
    }

    /** B24 "Weekly summary": a push to the owner and managers on Monday morning. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.WeeklySummaryReady e) {
        safely("weekly summary", () -> {
            for (UUID u : businessPeople(e.businessId(), null)) {
                notifier.enqueue(Notifier.to(u).template("business_weekly_summary").business(e.businessId()).param("headline", e.headline())
                    .channels("push").topic("summary").ref("business", e.businessId()).dedupe("summary:" + e.businessId() + ":" + e.headline().hashCode() + ":" + u).feed());
            }
        });
    }

    private void scheduleReminders(BookingViews.BookingView v, Map<String, Object> p, UUID customerId) {
        Instant now = clock.instant();
        Set<String> channels = automations.channels(v.business().id(), "appointment_reminder_24h");
        Instant day = v.start().minus(Duration.ofHours(24));
        long epoch = v.start().getEpochSecond();
        if (day.isAfter(now)) {
            notifier.enqueue(Notifier.to(customerId).template("appointment_reminder_24h").business(v.business().id()).params(p)
                .channels(channels).topic("reminders").ref("appointment", v.id()).at(day).category("booking_reminder")
                .guard(NoticeGuards.APPOINTMENT_CONFIRMED).automation("appointment_reminder_24h").dedupe("remind24:" + v.id() + ":" + epoch));
        }
        Instant soon = v.start().minus(Duration.ofHours(2));
        if (soon.isAfter(now)) {
            notifier.enqueue(Notifier.to(customerId).template("appointment_reminder_2h").business(v.business().id()).params(p)
                .channels("push").topic("reminders").ref("appointment", v.id()).at(soon).category("booking_reminder")
                .guard(NoticeGuards.APPOINTMENT_CONFIRMED).automation("appointment_reminder_24h").dedupe("remind2:" + v.id() + ":" + epoch));
        }
    }

    private void dropQueuedReminders(UUID appointmentId) {
        jdbc.sql("""
            UPDATE notification_log SET status = 'skipped', error = 'superseded'
            WHERE ref_type = 'appointment' AND ref_id = :id AND status = 'queued' AND template LIKE 'appointment_reminder%'""")
            .param("id", appointmentId).update();
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.AppointmentRescheduled e) {
        safely("booking rescheduled", () -> {
            dropQueuedReminders(e.appointmentId());
            var v = bookings.forBusiness(e.businessId(), e.appointmentId());
            if (e.customerId() == null) return;
            var p = bookingParams(v);
            notifier.enqueue(Notifier.to(e.customerId()).template("appointment_rescheduled").business(e.businessId()).params(p)
                .channels("sms", "push").topic("reminders").ref("appointment", v.id())
                .dedupe("moved:" + v.id() + ":" + v.start().getEpochSecond()).feed());
            if ("confirmed".equals(v.status())) scheduleReminders(v, p, e.customerId());
        });
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.AppointmentCancelled e) {
        safely("booking cancelled", () -> {
            dropQueuedReminders(e.appointmentId());
            if ("system".equals(e.by())) return; // unpaid holds: the abandoned-booking nudge covers these
            var v = bookings.forBusiness(e.businessId(), e.appointmentId());
            var p = bookingParams(v);
            if ("business".equals(e.by()) && e.customerId() != null) {
                notifier.enqueue(Notifier.to(e.customerId()).template("appointment_cancelled_by_business").business(e.businessId()).params(p)
                    .param("link", web + "/" + v.business().slug()).channels("sms", "push").ref("appointment", v.id())
                    .dedupe("cancelled:" + v.id()).feed());
            }
            if ("customer".equals(e.by())) {
                if (e.customerId() != null) {
                    notifier.enqueue(Notifier.to(e.customerId()).template("appointment_cancelled_by_customer").business(e.businessId()).params(p)
                        .param("refund", v.amountPaid() > 0 ? "Any refund shows in 5 to 10 working days." : null)
                        .channels("email").ref("appointment", v.id()).dedupe("cancelled:" + v.id()).feed());
                }
                for (UUID u : businessPeople(e.businessId(), v.staff() == null ? null : v.staff().id())) {
                    notifier.enqueue(Notifier.to(u).template("business_booking_cancelled").business(e.businessId()).params(p)
                        .param("customer", v.customer() == null ? "A client" : v.customer().name())
                        .channels("push").ref("appointment", v.id()).dedupe("biz-cancelled:" + v.id() + ":" + u).feed());
                }
            }
        });
    }

    /** Abandoned booking: one nudge an hour later, unless they have booked since. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.HoldExpired e) {
        if (e.customerId() == null) return;
        safely("abandoned booking", () -> {
            var v = bookings.forBusiness(e.businessId(), e.appointmentId());
            var p = bookingParams(v);
            p.put("link", web + "/" + v.business().slug() + "/book?service=" + v.service().id());
            notifier.enqueue(Notifier.to(e.customerId()).template("abandoned_booking").business(e.businessId()).params(p)
                .channels(automations.channels(e.businessId(), "abandoned_booking_1h")).topic("offers")
                .ref("appointment", e.appointmentId()).at(clock.instant().plus(Duration.ofHours(1))).category("booking_abandoned")
                .guard(NoticeGuards.NOT_REBOOKED).automation("abandoned_booking_1h").dedupe("abandoned:" + e.appointmentId()));
        });
    }

    /** Review request three hours after the visit. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.AppointmentCompleted e) {
        if (e.customerId() == null) return;
        safely("review request", () -> {
            var v = bookings.forBusiness(e.businessId(), e.appointmentId());
            var p = bookingParams(v);
            p.put("link", web + "/review/" + v.id());
            Instant at = (e.endAt() == null ? clock.instant() : e.endAt()).plus(Duration.ofHours(3));
            notifier.enqueue(Notifier.to(e.customerId()).template("review_request").business(e.businessId()).params(p)
                .channels(automations.channels(e.businessId(), "review_request_3h")).topic("reminders").ref("appointment", v.id()).at(at)
                .guard(NoticeGuards.APPOINTMENT_COMPLETED).automation("review_request_3h").dedupe("review:" + v.id()).feed());
        });
    }

    /** Job: rebook nudges for visits that ended about N weeks ago (6 by default, set per business on B36). */
    @Transactional
    public int rebookReminders() {
        Instant now = clock.instant();
        int n = 0;
        for (var r : bookings.dueForRebook(now.minus(Duration.ofDays(26 * 7 + 1)), now.minus(Duration.ofDays(14)))) {
            int weeks = automations.settings(r.businessId(), "rebook_reminder_6w").get("weeks") instanceof Number w ? w.intValue() : 6;
            Instant due = now.minus(Duration.ofDays(weeks * 7L));
            var v = bookings.forBusiness(r.businessId(), r.appointmentId());
            if (v.end().isAfter(due) || v.end().isBefore(due.minus(Duration.ofDays(2)))) continue;
            var p = bookingParams(v);
            p.put("link", web + "/" + v.business().slug() + "/book?service=" + v.service().id());
            n += notifier.enqueue(Notifier.to(r.customerId()).template("rebook_reminder").business(r.businessId()).params(p)
                .channels(automations.channels(r.businessId(), "rebook_reminder_6w")).topic("offers").ref("appointment", r.appointmentId())
                .automation("rebook_reminder_6w").dedupe("rebook:" + r.appointmentId())).isEmpty() ? 0 : 1;
        }
        return n;
    }

    // ---- orders ----

    private Map<String, Object> orderParams(OrderViews.OrderView o) {
        var b = directory.get(o.business().id());
        var p = new java.util.HashMap<String, Object>();
        p.put("business", o.business().name());
        p.put("code", o.code());
        p.put("items", o.summary());
        p.put("total", Money.display(o.total(), o.currency()));
        p.put("link", web + "/orders/" + o.id());
        p.put("customer", o.customer().name());
        String collect = null;
        if ("collection".equals(o.type()) && o.slot() != null) {
            collect = "Collect " + Formats.when(o.slot().start(), b.zone()) + "–" + Formats.time(o.slot().end(), b.zone())
                + (o.collectFrom() != null && o.collectFrom().address() != null ? " from " + o.collectFrom().address() : "") + ".";
        } else if ("collection".equals(o.type()) && o.collectFrom() != null && o.collectFrom().address() != null) {
            collect = "Collect from " + o.collectFrom().address() + ".";
        }
        p.put("collect", collect);
        return p;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.OrderPaid e) {
        safely("order paid", () -> {
            var o = orders.forBusiness(e.businessId(), e.orderId());
            var p = orderParams(o);
            if (e.customerId() != null) {
                Set<String> channels = automations.enabled(e.businessId(), "receipt_sms_email")
                    ? withPush(automations.channels(e.businessId(), "receipt_sms_email")) : Set.of("push");
                notifier.enqueue(Notifier.to(e.customerId()).template("order_confirmed").business(e.businessId()).params(p)
                    .channels(channels).topic("orders").ref("order", o.id()).dedupe("order-confirmed:" + o.id()).feed());
            }
            for (UUID u : businessPeople(e.businessId(), null)) {
                notifier.enqueue(Notifier.to(u).template("business_new_order").business(e.businessId()).params(p)
                    .channels("push").topic("bookings").ref("order", o.id()).dedupe("biz-order:" + o.id() + ":" + u).feed());
            }
        });
    }

    /** "Mark ready" sends order_ready. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.OrderReady e) {
        safely("order ready", () -> {
            var o = orders.forBusiness(e.businessId(), e.orderId());
            var p = orderParams(o);
            Notifier.Notice n = e.customerId() != null ? Notifier.to(e.customerId())
                : Notifier.toContact(o.customer().phone(), null);
            notifier.enqueue(n.template("delivery".equals(e.type()) ? "order_out_for_delivery" : "order_ready").business(e.businessId()).params(p)
                .channels(automations.channels(e.businessId(), "order_ready")).topic("orders").ref("order", o.id())
                .automation("order_ready").dedupe("order-ready:" + o.id()).feed().category("order_ready"));
        });
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.OrderCancelled e) {
        if (e.customerId() == null) return;
        safely("order cancelled", () -> {
            var o = orders.forBusiness(e.businessId(), e.orderId());
            if (o.paidAt() == null) return; // never paid (timed out): nothing to tell them
            notifier.enqueue(Notifier.to(e.customerId()).template("order_cancelled").business(e.businessId()).params(orderParams(o))
                .channels("sms", "push").topic("orders").ref("order", o.id()).dedupe("order-cancelled:" + o.id()).feed());
        });
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.OrderCompleted e) {
        if (e.customerId() == null) return;
        safely("order review request", () -> {
            var o = orders.forBusiness(e.businessId(), e.orderId());
            var p = orderParams(o);
            p.put("service", "order");
            p.put("link", web + "/review/order/" + o.id());
            notifier.enqueue(Notifier.to(e.customerId()).template("review_request").business(e.businessId()).params(p)
                .channels(automations.channels(e.businessId(), "review_request_3h")).topic("reminders").ref("order", o.id())
                .at(clock.instant().plus(Duration.ofHours(3))).automation("review_request_3h").dedupe("review:" + o.id()).feed());
        });
    }

    // ---- business alerts ----

    private void toOwner(UUID businessId, Consumer<Notifier.Notice> build) {
        var b = directory.get(businessId);
        Notifier.Notice n = Notifier.to(b.ownerId()).business(businessId);
        build.accept(n);
        notifier.enqueue(n);
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.StockLow e) {
        safely("stock low", () -> toOwner(e.businessId(), n -> n.template("business_stock_low").param("product", e.productName())
            .param("qty", e.qtyLeft()).channels("push").ref("product", e.productId())
            .dedupe("stock-low:" + e.productId() + ":" + java.time.LocalDate.now(clock)).feed()));
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.SupplyLow e) {
        safely("supply low", () -> toOwner(e.businessId(), n -> n.template("business_supply_low").param("supply", e.supplyName())
            .channels("push").ref("supply", e.supplyId()).dedupe("supply-low:" + e.supplyId() + ":" + java.time.LocalDate.now(clock)).feed()));
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.VerificationChanged e) {
        if (e.businessId() == null || "pending".equals(e.status()) || "phone".equals(e.type())) return;
        safely("verification", () -> toOwner(e.businessId(), n -> n.template("business_verification")
            .param("check", e.type().replace('_', ' ')).param("status", e.status())
            .param("note", "rejected".equals(e.status()) ? "Open Kerbstall to see what to fix." : null)
            .channels("push", "email").ref("business", e.businessId()).dedupe("verif:" + e.businessId() + ":" + e.type() + ":" + e.status()).feed()));
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.BusinessWentLive e) {
        safely("business live", () -> {
            var b = directory.get(e.businessId());
            toOwner(e.businessId(), n -> n.template("business_live").param("business", b.name()).param("link", web + "/" + b.slug())
                .channels("sms", "push", "email").ref("business", b.id()).dedupe("live:" + b.id()).feed());
        });
    }

    // ---- account ----

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.StaffInvited e) {
        safely("staff invite", () -> {
            Notifier.Notice n = Notifier.toContact(e.phone(), e.email()).template("staff_invite").business(e.businessId())
                .param("business", e.businessName()).param("link", e.link()).ref("staff", e.staffId());
            if (e.phone() != null) n.channels("sms");
            if (e.email() != null) n.channels("email");
            notifier.enqueue(n);
        });
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.EmailCodeRequested e) {
        safely("email code", () -> notifier.enqueue(Notifier.toContact(null, e.email()).template("email_code")
            .param("code", e.code()).param("business", e.businessName()).channels("email")));
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.PhoneCodeRequested e) {
        safely("phone code", () -> notifier.enqueue(Notifier.toContact(e.phone(), null).template("phone_code")
            .param("code", e.code()).param("business", e.businessName()).channels("sms")));
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.PasswordResetRequested e) {
        safely("password reset", () -> notifier.enqueue(Notifier.toContact(null, e.email()).template("password_reset")
            .param("name", e.firstName()).param("username", e.username() == null ? "" : e.username())
            .param("link", e.link()).param("minutes", e.validMinutes()).channels("email")));
    }
}
