package com.plug.identity.api;

import com.plug.identity.app.VerificationService;
import io.swagger.v3.oas.annotations.Hidden;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Hidden
class IdentityWebhookController {
    private final VerificationService verifications;

    IdentityWebhookController(VerificationService verifications) { this.verifications = verifications; }

    @PostMapping("/v1/webhooks/stripe-identity")
    ResponseEntity<Void> stripe(@RequestBody String body, @RequestHeader Map<String, String> headers) {
        return handle("stripe_identity", body, headers);
    }

    @PostMapping("/v1/webhooks/smile-id")
    ResponseEntity<Void> smile(@RequestBody String body, @RequestHeader Map<String, String> headers) {
        return handle("smile_id", body, headers);
    }

    private ResponseEntity<Void> handle(String provider, String body, Map<String, String> headers) {
        try {
            verifications.applyProviderWebhook(provider, body, com.plug.shared.web.Headers.lower(headers));
            return ResponseEntity.ok().build();
        } catch (SecurityException e) {
            return ResponseEntity.badRequest().build();
        }
    }
}
