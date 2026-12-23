package com.plug.shared.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nimbusds.jwt.JWTClaimsSet;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;

/** Only access tokens this API signed, for this API, unexpired, get through. */
class AccessTokenTest {
    static AuthProperties props(String key, String file, boolean generate) {
        return new AuthProperties(key, file, "plug", Duration.ofMinutes(15), Duration.ofDays(30), Duration.ofMinutes(30), generate);
    }

    final TokenKeys keys = new TokenKeys(props(null, null, true));
    final JwtDecoder decoder = SecurityConfig.decoder(keys, "plug");

    static JWTClaimsSet.Builder claims() {
        Instant now = Instant.now();
        return new JWTClaimsSet.Builder().issuer("plug").audience(AuthProperties.AUDIENCE).subject("8d0f6c64-6f43-4d1b-9a35-0b7f7c1d2e3f")
            .issueTime(Date.from(now)).expirationTime(Date.from(now.plusSeconds(900))).claim("typ", "access");
    }

    @Test
    void acceptsItsOwnAccessTokens() {
        assertThat(decoder.decode(keys.sign(claims().build())).getSubject()).isEqualTo("8d0f6c64-6f43-4d1b-9a35-0b7f7c1d2e3f");
    }

    @Test
    void rejectsTokensSignedWithAnotherKey() {
        TokenKeys other = new TokenKeys(props(null, null, true));
        assertThatThrownBy(() -> decoder.decode(other.sign(claims().build()))).isInstanceOf(JwtException.class);
    }

    @Test
    void rejectsTheWrongIssuerAudienceOrType() {
        assertThatThrownBy(() -> decoder.decode(keys.sign(claims().issuer("https://example.supabase.co/auth/v1").build())))
            .isInstanceOf(JwtException.class);
        assertThatThrownBy(() -> decoder.decode(keys.sign(claims().audience("authenticated").build()))).isInstanceOf(JwtException.class);
        assertThatThrownBy(() -> decoder.decode(keys.sign(claims().claim("typ", "refresh").build()))).isInstanceOf(JwtException.class);
    }

    @Test
    void rejectsExpiredTokens() {
        Instant past = Instant.now().minusSeconds(3600);
        assertThatThrownBy(() -> decoder.decode(keys.sign(claims().issueTime(Date.from(past))
            .expirationTime(Date.from(past.plusSeconds(900))).build()))).isInstanceOf(JwtException.class);
    }

    @Test
    void aLocalKeyIsKeptAcrossRestarts(@TempDir Path dir) throws Exception {
        String file = dir.resolve("key.json").toString();
        TokenKeys first = new TokenKeys(props(null, file, true));
        TokenKeys second = new TokenKeys(props(null, file, true));
        assertThat(second.jwks()).isEqualTo(first.jwks());
        assertThat(Files.readString(Path.of(file))).contains("\"d\"");
        // A configured key wins over the file.
        TokenKeys configured = new TokenKeys(props(Files.readString(Path.of(file)), null, false));
        assertThat(configured.jwks()).isEqualTo(first.jwks());
    }

    @Test
    void refusesToStartWithoutAKeyWhereOneIsRequired() {
        assertThatThrownBy(() -> new TokenKeys(props("", null, false))).hasMessageContaining("AUTH_SIGNING_KEY");
        assertThatThrownBy(() -> new TokenKeys(props(keys.jwks().toString(), null, false))).isInstanceOf(IllegalStateException.class);
    }
}
