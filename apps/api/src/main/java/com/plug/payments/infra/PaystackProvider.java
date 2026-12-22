package com.plug.payments.infra;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.payments.app.PaymentProvider;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Paystack for Nigeria and Ghana. Each business gets a subaccount for settlement; payments run through hosted
 * checkout with the subaccount bearing Paystack's fee and the platform taking {@code transaction_charge}.
 * Amounts are in the lowest unit (kobo, pesewas), the same as Plug's minor units.
 */
@Component
@Profile("!fake-payments")
class PaystackProvider implements PaymentProvider {
    private final RestClient http;
    private final String secret;
    private final ObjectMapper mapper;

    PaystackProvider(@Value("${plug.payments.paystack.secret-key}") String secret,
                     @Value("${plug.payments.paystack.api-base}") String apiBase, ObjectMapper mapper) {
        this.secret = secret;
        this.mapper = mapper;
        this.http = RestClient.builder().baseUrl(apiBase)
            .defaultHeader("Authorization", "Bearer " + secret)
            .build();
    }

    @Override public String name() { return "paystack"; }

    @Override
    public AccountLink createAccountLink(AccountLinkRequest r) {
        JsonNode resolved = http.get().uri(u -> u.path("/bank/resolve").queryParam("account_number", r.accountNumber())
                .queryParam("bank_code", r.bankCode()).build())
            .retrieve().body(JsonNode.class);
        String accountName = resolved.path("data").path("account_name").asText(null);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("business_name", r.businessName());
        body.put("settlement_bank", r.bankCode());
        body.put("account_number", r.accountNumber());
        body.put("percentage_charge", r.platformFeeBps() / 100.0);
        body.put("primary_contact_email", r.email());
        body.put("metadata", Map.of("business_id", r.businessId().toString()));
        JsonNode res = r.existingAccountId() == null
            ? http.post().uri("/subaccount").contentType(MediaType.APPLICATION_JSON).body(body).retrieve().body(JsonNode.class)
            : http.put().uri("/subaccount/{code}", r.existingAccountId()).contentType(MediaType.APPLICATION_JSON).body(body).retrieve().body(JsonNode.class);
        JsonNode d = res.path("data");
        String code = d.path("subaccount_code").asText(r.existingAccountId());
        String last4 = r.accountNumber().length() > 4 ? r.accountNumber().substring(r.accountNumber().length() - 4) : r.accountNumber();
        return new AccountLink(code, null, true, true, d.path("settlement_bank").asText(null), last4, accountName);
    }

    @Override
    public ProviderPayment createPayment(PaymentRequest r) {
        String reference = "plug_" + r.paymentId().toString().replace("-", "");
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("email", r.customerEmail());
        body.put("amount", r.amount());
        body.put("currency", r.currency());
        body.put("reference", reference);
        body.put("callback_url", r.returnUrl());
        body.put("subaccount", r.accountId());
        body.put("bearer", "subaccount");
        if (r.applicationFee() > 0) body.put("transaction_charge", r.applicationFee());
        body.put("metadata", r.metadata());
        JsonNode res = http.post().uri("/transaction/initialize").contentType(MediaType.APPLICATION_JSON).body(body)
            .retrieve().body(JsonNode.class);
        JsonNode d = res.path("data");
        return new ProviderPayment(reference, d.path("access_code").asText(null), d.path("authorization_url").asText(), "requires_action");
    }

    @Override
    public ProviderRefund refund(RefundRequest r) {
        JsonNode res = http.post().uri("/refund").contentType(MediaType.APPLICATION_JSON)
            .body(Map.of("transaction", r.paymentRef(), "amount", r.amount(), "merchant_note", r.reason() == null ? "Refund" : r.reason()))
            .retrieve().body(JsonNode.class);
        JsonNode d = res.path("data");
        // Paystack refund events carry the transaction reference, not our refund id; keep its id to match on.
        return new ProviderRefund(d.path("id").asText(r.refundId().toString()), d.path("status").asText("pending"));
    }

    @Override
    public boolean verifyWebhook(String rawBody, Map<String, String> headers) {
        String sig = headers.get("x-paystack-signature");
        if (sig == null || secret == null || secret.isBlank()) return false;
        return MessageDigest.isEqual(hmacSha512(rawBody).getBytes(StandardCharsets.UTF_8), sig.toLowerCase().getBytes(StandardCharsets.UTF_8));
    }

