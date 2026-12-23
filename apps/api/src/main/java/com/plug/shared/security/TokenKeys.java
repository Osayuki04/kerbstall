package com.plug.shared.security;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWK;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.KeyUse;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.text.ParseException;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * The key the API signs access tokens with (RS256). Production reads it from {@code AUTH_SIGNING_KEY}; a local run
 * generates one and keeps it in {@code plug.auth.key-file}. The public half is served at /.well-known/jwks.json.
 */
@Component
public class TokenKeys {
    private static final Logger log = LoggerFactory.getLogger(TokenKeys.class);
    private final RSAKey key;

    public TokenKeys(AuthProperties props) {
        this.key = load(props);
    }

    static RSAKey load(AuthProperties props) {
        try {
            if (props.signingKey() != null && !props.signingKey().isBlank()) return parse(props.signingKey().trim());
            if (!props.generateKey()) {
                throw new IllegalStateException("AUTH_SIGNING_KEY is not set. Generate one with: ./gradlew authKey");
            }
            if (props.keyFile() != null && !props.keyFile().isBlank()) {
                Path file = Path.of(props.keyFile());
                if (Files.exists(file)) return parse(Files.readString(file, StandardCharsets.UTF_8));
                RSAKey fresh = generate();
                Files.createDirectories(file.toAbsolutePath().getParent());
                Files.writeString(file, fresh.toJSONString(), StandardCharsets.UTF_8);
                log.info("Generated a local token signing key at {}", file.toAbsolutePath());
                return fresh;
            }
            return generate();
        } catch (IOException | ParseException | JOSEException e) {
            throw new IllegalStateException("Could not load the token signing key", e);
        }
    }

    private static RSAKey parse(String json) throws ParseException {
        JWK jwk = JWK.parse(json);
        if (!(jwk instanceof RSAKey rsa) || !rsa.isPrivate()) {
            throw new IllegalStateException("The token signing key must be a private RSA JWK");
        }
        return rsa;
    }

    public static RSAKey generate() throws JOSEException {
        return new RSAKeyGenerator(2048).keyUse(KeyUse.SIGNATURE).algorithm(JWSAlgorithm.RS256)
            .keyIDFromThumbprint(true).generate();
    }

    public String sign(JWTClaimsSet claims) {
        try {
            SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(key.getKeyID()).build(), claims);
            jwt.sign(new RSASSASigner(key));
            return jwt.serialize();
        } catch (JOSEException e) {
            throw new IllegalStateException(e);
        }
    }

    public java.security.interfaces.RSAPublicKey publicKey() {
        try {
            return key.toRSAPublicKey();
        } catch (JOSEException e) {
            throw new IllegalStateException(e);
        }
    }

    public Map<String, Object> jwks() { return new JWKSet(key.toPublicJWK()).toJSONObject(); }
}
