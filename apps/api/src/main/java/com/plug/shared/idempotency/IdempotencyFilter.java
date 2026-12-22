package com.plug.shared.idempotency;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.shared.error.ProblemHandler;
import com.plug.shared.security.CurrentUser;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.util.AntPathMatcher;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ContentCachingResponseWrapper;

/**
 * Honours the {@code Idempotency-Key} header on POSTs that create money or bookings. The first response is stored
 * for 24 hours; a retry with the same key and body gets the same response back without running the handler again.
 */
@Component
public class IdempotencyFilter extends OncePerRequestFilter {
    public static final String HEADER = "Idempotency-Key";
    static final List<String> PATHS = List.of(
        "/v1/bookings", "/v1/bookings/*/reschedule", "/v1/orders", "/v1/guest/checkout", "/v1/guest/bookings",
        "/v1/payments/**", "/v1/packages/*/purchase", "/v1/membership-plans/*/subscribe",
        "/v1/business/*/bookings", "/v1/business/*/payments/*/refund", "/v1/business/*/orders/*/refund");
    private static final AntPathMatcher MATCHER = new AntPathMatcher();

    private final JdbcClient jdbc;
    private final ObjectMapper mapper;

    public IdempotencyFilter(JdbcClient jdbc, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest req) {
        if (!"POST".equals(req.getMethod()) || req.getHeader(HEADER) == null) return true;
        String path = req.getRequestURI();
        return PATHS.stream().noneMatch(p -> MATCHER.match(p, path));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        String raw = req.getHeader(HEADER);
        if (raw.isBlank() || raw.length() > 200) {
            write(res, HttpStatus.BAD_REQUEST, "bad-idempotency-key", "Idempotency-Key must be 1 to 200 characters");
            return;
        }
        byte[] body = req.getInputStream().readAllBytes();
        Optional<UUID> user = CurrentUser.optionalId();
        String key = user.map(UUID::toString).orElse("anon") + ":" + raw;
        String hash = sha256(req.getMethod() + " " + req.getRequestURI() + "\n" + new String(body, StandardCharsets.UTF_8));

        int inserted = jdbc.sql("""
                INSERT INTO idempotency_key (key, user_id, request_hash) VALUES (:k, :u, :h) ON CONFLICT (key) DO NOTHING""")
            .param("k", key).param("u", user.orElse(null)).param("h", hash).update();

        if (inserted == 0) {
            var existing = jdbc.sql("SELECT request_hash, status_code, response_body FROM idempotency_key WHERE key = :k AND expires_at > now()")
                .param("k", key)
                .query((rs, i) -> new Stored(rs.getString(1), (Integer) rs.getObject(2), rs.getString(3)))
                .optional();
            if (existing.isEmpty()) {
                // Expired row: replace it and carry on as a first request.
                jdbc.sql("DELETE FROM idempotency_key WHERE key = :k").param("k", key).update();
                jdbc.sql("INSERT INTO idempotency_key (key, user_id, request_hash) VALUES (:k, :u, :h)")
                    .param("k", key).param("u", user.orElse(null)).param("h", hash).update();
            } else {
                Stored s = existing.get();
                if (!s.hash.equals(hash)) {
                    write(res, HttpStatus.UNPROCESSABLE_ENTITY, "idempotency-key-reused",
                        "This Idempotency-Key was already used for a different request");
                } else if (s.status == null) {
                    write(res, HttpStatus.CONFLICT, "request-in-progress", "The original request is still being processed");
                } else {
                    res.setStatus(s.status);
                    res.setHeader("Idempotent-Replayed", "true");
                    res.setContentType(s.status >= 400 ? "application/problem+json" : "application/json");
                    if (s.body != null) res.getOutputStream().write(s.body.getBytes(StandardCharsets.UTF_8));
                }
                return;
            }
        }

        ContentCachingResponseWrapper wrapped = new ContentCachingResponseWrapper(res);
        try {
            chain.doFilter(new CachedBodyRequest(req, body), wrapped);
        } finally {
            int status = wrapped.getStatus();
            if (status >= 500) {
                jdbc.sql("DELETE FROM idempotency_key WHERE key = :k").param("k", key).update();
            } else {
                jdbc.sql("UPDATE idempotency_key SET status_code = :s, response_body = :b WHERE key = :k")
                    .param("s", status)
                    .param("b", new String(wrapped.getContentAsByteArray(), StandardCharsets.UTF_8))
                    .param("k", key).update();
            }
            wrapped.copyBodyToResponse();
        }
    }

    private record Stored(String hash, Integer status, String body) {}

    private void write(HttpServletResponse res, HttpStatus status, String code, String detail) throws IOException {
        ProblemDetail pd = ProblemHandler.problem(status, code, detail);
        res.setStatus(status.value());
        res.setContentType("application/problem+json");
        mapper.writeValue(res.getOutputStream(), pd);
    }

    static String sha256(String s) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Lets the controller read a body this filter already consumed. */
    static final class CachedBodyRequest extends HttpServletRequestWrapper {
        private final byte[] body;

        CachedBodyRequest(HttpServletRequest req, byte[] body) {
            super(req);
            this.body = body;
        }

        @Override
        public ServletInputStream getInputStream() {
            ByteArrayInputStream in = new ByteArrayInputStream(body);
            return new ServletInputStream() {
                @Override public boolean isFinished() { return in.available() == 0; }
                @Override public boolean isReady() { return true; }
                @Override public void setReadListener(ReadListener l) {}
                @Override public int read() { return in.read(); }
                @Override public int read(byte[] b, int off, int len) { return in.read(b, off, len); }
            };
        }

        @Override
        public BufferedReader getReader() {
            return new BufferedReader(new InputStreamReader(getInputStream(), StandardCharsets.UTF_8));
        }
    }
}
