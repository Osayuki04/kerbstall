package com.plug.shared.ratelimit;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.shared.error.ProblemHandler;
import com.plug.shared.security.CurrentUser;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.util.AntPathMatcher;
import org.springframework.web.filter.OncePerRequestFilter;

/** Rate limits sign-in, password reset, search and checkout. Runs after authentication so signed-in users are limited per account. */
@Component
public class RateLimitFilter extends OncePerRequestFilter {
    private static final AntPathMatcher M = new AntPathMatcher();
    private final RateLimiter limiter;
    private final ObjectMapper mapper;

    public RateLimitFilter(RateLimiter limiter, ObjectMapper mapper) {
        this.limiter = limiter;
        this.mapper = mapper;
    }

    static RateLimiter.Limit limitFor(String method, String path) {
        if ("POST".equals(method) && (M.match("/v1/auth/sign-in", path) || M.match("/v1/auth/sign-up", path)
                || M.match("/v1/me/password", path))) return RateLimiter.SIGN_IN;
        if ("POST".equals(method) && (M.match("/v1/auth/password/**", path))) return RateLimiter.PASSWORD_RESET;
        if ("POST".equals(method) && M.match("/v1/auth/refresh", path)) return RateLimiter.REFRESH;
        if ("POST".equals(method) && M.match("/v1/business/*/verification/*/start", path)) return RateLimiter.CODE;
        if ("POST".equals(method) && M.match("/v1/business/*/verification/*/confirm", path)) return RateLimiter.CODE_CHECK;
        if ("GET".equals(method) && (M.match("/v1/public/search", path) || M.match("/v1/public/home", path))) return RateLimiter.SEARCH;
        if ("POST".equals(method) && (M.match("/v1/bookings", path) || M.match("/v1/orders", path)
                || M.match("/v1/guest/checkout", path) || M.match("/v1/guest/bookings", path)
                || M.match("/v1/payments/**", path) || M.match("/v1/packages/*/purchase", path)
                || M.match("/v1/membership-plans/*/subscribe", path))) return RateLimiter.CHECKOUT;
        if ("POST".equals(method) && M.match("/v1/uploads", path)) return RateLimiter.UPLOAD;
        if ("POST".equals(method) && M.match("/v1/sites/*/messages", path)) return RateLimiter.SITE_FORM;
        if ("POST".equals(method) && M.match("/oauth/register", path)) return RateLimiter.OAUTH_REGISTER;
        if ("POST".equals(method) && (M.match("/oauth/token", path) || M.match("/oauth/revoke", path))) return RateLimiter.OAUTH_TOKEN;
        if ("POST".equals(method) && M.match("/mcp", path)) return RateLimiter.MCP;
        if ("POST".equals(method) && M.match("/v1/business/*/assistant/**", path)) return RateLimiter.ASSISTANT;
        return null;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        RateLimiter.Limit limit = limitFor(req.getMethod(), req.getRequestURI());
        if (limit == null) {
            chain.doFilter(req, res);
            return;
        }
        String subject = limit.perIp() ? "ip:" + clientIp(req)
            : CurrentUser.optionalId().map(UUID::toString).map(u -> "u:" + u).orElse("ip:" + clientIp(req));
        long wait = limiter.tryConsume(limit, subject);
        if (wait > 0) {
            res.setStatus(429);
            res.setHeader("Retry-After", String.valueOf(wait));
            res.setContentType("application/problem+json");
            mapper.writeValue(res.getOutputStream(),
                ProblemHandler.problem(HttpStatus.TOO_MANY_REQUESTS, "rate-limited", "Too many attempts. Try again in " + wait + " seconds."));
            return;
        }
        chain.doFilter(req, res);
    }

    /**
     * The caller's address. server.forward-headers-strategy=native lets Tomcat take it from X-Forwarded-For only when
     * the request came through a trusted proxy (the load balancer), so a client can't pick its own bucket.
     */
    static String clientIp(HttpServletRequest req) { return req.getRemoteAddr(); }
}
