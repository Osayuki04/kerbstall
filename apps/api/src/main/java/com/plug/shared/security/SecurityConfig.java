package com.plug.shared.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.shared.error.ProblemHandler;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.core.convert.converter.Converter;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/**
 * Access tokens are issued by the API itself (see {@code AuthService}) and checked here as an OAuth2 resource server
 * against the API's own public key. Roles come from the app database (see {@link RoleLookup}), not from the token,
 * so a role change applies at once.
 */
@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    /** Paths anyone may call. Everything else needs a valid token. */
    static final String[] PUBLIC_GET = {
        "/v1/public/**", "/v1/businesses/**", "/v1/drops/**", "/v1/s/**", "/v1/sites/**", "/v1/staff-invites/*",
    };
    static final String[] PUBLIC_ANY = {
        "/v1/webhooks/**", "/v1/guest/**", "/v1/auth/**", "/v1/dev/**", "/.well-known/jwks.json",
        "/actuator/health/**", "/actuator/info", "/actuator/prometheus",
        "/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html",
    };

    /** The AI connector's OAuth and MCP paths. They check their own tokens, which are not API tokens. */
    static final String[] CONNECTOR = {
        "/mcp", "/oauth/**", "/.well-known/oauth-authorization-server", "/.well-known/oauth-protected-resource",
        "/.well-known/oauth-protected-resource/**",
    };

    /**
     * Matched first, so the API's own bearer check never sees connector tokens. Open CORS without credentials:
     * MCP clients call these from many places, and every call carries its own token.
     */
    @Bean
    @Order(1)
    SecurityFilterChain connector(HttpSecurity http) throws Exception {
        CorsConfiguration c = new CorsConfiguration();
        c.setAllowedOriginPatterns(List.of("*"));
        c.setAllowedMethods(List.of("GET", "POST", "DELETE", "OPTIONS"));
        c.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept", "Mcp-Protocol-Version", "Mcp-Session-Id"));
        c.setExposedHeaders(List.of("WWW-Authenticate", "Mcp-Session-Id"));
        c.setAllowCredentials(false);
        c.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource src = new UrlBasedCorsConfigurationSource();
        src.registerCorsConfiguration("/**", c);
        http.securityMatcher(CONNECTOR)
            .csrf(x -> x.disable())
            .cors(x -> x.configurationSource(src))
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(a -> a.anyRequest().permitAll());
        return http.build();
    }

    @Bean
    @Order(2)
    SecurityFilterChain api(HttpSecurity http, PlugSecurityProperties props, RoleLookup roles, ObjectMapper mapper) throws Exception {
        http.csrf(c -> c.disable())
            .cors(c -> c.configurationSource(cors(props)))
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(a -> a
                .requestMatchers(PUBLIC_ANY).permitAll()
                .requestMatchers(HttpMethod.GET, PUBLIC_GET).permitAll()
                .requestMatchers(HttpMethod.POST, "/v1/s/*/click").permitAll()
                .requestMatchers(HttpMethod.POST, "/v1/sites/*/messages").permitAll()
                .requestMatchers("/v1/admin/**").hasRole("ADMIN")
                .anyRequest().authenticated())
            .oauth2ResourceServer(o -> o
                .jwt(j -> j.jwtAuthenticationConverter(converter(roles)))
                .authenticationEntryPoint((req, res, ex) -> {
                    res.setStatus(401);
                    res.setContentType("application/problem+json");
                    mapper.writeValue(res.getOutputStream(),
                        ProblemHandler.problem(HttpStatus.UNAUTHORIZED, "unauthorised", "Sign in to continue"));
                }));
        return http.build();
    }

    @Bean
    JwtDecoder jwtDecoder(TokenKeys keys, AuthProperties props) { return decoder(keys, props.issuer()); }

    /** RS256 only, from this API's issuer, for this API's audience. */
    static JwtDecoder decoder(TokenKeys keys, String issuer) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withPublicKey(keys.publicKey()).signatureAlgorithm(SignatureAlgorithm.RS256).build();
        List<OAuth2TokenValidator<Jwt>> validators = new ArrayList<>();
        validators.add(JwtValidators.createDefaultWithIssuer(issuer));
        validators.add(jwt -> jwt.getAudience() != null && jwt.getAudience().contains(AuthProperties.AUDIENCE)
            ? OAuth2TokenValidatorResult.success()
            : OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token", "wrong audience", null)));
        validators.add(jwt -> "access".equals(jwt.getClaimAsString("typ"))
            ? OAuth2TokenValidatorResult.success()
            : OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token", "not an access token", null)));
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(validators));
        return decoder;
    }

    private Converter<Jwt, AbstractAuthenticationToken> converter(RoleLookup roles) {
        return jwt -> {
            Collection<GrantedAuthority> authorities = new ArrayList<>();
            authorities.add(new SimpleGrantedAuthority("ROLE_USER"));
            for (String role : roles.rolesFor(java.util.UUID.fromString(jwt.getSubject()))) {
                authorities.add(new SimpleGrantedAuthority("ROLE_" + role.toUpperCase()));
            }
            return new JwtAuthenticationToken(jwt, authorities, jwt.getSubject());
        };
    }

    private CorsConfigurationSource cors(PlugSecurityProperties props) {
        CorsConfiguration c = new CorsConfiguration();
        c.setAllowedOriginPatterns(props.corsOrigins());
        c.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        c.setAllowedHeaders(List.of("Authorization", "Content-Type", "Idempotency-Key", "If-None-Match", "X-Correlation-Id"));
        c.setExposedHeaders(List.of("ETag", "X-Correlation-Id", "Retry-After"));
        c.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource src = new UrlBasedCorsConfigurationSource();
        // Site forms are sent from the business's own pages, which may be on a custom domain. The path takes no
        // credentials and is rate limited per visitor, so any origin may post to it. Registered first: first match wins.
        CorsConfiguration forms = new CorsConfiguration();
        forms.setAllowedOriginPatterns(List.of("*"));
        forms.setAllowedMethods(List.of("POST", "OPTIONS"));
        forms.setAllowedHeaders(List.of("Content-Type"));
        forms.setExposedHeaders(List.of("Retry-After"));
        forms.setAllowCredentials(false);
        forms.setMaxAge(3600L);
        src.registerCorsConfiguration("/v1/sites/*/messages", forms);
        src.registerCorsConfiguration("/**", c);
        return src;
    }
}
