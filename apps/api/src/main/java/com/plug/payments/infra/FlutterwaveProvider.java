package com.plug.payments.infra;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.payments.app.PaymentProvider;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Flutterwave for Nigeria and Ghana, as the alternative to Paystack. Subaccounts settle to the business; the
 * platform fee is the subaccount split. Flutterwave amounts are in major units, so they are converted here.
 */
@Component
@Profile("!fake-payments")
class FlutterwaveProvider implements PaymentProvider {
    private final RestClient http;
    private final String webhookHash;
    private final ObjectMapper mapper;

    FlutterwaveProvider(@Value("${plug.payments.flutterwave.secret-key}") String secret,
                        @Value("${plug.payments.flutterwave.webhook-hash}") String webhookHash,
                        @Value("${plug.payments.flutterwave.api-base}") String apiBase, ObjectMapper mapper) {
        this.webhookHash = webhookHash;
        this.mapper = mapper;
        this.http = RestClient.builder().baseUrl(apiBase).defaultHeader("Authorization", "Bearer " + secret).build();
    }

    @Override public String name() { return "flutterwave"; }

    static BigDecimal major(long minor) { return BigDecimal.valueOf(minor, 2); }

    static long minor(JsonNode amount) { return amount.decimalValue().setScale(2, RoundingMode.HALF_UP).movePointRight(2).longValueExact(); }

