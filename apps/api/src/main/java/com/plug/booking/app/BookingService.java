package com.plug.booking.app;

import com.plug.booking.domain.Appointment;
import com.plug.booking.domain.AppointmentRepository;
import com.plug.booking.domain.AvailabilityEngine;
import com.plug.business.app.BusinessDirectory;
import com.plug.catalog.app.CatalogService;
import com.plug.payments.app.PaymentService;
import com.plug.promotions.app.PromotionService;
import com.plug.shared.error.ApiException;
import com.plug.shared.events.Events;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Availability and the booking flow: pick a slot, hold it (Redis + a held row under the exclusion constraint),
 * take the deposit or full price, confirm on the payment webhook. Unpaid holds expire after 10 minutes.
 */
@Service
public class BookingService {
    private static final Logger log = LoggerFactory.getLogger(BookingService.class);

    public record BookRequest(UUID customerId, UUID businessId, UUID serviceId, UUID staffId, Instant start,
                              List<UUID> addonIds, String notes, String discountCode, UUID packagePurchaseId,
                              boolean payInPerson, String source, UUID storyLinkId, String returnUrl) {}

    public record ManualBooking(UUID businessId, UUID serviceId, UUID staffId, Instant start, List<UUID> addonIds,
                                UUID customerId, String guestName, String guestPhone, String notes, Long priceOverride) {}

    /** Price breakdown for a booking before it is made (C13). */
    public record Quote(long price, long discount, long total, long deposit, long dueNow, String currency,
                        String discountLabel, int durationMin) {}

    private final AppointmentRepository appointments;
    private final BusinessDirectory directory;
    private final CatalogService catalog;
    private final PaymentService payments;
    private final PromotionService promotions;
    private final SlotHolds holds;
    private final BookingViews views;
    private final ApplicationEventPublisher events;
    private final JdbcClient jdbc;
    private final TransactionTemplate tx;
    private final Duration holdTtl;

    public BookingService(AppointmentRepository appointments, BusinessDirectory directory, CatalogService catalog,
                          PaymentService payments, PromotionService promotions, SlotHolds holds, BookingViews views,
                          ApplicationEventPublisher events, JdbcClient jdbc, PlatformTransactionManager txm,
                          @Value("${plug.booking.hold-minutes}") int holdMinutes) {
        this.appointments = appointments;
        this.directory = directory;
        this.catalog = catalog;
        this.payments = payments;
        this.promotions = promotions;
        this.holds = holds;
        this.views = views;
        this.events = events;
        this.jdbc = jdbc;
        this.tx = new TransactionTemplate(txm);
        this.holdTtl = Duration.ofMinutes(holdMinutes);
    }

    // ---------------------------------------------------------------- availability

