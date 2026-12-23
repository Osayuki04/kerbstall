package com.plug.identity.api;

import com.plug.identity.app.VerificationService;
import io.swagger.v3.oas.annotations.Hidden;
import java.net.URI;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** The sandbox ID check page: approves the check and sends the user back to the app. */
@RestController
@Profile("fake-identity")
@Hidden
class DevIdentityController {
    private final VerificationService verifications;

    DevIdentityController(VerificationService verifications) { this.verifications = verifications; }

    @GetMapping(value = "/v1/dev/identity/{provider}/{ref}", produces = MediaType.TEXT_HTML_VALUE)
    ResponseEntity<String> complete(@PathVariable String provider, @PathVariable String ref,
                                    @RequestParam(defaultValue = "approved") String outcome,
                                    @RequestParam(name = "return", required = false) String returnUrl) {
        verifications.applyProviderWebhook(provider, "{\"ref\":\"" + ref.replaceAll("[^A-Za-z0-9_:-]", "") + "\",\"outcome\":\""
            + (outcome.matches("approved|rejected|needs_info") ? outcome : "approved") + "\"}", Map.of());
        if (returnUrl != null && !returnUrl.isBlank()) {
            return ResponseEntity.status(HttpStatus.FOUND).location(URI.create(returnUrl)).build();
        }
        return ResponseEntity.ok("<!doctype html><title>Kerbstall ID check</title><body style=\"font-family:sans-serif;padding:32px\">"
            + "<h1>ID check finished</h1><p>Sandbox result: " + outcome + ". You can go back to the app.</p></body>");
    }
}
