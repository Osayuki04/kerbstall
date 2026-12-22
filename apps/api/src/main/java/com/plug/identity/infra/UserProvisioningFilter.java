package com.plug.identity.infra;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.plug.identity.app.UserService;
import com.plug.shared.security.CurrentUser;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Duration;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Makes sure every signed-in Supabase user has an app_user row before any handler runs. */
@Component
class UserProvisioningFilter extends OncePerRequestFilter {
    private final UserService users;
    private final Cache<UUID, Boolean> known = Caffeine.newBuilder().maximumSize(100_000).expireAfterWrite(Duration.ofHours(1)).build();

    UserProvisioningFilter(UserService users) { this.users = users; }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        CurrentUser.optionalId().ifPresent(id -> known.get(id, k -> {
            users.ensureCurrent();
            return true;
        }));
        chain.doFilter(req, res);
    }
}