    public BookingViews.Availability availability(UUID businessId, UUID serviceId, List<UUID> addonIds, UUID staffId,
                                                  LocalDate from, int days, UUID excludeAppointment) {
        var b = directory.get(businessId);
        var s = catalog.service(serviceId);
        if (!s.businessId().equals(businessId) || !s.active()) throw ApiException.notFound("Service");
        var addons = catalog.resolveAddons(businessId, addonIds, serviceId, null);
        int duration = s.durationMin() + addons.stream().mapToInt(CatalogService.AddonView::durationMin).sum();
        long price = s.price() + addons.stream().mapToLong(CatalogService.AddonView::price).sum();
        days = Math.max(1, Math.min(days, 31));
        LocalDate to = from.plusDays(days - 1);
        Instant windowStart = from.minusDays(1).atStartOfDay(b.zone()).toInstant();
        Instant windowEnd = to.plusDays(2).atStartOfDay(b.zone()).toInstant();

        List<BusinessDirectory.StaffInfo> staff = candidates(businessId, serviceId, staffId);
        Map<UUID, List<AvailabilityEngine.Busy>> busy = new HashMap<>();
        if (!staff.isEmpty()) {
            for (Appointment a : appointments.busy(staff.stream().map(BusinessDirectory.StaffInfo::id).toList(),
                    Appointment.HOLDING, windowStart, windowEnd)) {
                if (a.id.equals(excludeAppointment)) continue;
                busy.computeIfAbsent(a.staffId, k -> new ArrayList<>()).add(new AvailabilityEngine.Busy(a.startAt, a.endAt));
            }
        }
        TreeMap<LocalDate, TreeMap<Instant, List<UUID>>> grid = new TreeMap<>();
        Instant now = Instant.now();
        for (BusinessDirectory.StaffInfo st : staff) {
            var sched = directory.schedule(st.id(), windowStart, windowEnd);
            List<AvailabilityEngine.Busy> staffBusy = new ArrayList<>(busy.getOrDefault(st.id(), List.of()));
            sched.timeOff().forEach(t -> staffBusy.add(new AvailabilityEngine.Busy(t.start(), t.end())));
            var req = new AvailabilityEngine.Request(sched.location().zone(),
                sched.shifts().stream().map(x -> new AvailabilityEngine.Shift(x.weekday(), x.start(), x.end())).toList(),
                staffBusy, Duration.ofMinutes(duration), Duration.ofMinutes(s.bufferMin()), from, to, now,
                Duration.ofMinutes(b.minNoticeMinutes()), now.plus(Duration.ofDays(b.maxAdvanceDays())));
            for (Instant t : AvailabilityEngine.slots(req)) {
                LocalDate d = t.atZone(sched.location().zone()).toLocalDate();
                grid.computeIfAbsent(d, k -> new TreeMap<>()).computeIfAbsent(t, k -> new ArrayList<>()).add(st.id());
            }
        }
        List<BookingViews.SlotDay> out = new ArrayList<>();
        for (LocalDate d = from; !d.isAfter(to); d = d.plusDays(1)) {
            var slots = grid.getOrDefault(d, new TreeMap<>()).entrySet().stream()
                .map(e -> new BookingViews.Slot(e.getKey(), e.getValue())).toList();
            out.add(new BookingViews.SlotDay(d, slots));
        }
        return new BookingViews.Availability(serviceId, duration, price, s.currency(), b.timezone(),
            staff.stream().map(x -> new BookingViews.StaffRef(x.id(), x.displayName())).toList(), out);
    }

    private final com.github.benmanes.caffeine.cache.Cache<UUID, java.util.Optional<Instant>> nextFree =
        com.github.benmanes.caffeine.cache.Caffeine.newBuilder().expireAfterWrite(Duration.ofMinutes(2)).maximumSize(20_000).build();

    /**
     * The earliest bookable start for the business's quickest service within a week ("Available today",
     * "Tomorrow, 10am" on search cards). Cached for two minutes per business.
     */
    public java.util.Optional<Instant> nextAvailable(UUID businessId) {
        return nextFree.get(businessId, id -> {
            var b = directory.get(id);
            if (!b.isLive()) return java.util.Optional.empty();
            var quickest = catalog.services(id, true).stream().min(java.util.Comparator.comparingInt(CatalogService.ServiceView::durationMin));
            if (quickest.isEmpty()) return java.util.Optional.empty();
            try {
                var a = availability(id, quickest.get().id(), List.of(), null, LocalDate.now(b.zone()), 7, null);
                return a.days().stream().flatMap(d -> d.slots().stream()).map(BookingViews.Slot::start).findFirst();
            } catch (RuntimeException e) {
                return java.util.Optional.empty();
            }
        });
    }

    private List<BusinessDirectory.StaffInfo> candidates(UUID businessId, UUID serviceId, UUID staffId) {
        return directory.staff(businessId).stream()
            .filter(x -> x.services().isEmpty() || x.services().contains(serviceId))
            .filter(x -> staffId == null || x.id().equals(staffId))
            .toList();
    }

    private boolean slotOpen(UUID businessId, UUID serviceId, List<UUID> addonIds, UUID staffId, Instant start, UUID exclude) {
        var b = directory.get(businessId);
        LocalDate day = start.atZone(b.zone()).toLocalDate();
        // Look a day either side so cross-midnight shifts and staff in other time zones are covered.
        var avail = availability(businessId, serviceId, addonIds, staffId, day.minusDays(1), 3, exclude);
        return avail.days().stream().flatMap(d -> d.slots().stream())
            .anyMatch(s -> s.start().equals(start) && s.staffIds().contains(staffId));
    }

    // ---------------------------------------------------------------- quote and book

