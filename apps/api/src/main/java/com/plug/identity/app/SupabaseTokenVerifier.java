package com.plug.identity.app;

import com.plug.shared.error.ApiException;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;

/**
 * Checks a Supabase Auth access token (from Google or Microsoft sign-in) and reads who it is for. The token is only
 * used once, to get a Kerbstall session; nothing else in the API accepts Supabase tokens.
 */
public class SupabaseTokenVerifier {
    public record Identity(String subject, String provider, String email, boolean emailVerified, String name, String avatarUrl) {}

    private final JwtDecoder decoder;

    public SupabaseTokenVerifier(JwtDecoder decoder) { this.decoder = decoder; }

    public Identity verify(String token) {
        Jwt jwt;
        try {
            jwt = decoder.decode(token);
        } catch (JwtException e) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "bad-oauth-token", "That sign-in did not work. Try again.");
        }
        Map<String, Object> app = jwt.getClaimAsMap("app_metadata");
        Map<String, Object> user = jwt.getClaimAsMap("user_metadata");
        String provider = app == null ? null : (String) app.get("provider");
        String email = jwt.getClaimAsString("email");
        // Google only hands over verified addresses; for others Supabase records whether the provider verified it.
        boolean verified = "google".equals(provider) || (user != null && Boolean.TRUE.equals(user.get("email_verified")));
        String name = user == null ? null : first(user, "full_name", "name");
        String avatar = user == null ? null : first(user, "avatar_url", "picture");
        return new Identity(jwt.getSubject(), provider, email == null || email.isBlank() ? null : email, verified, name, avatar);
    }

    private static String first(Map<String, Object> m, String... keys) {
        for (String k : keys) if (m.get(k) instanceof String s && !s.isBlank()) return s;
        return null;
    }
}
