package com.plug.connect.api;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.plug.connect.app.OAuthService;
import com.plug.shared.security.CurrentUser;
import io.swagger.v3.oas.annotations.Hidden;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.net.URI;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.HtmlUtils;

/**
 * OAuth for the AI connector: the discovery documents, app registration, authorize, token and revoke (all public,
 * as OAuth needs), and the signed-in calls the Kerbstall approval page and settings use.
 */
@RestController
@Tag(name = "AI connector", description = "Let Claude, ChatGPT and other AI apps design a business's site through MCP")
public class OAuthController {
    private final OAuthService oauth;

    public OAuthController(OAuthService oauth) { this.oauth = oauth; }

    // ---- discovery (RFC 9728, RFC 8414) ----

    @Hidden
    @GetMapping(value = {"/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"}, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Map<String, Object>> protectedResource() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("resource", oauth.resource());
        m.put("authorization_servers", List.of(oauth.issuer()));
        m.put("scopes_supported", List.of(OAuthService.SCOPE));
        m.put("bearer_methods_supported", List.of("header"));
        m.put("resource_name", "Kerbstall site builder");
        return cached(m);
    }

    @Hidden
    @GetMapping(value = "/.well-known/oauth-authorization-server", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Map<String, Object>> authorizationServer() {
        String i = oauth.issuer();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("issuer", i);
        m.put("authorization_endpoint", i + "/oauth/authorize");
        m.put("token_endpoint", i + "/oauth/token");
        m.put("registration_endpoint", i + "/oauth/register");
        m.put("revocation_endpoint", i + "/oauth/revoke");
        m.put("scopes_supported", List.of(OAuthService.SCOPE));
        m.put("response_types_supported", List.of("code"));
        m.put("grant_types_supported", List.of("authorization_code", "refresh_token"));
        m.put("code_challenge_methods_supported", List.of("S256"));
        m.put("token_endpoint_auth_methods_supported", List.of("none"));
        m.put("revocation_endpoint_auth_methods_supported", List.of("none"));
        m.put("authorization_response_iss_parameter_supported", true);
        return cached(m);
    }

    // ---- registration (RFC 7591) ----

    public record RegisterRequest(@JsonProperty("client_name") String clientName, @JsonProperty("redirect_uris") List<String> redirectUris) {}

    @Hidden
    @PostMapping(value = "/oauth/register", produces = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> register(@RequestBody RegisterRequest in) {
        OAuthService.Client c = oauth.register(new OAuthService.Registration(in.clientName(), in.redirectUris()));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("client_id", c.clientId());
        m.put("client_id_issued_at", c.createdAt().getEpochSecond());
        m.put("client_name", c.clientName());
        m.put("redirect_uris", c.redirectUris());
        m.put("grant_types", List.of("authorization_code", "refresh_token"));
        m.put("response_types", List.of("code"));
        m.put("token_endpoint_auth_method", "none");
        m.put("scope", OAuthService.SCOPE);
        return m;
    }

    // ---- authorize, token, revoke ----

    @Hidden
    @GetMapping("/oauth/authorize")
    public ResponseEntity<String> authorize(@RequestParam Map<String, String> q) {
        try {
            return ResponseEntity.status(HttpStatus.FOUND).location(URI.create(oauth.authorize(q))).build();
        } catch (OAuthService.OAuthException e) {
            // Never redirect to an address we can't trust: say so on a plain page instead.
            String html = "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'><title>Can't connect</title>"
                + "<body style='font:16px system-ui;max-width:32rem;margin:15vh auto;padding:0 20px'><h1 style='font-size:22px'>Kerbstall can't connect this app</h1><p>"
                + HtmlUtils.htmlEscape(e.getMessage()) + "</p></body>";
            return ResponseEntity.status(e.status).contentType(MediaType.TEXT_HTML).body(html);
        }
    }

    @Hidden
    @PostMapping(value = "/oauth/token", consumes = MediaType.APPLICATION_FORM_URLENCODED_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Map<String, Object>> token(@RequestParam MultiValueMap<String, String> form) {
        OAuthService.Tokens t = oauth.token(form.toSingleValueMap());
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("access_token", t.accessToken());
        m.put("token_type", t.tokenType());
        m.put("expires_in", t.expiresIn());
        m.put("refresh_token", t.refreshToken());
        m.put("scope", t.scope());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).header(HttpHeaders.PRAGMA, "no-cache").body(m);
    }

    @Hidden
    @PostMapping(value = "/oauth/revoke", consumes = MediaType.APPLICATION_FORM_URLENCODED_VALUE)
    public ResponseEntity<Void> revoke(@RequestParam MultiValueMap<String, String> form) {
        oauth.revokeToken(form.getFirst("token"));
        return ResponseEntity.ok().build();
    }

    @ExceptionHandler(OAuthService.OAuthException.class)
    public ResponseEntity<Map<String, String>> oauthError(OAuthService.OAuthException e) {
        return ResponseEntity.status(e.status).cacheControl(CacheControl.noStore())
            .body(Map.of("error", e.error, "error_description", e.getMessage()));
    }

    // ---- the Kerbstall approval page (signed in) ----

    public record Approval(UUID businessId) {}

    public record Redirect(String redirect) {}

    @GetMapping("/v1/connect/requests/{requestId}")
    @Operation(summary = "What an AI app is asking for, and the businesses this person can let it edit")
    public OAuthService.RequestView request(@PathVariable String requestId) {
        return oauth.request(requestId, CurrentUser.id());
    }

    @PostMapping("/v1/connect/requests/{requestId}/approve")
    @Operation(summary = "Let the AI app design one business's site. Returns where to send the browser.")
    public Redirect approve(@PathVariable String requestId, @RequestBody Approval in) {
        return new Redirect(oauth.approve(requestId, CurrentUser.id(), in.businessId()));
    }

    @PostMapping("/v1/connect/requests/{requestId}/deny")
    @Operation(summary = "Say no to the AI app. Returns where to send the browser.")
    public Redirect deny(@PathVariable String requestId) {
        CurrentUser.id();
        return new Redirect(oauth.deny(requestId));
    }

    // ---- connected apps, in site settings ----

    @GetMapping("/v1/business/{businessId}/connections")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @Operation(summary = "AI apps connected to this business's site")
    public List<OAuthService.Connection> connections(@PathVariable UUID businessId) { return oauth.connections(businessId); }

    @DeleteMapping("/v1/business/{businessId}/connections/{connectionId}")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Disconnect an AI app. It stops working at once.")
    public void disconnect(@PathVariable UUID businessId, @PathVariable UUID connectionId) { oauth.disconnect(businessId, connectionId); }

    private static ResponseEntity<Map<String, Object>> cached(Map<String, Object> body) {
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(java.time.Duration.ofHours(1)).cachePublic()).body(body);
    }
}
