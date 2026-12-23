package com.plug.payments.infra;

import com.plug.payments.app.PaymentProvider;
import com.stripe.StripeClient;
import com.stripe.exception.SignatureVerificationException;
import com.stripe.exception.StripeException;
import com.stripe.model.Account;
import com.stripe.model.Dispute;
import com.stripe.model.Event;
import com.stripe.model.PaymentIntent;
import com.stripe.model.StripeObject;
import com.stripe.model.Subscription;
import com.stripe.model.checkout.Session;
import com.stripe.net.RequestOptions;
import com.stripe.net.Webhook;
import com.stripe.param.AccountCreateParams;
import com.stripe.param.AccountLinkCreateParams;
import com.stripe.param.PaymentIntentCreateParams;
import com.stripe.param.RefundCreateParams;
import com.stripe.param.checkout.SessionCreateParams;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Stripe Connect for the UK. Businesses get Express accounts; payments are destination charges with an optional
 * application fee, so funds settle to the business and Stripe pays them out. Pay by Bank is offered through
 * automatic payment methods when the business turns it on.
 */
@Component
@Profile("!fake-payments")
class StripeProvider implements PaymentProvider {
    private final StripeClient stripe;
    private final String webhookSecret;
    private final String connectWebhookSecret;

    StripeProvider(@Value("${plug.payments.stripe.secret-key}") String key,
                   @Value("${plug.payments.stripe.api-base}") String apiBase,
                   @Value("${plug.payments.stripe.webhook-secret}") String webhookSecret,
                   @Value("${STRIPE_CONNECT_WEBHOOK_SECRET:}") String connectWebhookSecret) {
        this.stripe = StripeClient.builder().setApiKey(key).setApiBase(apiBase).setConnectBase(apiBase).build();
        this.webhookSecret = webhookSecret;
        this.connectWebhookSecret = connectWebhookSecret;
    }

    @Override public String name() { return "stripe"; }

    @Override
    public AccountLink createAccountLink(AccountLinkRequest r) {
        try {
            String accountId = r.existingAccountId();
            if (accountId == null) {
                Account account = stripe.accounts().create(AccountCreateParams.builder()
                    .setType(AccountCreateParams.Type.EXPRESS)
                    .setCountry("GB")
                    .setEmail(r.email())
                    .setBusinessProfile(AccountCreateParams.BusinessProfile.builder().setName(r.businessName()).build())
                    .setCapabilities(AccountCreateParams.Capabilities.builder()
                        .setCardPayments(AccountCreateParams.Capabilities.CardPayments.builder().setRequested(true).build())
                        .setTransfers(AccountCreateParams.Capabilities.Transfers.builder().setRequested(true).build())
                        .build())
                    .putMetadata("business_id", r.businessId().toString())
                    .build());
                accountId = account.getId();
            }
            com.stripe.model.AccountLink link = stripe.accountLinks().create(AccountLinkCreateParams.builder()
                .setAccount(accountId)
                .setRefreshUrl(r.refreshUrl())
                .setReturnUrl(r.returnUrl())
                .setType(AccountLinkCreateParams.Type.ACCOUNT_ONBOARDING)
                .build());
            return new AccountLink(accountId, link.getUrl(), false, false, null, null, null);
        } catch (StripeException e) {
            throw new IllegalStateException("Stripe onboarding failed: " + e.getCode(), e);
        }
    }

    @Override
    public ProviderPayment createPayment(PaymentRequest r) {
        try {
            PaymentIntentCreateParams.Builder b = PaymentIntentCreateParams.builder()
                .setAmount(r.amount())
                .setCurrency(r.currency().toLowerCase())
                .setDescription(r.description())
                .setAutomaticPaymentMethods(PaymentIntentCreateParams.AutomaticPaymentMethods.builder().setEnabled(true).build())
                .setTransferData(PaymentIntentCreateParams.TransferData.builder().setDestination(r.accountId()).build())
                .setOnBehalfOf(r.accountId())
                .setReceiptEmail(r.customerEmail().endsWith("@guest.kerbstall.com") ? null : r.customerEmail())
                .putAllMetadata(r.metadata());
            if (r.applicationFee() > 0) b.setApplicationFeeAmount(r.applicationFee());
            if (r.providerCustomerId() != null) b.setCustomer(r.providerCustomerId());
            RequestOptions opts = RequestOptions.builder().setIdempotencyKey("pi-" + r.paymentId()).build();
            PaymentIntent pi = stripe.paymentIntents().create(b.build(), opts);
            return new ProviderPayment(pi.getId(), pi.getClientSecret(), null, pi.getStatus());
        } catch (StripeException e) {
            throw new IllegalStateException("Stripe payment failed: " + e.getCode(), e);
        }
    }

