package com.plug.booking.api;

import com.plug.booking.app.BookingQueries;
import com.plug.booking.app.BookingService;
import com.plug.booking.app.BookingViews;
import com.plug.business.app.BusinessAccess;
import com.plug.payments.app.PaymentService;
import com.plug.shared.security.CurrentUser;
import io.micrometer.core.instrument.MeterRegistry;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Booking", description = "Availability, bookings, calendar (C11–C15, B11–B14)")
public class BookingController {
    private final BookingService bookings;
    private final BookingQueries queries;
    private final BusinessAccess access;
    private final MeterRegistry metrics;

    public BookingController(BookingService bookings, BookingQueries queries, BusinessAccess access, MeterRegistry metrics) {
        this.bookings = bookings;
        this.queries = queries;
        this.access = access;
        this.metrics = metrics;
    }

    // ---- public ----

    @GetMapping("/v1/businesses/{businessId}/availability")
    @Operation(summary = "15-minute start times per staff member (C12)")
    public BookingViews.Availability availability(@PathVariable UUID businessId, @RequestParam UUID serviceId,
                                                  @RequestParam(required = false) List<UUID> addonIds,
                                                  @RequestParam(required = false) UUID staffId,
                                                  @RequestParam LocalDate from, @RequestParam(defaultValue = "7") int days) {
        return bookings.availability(businessId, serviceId, addonIds, staffId, from, days, null);
    }

    // ---- customer ----

    public record QuoteRequest(@NotNull UUID businessId, @NotNull UUID serviceId, List<UUID> addonIds,
                               @Size(max = 20) String discountCode, UUID packagePurchaseId, boolean payInPerson) {}

    @PostMapping("/v1/bookings/quote")
    @Operation(summary = "Price, discount, deposit and amount due now (C13)")
    public BookingService.Quote quote(@Valid @RequestBody QuoteRequest r) {
        return bookings.quote(CurrentUser.id(), r.businessId(), r.serviceId(), r.addonIds(), r.discountCode(), r.packagePurchaseId(), r.payInPerson());
    }

    public record BookRequest(@NotNull UUID businessId, @NotNull UUID serviceId, UUID staffId, @NotNull Instant start,
                              @Size(max = 10) List<UUID> addonIds, @Size(max = 500) String notes, @Size(max = 20) String discountCode,
                              UUID packagePurchaseId, boolean payInPerson,
                              @Pattern(regexp = "marketplace|booking_page|story_link") String source, UUID storyLinkId,
                              String returnUrl) {}

    @PostMapping("/v1/bookings")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Hold a slot and start payment. 409 slot-taken if it went. Send an Idempotency-Key.")
    public BookingViews.BookingResult book(@Valid @RequestBody BookRequest r) {
        var result = bookings.book(new BookingService.BookRequest(CurrentUser.id(), r.businessId(), r.serviceId(), r.staffId(),
            r.start(), r.addonIds(), r.notes(), r.discountCode(), r.packagePurchaseId(), r.payInPerson(), r.source(),
            r.storyLinkId(), r.returnUrl()));
        metrics.counter("plug.bookings.created", "source", r.source() == null ? "marketplace" : r.source()).increment();
        return result;
    }

    @GetMapping("/v1/bookings")
    @Operation(summary = "My bookings, upcoming or past (C14)")
    public List<BookingViews.BookingView> mine(@RequestParam(defaultValue = "upcoming") @Pattern(regexp = "upcoming|past") String when) {
        return queries.mine(CurrentUser.id(), "upcoming".equals(when));
    }

    @GetMapping("/v1/bookings/{id}")
    public BookingViews.BookingView one(@PathVariable UUID id) { return queries.forCustomer(id, CurrentUser.id()); }

    public record PayRequest(String returnUrl) {}

    @PostMapping("/v1/bookings/{id}/pay")
    @Operation(summary = "Try paying again while the hold is still valid")
    public PaymentService.PaymentView pay(@PathVariable UUID id, @RequestBody(required = false) PayRequest r) {
        return bookings.retryPayment(id, CurrentUser.id(), r == null ? null : r.returnUrl());
    }

    public record CancelRequest(@Size(max = 300) String reason) {}

    @PostMapping("/v1/bookings/{id}/cancel")
    @Operation(summary = "Cancel; refunds follow the business's cancellation policy (C15)")
    public BookingService.CancelOutcome cancel(@PathVariable UUID id, @RequestBody(required = false) CancelRequest r) {
        return bookings.cancelByCustomer(id, CurrentUser.id(), r == null ? null : r.reason());
    }

    public record RescheduleRequest(@NotNull Instant start, UUID staffId) {}

    @PostMapping("/v1/bookings/{id}/reschedule")
    public BookingViews.BookingView reschedule(@PathVariable UUID id, @Valid @RequestBody RescheduleRequest r) {
        return bookings.reschedule(id, r.start(), r.staffId(), CurrentUser.id(), null);
    }

    // ---- business ----