    public Quote quote(UUID customerId, UUID businessId, UUID serviceId, List<UUID> addonIds, String code,
                       UUID packagePurchaseId, boolean payInPerson) {
        Pricing p = price(customerId, businessId, serviceId, addonIds, code, packagePurchaseId, payInPerson);
        return new Quote(p.price, p.discount, p.price - p.discount, p.deposit, p.dueNow, p.currency, p.discountLabel, p.durationMin);
    }

    private record Pricing(long price, long discount, long deposit, long dueNow, String currency, String discountLabel,
                           int durationMin, int bufferMin, List<Map<String, Object>> addons, UUID discountCodeId,
                           UUID membershipId, boolean membershipSession) {}

    private Pricing price(UUID customerId, UUID businessId, UUID serviceId, List<UUID> addonIds, String code,
                          UUID packagePurchaseId, boolean payInPerson) {
        var b = directory.get(businessId);
        var s = catalog.service(serviceId);
        if (!s.businessId().equals(businessId) || !s.active()) throw ApiException.notFound("Service");
        var addons = catalog.resolveAddons(businessId, addonIds, serviceId, null);
        long price = s.price() + addons.stream().mapToLong(CatalogService.AddonView::price).sum();
        int duration = s.durationMin() + addons.stream().mapToInt(CatalogService.AddonView::durationMin).sum();
        List<Map<String, Object>> addonRows = addons.stream()
            .<Map<String, Object>>map(a -> Map.of("id", a.id().toString(), "name", a.name(), "price", a.price(), "durationMin", a.durationMin()))
            .toList();

        long discount = 0;
        String label = null;
        UUID codeId = null;
        UUID membershipId = null;
        boolean membershipSession = false;
        if (packagePurchaseId != null) {
            discount = price;
            label = "Package session";
        } else {
            var benefit = promotions.benefit(businessId, customerId, serviceId);
            if (benefit.isPresent() && benefit.get().coversFully()) {
                discount = price;
                label = "Membership session";
                membershipId = benefit.get().membershipId();
                membershipSession = true;
            } else {
                if (benefit.isPresent()) {
                    discount = Math.floorDiv(price * benefit.get().discountPercent() + 50, 100);
                    label = "Member price";
                    membershipId = benefit.get().membershipId();
                }
                if (code != null && !code.isBlank()) {
                    var q = promotions.quote(businessId, customerId, code, price, "services");
                    if (q.discount() > discount) {
                        discount = q.discount();
                        label = q.label();
                        codeId = q.discountCodeId();
                        membershipId = null;
                    }
                }
            }
        }
        long total = price - discount;
        long deposit = catalog.depositFor(serviceId, total);
        if (payInPerson && !b.cashEnabled()) throw ApiException.unprocessable("cash-disabled", "This business only takes payment online");
        long due = total == 0 ? 0 : payInPerson ? deposit : (deposit > 0 ? deposit : total);
        return new Pricing(price, discount, deposit, due, s.currency(), label, duration, s.bufferMin(), addonRows, codeId,
            membershipId, membershipSession);
    }

    /**
     * Books a slot. Fails with 409 slot-taken if someone else holds it; exactly one of many parallel requests for the
     * same slot succeeds (Redis SET NX first, then the database exclusion constraint).
     */
    public BookingViews.BookingResult book(BookRequest r) {
        var b = directory.get(r.businessId());
        if (!b.isLive()) throw ApiException.unprocessable("not-live", "This business is not taking bookings yet");
        Pricing pricing = price(r.customerId(), r.businessId(), r.serviceId(), r.addonIds(), r.discountCode(), r.packagePurchaseId(), r.payInPerson());
        if (pricing.dueNow > 0 && !payments.canTakePayments(r.businessId())) {
            throw ApiException.unprocessable("payments-not-set-up", "This business cannot take payments yet");
        }
        List<BusinessDirectory.StaffInfo> staff = candidates(r.businessId(), r.serviceId(), r.staffId());
        if (staff.isEmpty()) throw ApiException.notFound("Staff member");

        Appointment held = null;
        for (BusinessDirectory.StaffInfo st : staff) {
            if (!slotOpen(r.businessId(), r.serviceId(), r.addonIds(), st.id(), r.start(), null)) continue;
            if (!holds.tryHold(st.id(), r.start(), String.valueOf(r.customerId()), holdTtl)) continue;
            try {
                held = tx.execute(s -> insertHeld(r, st, pricing));
                break;
            } catch (DataIntegrityViolationException e) {
                holds.release(st.id(), r.start());
            } catch (RuntimeException e) {
                holds.release(st.id(), r.start());
                throw e;
            }
        }
        if (held == null) throw ApiException.conflict("slot-taken", "That time has just been taken. Pick another time.");

        final Appointment a = held;
        if (pricing.dueNow == 0) {
            tx.executeWithoutResult(s -> confirm(appointments.lock(a.id).orElseThrow(), 0));
            return new BookingViews.BookingResult(views.one(appointments.findById(a.id).orElseThrow(), false), null);
        }
        try {
            var payment = payments.createPayment(new PaymentService.CreatePayment(r.businessId(), r.customerId(), "appointment",
                a.id, pricing.dueNow < pricing.price - pricing.discount ? "deposit" : "full", pricing.dueNow, pricing.currency,
                b.name(), r.returnUrl(), Map.of("kind", "booking")));
            tx.executeWithoutResult(s -> appointments.findById(a.id).ifPresent(x -> x.status = Appointment.Status.pending_payment));
            return new BookingViews.BookingResult(views.one(appointments.findById(a.id).orElseThrow(), false), payment);
        } catch (RuntimeException e) {
            tx.executeWithoutResult(s -> appointments.lock(a.id).ifPresent(x -> cancelInternal(x, "system", "payment_start_failed")));
            throw e;
        }
    }

