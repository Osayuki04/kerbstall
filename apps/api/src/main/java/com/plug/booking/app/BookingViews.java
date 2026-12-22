package com.plug.booking.app;

import com.plug.booking.domain.Appointment;
import com.plug.business.app.BusinessDirectory;
import com.plug.catalog.app.CatalogService;
import com.plug.identity.app.UserService;
import com.plug.payments.app.PaymentService;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/** Builds the records booking returns to clients. */
@Component
public class BookingViews {

    public record BusinessRef(UUID id, String name, String slug, String coverUrl, String phone, String timezone) {}
    public record ServiceRef(UUID id, String name, int durationMin) {}
    public record StaffRef(UUID id, String name) {}
    public record LocationRef(UUID id, String name, String areaLabel, String address, String postcode, double lat, double lng, boolean mobile) {}
    public record PersonRef(UUID id, String name, String phone, String initials, boolean guest) {}

    public record BookingView(UUID id, String status, BusinessRef business, ServiceRef service, StaffRef staff,
                              LocationRef location, PersonRef customer, Instant start, Instant end, List<Map<String, Object>> addons,
                              long price, long discount, long total, long deposit, long amountPaid, long balanceDue,
                              String currency, boolean payInPerson, String notes, String source, Instant freeCancelUntil,
                              boolean canCancel, boolean canReschedule, boolean canReview, String cancelledBy,
                              Instant holdExpiresAt, PaymentService.PaymentView openPayment, Instant createdAt, Instant acceptedAt) {
        /** Paid and holding the slot, but the business has not accepted it yet. */
        public boolean awaitingAcceptance() { return "confirmed".equals(status) && acceptedAt == null; }
    }

    public record Slot(Instant start, List<UUID> staffIds) {}
    public record SlotDay(LocalDate date, List<Slot> slots) {}
    public record Availability(UUID serviceId, int durationMin, long price, String currency, String timezone,
                               List<StaffRef> staff, List<SlotDay> days) {}

    public record BookingResult(BookingView booking, PaymentService.PaymentView payment) {}

    private final BusinessDirectory directory;
    private final CatalogService catalog;
    private final UserService users;
    private final PaymentService payments;

    public BookingViews(BusinessDirectory directory, CatalogService catalog, UserService users, PaymentService payments) {
        this.directory = directory;
        this.catalog = catalog;
        this.users = users;
        this.payments = payments;
    }

    public BookingView one(Appointment a, boolean forBusiness) { return many(List.of(a), forBusiness).get(0); }

    public List<BookingView> many(Collection<Appointment> list, boolean forBusiness) {
        if (list.isEmpty()) return List.of();
        Set<UUID> businessIds = list.stream().map(a -> a.businessId).collect(Collectors.toSet());
        Map<UUID, BusinessDirectory.BusinessInfo> businesses = directory.all(businessIds).stream()
            .collect(Collectors.toMap(BusinessDirectory.BusinessInfo::id, b -> b));
        Map<UUID, CatalogService.ServiceView> services = catalog.servicesById(list.stream().map(a -> a.serviceId).collect(Collectors.toSet()));
        Set<UUID> people = new HashSet<>();
        list.forEach(a -> { if (a.customerId != null) people.add(a.customerId); });
        Map<UUID, UserService.UserContact> contacts = users.contacts(people);
        Instant now = Instant.now();
        return list.stream().map(a -> {
            var b = businesses.get(a.businessId);
            var s = services.get(a.serviceId);
            var staff = directory.staffMember(a.staffId).orElse(null);
            var loc = directory.location(a.locationId).orElse(null);
            int duration = (int) Duration.between(a.startAt, a.endAt).toMinutes() - (s == null ? 0 : s.bufferMin());
            Instant freeUntil = a.startAt.minus(Duration.ofHours(b.freeCancelHours()));
            boolean active = a.status == Appointment.Status.confirmed || a.status == Appointment.Status.pending_payment || a.status == Appointment.Status.held;
            boolean revealAddress = forBusiness || a.status == Appointment.Status.confirmed || a.status == Appointment.Status.completed;
            LocationRef locRef = loc == null ? null : new LocationRef(loc.id(), loc.name(), loc.areaLabel(),
                revealAddress ? join(loc.addressLine1(), loc.addressLine2(), loc.city()) : null,
                revealAddress ? loc.postcode() : null, loc.lat(), loc.lng(), loc.mobile());
            PersonRef person = null;
            if (forBusiness) {
                var c = a.customerId == null ? null : contacts.get(a.customerId);
                String name = c != null ? c.name() : a.guestName;
                person = new PersonRef(a.customerId, name, c != null ? c.phone() : a.guestPhone, initials(name), a.customerId == null);
            }
            PaymentService.PaymentView open = a.status == Appointment.Status.pending_payment
                ? payments.forPayable("appointment", a.id).stream().filter(p -> p.status().equals("requires_action")).reduce((x, y) -> y).orElse(null)
                : null;
            return new BookingView(a.id, a.status.name(),
                new BusinessRef(b.id(), b.name(), b.slug(), b.coverUrl(), b.phone(), b.timezone()),
                s == null ? null : new ServiceRef(s.id(), s.name(), duration),
                staff == null ? null : new StaffRef(staff.id(), staff.displayName()),
                locRef, person, a.startAt, a.startAt.plus(Duration.ofMinutes(duration)), a.addons, a.price, a.discount, a.total(),
                a.deposit, a.amountPaid, a.balanceDue(), a.currency, a.payInPerson, a.notes, a.source.name(), freeUntil,
                active && a.startAt.isAfter(now), active && a.status == Appointment.Status.confirmed && now.isBefore(freeUntil),
                a.status == Appointment.Status.completed && !forBusiness, a.cancelledBy, a.holdExpiresAt, open, a.createdAt, a.acceptedAt);
        }).toList();
    }

    static String initials(String name) { return com.plug.shared.text.Names.initials(name); }

    private static String join(String... parts) {
        return java.util.Arrays.stream(parts).filter(p -> p != null && !p.isBlank()).collect(Collectors.joining(", "));
    }
}
