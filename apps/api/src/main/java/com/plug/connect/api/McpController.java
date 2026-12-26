package com.plug.connect.api;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.business.app.BusinessDirectory;
import com.plug.connect.app.OAuthService;
import com.plug.connect.app.SiteTools;
import com.plug.shared.error.ApiException;
import io.swagger.v3.oas.annotations.Hidden;
import java.net.URI;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

/**
 * The MCP server (Streamable HTTP transport, JSON responses, no sessions). Every call needs a token from
 * {@link OAuthService}; it reaches only the one business the owner approved, and only through {@link SiteTools}.
 */
@Hidden
@RestController
public class McpController {
    private static final Logger log = LoggerFactory.getLogger(McpController.class);
    /** Newest first; an unknown version from the client gets the newest. */
    static final List<String> VERSIONS = List.of("2025-11-25", "2025-06-18", "2025-03-26");
    /** Where MCP clients call from in a browser. Calls without an Origin header (servers, desktop apps) are fine. */
    private static final List<String> ORIGIN_HOSTS = List.of("claude.ai", "claude.com", "anthropic.com", "chatgpt.com", "openai.com");

    private final OAuthService oauth;
    private final SiteTools tools;
    private final BusinessDirectory directory;
    private final ObjectMapper mapper;
    private final String webHost;

    public McpController(OAuthService oauth, SiteTools tools, BusinessDirectory directory, ObjectMapper mapper,
                         @Value("${plug.public-web-url}") String webUrl) {
        this.oauth = oauth;
        this.tools = tools;
        this.directory = directory;
        this.mapper = mapper;
        this.webHost = host(webUrl);
    }

    @PostMapping(value = "/mcp", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> post(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
                                  @RequestHeader(value = HttpHeaders.ORIGIN, required = false) String origin,
                                  @RequestBody(required = false) String body) {
        if (origin != null && !allowedOrigin(origin)) return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        String token = authorization != null && authorization.regionMatches(true, 0, "Bearer ", 0, 7) ? authorization.substring(7).strip() : null;
        Optional<OAuthService.Grant> grant = oauth.authenticate(token);
        if (grant.isEmpty()) {
            String challenge = "Bearer resource_metadata=\"" + oauth.issuer() + "/.well-known/oauth-protected-resource/mcp\", scope=\"" + OAuthService.SCOPE + "\""
                + (token == null ? "" : ", error=\"invalid_token\"");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).header(HttpHeaders.WWW_AUTHENTICATE, challenge)
                .body(Map.of("error", "invalid_token", "error_description", "Connect Kerbstall to use its site tools"));
        }

        JsonNode msg;
        try {
            msg = mapper.readTree(body == null ? "" : body);
        } catch (JsonProcessingException e) {
            return ResponseEntity.ok(error(null, -32700, "The message is not JSON"));
        }
        if (msg == null || !msg.isObject() || !"2.0".equals(msg.path("jsonrpc").asText())) {
            return ResponseEntity.ok(error(null, -32600, "Send one JSON-RPC 2.0 message"));
        }
        JsonNode id = msg.get("id");
        // Notifications and responses from the client need no answer.
        if (id == null || !msg.has("method")) return ResponseEntity.accepted().build();

        String method = msg.path("method").asText();
        JsonNode params = msg.path("params");
        OAuthService.Grant g = grant.get();
        try {
            Object result = switch (method) {
                case "initialize" -> initialize(params, g);
                case "ping" -> Map.of();
                case "tools/list" -> Map.of("tools", tools.list());
                case "tools/call" -> call(params, g);
                default -> null;
            };
            if (result == null) return ResponseEntity.ok(error(id, -32601, "Kerbstall's MCP server has no method " + method));
            return ResponseEntity.ok(Map.of("jsonrpc", "2.0", "id", id, "result", result));
        } catch (RuntimeException e) {
            log.error("mcp {} failed for connection {}", method, g.id(), e);
            return ResponseEntity.ok(error(id, -32603, "Something went wrong on Kerbstall. Try again."));
        }
    }

    /** No server-sent stream and no sessions: GET and DELETE are not offered. */
    @GetMapping("/mcp")
    public ResponseEntity<Void> get() { return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED).header(HttpHeaders.ALLOW, "POST").build(); }

    @DeleteMapping("/mcp")
    public ResponseEntity<Void> delete() { return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED).header(HttpHeaders.ALLOW, "POST").build(); }

    private Map<String, Object> initialize(JsonNode params, OAuthService.Grant g) {
        String asked = params.path("protocolVersion").asText("");
        String name = directory.get(g.businessId()).name();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("protocolVersion", VERSIONS.contains(asked) ? asked : VERSIONS.getFirst());
        out.put("capabilities", Map.of("tools", Map.of("listChanged", false)));
        out.put("serverInfo", Map.of("name", "kerbstall", "title", "Kerbstall site builder", "version", "1.0.0"));
        out.put("instructions", """
            You are helping the owner of %s design their Kerbstall website. Call get_site first. Changes save to a draft \
            that only the owner sees; share preview_link so they can look, and call publish only when they say they want \
            it live. To start fresh, look at list_templates and use apply_template (it replaces the draft's sections, so \
            check with the owner if they have their own work in it). Write in plain, warm words that sound like a small \
            local business, and keep to the field limits in list_section_types.""".formatted(name));
        return out;
    }

    private Map<String, Object> call(JsonNode params, OAuthService.Grant g) {
        String name = params.path("name").asText("");
        try {
            Object result = tools.call(name, g.businessId(), params.get("arguments"));
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("content", List.of(Map.of("type", "text", "text", mapper.writerWithDefaultPrettyPrinter().writeValueAsString(result))));
            if (result instanceof Map<?, ?>) out.put("structuredContent", result);
            out.put("isError", false);
            return out;
        } catch (SiteTools.ToolError | ApiException e) {
            return Map.of("content", List.of(Map.of("type", "text", "text", e.getMessage())), "isError", true);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private static Map<String, Object> error(JsonNode id, int code, String message) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("jsonrpc", "2.0");
        m.put("id", id);
        m.put("error", Map.of("code", code, "message", message));
        return m;
    }

    private boolean allowedOrigin(String origin) {
        String h = host(origin);
        if (h.isEmpty()) return false;
        if (h.equals("localhost") || h.equals("127.0.0.1") || h.equals(webHost)) return true;
        return ORIGIN_HOSTS.stream().anyMatch(a -> h.equals(a) || h.endsWith("." + a));
    }

    private static String host(String url) {
        try {
            String h = URI.create(url.strip()).getHost();
            return h == null ? "" : h.toLowerCase(Locale.ROOT);
        } catch (IllegalArgumentException e) {
            return "";
        }
    }
}