    private Appointment insertHeld(BookRequest r, BusinessDirectory.StaffInfo st, Pricing p) {
        var loc = st.locationId() != null ? directory.location(st.locationId()).orElseThrow() : directory.mainLocation(r.businessId());
        Appointment a = new Appointment();
        a.businessId = r.businessId();
        a.locationId = loc.id();
        a.staffId = st.id();
        a.customerId = r.customerId();
        a.serviceId = r.serviceId();
        a.addons = new ArrayList<>(p.addons);
        a.startAt = r.start();
        a.endAt = r.start().plus(Duration.ofMinutes(p.durationMin + p.bufferMin));
        a.status = Appointment.Status.held;
        a.price = p.price;
        a.discount = p.discount;
        a.deposit = p.deposit;
        a.currency = p.currency;
        a.discountCodeId = p.discountCodeId;
        a.packagePurchaseId = r.packagePurchaseId();
        a.payInPerson = r.payInPerson();
        a.notes = r.notes();
        a.source = Appointment.Source.valueOf(r.source() == null ? "marketplace" : r.source());
        a.storyLinkId = r.storyLinkId();
        a.holdExpiresAt = Instant.now().plus(holdTtl);
        appointments.saveAndFlush(a);
        if (p.discountCodeId != null) promotions.redeem(p.discountCodeId, r.customerId(), "appointment", a.id, p.discount);
        if (r.packagePurchaseId() != null) promotions.consumeSession(r.packagePurchaseId(), r.customerId(), r.serviceId());
        if (p.membershipSession) promotions.useMembershipSession(p.membershipId);
        return a;
    }

    /** Starts a new payment attempt while the hold is still valid (the first card was declined). */
    public com.plug.payments.app.PaymentService.PaymentView retryPayment(UUID appointmentId, UUID customerId, String returnUrl) {
        Appointment a = appointments.findById(appointmentId).filter(x -> customerId.equals(x.customerId))
            .orElseThrow(() -> ApiException.notFound("Booking"));
        if (a.status != Appointment.Status.pending_payment || a.holdExpiresAt.isBefore(Instant.now())) {
            throw ApiException.conflict("hold-expired", "This booking was not paid in time. Pick the time again.");
        }
        payments.abandonPending("appointment", a.id);
        long due = a.deposit > 0 ? a.deposit : a.total();
        return payments.createPayment(new PaymentService.CreatePayment(a.businessId, customerId, "appointment", a.id,
            due < a.total() ? "deposit" : "full", due, a.currency, directory.get(a.businessId).name(), returnUrl, Map.of("kind", "booking")));
    }

