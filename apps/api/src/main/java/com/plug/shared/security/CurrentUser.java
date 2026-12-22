package com.plug.shared.security;

import com.plug.shared.error.ApiException;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

/** Reads the signed-in user from the security context. */
public final class CurrentUser {
    private CurrentUser() {}

    public static UUID id() {
        return optionalId().orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "unauthorised", "Sign in to continue"));
    }

    public static Optional<UUID> optionalId() {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        if (a instanceof JwtAuthenticationToken t) return Optional.of(UUID.fromString(t.getToken().getSubject()));
        return Optional.empty();
    }

    public static Optional<Jwt> jwt() {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        return a instanceof JwtAuthenticationToken t ? Optional.of(t.getToken()) : Optional.empty();
    }

    public static boolean hasRole(String role) {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        return a != null && a.getAuthorities().stream().anyMatch(g -> g.getAuthority().equals("ROLE_" + role.toUpperCase()));
    }

    public static Optional<String> phone() { return jwt().map(j -> j.getClaimAsString("phone")).filter(s -> !s.isBlank()); }
    public static Optional<String> email() { return jwt().map(j -> j.getClaimAsString("email")).filter(s -> !s.isBlank()); }
}