    @Override
    public ProviderRefund refund(RefundRequest r) {
        try {
            com.stripe.model.Refund refund = stripe.refunds().create(RefundCreateParams.builder()
                .setPaymentIntent(r.paymentRef())
                .setAmount(r.amount())
                .setReverseTransfer(true)
                .setRefundApplicationFee(true)
                .putMetadata("refund_id", r.refundId().toString())
                .build(), RequestOptions.builder().setIdempotencyKey("re-" + r.refundId()).build());
            return new ProviderRefund(refund.getId(), refund.getStatus());
        } catch (StripeException e) {
            throw new IllegalStateException("Stripe refund failed: " + e.getCode(), e);
        }
    }

    @Override
    public boolean verifyWebhook(String rawBody, Map<String, String> headers) {
        String sig = headers.get("stripe-signature");
        if (sig == null) return false;
        for (String secret : new String[] {webhookSecret, connectWebhookSecret}) {
            if (secret == null || secret.isBlank()) continue;
            try {
                Webhook.constructEvent(rawBody, sig, secret);
                return true;
            } catch (SignatureVerificationException ignored) {
                // try the next secret
            }
        }
        return false;
    }

    @Override
    public ProviderEvent parseEvent(String rawBody) {
        Event e = Event.GSON.fromJson(rawBody, Event.class);
        StripeObject obj = e.getDataObjectDeserializer().getObject().orElseGet(() -> {
            try {
                return e.getDataObjectDeserializer().deserializeUnsafe();
            } catch (Exception ex) {
                return null;
            }
        });
        String type = e.getType();
        return switch (type) {
            case "payment_intent.succeeded" -> {
                PaymentIntent pi = (PaymentIntent) obj;
                String method = pi.getPaymentMethodTypes() != null && pi.getPaymentMethodTypes().contains("pay_by_bank") && pi.getPaymentMethodTypes().size() == 1 ? "pay_by_bank" : "card";
                yield new ProviderEvent(e.getId(), type, EventKind.payment_succeeded, pi.getId(), pi.getLatestCharge(),
                    pi.getAmountReceived(), pi.getCurrency(), null, method, null, null, null, null, null, null, null, null,
                    null, null, null, null, null, null, pi.getMetadata());
            }
            case "payment_intent.payment_failed" -> {
                PaymentIntent pi = (PaymentIntent) obj;
                String reason = pi.getLastPaymentError() == null ? "failed" : pi.getLastPaymentError().getCode();
                yield new ProviderEvent(e.getId(), type, EventKind.payment_failed, pi.getId(), null, null, null, null, null,
                    reason, null, null, null, null, null, null, null, null, null, null, null, null, null, pi.getMetadata());
            }
            case "refund.updated", "refund.created", "charge.refund.updated" -> {
                com.stripe.model.Refund rf = (com.stripe.model.Refund) obj;
                EventKind kind = "succeeded".equals(rf.getStatus()) ? EventKind.refund_succeeded
                    : "failed".equals(rf.getStatus()) || "canceled".equals(rf.getStatus()) ? EventKind.refund_failed : EventKind.ignored;
                java.util.UUID refundId = rf.getMetadata() != null && rf.getMetadata().get("refund_id") != null
                    ? java.util.UUID.fromString(rf.getMetadata().get("refund_id")) : null;
                yield new ProviderEvent(e.getId(), type, kind, rf.getPaymentIntent(), null, rf.getAmount(), rf.getCurrency(),
                    null, null, null, rf.getId(), refundId, null, null, null, null, null, null, null, null, null, null, null, rf.getMetadata());
            }
            case "account.updated" -> {
                Account a = (Account) obj;
                String bankName = null;
                String last4 = null;
                if (a.getExternalAccounts() != null && a.getExternalAccounts().getData() != null && !a.getExternalAccounts().getData().isEmpty()
                        && a.getExternalAccounts().getData().get(0) instanceof com.stripe.model.BankAccount ba) {
                    bankName = ba.getBankName();
                    last4 = ba.getLast4();
                }
                yield new ProviderEvent(e.getId(), type, EventKind.account_updated, null, null, null, null, null, null, null,
                    null, null, a.getId(), a.getChargesEnabled(), a.getPayoutsEnabled(), bankName, last4, null, null, null,
                    null, null, null, Map.of());
            }
            case "payout.created", "payout.updated", "payout.paid", "payout.failed", "payout.canceled" -> {
                com.stripe.model.Payout p = (com.stripe.model.Payout) obj;
                String status = switch (p.getStatus()) {
                    case "paid" -> "paid";
                    case "failed" -> "failed";
                    case "canceled" -> "cancelled";
                    case "in_transit" -> "in_transit";
                    default -> "pending";
                };
                yield new ProviderEvent(e.getId(), type, EventKind.payout_updated, null, null, p.getAmount(), p.getCurrency(),
                    null, null, null, null, null, e.getAccount(), null, null, null, null, p.getId(), status,
                    p.getArrivalDate() == null ? null : Instant.ofEpochSecond(p.getArrivalDate()), null, null, null, Map.of());
            }
            case "charge.dispute.created" -> {
                Dispute d = (Dispute) obj;
                yield new ProviderEvent(e.getId(), type, EventKind.dispute_opened, d.getPaymentIntent(), d.getCharge(), d.getAmount(),
                    d.getCurrency(), null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, Map.of());
            }
            case "customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted" -> {
                Subscription s = (Subscription) obj;
                Long end = s.getItems() != null && !s.getItems().getData().isEmpty() ? s.getItems().getData().get(0).getCurrentPeriodEnd() : null;
                yield new ProviderEvent(e.getId(), type, EventKind.subscription_updated, null, null, null, null, null, null,
                    null, null, null, e.getAccount(), null, null, null, null, null, null, null, s.getId(),
                    "deleted".equals(type.substring(type.lastIndexOf('.') + 1)) ? "cancelled" : s.getStatus(),
                    end == null ? null : Instant.ofEpochSecond(end), s.getMetadata() == null ? Map.of() : s.getMetadata());
            }
            default -> ProviderEvent.ignored(e.getId(), type);
        };
    }