    /** B14: the business adds a booking itself (walk-in, phone or DM). Pay in person. */
    @Transactional
    public BookingViews.BookingView addManual(ManualBooking m) {
        var s = catalog.service(m.serviceId());
        if (!s.businessId().equals(m.businessId())) throw ApiException.notFound("Service");
        if (m.customerId() == null && (m.guestName() == null || m.guestName().isBlank())) {
            throw ApiException.badRequest("client-required", "Add the client's name");
        }
        var staff = directory.staffMember(m.staffId()).filter(x -> x.businessId().equals(m.businessId()))
            .orElseThrow(() -> ApiException.notFound("Staff member"));
        var addons = catalog.resolveAddons(m.businessId(), m.addonIds(), m.serviceId(), null);
        int duration = s.durationMin() + addons.stream().mapToInt(CatalogService.AddonView::durationMin).sum();
        var loc = staff.locationId() != null ? directory.location(staff.locationId()).orElseThrow() : directory.mainLocation(m.businessId());
        Appointment a = new Appointment();
        a.businessId = m.businessId();
        a.locationId = loc.id();
        a.staffId = staff.id();
        a.customerId = m.customerId();
        a.guestName = m.guestName();
        if (m.customerId() == null && m.guestPhone() != null && !m.guestPhone().isBlank()) {
            a.guestPhone = com.plug.shared.text.Phones.normalise(m.guestPhone(), directory.get(m.businessId()).country());
            if (a.guestPhone == null) throw ApiException.badRequest("bad-phone", "Check the phone number");
        }
        a.serviceId = m.serviceId();
        a.addons = addons.stream().<Map<String, Object>>map(x -> Map.of("id", x.id().toString(), "name", x.name(), "price", x.price(), "durationMin", x.durationMin())).toList();
        a.startAt = m.start();
        a.endAt = m.start().plus(Duration.ofMinutes(duration + s.bufferMin()));
        a.status = Appointment.Status.confirmed;
        a.confirmedAt = Instant.now();
        a.acceptedAt = a.confirmedAt;
        a.price = m.priceOverride() != null ? m.priceOverride() : s.price() + addons.stream().mapToLong(CatalogService.AddonView::price).sum();
        a.currency = s.currency();
        a.payInPerson = true;
        a.notes = m.notes();
        a.source = Appointment.Source.manual;
        appointments.saveAndFlush(a);
        events.publishEvent(new Events.AppointmentConfirmed(a.id, a.businessId, a.customerId, a.startAt));
        return views.one(a, true);
    }

    // ---------------------------------------------------------------- confirm / cancel

    private void confirm(Appointment a, long paid) {
        a.amountPaid += paid;
        if (a.status == Appointment.Status.held || a.status == Appointment.Status.pending_payment) {
            a.status = Appointment.Status.confirmed;
            a.confirmedAt = Instant.now();
            if (directory.get(a.businessId).autoAccept()) a.acceptedAt = a.confirmedAt;
            a.holdExpiresAt = null;
            holds.release(a.staffId, a.startAt);
            events.publishEvent(new Events.AppointmentConfirmed(a.id, a.businessId, a.customerId, a.startAt));
        }
    }

    /** Payment state changes only from webhooks; this is where a paid booking becomes confirmed. */
    @EventListener
    @Transactional
    public void on(Events.PaymentSucceeded e) {
        if (!"appointment".equals(e.payableType())) return;
        Appointment a = appointments.lock(e.payableId()).orElse(null);
        if (a == null) return;
        if (a.status == Appointment.Status.cancelled && "system".equals(a.cancelledBy)) {
            // Paid after the hold expired: keep the booking if the time is still free, otherwise refund.
            if (!appointments.overlapping(a.staffId, a.id, Appointment.HOLDING, a.startAt, a.endAt)) {
                a.status = Appointment.Status.pending_payment;
                a.cancelledBy = null;
                a.cancelReason = null;
                confirm(a, e.amount());
            } else {
                a.amountPaid += e.amount();
                payments.refundPayable("appointment", a.id, e.amount(), "Time no longer available", null);
                log.info("Late payment for expired hold refunded");
            }
            return;
        }
        if (a.status == Appointment.Status.cancelled) {
            a.amountPaid += e.amount();
            payments.refundPayable("appointment", a.id, e.amount(), "Booking was cancelled", null);
            return;
        }
        confirm(a, e.amount());
    }

    @EventListener
    @Transactional
    public void on(Events.PaymentRefunded e) {
        if (!"appointment".equals(e.payableType())) return;
        appointments.findById(e.payableId()).ifPresent(a -> a.amountPaid = Math.max(0, a.amountPaid - e.amount()));
    }

    public record CancelOutcome(BookingViews.BookingView booking, long refunded, boolean depositKept) {}