    @GetMapping("/v1/business/{businessId}/today")
    @PreAuthorize("@access.can(#businessId, 'own_calendar')")
    @Operation(summary = "Today: bookings, value, next up (B11)")
    public BookingQueries.DaySummary today(@PathVariable UUID businessId, @RequestParam(required = false) LocalDate date) {
        LocalDate d = date != null ? date : LocalDate.now(java.time.ZoneId.of("Europe/London"));
        return queries.day(businessId, d, ownOnly(businessId));
    }

    @GetMapping("/v1/business/{businessId}/calendar")
    @PreAuthorize("@access.can(#businessId, 'own_calendar')")
    @Operation(summary = "Bookings in a range, per staff member (B12)")
    public List<BookingViews.BookingView> calendar(@PathVariable UUID businessId, @RequestParam Instant from, @RequestParam Instant to,
                                                   @RequestParam(required = false) UUID staffId) {
        return queries.calendar(businessId, from, to, staffId, ownOnly(businessId));
    }

    @GetMapping("/v1/business/{businessId}/booking-requests")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    public List<BookingViews.BookingView> requests(@PathVariable UUID businessId) { return queries.requests(businessId); }

    @GetMapping("/v1/business/{businessId}/bookings/{id}")
    @PreAuthorize("@access.can(#businessId, 'own_calendar')")
    public BookingViews.BookingView businessOne(@PathVariable UUID businessId, @PathVariable UUID id) {
        return queries.forBusiness(businessId, id);
    }

    public record ManualRequest(@NotNull UUID serviceId, @NotNull UUID staffId, @NotNull Instant start, List<UUID> addonIds,
                                UUID customerId, @Size(max = 80) String guestName, @Size(max = 20) String guestPhone,
                                @Size(max = 500) String notes, @PositiveOrZero Long price) {}

    @PostMapping("/v1/business/{businessId}/bookings")
    @PreAuthorize("@access.can(#businessId, 'own_calendar')")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add a booking by hand (B14)")
    public BookingViews.BookingView addManual(@PathVariable UUID businessId, @Valid @RequestBody ManualRequest r) {
        return bookings.addManual(new BookingService.ManualBooking(businessId, r.serviceId(), r.staffId(), r.start(), r.addonIds(),
            r.customerId(), r.guestName(), r.guestPhone(), r.notes(), r.price()));
    }

    @PostMapping("/v1/business/{businessId}/bookings/{id}/cancel")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @Operation(summary = "Cancel as the business; the client gets a full refund")
    public BookingService.CancelOutcome businessCancel(@PathVariable UUID businessId, @PathVariable UUID id,
                                                       @RequestBody(required = false) CancelRequest r) {
        return bookings.cancelByBusiness(businessId, id, r == null ? null : r.reason(), CurrentUser.id());
    }

    @PostMapping("/v1/business/{businessId}/bookings/{id}/accept")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @Operation(summary = "Accept a new booking (B13)")
    public BookingViews.BookingView accept(@PathVariable UUID businessId, @PathVariable UUID id) {
        return bookings.accept(businessId, id);
    }

    @PostMapping("/v1/business/{businessId}/bookings/{id}/decline")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @Operation(summary = "Decline a new booking; the client is refunded in full (B13)")
    public BookingService.CancelOutcome decline(@PathVariable UUID businessId, @PathVariable UUID id, @RequestBody(required = false) CancelRequest r) {
        return bookings.decline(businessId, id, r == null ? null : r.reason(), CurrentUser.id());
    }

    @PostMapping("/v1/business/{businessId}/bookings/{id}/complete")
    @PreAuthorize("@access.can(#businessId, 'own_calendar')")
    public BookingViews.BookingView complete(@PathVariable UUID businessId, @PathVariable UUID id) {
        return bookings.complete(businessId, id);
    }

    @PostMapping("/v1/business/{businessId}/bookings/{id}/no-show")
    @PreAuthorize("@access.can(#businessId, 'own_calendar')")
    public BookingViews.BookingView noShow(@PathVariable UUID businessId, @PathVariable UUID id) {
        return bookings.markNoShow(businessId, id, CurrentUser.id());
    }

    public record CashRequest(@PositiveOrZero Long amount) {}

    @PostMapping("/v1/business/{businessId}/bookings/{id}/cash")
    @PreAuthorize("@access.can(#businessId, 'own_calendar')")
    @Operation(summary = "Record the balance paid in cash")
    public BookingViews.BookingView cash(@PathVariable UUID businessId, @PathVariable UUID id, @RequestBody(required = false) CashRequest r) {
        return bookings.takeCash(businessId, id, r == null ? null : r.amount());
    }

    @PostMapping("/v1/business/{businessId}/bookings/{id}/reschedule")
    @PreAuthorize("@access.can(#businessId, 'own_calendar')")
    public BookingViews.BookingView businessReschedule(@PathVariable UUID businessId, @PathVariable UUID id, @Valid @RequestBody RescheduleRequest r) {
        return bookings.reschedule(id, r.start(), r.staffId(), null, businessId);
    }

    /** Staff with only "own_calendar" see just their own bookings. */
    private Optional<UUID> ownOnly(UUID businessId) {
        return access.seesAllBookings(businessId) ? Optional.empty() : access.staffId(businessId);
    }
}
