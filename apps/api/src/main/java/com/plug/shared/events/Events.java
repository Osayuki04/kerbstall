package com.plug.shared.events;

import java.time.Instant;
import java.util.UUID;

/**
 * Event contracts between modules. Publishers and listeners depend only on these records, never on each other's
 * internals. Listeners run in the publisher's transaction unless they say otherwise.
 */
public final class Events {
    private Events() {}

    // identity
    public record VerificationChanged(UUID businessId, UUID userId, String type, String status) {}
    /** The link carries a single-use token: send it by email only, never log it. */
    public record PasswordResetRequested(UUID userId, String email, String firstName, String username, String link,
                                         int validMinutes) {
        @Override public String toString() { return "PasswordResetRequested[userId=" + userId + "]"; }
    }

    // business
    public record BusinessWentLive(UUID businessId) {}
    public record BusinessChanged(UUID businessId) {}
    public record BusinessCreated(UUID businessId, UUID ownerId, String type) {}
    public record EmailCodeRequested(String email, String code, String businessName) {}
    public record PhoneCodeRequested(String phone, String code, String businessName) {
        @Override public String toString() { return "PhoneCodeRequested[" + businessName + "]"; }
    }
    public record StaffInvited(UUID staffId, UUID businessId, String businessName, String phone, String email, String link) {}
    public record PlanChanged(UUID businessId, String plan) {}

    // payments
    public record PaymentSucceeded(UUID paymentId, UUID businessId, String payableType, UUID payableId, long amount,
                                   String currency, String purpose) {}
    public record PaymentFailed(UUID paymentId, UUID businessId, String payableType, UUID payableId, String reason) {}
    public record PaymentRefunded(UUID paymentId, UUID businessId, String payableType, UUID payableId, long amount,
                                  boolean full) {}
    public record PaymentAccountUpdated(UUID businessId, String provider, boolean chargesEnabled, boolean payoutsEnabled) {}
    public record SubscriptionUpdated(String providerSubscriptionId, String status, Instant currentPeriodEnd,
                                      java.util.Map<String, String> metadata) {}

    // booking
    public record AppointmentConfirmed(UUID appointmentId, UUID businessId, UUID customerId, Instant startAt) {}
    public record AppointmentCancelled(UUID appointmentId, UUID businessId, UUID customerId, String by) {}
    public record AppointmentAccepted(UUID appointmentId, UUID businessId, UUID customerId) {}
    public record WeeklySummaryReady(UUID businessId, String headline) {}
    public record AppointmentCompleted(UUID appointmentId, UUID businessId, UUID customerId, Instant endAt) {}
    public record AppointmentRescheduled(UUID appointmentId, UUID businessId, UUID customerId, Instant startAt) {}
    public record HoldExpired(UUID appointmentId, UUID businessId, UUID customerId, UUID serviceId) {}

    // catalog
    public record ProductCreated(UUID productId, UUID businessId, Integer initialQty, Integer lowAt) {}

    // ordering
    public record OrderPaid(UUID orderId, UUID businessId, UUID customerId, long total, String currency) {}
    public record OrderReady(UUID orderId, UUID businessId, UUID customerId, String type) {}
    public record OrderCompleted(UUID orderId, UUID businessId, UUID customerId) {}
    public record OrderCancelled(UUID orderId, UUID businessId, UUID customerId) {}
    public record ProductSold(UUID businessId, UUID productId, UUID variantId, UUID locationId, int qty, UUID orderId) {}
    /** A tracked product reached its low-stock level (B31 alert). */
    public record StockLow(UUID businessId, UUID productId, String productName, int qtyLeft) {}
    public record SupplyLow(UUID businessId, UUID supplyId, String supplyName) {}
    public record ProductReturned(UUID businessId, UUID productId, UUID variantId, UUID locationId, int qty, UUID orderId) {}
    public record DropPublished(UUID dropId, UUID businessId, String title) {}

    // messaging
    public record MessageReceived(UUID conversationId, UUID businessId, UUID customerId, String channel) {}
}