    @Transactional
    public CancelOutcome cancelByCustomer(UUID appointmentId, UUID customerId, String reason) {
        Appointment a = appointments.lock(appointmentId).filter(x -> customerId.equals(x.customerId))
            .orElseThrow(() -> ApiException.notFound("Booking"));
        if (!Appointment.HOLDING.contains(a.status)) throw ApiException.conflict("not-cancellable", "This booking cannot be cancelled");
        var b = directory.get(a.businessId);
        long paid = payments.paidFor("appointment", a.id);
        boolean free = !Instant.now().isAfter(a.startAt.minus(Duration.ofHours(b.freeCancelHours())));
        long refund = free || !b.keepDepositInside() ? paid : Math.max(0, paid - a.deposit);
        cancelInternal(a, "customer", reason);
        // A late cancellation uses up the package session, the same way a deposit is kept.
        if (free && a.packagePurchaseId != null) promotions.restoreSession(a.packagePurchaseId);
        long sent = payments.refundPayable("appointment", a.id, refund, "Cancelled by customer", customerId);
        return new CancelOutcome(views.one(a, false), sent, refund < paid);
    }

    /** B13 Accept: the client gets a text that the business has accepted. */
    @Transactional
    public BookingViews.BookingView accept(UUID businessId, UUID appointmentId) {
        Appointment a = appointments.lock(appointmentId).filter(x -> x.businessId.equals(businessId))
            .orElseThrow(() -> ApiException.notFound("Booking"));
        if (a.status != Appointment.Status.confirmed) throw ApiException.conflict("not-acceptable", "Only paid, upcoming bookings can be accepted");
        if (a.acceptedAt == null) {
            a.acceptedAt = Instant.now();
            events.publishEvent(new Events.AppointmentAccepted(a.id, a.businessId, a.customerId));
        }
        return views.one(a, true);
    }

    /** B13 Decline: cancels it as the business, so whatever was paid goes back in full. */
    @Transactional
    public CancelOutcome decline(UUID businessId, UUID appointmentId, String reason, UUID by) {
        return cancelByBusiness(businessId, appointmentId, reason == null || reason.isBlank() ? "Declined" : reason, by);
    }

    @Transactional
    public CancelOutcome cancelByBusiness(UUID businessId, UUID appointmentId, String reason, UUID by) {
        Appointment a = appointments.lock(appointmentId).filter(x -> x.businessId.equals(businessId))
            .orElseThrow(() -> ApiException.notFound("Booking"));
        if (!Appointment.HOLDING.contains(a.status)) throw ApiException.conflict("not-cancellable", "This booking cannot be cancelled");
        long paid = payments.paidFor("appointment", a.id);
        cancelInternal(a, "business", reason);
        if (a.packagePurchaseId != null) promotions.restoreSession(a.packagePurchaseId);
        long sent = payments.refundPayable("appointment", a.id, paid, "Cancelled by business", by);
        return new CancelOutcome(views.one(a, true), sent, false);
    }

    private void cancelInternal(Appointment a, String by, String reason) {
        boolean wasConfirmed = a.status == Appointment.Status.confirmed;
        a.status = Appointment.Status.cancelled;
        a.cancelledBy = by;
        a.cancelReason = reason;
        holds.release(a.staffId, a.startAt);
        if (!wasConfirmed) {
            payments.abandonPending("appointment", a.id);
            if (a.discountCodeId != null) promotions.release("appointment", a.id);
            if ("system".equals(by) && a.packagePurchaseId != null) promotions.restoreSession(a.packagePurchaseId);
        }
        events.publishEvent(new Events.AppointmentCancelled(a.id, a.businessId, a.customerId, by));
    }

    @Transactional
    public BookingViews.BookingView markNoShow(UUID businessId, UUID appointmentId, UUID by) {
        Appointment a = appointments.lock(appointmentId).filter(x -> x.businessId.equals(businessId))
            .orElseThrow(() -> ApiException.notFound("Booking"));
        if (a.status != Appointment.Status.confirmed && a.status != Appointment.Status.completed) {
            throw ApiException.conflict("bad-status", "Only a confirmed booking can be a no-show");
        }
        if (a.startAt.isAfter(Instant.now())) throw ApiException.conflict("not-started", "The appointment has not started yet");
        a.status = Appointment.Status.no_show;
        if (!directory.get(businessId).noShowKeepsDeposit()) {
            payments.refundPayable("appointment", a.id, payments.paidFor("appointment", a.id), "No-show refund", by);
        }
        return views.one(a, true);
    }

