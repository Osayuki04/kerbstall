package com.plug.identity.infra;

import com.plug.identity.app.IdentityCheckProvider;
import com.stripe.StripeClient;
import com.stripe.exception.SignatureVerificationException;
import com.stripe.exception.StripeException;
import com.stripe.model.Event;
import com.stripe.model.identity.VerificationSession;
import com.stripe.net.Webhook;
import com.stripe.param.identity.VerificationSessionCreateParams;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/** Stripe Identity for the UK: document check with a matching selfie. */
@Component
@Profile("!fake-identity")
class StripeIdentityProvider implements IdentityCheckProvider {
    private final StripeClient stripe;
    private final String webhookSecret;
    private final boolean enabled;

    StripeIdentityProvider(@Value("${plug.payments.stripe.secret-key}") String key,
                           @Value("${plug.payments.stripe.api-base}") String apiBase,
                           @Value("${STRIPE_IDENTITY_WEBHOOK_SECRET:${plug.payments.stripe.webhook-secret}}") String webhookSecret,
                           @Value("${plug.identity.stripe-identity-enabled}") boolean enabled) {
        this.stripe = StripeClient.builder().setApiKey(key).setApiBase(apiBase).build();
        this.webhookSecret = webhookSecret;
        this.enabled = enabled;
    }

    @Override public String name() { return "stripe_identity"; }

    @Override
    public Session start(UUID userId, UUID businessId, String country, String returnUrl) {
        if (!enabled) throw new IllegalStateException("Stripe Identity is disabled (STRIPE_IDENTITY_ENABLED=false)");
        try {
            VerificationSession s = stripe.identity().verificationSessions().create(VerificationSessionCreateParams.builder()
                .setType(VerificationSessionCreateParams.Type.DOCUMENT)
                .setOptions(VerificationSessionCreateParams.Options.builder()
                    .setDocument(VerificationSessionCreateParams.Options.Document.builder()
                        .setRequireMatchingSelfie(true)
                        .setRequireLiveCapture(true)
                        .build())
                    .build())
                .setReturnUrl(returnUrl)
                .putMetadata("user_id", userId.toString())
                .putMetadata("business_id", businessId.toString())
                .build());
            return new Session(s.getId(), s.getUrl(), s.getClientSecret());
        } catch (StripeException e) {
            throw new IllegalStateException("Stripe Identity session failed: " + e.getCode(), e);
        }
    }

    @Override
    public Optional<Result> parseWebhook(String rawBody, Map<String, String> headers) {
        Event event;
        try {
            event = Webhook.constructEvent(rawBody, headers.get("stripe-signature"), webhookSecret);
        } catch (SignatureVerificationException e) {
            throw new SecurityException("bad Stripe signature");
        }
        if (!event.getType().startsWith("identity.verification_session.")) return Optional.empty();
        VerificationSession s;
        try {
            s = (VerificationSession) event.getDataObjectDeserializer().deserializeUnsafe();
        } catch (com.stripe.exception.EventDataObjectDeserializationException e) {
            throw new IllegalArgumentException("unreadable Stripe Identity event", e);
        }
        Outcome outcome = switch (event.getType()) {
            case "identity.verification_session.verified" -> Outcome.approved;
            case "identity.verification_session.requires_input" -> Outcome.needs_info;
            case "identity.verification_session.canceled" -> Outcome.rejected;
            default -> Outcome.processing;
        };
        String reason = s.getLastError() == null ? null : s.getLastError().getReason();
        return Optional.of(new Result(s.getId(), outcome, reason));
    }
}
