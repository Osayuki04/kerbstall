package com.plug.shared.security;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.stereotype.Component;

/**
 * Stand-in for Supabase Auth in the "dev-auth" profile (local and test). Issues RS256 tokens shaped like Supabase's
 * (sub, aud=authenticated, phone, email, role) and serves the public key as a JWKS, so the rest of the API is unchanged.
 */
@Component
@Profile("dev-auth")
public class DevAuth {
    public static final String DEV_OTP = "000000";
    private final RSAKey key;

    public DevAuth() {
        try {
            key = new RSAKeyGenerator(2048).keyID("plug-dev").generate();
        } catch (JOSEException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Stable user id for a phone number, so signing in twice gives the same account. */
    public static UUID userIdForPhone(String phone) {
        return UUID.nameUUIDFromBytes(("phone:" + phone).getBytes(StandardCharsets.UTF_8));
    }

    public static UUID userIdForEmail(String email) {
        return UUID.nameUUIDFromBytes(("email:" + email.toLowerCase()).getBytes(StandardCharsets.UTF_8));
    }

    public String issue(UUID userId, String phone, String email) {
        try {
            Instant now = Instant.now();
            JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .subject(userId.toString())
                .audience(List.of("authenticated"))
                .issuer("plug-dev")
                .issueTime(Date.from(now))
                .expirationTime(Date.from(now.plusSeconds(7 * 24 * 3600)))
                .claim("role", "authenticated")
                .claim("phone", phone == null ? "" : phone)
                .claim("email", email == null ? "" : email)
                .build();
            SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(key.getKeyID()).build(), claims);
            jwt.sign(new RSASSASigner(key));
            return jwt.serialize();
        } catch (JOSEException e) {
            throw new IllegalStateException(e);
        }
    }

    public Map<String, Object> jwks() { return new JWKSet(key.toPublicJWK()).toJSONObject(); }

    public JwtDecoder decoder() {
        try {
            return NimbusJwtDecoder.withPublicKey(key.toRSAPublicKey()).build();
        } catch (JOSEException e) {
            throw new IllegalStateException(e);
        }
    }
}