    @Transactional
    public BookingViews.BookingView complete(UUID businessId, UUID appointmentId) {
        Appointment a = appointments.lock(appointmentId).filter(x -> x.businessId.equals(businessId))
            .orElseThrow(() -> ApiException.notFound("Booking"));
        if (a.status != Appointment.Status.confirmed) throw ApiException.conflict("bad-status", "Only a confirmed booking can be completed");
        a.status = Appointment.Status.completed;
        events.publishEvent(new Events.AppointmentCompleted(a.id, a.businessId, a.customerId, a.endAt));
        return views.one(a, true);
    }

    /** Takes the balance in cash at the appointment. */
    public BookingViews.BookingView takeCash(UUID businessId, UUID appointmentId, Long amount) {
        Appointment a = appointments.findById(appointmentId).filter(x -> x.businessId.equals(businessId))
            .orElseThrow(() -> ApiException.notFound("Booking"));
        long due = amount != null ? amount : a.balanceDue();
        payments.recordCash(businessId, a.customerId, "appointment", a.id, due, a.currency);
        return views.one(appointments.findById(a.id).orElseThrow(), true);
    }

    @Transactional
    public BookingViews.BookingView reschedule(UUID appointmentId, Instant newStart, UUID newStaffId, UUID customerId, UUID businessId) {
        Appointment a = appointments.lock(appointmentId).orElseThrow(() -> ApiException.notFound("Booking"));
        if (customerId != null && !customerId.equals(a.customerId)) throw ApiException.notFound("Booking");
        if (businessId != null && !businessId.equals(a.businessId)) throw ApiException.notFound("Booking");
        if (a.status != Appointment.Status.confirmed) throw ApiException.conflict("bad-status", "Only confirmed bookings can be moved");
        var b = directory.get(a.businessId);
        if (customerId != null && Instant.now().isAfter(a.startAt.minus(Duration.ofHours(b.freeCancelHours())))) {
            throw ApiException.unprocessable("too-late", "It is too late to move this booking. Message the business.");
        }
        UUID staff = newStaffId != null ? newStaffId : a.staffId;
        List<UUID> addonIds = a.addons.stream().map(x -> UUID.fromString(String.valueOf(x.get("id")))).toList();
        if (customerId != null && !slotOpen(a.businessId, a.serviceId, addonIds, staff, newStart, a.id)) {
            throw ApiException.conflict("slot-taken", "That time is not free. Pick another time.");
        }
        Duration length = Duration.between(a.startAt, a.endAt);
        a.startAt = newStart;
        a.endAt = newStart.plus(length);
        a.staffId = staff;
        appointments.saveAndFlush(a);
        events.publishEvent(new Events.AppointmentRescheduled(a.id, a.businessId, a.customerId, newStart));
        return views.one(a, businessId != null);
    }

    // ---------------------------------------------------------------- jobs

    /** Cancels held / pending appointments whose 10-minute hold ran out, and fires the abandoned-booking automation. */
    @Transactional
    public int expireHolds() {
        List<UUID> ids = jdbc.sql("""
            SELECT id FROM appointment WHERE status IN ('held','pending_payment') AND hold_expires_at < now()
            ORDER BY hold_expires_at LIMIT 200 FOR UPDATE SKIP LOCKED""").query(UUID.class).list();
        for (UUID id : ids) {
            Appointment a = appointments.findById(id).orElseThrow();
            cancelInternal(a, "system", "payment_not_completed");
            events.publishEvent(new Events.HoldExpired(a.id, a.businessId, a.customerId, a.serviceId));
        }
        return ids.size();
    }

    /** Confirmed appointments that ended over 30 minutes ago become completed (the review request follows). */
    @Transactional
    public int autoComplete() {
        int n = 0;
        for (Appointment a : appointments.confirmedEndedBefore(Instant.now().minus(Duration.ofMinutes(30)))) {
            a.status = Appointment.Status.completed;
            events.publishEvent(new Events.AppointmentCompleted(a.id, a.businessId, a.customerId, a.endAt));
            n++;
        }
        return n;
    }
}
