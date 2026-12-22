package com.plug.ordering.api;

import com.plug.ordering.app.DropService;
import com.plug.ordering.app.OrderQueries;
import com.plug.ordering.app.OrderService;
import com.plug.ordering.app.OrderViews;
import com.plug.shared.security.CurrentUser;
import io.micrometer.core.instrument.MeterRegistry;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Ordering", description = "Food drops, basket checkout and the orders board (C25–C30, B25–B27)")
public class OrderingController {
    private final DropService drops;
    private final OrderService orders;
    private final OrderQueries queries;
    private final MeterRegistry metrics;

    public OrderingController(DropService drops, OrderService orders, OrderQueries queries, MeterRegistry metrics) {
        this.drops = drops;
        this.orders = orders;
        this.queries = queries;
        this.metrics = metrics;
    }

    // ---- public ----

    @GetMapping("/v1/businesses/{businessId}/drops")
    @Operation(summary = "Live drops with dishes, plates left and slots (C26)")
    public List<DropService.DropView> liveDrops(@PathVariable UUID businessId) { return drops.live(businessId); }

    @GetMapping("/v1/drops/{dropId}")
    public DropService.DropView drop(@PathVariable UUID dropId) { return drops.publicDrop(dropId); }

    // ---- customer ----

    public record Line(@NotNull UUID productId, UUID variantId, @Size(max = 10) List<UUID> addonIds, @Positive int qty) {}

    public record PlaceRequest(@NotNull UUID businessId, UUID dropId, UUID slotId,
                               @Pattern(regexp = "collection|delivery") String type, Map<String, Object> address,
                               @NotEmpty @Size(max = 30) List<@Valid Line> lines, @Size(max = 500) String notes,
                               @Size(max = 20) String discountCode, boolean payInPerson,
                               @Pattern(regexp = "marketplace|booking_page|story_link") String source, UUID storyLinkId,
                               String returnUrl) {}

    @PostMapping("/v1/orders")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Place an order and start payment (C28). 409 sold-out / slot-full; 422 cutoff-passed. Send an Idempotency-Key.")
    public OrderService.OrderResult place(@Valid @RequestBody PlaceRequest r) {
        var result = orders.place(new OrderService.PlaceOrder(CurrentUser.id(), r.businessId(), r.dropId(), r.slotId(), r.type(), r.address(),
            r.lines().stream().map(l -> new OrderService.LineInput(l.productId(), l.variantId(), l.addonIds(), l.qty())).toList(),
            r.notes(), r.discountCode(), r.payInPerson(), r.source(), r.storyLinkId(), r.returnUrl()));
        metrics.counter("plug.orders.created", "source", r.source() == null ? "marketplace" : r.source()).increment();
        return result;
    }

    @GetMapping("/v1/orders")
    public List<OrderViews.OrderView> mine() { return queries.mine(CurrentUser.id()); }

    @GetMapping("/v1/orders/{id}")
    @Operation(summary = "Order status and receipt (C29, C30)")
    public OrderViews.OrderView one(@PathVariable UUID id) { return queries.forCustomer(id, CurrentUser.id()); }

    public record PayRequest(String returnUrl) {}

    @PostMapping("/v1/orders/{id}/pay")
    @Operation(summary = "Try paying again while the order still holds its stock (C29). Send an Idempotency-Key.")
    public com.plug.payments.app.PaymentService.PaymentView pay(@PathVariable UUID id, @RequestBody(required = false) PayRequest r) {
        return orders.retryPayment(id, CurrentUser.id(), r == null ? null : r.returnUrl());
    }

    @PostMapping("/v1/orders/{id}/cancel")
    public OrderViews.OrderView cancel(@PathVariable UUID id) { return orders.cancelByCustomer(id, CurrentUser.id()); }

    // ---- business: drops ----

    @GetMapping("/v1/business/{businessId}/drops")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    public List<DropService.DropView> businessDrops(@PathVariable UUID businessId) { return drops.forBusiness(businessId); }