    String hmacSha512(String body) {
        try {
            Mac mac = Mac.getInstance("HmacSHA512");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
            return HexFormat.of().formatHex(mac.doFinal(body.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @Override
    public ProviderEvent parseEvent(String rawBody) {
        JsonNode root;
        try {
            root = mapper.readTree(rawBody);
        } catch (Exception e) {
            throw new IllegalArgumentException("unreadable Paystack event", e);
        }
        String event = root.path("event").asText();
        JsonNode d = root.path("data");
        String eventId = event + ":" + d.path("id").asText() + ":" + d.path("status").asText();
        Map<String, String> meta = metadata(d.path("metadata"));
        return switch (event) {
            case "charge.success" -> new ProviderEvent(eventId, event, EventKind.payment_succeeded, d.path("reference").asText(),
                d.path("id").asText(), d.path("amount").asLong(), d.path("currency").asText(), d.path("fees").isMissingNode() ? null : d.path("fees").asLong(),
                channel(d.path("channel").asText()), null, null, null, null, null, null, null, null, null, null, null, null, null, null, meta);
            case "charge.failed" -> new ProviderEvent(eventId, event, EventKind.payment_failed, d.path("reference").asText(), null, null,
                null, null, null, d.path("gateway_response").asText("failed"), null, null, null, null, null, null, null, null, null, null, null, null, null, meta);
            case "refund.processed", "refund.failed" -> new ProviderEvent(eventId, event,
                event.equals("refund.processed") ? EventKind.refund_succeeded : EventKind.refund_failed,
                d.path("transaction_reference").asText(null), null, d.path("amount").asLong(), d.path("currency").asText(null), null, null, null,
                d.path("id").asText(), null, null, null, null, null, null, null, null, null, null, null, null, meta);
            case "transfer.success", "transfer.failed" -> new ProviderEvent(eventId, event, EventKind.payout_updated, null, null,
                d.path("amount").asLong(), d.path("currency").asText(null), null, null, null, null, null,
                d.path("recipient").path("details").path("account_number").asText(null), null, null, null, null,
                d.path("transfer_code").asText(), event.equals("transfer.success") ? "paid" : "failed", Instant.now(), null, null, null, meta);
            case "subscription.create", "subscription.not_renew", "subscription.disable", "invoice.payment_failed" -> {
                String status = switch (event) {
                    case "subscription.create" -> "active";
                    case "invoice.payment_failed" -> "past_due";
                    default -> "cancelled";
                };
                JsonNode sub = d.has("subscription") ? d.path("subscription") : d;
                String next = sub.path("next_payment_date").asText(null);
                yield new ProviderEvent(eventId, event, EventKind.subscription_updated, null, null, null, null, null, null, null,
                    null, null, null, null, null, null, null, null, null, null, sub.path("subscription_code").asText(), status,
                    next == null || next.isBlank() || next.equals("null") ? null : Instant.parse(next), meta);
            }
            default -> ProviderEvent.ignored(eventId, event);
        };
    }

    private static String channel(String c) {
        return switch (c) {
            case "bank", "bank_transfer", "ussd" -> "bank_transfer";
            case "mobile_money" -> "mobile_money";
            default -> "card";
        };
    }

    private static Map<String, String> metadata(JsonNode n) {
        Map<String, String> out = new HashMap<>();
        if (n != null && n.isObject()) n.fields().forEachRemaining(e -> out.put(e.getKey(), e.getValue().asText()));
        return out;
    }

    @Override
    public ProviderPayment createSubscription(SubscriptionRequest r) {
        JsonNode plan = http.post().uri("/plan").contentType(MediaType.APPLICATION_JSON)
            .body(Map.of("name", r.name(), "amount", r.amount(), "currency", r.currency(),
                "interval", "week".equals(r.interval()) ? "weekly" : "monthly"))
            .retrieve().body(JsonNode.class);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("email", r.customerEmail());
        body.put("amount", r.amount());
        body.put("currency", r.currency());
        body.put("plan", plan.path("data").path("plan_code").asText());
        body.put("callback_url", r.returnUrl());
        body.put("metadata", r.metadata());
        if (r.accountId() != null) body.put("subaccount", r.accountId());
        JsonNode res = http.post().uri("/transaction/initialize").contentType(MediaType.APPLICATION_JSON).body(body)
            .retrieve().body(JsonNode.class);
        return new ProviderPayment(res.path("data").path("reference").asText(), null, res.path("data").path("authorization_url").asText(), "requires_action");
    }

    @Override
    public void cancelSubscription(String subscriptionId) {
        JsonNode sub = http.get().uri("/subscription/{code}", subscriptionId).retrieve().body(JsonNode.class);
        http.post().uri("/subscription/disable").contentType(MediaType.APPLICATION_JSON)
            .body(Map.of("code", subscriptionId, "token", sub.path("data").path("email_token").asText()))
            .retrieve().toBodilessEntity();
    }

    @Override
    public List<Bank> banks(String country) {
        String c = "NG".equals(country) ? "nigeria" : "ghana";
        JsonNode res = http.get().uri(u -> u.path("/bank").queryParam("country", c).queryParam("perPage", 200).build())
            .retrieve().body(JsonNode.class);
        java.util.ArrayList<Bank> out = new java.util.ArrayList<>();
        res.path("data").forEach(b -> out.add(new Bank(b.path("code").asText(), b.path("name").asText())));
        return out;
    }

}