    @Override
    public ProviderPayment createSubscription(SubscriptionRequest r) {
        try {
            SessionCreateParams.SubscriptionData.Builder sub = SessionCreateParams.SubscriptionData.builder().putAllMetadata(r.metadata());
            if (r.accountId() != null) {
                sub.setTransferData(SessionCreateParams.SubscriptionData.TransferData.builder().setDestination(r.accountId()).build());
                if (r.applicationFeeBps() > 0) sub.setApplicationFeePercent(java.math.BigDecimal.valueOf(r.applicationFeeBps(), 2));
            }
            Session s = stripe.checkout().sessions().create(SessionCreateParams.builder()
                .setMode(SessionCreateParams.Mode.SUBSCRIPTION)
                .setCustomerEmail(r.customerEmail().endsWith("@guest.kerbstall.com") ? null : r.customerEmail())
                .setSuccessUrl(r.returnUrl() + (r.returnUrl().contains("?") ? "&" : "?") + "status=success")
                .setCancelUrl(r.returnUrl() + (r.returnUrl().contains("?") ? "&" : "?") + "status=cancelled")
                .addLineItem(SessionCreateParams.LineItem.builder()
                    .setQuantity(1L)
                    .setPriceData(SessionCreateParams.LineItem.PriceData.builder()
                        .setCurrency(r.currency().toLowerCase())
                        .setUnitAmount(r.amount())
                        .setProductData(SessionCreateParams.LineItem.PriceData.ProductData.builder().setName(r.name()).build())
                        .setRecurring(SessionCreateParams.LineItem.PriceData.Recurring.builder()
                            .setInterval("week".equals(r.interval()) ? SessionCreateParams.LineItem.PriceData.Recurring.Interval.WEEK
                                : SessionCreateParams.LineItem.PriceData.Recurring.Interval.MONTH)
                            .build())
                        .build())
                    .build())
                .setSubscriptionData(sub.build())
                .putAllMetadata(r.metadata())
                .build());
            return new ProviderPayment(s.getId(), null, s.getUrl(), "requires_action");
        } catch (StripeException e) {
            throw new IllegalStateException("Stripe subscription failed: " + e.getCode(), e);
        }
    }

    @Override
    public void cancelSubscription(String subscriptionId) {
        try {
            stripe.subscriptions().cancel(subscriptionId);
        } catch (StripeException e) {
            throw new IllegalStateException("Stripe cancel failed: " + e.getCode(), e);
        }
    }

    Map<String, String> meta(Map<String, String> m) { return m == null ? new HashMap<>() : m; }
}
