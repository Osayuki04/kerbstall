package com.plug.connect.app;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The sign-in that lets an AI app (Claude, ChatGPT and others) design one business's site through the MCP connector.
 * <ul>
 *   <li>OAuth 2.1 with PKCE (S256 only). Apps register themselves (RFC 7591) as public clients with no secret.</li>
 *   <li>The person approves on the Kerbstall website and picks one business; the tokens only ever reach that
 *       business's site, and only through {@code /mcp}. They are not API tokens.</li>
 *   <li>Access tokens live an hour, refresh tokens 30 days. Both are random, stored only as SHA-256 hashes, and both
 *       are replaced on every refresh. A revoked connection stops working at once.</li>
 * </ul>
 */
@Service
public class OAuthService {
    public static final Duration ACCESS_TTL = Duration.ofHours(1);
    public static final Duration REFRESH_TTL = Duration.ofDays(30);
    static final Duration REQUEST_TTL = Duration.ofMinutes(10);
    static final Duration CODE_TTL = Duration.ofMinutes(5);
    public static final String SCOPE = "site";
    private static final Pattern CHALLENGE = Pattern.compile("^[A-Za-z0-9_-]{43,128}$");
    private static final Pattern VERIFIER = Pattern.compile("^[A-Za-z0-9._~-]{43,128}$");
    private static final Pattern TOKEN_ID = Pattern.compile("^[A-Za-z0-9_-]{10,100}$");

    /** An OAuth error, sent as {@code {"error": ..., "error_description": ...}}. */
    public static class OAuthException extends RuntimeException {
        public final HttpStatus status;
        public final String error;

        public OAuthException(HttpStatus status, String error, String description) {
            super(description);
            this.status = status;
            this.error = error;
        }
    }

    public record Registration(String clientName, List<String> redirectUris) {}

    public record Client(String clientId, String clientName, List<String> redirectUris, Instant createdAt) {}

    /** What the authorize call asked for, kept while the person decides. */
    record Pending(String clientId, String redirectUri, String state, String challenge) {}

    /** A code the person approved, swapped once for tokens. */
    record Approved(String clientId, String redirectUri, String challenge, UUID userId, UUID businessId) {}

    public record Tokens(String accessToken, String tokenType, long expiresIn, String refreshToken, String scope) {}

    /** A live connection, found from its access token. */
    public record Grant(UUID id, UUID userId, UUID businessId, String clientName) {}

    public record BusinessChoice(UUID id, String name, String slug) {}

    public record RequestView(String clientName, String redirectHost, List<BusinessChoice> businesses) {}

    public record Connection(UUID id, String clientName, String approvedBy, Instant createdAt, Instant lastUsedAt) {}

    private final JdbcClient jdbc;
    private final StringRedisTemplate redis;
    private final ObjectMapper mapper;
    private final Clock clock;
    private final String issuer;
    private final String webUrl;
    private final SecureRandom random = new SecureRandom();

    public OAuthService(JdbcClient jdbc, StringRedisTemplate redis, ObjectMapper mapper, Clock clock,
                        @Value("${plug.public-api-url}") String apiUrl, @Value("${plug.public-web-url}") String webUrl) {
        this.jdbc = jdbc;
        this.redis = redis;
        this.mapper = mapper;
        this.clock = clock;
        this.issuer = trim(apiUrl);
        this.webUrl = trim(webUrl);
    }

    public String issuer() { return issuer; }

    /** The MCP endpoint, which is the "resource" tokens are for. */
    public String resource() { return issuer + "/mcp"; }

    // ---- registration ----

    @Transactional
    public Client register(Registration in) {
        List<String> uris = in == null || in.redirectUris() == null ? List.of() : in.redirectUris();
        if (uris.isEmpty() || uris.size() > 10) throw invalid("invalid_redirect_uri", "Send between one and ten redirect_uris");
        for (String u : uris) checkRedirect(u);
        String name = in.clientName() == null ? "" : in.clientName().strip();
        if (name.isEmpty()) name = "An AI app";
        if (name.length() > 100) name = name.substring(0, 100);
        String id = "kc_" + token(18);
        jdbc.sql("INSERT INTO oauth_client (client_id, client_name, redirect_uris) VALUES (?, ?, ?)")
            .params(id, name, uris.toArray(String[]::new)).update();
        return new Client(id, name, List.copyOf(uris), clock.instant());
    }

