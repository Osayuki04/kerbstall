package com.plug.identity.infra;

import com.plug.identity.app.SupabaseTokenVerifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;

/** Supabase's signing keys are fetched from its JWKS on first use and cached, so the API starts without reaching Supabase. */
@Configuration
public class SupabaseAuthConfig {
    @Bean
    SupabaseTokenVerifier supabaseTokenVerifier(@Value("${plug.supabase.url}") String url) {
        String base = url.replaceAll("/+$", "") + "/auth/v1";
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSetUri(base + "/.well-known/jwks.json")
            .jwsAlgorithms(a -> { a.add(SignatureAlgorithm.ES256); a.add(SignatureAlgorithm.RS256); })
            .build();
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
            JwtValidators.createDefaultWithIssuer(base),
            jwt -> jwt.getAudience() != null && jwt.getAudience().contains("authenticated")
                ? OAuth2TokenValidatorResult.success()
                : OAuth2TokenValidatorResult.failure(new org.springframework.security.oauth2.core.OAuth2Error("invalid_token", "Not a signed-in Supabase user", null))));
        return new SupabaseTokenVerifier(decoder);
    }
}