    @PostMapping("/v1/business/{businessId}/drops")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "New drop (B25, B26). Without slots, half-hour slots are made over the collection window.")
    public DropService.DropView createDrop(@PathVariable UUID businessId, @RequestBody DropService.DropInput in) {
        return drops.create(businessId, in);
    }

    @GetMapping("/v1/business/{businessId}/drops/{dropId}")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    public DropService.DropView businessDrop(@PathVariable UUID businessId, @PathVariable UUID dropId) { return drops.one(businessId, dropId); }

    @PatchMapping("/v1/business/{businessId}/drops/{dropId}")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    public DropService.DropView updateDrop(@PathVariable UUID businessId, @PathVariable UUID dropId, @RequestBody DropService.DropInput in) {
        return drops.update(businessId, dropId, in);
    }

    public record SlotCap(@jakarta.validation.constraints.Min(1) int maxOrders) {}

    @PutMapping("/v1/business/{businessId}/drops/{dropId}/slots/{slotId}")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @Operation(summary = "Change how many orders a slot takes (B26); never below what is already booked")
    public DropService.DropView setSlotCap(@PathVariable UUID businessId, @PathVariable UUID dropId, @PathVariable UUID slotId,
                                           @jakarta.validation.Valid @RequestBody SlotCap in) {
        return drops.setSlotCap(businessId, dropId, slotId, in.maxOrders());
    }

    @PostMapping("/v1/business/{businessId}/drops/{dropId}/publish")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @Operation(summary = "Put the drop live; followers are told")
    public DropService.DropView publish(@PathVariable UUID businessId, @PathVariable UUID dropId) { return drops.publish(businessId, dropId); }

    @PostMapping("/v1/business/{businessId}/drops/{dropId}/close")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    public DropService.DropView close(@PathVariable UUID businessId, @PathVariable UUID dropId) { return drops.close(businessId, dropId); }

    // ---- business: orders ----

    @GetMapping("/v1/business/{businessId}/orders/board")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @Operation(summary = "Orders board: New, Preparing, Ready, with plates left (B27)")
    public OrderQueries.Board board(@PathVariable UUID businessId, @RequestParam(required = false) UUID dropId) {
        return queries.board(businessId, dropId);
    }

    @GetMapping("/v1/business/{businessId}/orders")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    public List<OrderViews.OrderView> history(@PathVariable UUID businessId, @RequestParam Instant from, @RequestParam Instant to) {
        return queries.history(businessId, from, to);
    }

    @GetMapping("/v1/business/{businessId}/orders/{id}")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    public OrderViews.OrderView businessOne(@PathVariable UUID businessId, @PathVariable UUID id) { return queries.forBusiness(businessId, id); }

    public record ManualRequest(UUID dropId, UUID slotId, @Size(max = 80) String guestName, @Size(max = 20) String guestPhone,
                                UUID customerId, @NotEmpty List<@Valid Line> lines, @Size(max = 500) String notes, boolean paidInCash) {}

    @PostMapping("/v1/business/{businessId}/orders")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add an order by hand (walk-in, call, DM)")
    public OrderViews.OrderView addManual(@PathVariable UUID businessId, @Valid @RequestBody ManualRequest r) {
        return orders.addManual(new OrderService.ManualOrder(businessId, r.dropId(), r.slotId(), "collection", r.guestName(), r.guestPhone(),
            r.customerId(), r.lines().stream().map(l -> new OrderService.LineInput(l.productId(), l.variantId(), l.addonIds(), l.qty())).toList(),
            r.notes(), r.paidInCash()));
    }

    @PostMapping("/v1/business/{businessId}/orders/{id}/preparing")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    public OrderViews.OrderView preparing(@PathVariable UUID businessId, @PathVariable UUID id) { return orders.startPreparing(businessId, id); }

    @PostMapping("/v1/business/{businessId}/orders/{id}/ready")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @Operation(summary = "Mark ready; the customer is told by text and push")
    public OrderViews.OrderView ready(@PathVariable UUID businessId, @PathVariable UUID id) { return orders.markReady(businessId, id); }

    @PostMapping("/v1/business/{businessId}/orders/{id}/out-for-delivery")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    public OrderViews.OrderView outForDelivery(@PathVariable UUID businessId, @PathVariable UUID id) { return orders.outForDelivery(businessId, id); }

    @PostMapping("/v1/business/{businessId}/orders/{id}/complete")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    public OrderViews.OrderView complete(@PathVariable UUID businessId, @PathVariable UUID id) { return orders.complete(businessId, id); }

    public record CancelRequest(@Size(max = 300) String reason) {}

    @PostMapping("/v1/business/{businessId}/orders/{id}/cancel")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @Operation(summary = "Cancel; the customer gets a full refund and the plates go back on sale")
    public OrderViews.OrderView businessCancel(@PathVariable UUID businessId, @PathVariable UUID id, @RequestBody(required = false) CancelRequest r) {
        return orders.cancelByBusiness(businessId, id, r == null ? null : r.reason(), CurrentUser.id());
    }

    public record RefundRequest(@Positive long amount, @Size(max = 300) String reason) {}

    @PostMapping("/v1/business/{businessId}/orders/{id}/refund")
    @PreAuthorize("@access.can(#businessId, 'payouts')")
    public OrderViews.OrderView refund(@PathVariable UUID businessId, @PathVariable UUID id, @Valid @RequestBody RefundRequest r) {
        return orders.refund(businessId, id, r.amount(), r.reason(), CurrentUser.id());
    }
}