    @Override
    public AccountLink createAccountLink(AccountLinkRequest r) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("account_bank", r.bankCode());
        body.put("account_number", r.accountNumber());
        body.put("business_name", r.businessName());
        body.put("business_email", r.email());
        body.put("country", r.country());
        body.put("split_type", "percentage");
        body.put("split_value", r.platformFeeBps() / 10_000.0);
        body.put("meta", List.of(Map.of("meta_name", "business_id", "meta_value", r.businessId().toString())));
        JsonNode res = http.post().uri("/v3/subaccounts").contentType(MediaType.APPLICATION_JSON).body(body).retrieve().body(JsonNode.class);
        JsonNode d = res.path("data");
        String last4 = r.accountNumber().substring(Math.max(0, r.accountNumber().length() - 4));
        return new AccountLink(d.path("subaccount_id").asText(), null, true, true, d.path("bank_name").asText(null), last4,
            d.path("full_name").asText(null));
    }

    @Override
    public ProviderPayment createPayment(PaymentRequest r) {
        String txRef = "plug_" + r.paymentId().toString().replace("-", "");
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("tx_ref", txRef);
        body.put("amount", major(r.amount()));
        body.put("currency", r.currency());
        body.put("redirect_url", r.returnUrl());
        body.put("customer", Map.of("email", r.customerEmail(), "phonenumber", r.customerPhone() == null ? "" : r.customerPhone(),
            "name", r.customerName() == null ? "Kerbstall customer" : r.customerName()));
        body.put("subaccounts", List.of(Map.of("id", r.accountId())));
        body.put("meta", r.metadata());
        body.put("customizations", Map.of("title", "Kerbstall", "description", r.description() == null ? "Payment" : r.description()));
        JsonNode res = http.post().uri("/v3/payments").contentType(MediaType.APPLICATION_JSON).body(body).retrieve().body(JsonNode.class);
        return new ProviderPayment(txRef, null, res.path("data").path("link").asText(), "requires_action");
    }

    @Override
    public ProviderRefund refund(RefundRequest r) {
        if (r.chargeId() == null) throw new IllegalStateException("Flutterwave refunds need the transaction id");
        JsonNode res = http.post().uri("/v3/transactions/{id}/refund", r.chargeId()).contentType(MediaType.APPLICATION_JSON)
            .body(Map.of("amount", major(r.amount()), "comments", r.reason() == null ? "Refund" : r.reason()))
            .retrieve().body(JsonNode.class);
        return new ProviderRefund(res.path("data").path("id").asText(), res.path("data").path("status").asText("pending"));
    }

    @Override
    public boolean verifyWebhook(String rawBody, Map<String, String> headers) {
        String sig = headers.get("verif-hash");
        if (sig == null || webhookHash == null || webhookHash.isBlank()) return false;
        return MessageDigest.isEqual(sig.getBytes(StandardCharsets.UTF_8), webhookHash.getBytes(StandardCharsets.UTF_8));
    }

    @Override
    public ProviderEvent parseEvent(String rawBody) {
        JsonNode root;
        try {
            root = mapper.readTree(rawBody);
        } catch (Exception e) {
            throw new IllegalArgumentException("unreadable Flutterwave event", e);
        }
        String event = root.path("event").asText(root.path("event.type").asText());
        JsonNode d = root.path("data");
        String status = d.path("status").asText();
        String eventId = event + ":" + d.path("id").asText() + ":" + status;
        Map<String, String> meta = new HashMap<>();
        JsonNode m = root.path("meta_data");
        if (m.isObject()) m.fields().forEachRemaining(e -> meta.put(e.getKey(), e.getValue().asText()));
        return switch (event) {
            case "charge.completed" -> "successful".equals(status)
                ? new ProviderEvent(eventId, event, EventKind.payment_succeeded, d.path("tx_ref").asText(), d.path("id").asText(),
                    minor(d.path("amount")), d.path("currency").asText(), d.path("app_fee").isMissingNode() ? null : minor(d.path("app_fee")),
                    method(d.path("payment_type").asText()), null, null, null, null, null, null, null, null, null, null, null, null, null, null, meta)
                : new ProviderEvent(eventId, event, EventKind.payment_failed, d.path("tx_ref").asText(), d.path("id").asText(), null, null,
                    null, null, d.path("processor_response").asText("failed"), null, null, null, null, null, null, null, null, null, null, null, null, null, meta);
            case "refund.completed" -> new ProviderEvent(eventId, event, "completed".equalsIgnoreCase(status) ? EventKind.refund_succeeded : EventKind.refund_failed,
                null, d.path("FlwRef").asText(null), null, null, null, null, null, d.path("id").asText(), null, null, null, null, null,
                null, null, null, null, null, null, null, meta);
            case "transfer.completed" -> new ProviderEvent(eventId, event, EventKind.payout_updated, null, null, minor(d.path("amount")),
                d.path("currency").asText(), null, null, null, null, null, d.path("account_number").asText(null), null, null, null, null,
                d.path("id").asText(), "SUCCESSFUL".equalsIgnoreCase(status) ? "paid" : "failed", Instant.now(), null, null, null, meta);
            case "subscription.cancelled" -> new ProviderEvent(eventId, event, EventKind.subscription_updated, null, null, null, null,
                null, null, null, null, null, null, null, null, null, null, null, null, null, d.path("id").asText(), "cancelled", null, meta);
            default -> ProviderEvent.ignored(eventId, event);
        };
    }

    private static String method(String t) {
        return switch (t) {
            case "bank_transfer", "account", "ussd" -> "bank_transfer";
            case "mobilemoneygh", "mobilemoneyghana", "mobile_money_ghana" -> "mobile_money";
            default -> "card";
        };
    }

    @Override
    public ProviderPayment createSubscription(SubscriptionRequest r) {
        JsonNode plan = http.post().uri("/v3/payment-plans").contentType(MediaType.APPLICATION_JSON)
            .body(Map.of("name", r.name(), "amount", major(r.amount()), "currency", r.currency(),
                "interval", "week".equals(r.interval()) ? "weekly" : "monthly"))
            .retrieve().body(JsonNode.class);
        String txRef = "plugsub_" + r.referenceId().toString().replace("-", "");
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("tx_ref", txRef);
        body.put("amount", major(r.amount()));
        body.put("currency", r.currency());
        body.put("payment_plan", plan.path("data").path("id").asText());
        body.put("redirect_url", r.returnUrl());
        body.put("customer", Map.of("email", r.customerEmail()));
        body.put("meta", r.metadata());
        if (r.accountId() != null) body.put("subaccounts", List.of(Map.of("id", r.accountId())));
        JsonNode res = http.post().uri("/v3/payments").contentType(MediaType.APPLICATION_JSON).body(body).retrieve().body(JsonNode.class);
        return new ProviderPayment(txRef, null, res.path("data").path("link").asText(), "requires_action");
    }

    @Override
    public void cancelSubscription(String subscriptionId) {
        http.put().uri("/v3/subscriptions/{id}/cancel", subscriptionId).retrieve().toBodilessEntity();
    }

    @Override
    public List<Bank> banks(String country) {
        JsonNode res = http.get().uri("/v3/banks/{c}", country).retrieve().body(JsonNode.class);
        List<Bank> out = new ArrayList<>();
        res.path("data").forEach(b -> out.add(new Bank(b.path("code").asText(), b.path("name").asText())));
        return out;
    }
}
