package com.plug.identity.app;

import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** ID document + selfie checks: Stripe Identity (GB) and Smile ID (NG, GH). */
public interface IdentityCheckProvider {
    /** "stripe_identity" or "smile_id". */
    String name();

    /** Starts a check. The app opens {@code url} (or uses {@code clientSecret} with the native SDK). */
    Session start(UUID userId, UUID businessId, String country, String returnUrl);

    /** Verifies the signature and reads the result. Empty for events we ignore. */
    Optional<Result> parseWebhook(String rawBody, Map<String, String> headers);

    record Session(String providerRef, String url, String clientSecret) {}

    record Result(String providerRef, Outcome outcome, String reason) {}

    enum Outcome { approved, rejected, needs_info, processing }
}
