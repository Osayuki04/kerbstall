package com.plug.payments.api;

import com.plug.payments.app.PaymentService;
import io.swagger.v3.oas.annotations.Hidden;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

/**
 * Payment webhooks: /v1/webhooks/stripe, /v1/webhooks/paystack, /v1/webhooks/flutterwave.
 * 400 for a bad signature (the provider should not retry), 500 if processing failed (the provider retries).
 */
@RestController
@Hidden
public class WebhookController {
    private final PaymentService payments;

    public WebhookController(PaymentService payments) { this.payments = payments; }

    @PostMapping("/v1/webhooks/{provider:stripe|paystack|flutterwave}")
    public ResponseEntity<Map<String, String>> receive(@PathVariable String provider, @RequestBody String body,
                                                       @RequestHeader Map<String, String> headers) {
        try {
            return ResponseEntity.ok(Map.of("result", payments.handleWebhook(provider, body, com.plug.shared.web.Headers.lower(headers)).name()));
        } catch (SecurityException e) {
            return ResponseEntity.badRequest().body(Map.of("result", "invalid_signature"));
        }
    }
}
