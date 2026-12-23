package com.plug.shared.security;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Sign-in settings.
 *
 * @param signingKey private key for access tokens, as a JWK (JSON). Required outside local and test.
 * @param keyFile    where a local run keeps the key it generates when {@code signingKey} is empty, so a restart
 *                   does not sign everyone out. Empty means keep it in memory only (tests).
 */
@ConfigurationProperties("plug.auth")
public record AuthProperties(
    String signingKey,
    String keyFile,
    @DefaultValue("plug") String issuer,
    @DefaultValue("PT15M") Duration accessTtl,
    @DefaultValue("P30D") Duration refreshTtl,
    @DefaultValue("PT30M") Duration resetTtl,
    @DefaultValue("false") boolean generateKey) {

    public static final String AUDIENCE = "plug-api";
}
