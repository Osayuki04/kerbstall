package com.plug.payments.infra;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.payments.app.PaymentProvider;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

/**
 * Sandbox payments for local development and tests ("fake-payments" profile). Registered under the real provider
 * names, so country routing is exercised. Webhooks are HMAC-signed and go through the real webhook pipeline.
 */
@Configuration
@Profile("fake-payments")
public class FakePaymentProviders {
    public static final String SECRET = "fake-webhook-secret";
    public static final String SIGNATURE_HEADER = "x-fake-signature";

    /** Published when the fake wants a webhook delivered (after the current transaction commits). */
    public record FakeWebhook(String provider, String body) {}

    @Bean PaymentProvider fakeStripe(ObjectMapper m, ApplicationEventPublisher e, @Value("${plug.public-api-url}") String api) { return new Fake("stripe", m, e, api); }
    @Bean PaymentProvider fakePaystack(ObjectMapper m, ApplicationEventPublisher e, @Value("${plug.public-api-url}") String api) { return new Fake("paystack", m, e, api); }
    @Bean PaymentProvider fakeFlutterwave(ObjectMapper m, ApplicationEventPublisher e, @Value("${plug.public-api-url}") String api) { return new Fake("flutterwave", m, e, api); }

    public static String sign(String body) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(body.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /** Builds a signed fake event body. */
    public static String event(ObjectMapper mapper, String type, Map<String, Object> fields) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", "evt_" + UUID.randomUUID());
        body.put("type", type);
        body.putAll(fields);
        try {
            return mapper.writeValueAsString(body);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    static final class Fake implements PaymentProvider {
        private final String name;
        private final ObjectMapper mapper;
        private final ApplicationEventPublisher events;
        private final String api;

        Fake(String name, ObjectMapper mapper, ApplicationEventPublisher events, String api) {
            this.name = name;
            this.mapper = mapper;
            this.events = events;
            this.api = api;
        }

        @Override public String name() { return name; }

        @Override
        public AccountLink createAccountLink(AccountLinkRequest r) {
            String id = r.existingAccountId() != null ? r.existingAccountId() : "fake_acct_" + name + "_" + r.businessId().toString().substring(0, 8);
            String last4 = r.accountNumber() == null ? "4242" : r.accountNumber().substring(Math.max(0, r.accountNumber().length() - 4));
            return new AccountLink(id, "stripe".equals(name) ? r.returnUrl() : null, true, true, "Test Bank", last4, "Test Account");
        }

        @Override
        public ProviderPayment createPayment(PaymentRequest r) {
            String ref = "fake_" + name + "_" + r.paymentId().toString().replace("-", "");
            String checkout = "stripe".equals(name) ? null
                : api + "/v1/dev/payments/" + name + "/" + ref + "/checkout?return=" + java.net.URLEncoder.encode(r.returnUrl(), StandardCharsets.UTF_8);
            return new ProviderPayment(ref, "stripe".equals(name) ? "fake_secret_" + ref : null, checkout, "requires_action");
        }

        @Override
        public ProviderRefund refund(RefundRequest r) {
            String ref = "fake_re_" + r.refundId().toString().replace("-", "");
            events.publishEvent(new FakeWebhook(name, event(mapper, "refund.succeeded",
                Map.of("refundRef", ref, "refundId", r.refundId().toString(), "amount", r.amount()))));
            return new ProviderRefund(ref, "pending");
        }

        @Override
        public boolean verifyWebhook(String rawBody, Map<String, String> headers) {
            String sig = headers.get(SIGNATURE_HEADER);
            return sig != null && MessageDigest.isEqual(sign(rawBody).getBytes(StandardCharsets.UTF_8), sig.getBytes(StandardCharsets.UTF_8));
        }

        @Override
        public ProviderEvent parseEvent(String rawBody) {
            JsonNode n;
            try {
                n = mapper.readTree(rawBody);
            } catch (Exception e) {
                throw new IllegalArgumentException(e);
            }
            String type = n.path("type").asText();
            String id = n.path("id").asText();
            Map<String, String> meta = new HashMap<>();
            n.path("metadata").fields().forEachRemaining(e -> meta.put(e.getKey(), e.getValue().asText()));
            Long amount = n.has("amount") ? n.path("amount").asLong() : null;
            String currency = n.path("currency").asText(null);
            return switch (type) {
                case "payment.succeeded" -> new ProviderEvent(id, type, EventKind.payment_succeeded, n.path("ref").asText(),
                    "ch_" + n.path("ref").asText(), amount, currency, null, n.path("method").asText("card"), null, null, null, null, null, null,
                    null, null, null, null, null, null, null, null, meta);
                case "payment.failed" -> new ProviderEvent(id, type, EventKind.payment_failed, n.path("ref").asText(), null, null, null,
                    null, null, n.path("reason").asText("card_declined"), null, null, null, null, null, null, null, null, null, null, null, null, null, meta);
                case "refund.succeeded", "refund.failed" -> new ProviderEvent(id, type,
                    type.equals("refund.succeeded") ? EventKind.refund_succeeded : EventKind.refund_failed, null, null, amount, currency,
                    null, null, null, n.path("refundRef").asText(null),
                    n.hasNonNull("refundId") ? UUID.fromString(n.path("refundId").asText()) : null,
                    null, null, null, null, null, null, null, null, null, null, null, meta);
                case "account.updated" -> new ProviderEvent(id, type, EventKind.account_updated, null, null, null, null, null, null,
                    null, null, null, n.path("accountId").asText(), n.path("chargesEnabled").asBoolean(true), n.path("payoutsEnabled").asBoolean(true),
                    "Test Bank", "4242", null, null, null, null, null, null, meta);
                case "payout.updated" -> new ProviderEvent(id, type, EventKind.payout_updated, null, null, amount, currency, null, null,
                    null, null, null, n.path("accountId").asText(), null, null, null, null, n.path("payoutRef").asText(),
                    n.path("status").asText("paid"), Instant.now().plus(1, ChronoUnit.DAYS), null, null, null, meta);
                case "subscription.updated" -> new ProviderEvent(id, type, EventKind.subscription_updated, null, null, null, null, null,
                    null, null, null, null, null, null, null, null, null, null, null, null, n.path("subscriptionId").asText(),
                    n.path("status").asText("active"), Instant.now().plus(30, ChronoUnit.DAYS), meta);
                default -> ProviderEvent.ignored(id, type);
            };
        }

        @Override
        public ProviderPayment createSubscription(SubscriptionRequest r) {
            String ref = "fake_sub_" + r.referenceId().toString().replace("-", "");
            StringBuilder q = new StringBuilder("?return=" + java.net.URLEncoder.encode(r.returnUrl(), StandardCharsets.UTF_8));
            r.metadata().forEach((k, v) -> q.append("&m_").append(k).append('=').append(java.net.URLEncoder.encode(v, StandardCharsets.UTF_8)));
            return new ProviderPayment(ref, null, api + "/v1/dev/subscriptions/" + name + "/" + ref + "/checkout" + q, "requires_action");
        }

        @Override
        public void cancelSubscription(String subscriptionId) {
            events.publishEvent(new FakeWebhook(name, event(mapper, "subscription.updated",
                Map.of("subscriptionId", subscriptionId, "status", "cancelled"))));
        }

        @Override
        public List<Bank> banks(String country) {
            return "NG".equals(country)
                ? List.of(new Bank("058", "Guaranty Trust Bank"), new Bank("044", "Access Bank"), new Bank("011", "First Bank of Nigeria"))
                : List.of(new Bank("GH280100", "Ghana Commercial Bank"), new Bank("GH030100", "Absa Bank Ghana"));
        }
    }
}
