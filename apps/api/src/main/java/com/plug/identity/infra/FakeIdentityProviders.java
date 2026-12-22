package com.plug.identity.infra;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.identity.app.IdentityCheckProvider;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

/**
 * Sandbox identity checks for local development and tests. The URL opens a page on the API that finishes the
 * check, so the whole sign-up flow can be clicked through without Stripe or Smile ID keys.
 */
@Configuration
@Profile("fake-identity")
class FakeIdentityProviders {

    @Bean IdentityCheckProvider fakeStripeIdentity(@Value("${plug.public-api-url}") String api, ObjectMapper m) { return new Fake("stripe_identity", api, m); }
    @Bean IdentityCheckProvider fakeSmileId(@Value("${plug.public-api-url}") String api, ObjectMapper m) { return new Fake("smile_id", api, m); }

    static final class Fake implements IdentityCheckProvider {
        private final String name;
        private final String api;
        private final ObjectMapper mapper;

        Fake(String name, String api, ObjectMapper mapper) {
            this.name = name;
            this.api = api;
            this.mapper = mapper;
        }

        @Override public String name() { return name; }

        @Override
        public Session start(UUID userId, UUID businessId, String country, String returnUrl) {
            String ref = "fake_" + name + "_" + UUID.randomUUID();
            return new Session(ref, api + "/v1/dev/identity/" + name + "/" + ref + "?return=" + java.net.URLEncoder.encode(returnUrl, java.nio.charset.StandardCharsets.UTF_8), "fake_secret_" + ref);
        }

        @Override
        public Optional<Result> parseWebhook(String rawBody, Map<String, String> headers) {
            try {
                JsonNode n = mapper.readTree(rawBody);
                return Optional.of(new Result(n.path("ref").asText(), Outcome.valueOf(n.path("outcome").asText("approved")), null));
            } catch (Exception e) {
                throw new IllegalArgumentException(e);
            }
        }
    }
}