    /** https anywhere, or http only back to this computer (desktop apps). Never a fragment, never a script. */
    static void checkRedirect(String raw) {
        URI u;
        try {
            u = URI.create(raw == null ? "" : raw.strip());
        } catch (IllegalArgumentException e) {
            throw invalid("invalid_redirect_uri", "A redirect_uri is not a web address");
        }
        String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
        String host = u.getHost() == null ? "" : u.getHost().toLowerCase(Locale.ROOT);
        boolean local = host.equals("localhost") || host.equals("127.0.0.1") || host.equals("[::1]");
        if (raw.length() > 500 || u.getFragment() != null || host.isEmpty() || u.getUserInfo() != null
            || !(scheme.equals("https") || (scheme.equals("http") && local))) {
            throw invalid("invalid_redirect_uri", "Redirect addresses must be https, or http back to localhost");
        }
    }

    Optional<Client> client(String clientId) {
        if (clientId == null || !TOKEN_ID.matcher(clientId).matches()) return Optional.empty();
        return jdbc.sql("SELECT client_id, client_name, redirect_uris, created_at FROM oauth_client WHERE client_id = ?")
            .param(clientId)
            .query((rs, i) -> new Client(rs.getString(1), rs.getString(2), List.of((String[]) rs.getArray(3).getArray()),
                rs.getTimestamp(4).toInstant()))
            .optional();
    }

    // ---- authorize ----

    /**
     * Checks an authorize request and returns where to send the browser: the Kerbstall approval page, or back to the
     * app with an error. Throws when the app or its redirect address can't be trusted, so nothing is redirected there.
     */
    public String authorize(Map<String, String> q) {
        Client c = client(q.get("client_id"))
            .orElseThrow(() -> new OAuthException(HttpStatus.BAD_REQUEST, "invalid_client", "This app is not registered with Kerbstall. Connect it again from the app."));
        String redirect = q.get("redirect_uri");
        if (redirect == null && c.redirectUris().size() == 1) redirect = c.redirectUris().getFirst();
        if (redirect == null || !c.redirectUris().contains(redirect)) {
            throw new OAuthException(HttpStatus.BAD_REQUEST, "invalid_request", "The app sent a redirect address it did not register.");
        }
        String state = q.get("state");
        if (!"code".equals(q.get("response_type"))) return withParams(redirect, Map.of("error", "unsupported_response_type"), state);
        String challenge = q.get("code_challenge");
        if (challenge == null || !CHALLENGE.matcher(challenge).matches() || !"S256".equals(q.get("code_challenge_method"))) {
            return withParams(redirect, Map.of("error", "invalid_request", "error_description", "PKCE with S256 is required"), state);
        }
        String resource = q.get("resource");
        if (resource != null && !trim(resource).equals(resource()) && !trim(resource).equals(issuer)) {
            return withParams(redirect, Map.of("error", "invalid_target", "error_description", "Tokens are only for " + resource()), state);
        }
        String scope = q.get("scope");
        if (scope != null && !scope.isBlank() && !List.of(scope.strip().split("\\s+")).stream().allMatch(SCOPE::equals)) {
            return withParams(redirect, Map.of("error", "invalid_scope", "error_description", "The only scope is " + SCOPE), state);
        }
        String id = token(18);
        put("oauth-request:" + id, new Pending(c.clientId(), redirect, state, challenge), REQUEST_TTL);
        return webUrl + "/connect?request=" + id;
    }

    /** What the approval page shows: which app, where it sends the person back, and the businesses they can give it. */
    public RequestView request(String requestId, UUID userId) {
        Pending p = pending(requestId);
        Client c = client(p.clientId()).orElseThrow(OAuthService::expired);
        return new RequestView(c.clientName(), URI.create(p.redirectUri()).getHost(), editable(userId));
    }

    /** The person said yes for one business: returns the app's address with a one-time code. */
    public String approve(String requestId, UUID userId, UUID businessId) {
        Pending p = pending(requestId);
        if (businessId == null || editable(userId).stream().noneMatch(b -> b.id().equals(businessId))) {
            throw new OAuthException(HttpStatus.FORBIDDEN, "access_denied", "You can't edit that business's site");
        }
        redis.delete("oauth-request:" + requestId);
        String code = token(32);
        put("oauth-code:" + code, new Approved(p.clientId(), p.redirectUri(), p.challenge(), userId, businessId), CODE_TTL);
        return withParams(p.redirectUri(), Map.of("code", code, "iss", issuer), p.state());
    }

    /** The person said no. */
    public String deny(String requestId) {
        Pending p = pending(requestId);
        redis.delete("oauth-request:" + requestId);
        return withParams(p.redirectUri(), Map.of("error", "access_denied", "error_description", "The owner did not connect this app"), p.state());
    }

