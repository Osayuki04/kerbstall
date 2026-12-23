package com.plug.payments.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.payments.app.PaymentService;
import com.plug.payments.infra.FakePaymentProviders;
import io.swagger.v3.oas.annotations.Hidden;
import java.net.URI;
import java.util.HashMap;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Sandbox checkout used with the fake payment providers. "Succeed" and "Fail" send a signed webhook through the
 * real webhook pipeline, exactly as Stripe, Paystack or Flutterwave would.
 */
@RestController
@Profile("fake-payments")
@Hidden
public class DevPaymentsController {
    private final PaymentService payments;
    private final ObjectMapper mapper;

    public DevPaymentsController(PaymentService payments, ObjectMapper mapper) {
        this.payments = payments;
        this.mapper = mapper;
    }

    private PaymentService.WebhookResult send(String provider, String body) {
        return payments.handleWebhook(provider, body, Map.of(FakePaymentProviders.SIGNATURE_HEADER, FakePaymentProviders.sign(body)));
    }

    @PostMapping("/v1/dev/payments/{provider}/{ref}/succeed")
    public Map<String, Object> succeed(@PathVariable String provider, @PathVariable String ref,
                                       @RequestParam(defaultValue = "card") String method) {
        String body = FakePaymentProviders.event(mapper, "payment.succeeded", Map.of("ref", ref, "method", method));
        return Map.of("result", send(provider, body), "event", body);
    }

    @PostMapping("/v1/dev/payments/{provider}/{ref}/fail")
    public Map<String, Object> fail(@PathVariable String provider, @PathVariable String ref) {
        String body = FakePaymentProviders.event(mapper, "payment.failed", Map.of("ref", ref, "reason", "card_declined"));
        return Map.of("result", send(provider, body));
    }

    @GetMapping(value = "/v1/dev/payments/{provider}/{ref}/checkout", produces = MediaType.TEXT_HTML_VALUE)
    public String checkout(@PathVariable String provider, @PathVariable String ref, @RequestParam(name = "return", defaultValue = "") String ret) {
        String safeRef = ref.replaceAll("[^A-Za-z0-9_]", "");
        String safeProvider = provider.replaceAll("[^a-z]", "");
        return """
            <!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Test checkout</title>
            <style>body{font-family:system-ui;background:#FFFFFF;color:#0B0B0B;padding:32px;max-width:420px;margin:auto}
            button{height:52px;border-radius:10px;border:0;width:100%%;font-size:16px;margin-top:12px}
            .pay{background:#0B0B0B;color:#fff}.fail{background:#fff;border:1px solid #CFCFCC}</style></head><body>
            <h1>Test checkout</h1><p>This is the %s sandbox. No money moves.</p>
            <form method="post" action="/v1/dev/payments/%s/%s/complete?return=%s"><button class="pay" name="outcome" value="succeed" data-testid="test-pay">Pay now</button>
            <button class="fail" name="outcome" value="fail">Decline</button></form></body></html>
            """.formatted(safeProvider, safeProvider, safeRef, java.net.URLEncoder.encode(ret, java.nio.charset.StandardCharsets.UTF_8));
    }

    @PostMapping("/v1/dev/payments/{provider}/{ref}/complete")
    public ResponseEntity<Void> complete(@PathVariable String provider, @PathVariable String ref,
                                         @RequestParam(defaultValue = "succeed") String outcome,
                                         @RequestParam(name = "return", defaultValue = "") String ret) {
        if ("fail".equals(outcome)) fail(provider, ref); else succeed(provider, ref, "card");
        if (ret.isBlank()) return ResponseEntity.ok().build();
        return ResponseEntity.status(HttpStatus.SEE_OTHER).location(URI.create(ret)).build();
    }

    @GetMapping("/v1/dev/subscriptions/{provider}/{ref}/checkout")
    public ResponseEntity<String> subscribe(@PathVariable String provider, @PathVariable String ref,
                                            @RequestParam Map<String, String> params) {
        Map<String, Object> meta = new HashMap<>();
        params.forEach((k, v) -> { if (k.startsWith("m_")) meta.put(k.substring(2), v); });
        String body = FakePaymentProviders.event(mapper, "subscription.updated",
            Map.of("subscriptionId", ref, "status", "active", "metadata", meta));
        send(provider, body);
        String ret = params.getOrDefault("return", "");
        if (ret.isBlank()) return ResponseEntity.ok("Subscribed (sandbox)");
        return ResponseEntity.status(HttpStatus.SEE_OTHER).location(URI.create(ret)).build();
    }

    @PostMapping("/v1/dev/webhooks/replay")
    public Map<String, Integer> replay() { return Map.of("replayed", (int) payments.replayUnprocessed(500).stream().filter(r -> r.outcome().equals("processed")).count()); }
}
