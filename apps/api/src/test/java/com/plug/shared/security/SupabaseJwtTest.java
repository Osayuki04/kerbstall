package com.plug.shared.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.ECDSASigner;
import com.nimbusds.jose.jwk.Curve;
import com.nimbusds.jose.jwk.ECKey;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.gen.ECKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;

/** Supabase projects sign access tokens with ES256 and publish the key as a JWKS. */
class SupabaseJwtTest {
    static final String ISSUER = "https://example.supabase.co/auth/v1";
    HttpServer server;
    ECKey key;
    JwtDecoder decoder;

    @BeforeEach
    void start() throws Exception {
        key = new ECKeyGenerator(Curve.P_256).keyID("supabase-key").generate();
        byte[] jwks = new JWKSet(key.toPublicJWK()).toString().getBytes(StandardCharsets.UTF_8);
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/auth/v1/.well-known/jwks.json", ex -> {
            ex.getResponseHeaders().add("Content-Type", "application/json");
            ex.sendResponseHeaders(200, jwks.length);
            ex.getResponseBody().write(jwks);
            ex.close();
        });
        server.start();
        decoder = SecurityConfig.supabaseDecoder(
            "http://127.0.0.1:" + server.getAddress().getPort() + "/auth/v1/.well-known/jwks.json", ISSUER);
    }

    @AfterEach
    void stop() { server.stop(0); }

    String token(ECKey signer, String issuer, String audience) throws Exception {
        var claims = new JWTClaimsSet.Builder().subject("6b1c2d3e-0000-4000-8000-000000000001").issuer(issuer)
            .audience(List.of(audience)).claim("role", "authenticated").claim("phone", "447700900101")
            .issueTime(new Date()).expirationTime(Date.from(Instant.now().plusSeconds(3600))).build();
        var jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.ES256).keyID(signer.getKeyID()).build(), claims);
        jwt.sign(new ECDSASigner(signer));
        return jwt.serialize();
    }

    @Test
    void acceptsAnEs256TokenFromTheProject() throws Exception {
        assertThat(decoder.decode(token(key, ISSUER, "authenticated")).getSubject()).isEqualTo("6b1c2d3e-0000-4000-8000-000000000001");
    }

    @Test
    void rejectsAnotherKeyAnotherIssuerOrTheAnonAudience() throws Exception {
        ECKey stranger = new ECKeyGenerator(Curve.P_256).keyID("supabase-key").generate();
        assertThatThrownBy(() -> decoder.decode(token(stranger, ISSUER, "authenticated"))).isInstanceOf(JwtException.class);
        assertThatThrownBy(() -> decoder.decode(token(key, "https://other.supabase.co/auth/v1", "authenticated"))).isInstanceOf(JwtException.class);
        assertThatThrownBy(() -> decoder.decode(token(key, ISSUER, "anon"))).isInstanceOf(JwtException.class);
    }
}