    /** Businesses whose site this person may edit: owners, managers, and staff with "edit services". */
    public List<BusinessChoice> editable(UUID userId) {
        return jdbc.sql("""
                SELECT b.id, b.name, b.slug FROM business b
                WHERE b.owner_id = :u
                   OR EXISTS (SELECT 1 FROM staff s WHERE s.business_id = b.id AND s.user_id = :u AND s.active
                              AND (s.role IN ('owner', 'manager') OR (s.permissions ->> 'edit_services')::boolean))
                ORDER BY b.name""")
            .param("u", userId)
            .query((rs, i) -> new BusinessChoice(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3)))
            .list();
    }

    public boolean canEdit(UUID userId, UUID businessId) {
        return editable(userId).stream().anyMatch(b -> b.id().equals(businessId));
    }

    // ---- tokens ----

    @Transactional
    public Tokens token(Map<String, String> f) {
        String grant = f.get("grant_type");
        if ("authorization_code".equals(grant)) return exchange(f);
        if ("refresh_token".equals(grant)) return refresh(f);
        throw invalid("unsupported_grant_type", "Use authorization_code or refresh_token");
    }

    private Tokens exchange(Map<String, String> f) {
        String code = f.get("code");
        if (code == null || !TOKEN_ID.matcher(code).matches()) throw invalid("invalid_grant", "The code is missing");
        String raw = redis.opsForValue().getAndDelete("oauth-code:" + code);
        if (raw == null) throw invalid("invalid_grant", "The code has expired or was already used");
        Approved a = read(raw, Approved.class);
        if (!a.clientId().equals(f.get("client_id"))) throw invalid("invalid_grant", "The code was issued to another app");
        if (f.get("redirect_uri") != null && !a.redirectUri().equals(f.get("redirect_uri"))) throw invalid("invalid_grant", "The redirect address does not match");
        String verifier = f.get("code_verifier");
        if (verifier == null || !VERIFIER.matcher(verifier).matches()
            || !MessageDigest.isEqual(s256(verifier).getBytes(StandardCharsets.US_ASCII), a.challenge().getBytes(StandardCharsets.US_ASCII))) {
            throw invalid("invalid_grant", "The code_verifier does not match");
        }
        if (!canEdit(a.userId(), a.businessId())) throw invalid("invalid_grant", "You can no longer edit that business's site");
        String access = "kat_" + token(32), refresh = "krt_" + token(32);
        Instant now = clock.instant();
        jdbc.sql("""
                INSERT INTO ai_connection (client_id, user_id, business_id, access_hash, access_expires, refresh_hash, refresh_expires, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)""")
            .params(a.clientId(), a.userId(), a.businessId(), sha256(access), Timestamp.from(now.plus(ACCESS_TTL)),
                sha256(refresh), Timestamp.from(now.plus(REFRESH_TTL)), Timestamp.from(now))
            .update();
        return new Tokens(access, "Bearer", ACCESS_TTL.toSeconds(), refresh, SCOPE);
    }

    private Tokens refresh(Map<String, String> f) {
        String old = f.get("refresh_token");
        if (old == null || old.length() > 200) throw invalid("invalid_grant", "The refresh_token is missing");
        Instant now = clock.instant();
        record Row(UUID id, String clientId, UUID userId, UUID businessId) {}
        Row r = jdbc.sql("""
                SELECT id, client_id, user_id, business_id FROM ai_connection
                WHERE refresh_hash = ? AND revoked_at IS NULL AND refresh_expires > ? FOR UPDATE""")
            .params(sha256(old), Timestamp.from(now))
            .query((rs, i) -> new Row(rs.getObject(1, UUID.class), rs.getString(2), rs.getObject(3, UUID.class), rs.getObject(4, UUID.class)))
            .optional().orElseThrow(() -> invalid("invalid_grant", "This connection has ended. Connect Kerbstall again."));
        if (f.get("client_id") != null && !r.clientId().equals(f.get("client_id"))) throw invalid("invalid_grant", "The token was issued to another app");
        if (!canEdit(r.userId(), r.businessId())) {
            revokeRow(r.id());
            throw invalid("invalid_grant", "You can no longer edit that business's site");
        }
        String access = "kat_" + token(32), refresh = "krt_" + token(32);
        jdbc.sql("UPDATE ai_connection SET access_hash = ?, access_expires = ?, refresh_hash = ?, refresh_expires = ? WHERE id = ?")
            .params(sha256(access), Timestamp.from(now.plus(ACCESS_TTL)), sha256(refresh), Timestamp.from(now.plus(REFRESH_TTL)), r.id())
            .update();
        return new Tokens(access, "Bearer", ACCESS_TTL.toSeconds(), refresh, SCOPE);
    }

    /** The connection behind an access token, if it is live and the person can still edit that business. */
    public Optional<Grant> authenticate(String accessToken) {
        if (accessToken == null || !accessToken.startsWith("kat_") || accessToken.length() > 200) return Optional.empty();
        Instant now = clock.instant();
        Optional<Grant> g = jdbc.sql("""
                SELECT a.id, a.user_id, a.business_id, c.client_name FROM ai_connection a JOIN oauth_client c ON c.client_id = a.client_id
                WHERE a.access_hash = ? AND a.revoked_at IS NULL AND a.access_expires > ?""")
            .params(sha256(accessToken), Timestamp.from(now))
            .query((rs, i) -> new Grant(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class), rs.getString(4)))
            .optional();
        if (g.isEmpty() || !canEdit(g.get().userId(), g.get().businessId())) return Optional.empty();
        jdbc.sql("UPDATE ai_connection SET last_used_at = ? WHERE id = ? AND (last_used_at IS NULL OR last_used_at < ?)")
            .params(Timestamp.from(now), g.get().id(), Timestamp.from(now.minusSeconds(60))).update();
        return g;
    }

    /** RFC 7009: the app signs out. Unknown tokens are not an error. */
    @Transactional
    public void revokeToken(String token) {
        if (token == null || token.length() > 200) return;
        String h = sha256(token);
        jdbc.sql("UPDATE ai_connection SET revoked_at = ? WHERE (access_hash = ? OR refresh_hash = ?) AND revoked_at IS NULL")
            .params(Timestamp.from(clock.instant()), h, h).update();
    }

    // ---- the owner's list ----

    public List<Connection> connections(UUID businessId) {
        return jdbc.sql("""
                SELECT a.id, c.client_name, coalesce(u.name, u.username), a.created_at, a.last_used_at
                FROM ai_connection a JOIN oauth_client c ON c.client_id = a.client_id JOIN app_user u ON u.id = a.user_id
                WHERE a.business_id = ? AND a.revoked_at IS NULL AND a.refresh_expires > ?
                ORDER BY a.created_at DESC""")
            .params(businessId, Timestamp.from(clock.instant()))
            .query((rs, i) -> new Connection(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getTimestamp(4).toInstant(),
                rs.getTimestamp(5) == null ? null : rs.getTimestamp(5).toInstant()))
            .list();
    }

    @Transactional
    public void disconnect(UUID businessId, UUID connectionId) {
        jdbc.sql("UPDATE ai_connection SET revoked_at = ? WHERE id = ? AND business_id = ? AND revoked_at IS NULL")
            .params(Timestamp.from(clock.instant()), connectionId, businessId).update();
    }

    private void revokeRow(UUID id) {
        jdbc.sql("UPDATE ai_connection SET revoked_at = ? WHERE id = ?").params(Timestamp.from(clock.instant()), id).update();
    }

    // ---- helpers ----

    private Pending pending(String id) {
        if (id == null || !TOKEN_ID.matcher(id).matches()) throw expired();
        String raw = redis.opsForValue().get("oauth-request:" + id);
        if (raw == null) throw expired();
        return read(raw, Pending.class);
    }

    private static OAuthException expired() {
        return new OAuthException(HttpStatus.NOT_FOUND, "invalid_request", "This request has expired. Start connecting again from the app.");
    }

    private static OAuthException invalid(String error, String description) {
        return new OAuthException(HttpStatus.BAD_REQUEST, error, description);
    }

    private void put(String key, Object value, Duration ttl) {
        try {
            redis.opsForValue().set(key, mapper.writeValueAsString(value), ttl);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private <T> T read(String raw, Class<T> type) {
        try {
            return mapper.readValue(raw, type);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    static String withParams(String base, Map<String, String> params, String state) {
        Map<String, String> all = new LinkedHashMap<>(params);
        if (state != null) all.put("state", state);
        List<String> parts = new ArrayList<>();
        all.forEach((k, v) -> parts.add(k + "=" + URLEncoder.encode(v, StandardCharsets.UTF_8)));
        return base + (base.contains("?") ? "&" : "?") + String.join("&", parts);
    }

    private String token(int bytes) {
        byte[] b = new byte[bytes];
        random.nextBytes(b);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    static String s256(String verifier) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(digest(verifier));
    }

    static String sha256(String s) { return HexFormat.of().formatHex(digest(s)); }

    private static byte[] digest(String s) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String trim(String url) { return url == null ? "" : url.strip().replaceAll("/+$", ""); }
}
