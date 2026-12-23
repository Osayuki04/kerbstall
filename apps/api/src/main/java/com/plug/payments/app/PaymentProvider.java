package com.plug.payments.app;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * One payment provider. Stripe Connect (GB), Paystack and Flutterwave (NG, GH). The provider for a business is
 * picked from its country (see {@link PaymentProviders}). Payment state only changes from verified webhooks.
 */
public interface PaymentProvider {

    /** stripe | paystack | flutterwave */
    String name();

    /**
     * Creates (if needed) the business's connected account / subaccount and returns where to finish onboarding.
     * Stripe returns a hosted onboarding URL. Paystack and Flutterwave create a subaccount from the bank details
     * at once and return no URL.
     */
    AccountLink createAccountLink(AccountLinkRequest request);

    /** Starts a payment. The client finishes it with {@code clientSecret} (Stripe) or {@code checkoutUrl}. */
    ProviderPayment createPayment(PaymentRequest request);

    /** Refunds part or all of a succeeded payment. Final status arrives by webhook. */
    ProviderRefund refund(RefundRequest request);

    /** Checks the webhook signature. Never trust an unverified body. */
    boolean verifyWebhook(String rawBody, Map<String, String> headers);

    /** Reads a verified webhook body. */
    ProviderEvent parseEvent(String rawBody);

    /** Recurring payment for memberships and Kerbstall Pro. Returns a hosted checkout URL. */
    ProviderPayment createSubscription(SubscriptionRequest request);

    /** Cancels a recurring payment at the provider. */
    void cancelSubscription(String subscriptionId);

    /** Banks for payout setup (NG, GH). Stripe collects bank details in its own onboarding. */
    default List<Bank> banks(String country) { return List.of(); }

    // ---- request / response types ----

    record AccountLinkRequest(UUID businessId, String existingAccountId, String country, String businessName,
                              String email, String returnUrl, String refreshUrl, String bankCode, String accountNumber,
                              int platformFeeBps) {}

    record AccountLink(String accountId, String url, boolean chargesEnabled, boolean payoutsEnabled, String bankName,
                       String bankLast4, String accountName) {}

    record PaymentRequest(UUID paymentId, String accountId, long amount, String currency, long applicationFee,
                          String customerEmail, String customerPhone, String customerName, String providerCustomerId,
                          String description, String returnUrl, boolean allowPayByBank, Map<String, String> metadata) {}

    record ProviderPayment(String ref, String clientSecret, String checkoutUrl, String status) {}

    record RefundRequest(String paymentRef, String chargeId, long amount, String currency, String reason, UUID refundId) {}

    record ProviderRefund(String ref, String status) {}

    record SubscriptionRequest(UUID referenceId, String accountId, String name, long amount, String currency,
                               String interval, String customerEmail, String providerCustomerId, long applicationFeeBps,
                               String returnUrl, Map<String, String> metadata) {}

    record Bank(String code, String name) {}

    enum EventKind {
        payment_succeeded, payment_failed, refund_succeeded, refund_failed, account_updated, payout_updated,
        dispute_opened, subscription_updated, ignored
    }

    /** Normalised webhook event. Fields not relevant to the kind are null. */
    record ProviderEvent(String eventId, String type, EventKind kind, String paymentRef, String chargeId, Long amount,
                         String currency, Long providerFee, String method, String failureReason, String refundRef,
                         UUID refundId, String accountId, Boolean chargesEnabled, Boolean payoutsEnabled, String bankName,
                         String bankLast4, String payoutRef, String payoutStatus, Instant payoutArrival,
                         String subscriptionId, String subscriptionStatus, Instant periodEnd, Map<String, String> metadata) {

        public static ProviderEvent ignored(String eventId, String type) {
            return new ProviderEvent(eventId, type, EventKind.ignored, null, null, null, null, null, null, null, null, null,
                null, null, null, null, null, null, null, null, null, null, null, Map.of());
        }
    }
}
