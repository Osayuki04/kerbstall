package com.plug.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.plug.IntegrationTest;
import com.plug.identity.app.AuthService;
import com.plug.identity.app.SupabaseTokenVerifier;
import com.plug.shared.error.ApiException;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPublicKey;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;

/** Google and Microsoft sign-in: a Supabase token becomes a Kerbstall session, linked to one account. */
@Import(OAuthTest.FakeSupabase.class)
class OAuthTest extends IntegrationTest {
    static final KeyPair KEYS = keys();

    static KeyPair keys() {
        try {
            KeyPairGenerator g = KeyPairGenerator.getInstance("RSA");
            g.initialize(2048);
            return g.generateKeyPair();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @TestConfiguration
    static class FakeSupabase {
        @Bean
        @Primary
        SupabaseTokenVerifier testSupabaseTokenVerifier() {
            return new SupabaseTokenVerifier(NimbusJwtDecoder.withPublicKey((RSAPublicKey) KEYS.getPublic()).build());
        }
    }

    @Autowired AuthService auth;
    @Autowired JdbcClient jdbc;

    static String token(String sub, String provider, String email, boolean verified, String name) throws Exception {
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
            .subject(sub).audience("authenticated").issueTime(new Date()).expirationTime(Date.from(Instant.now().plusSeconds(600)))
            .claim("email", email)
            .claim("app_metadata", Map.of("provider", provider, "providers", List.of(provider)))
            .claim("user_metadata", Map.of("full_name", name, "email_verified", verified))
            .build();
        SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.RS256), claims);
        jwt.sign(new RSASSASigner(KEYS.getPrivate()));
        return jwt.serialize();
    }

    @Test
    void aNewGoogleUserGetsAnAccountAndSignsInToTheSameOneNextTime() throws Exception {
        String sub = UUID.randomUUID().toString();
        String email = "ada." + sub.substring(0, 6) + "@example.com";
        var first = auth.oauth(token(sub, "google", email, true, "Ada Lovelace"), "test");
        assertThat(first.created()).isTrue();
        var user = jdbc.sql("SELECT username, name, email, password_hash FROM app_user WHERE id = ?").param(first.tokens().userId()).query().singleRow();
        assertThat((String) user.get("username")).startsWith("ada.");
        assertThat(user.get("name")).isEqualTo("Ada Lovelace");
        assertThat(user.get("password_hash")).isNull();

        var again = auth.oauth(token(sub, "google", email, true, "Ada Lovelace"), "test");
        assertThat(again.created()).isFalse();
        assertThat(again.tokens().userId()).isEqualTo(first.tokens().userId());
    }

    @Test
    void aVerifiedEmailLinksToTheExistingAccount_anUnverifiedOneDoesNot() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 6);
        var existing = auth.signUp(new AuthService.SignUp("grace" + suffix, "grace" + suffix + "@example.com", "long-enough-pw-1", "Grace", null, null), "test");

        var microsoft = auth.oauth(token(UUID.randomUUID().toString(), "azure", "grace" + suffix + "@example.com", true, "Grace H"), "test");
        assertThat(microsoft.created()).isFalse();
        assertThat(microsoft.tokens().userId()).isEqualTo(existing.userId());

        assertThatThrownBy(() -> auth.oauth(token(UUID.randomUUID().toString(), "azure", "GRACE" + suffix + "@example.com", false, "Not Grace"), "test"))
            .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("email-taken"));
    }

    @Test
    void aForgedTokenIsRefused() {
        assertThatThrownBy(() -> auth.oauth("not.a.token", "test"))
            .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("bad-oauth-token"));
    }
}
