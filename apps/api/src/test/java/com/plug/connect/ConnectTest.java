package com.plug.connect;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.Fixtures;
import com.plug.IntegrationTest;
import com.plug.shared.security.TokenKeys;
import com.plug.site.app.SiteDocument;
import com.plug.site.app.SiteService;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** An AI app connects with OAuth, designs one business's site through MCP, and stops when the owner disconnects it. */
class ConnectTest extends IntegrationTest {
    static final String REDIRECT = "https://claude.ai/api/mcp/auth_callback";

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired Fixtures fx;
    @Autowired TokenKeys keys;
    @Autowired SiteService sites;

    private final String ip = "10.30." + ThreadLocalRandom.current().nextInt(255) + "." + ThreadLocalRandom.current().nextInt(255);

    private MockHttpServletRequestBuilder from(MockHttpServletRequestBuilder r) {
        return r.with(req -> { req.setRemoteAddr(ip); return req; });
    }

    private String bearer(UUID userId) {
        var now = java.time.Instant.now();
        return "Bearer " + keys.sign(new com.nimbusds.jwt.JWTClaimsSet.Builder().issuer("plug")
            .audience(com.plug.shared.security.AuthProperties.AUDIENCE).subject(userId.toString())
            .issueTime(java.util.Date.from(now)).expirationTime(java.util.Date.from(now.plusSeconds(900))).claim("typ", "access").build());
    }

    private JsonNode json(MvcResult r) throws Exception { return mapper.readTree(r.getResponse().getContentAsString()); }

    private String register() throws Exception {
        MvcResult r = mvc.perform(from(post("/oauth/register")).contentType(MediaType.APPLICATION_JSON)
            .content(mapper.writeValueAsString(Map.of("client_name", "Claude", "redirect_uris", List.of(REDIRECT))))).andReturn();
        assertThat(r.getResponse().getStatus()).isEqualTo(201);
        return json(r).get("client_id").asText();
    }

    private static String challenge(String verifier) throws Exception {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII)));
    }

    private static Map<String, String> query(String url) {
        Map<String, String> q = new HashMap<>();
        for (String p : URI.create(url).getRawQuery().split("&")) {
            String[] kv = p.split("=", 2);
            q.put(kv[0], URLDecoder.decode(kv[1], StandardCharsets.UTF_8));
        }
        return q;
    }

    /** Authorize as the app, then approve as the owner. Returns the code. */
    private String approvedCode(String clientId, String verifier, UUID ownerId, UUID businessId) throws Exception {
        MvcResult a = mvc.perform(from(get("/oauth/authorize")).param("response_type", "code").param("client_id", clientId)
            .param("redirect_uri", REDIRECT).param("code_challenge", challenge(verifier)).param("code_challenge_method", "S256")
            .param("state", "st-123").param("scope", "site").param("resource", "http://localhost:8080/mcp")).andReturn();
        assertThat(a.getResponse().getStatus()).isEqualTo(302);
        String location = a.getResponse().getHeader("Location");
        assertThat(location).contains("/connect?request=");
        String request = query(location).get("request");

        JsonNode view = json(mvc.perform(from(get("/v1/connect/requests/" + request)).header("Authorization", bearer(ownerId))).andReturn());
        assertThat(view.get("clientName").asText()).isEqualTo("Claude");
        assertThat(view.get("redirectHost").asText()).isEqualTo("claude.ai");
        assertThat(view.get("businesses").findValuesAsText("id")).contains(businessId.toString());

        MvcResult ok = mvc.perform(from(post("/v1/connect/requests/" + request + "/approve")).header("Authorization", bearer(ownerId))
            .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(Map.of("businessId", businessId)))).andReturn();
        assertThat(ok.getResponse().getStatus()).isEqualTo(200);
        String back = json(ok).get("redirect").asText();
        assertThat(back).startsWith(REDIRECT + "?");
        Map<String, String> q = query(back);
        assertThat(q).containsEntry("state", "st-123").containsKey("iss");
        return q.get("code");
    }

    private MvcResult token(Map<String, String> form) throws Exception {
        var r = from(post("/oauth/token")).contentType(MediaType.APPLICATION_FORM_URLENCODED);
        form.forEach(r::param);
        return mvc.perform(r).andReturn();
    }

    private MvcResult mcp(String accessToken, Object message) throws Exception {
        var r = from(post("/mcp")).contentType(MediaType.APPLICATION_JSON).accept(MediaType.APPLICATION_JSON, MediaType.TEXT_EVENT_STREAM)
            .content(mapper.writeValueAsString(message));
        if (accessToken != null) r.header("Authorization", "Bearer " + accessToken);
        return mvc.perform(r).andReturn();
    }

    private JsonNode call(String accessToken, String tool, Map<String, Object> args) throws Exception {
        MvcResult r = mcp(accessToken, Map.of("jsonrpc", "2.0", "id", 7, "method", "tools/call", "params", Map.of("name", tool, "arguments", args)));
        assertThat(r.getResponse().getStatus()).isEqualTo(200);
        return json(r).get("result");
    }

    @Test
    void discoveryPointsAppsAtKerbstallsSignIn() throws Exception {
        JsonNode pr = json(mvc.perform(get("/.well-known/oauth-protected-resource/mcp")).andReturn());
        assertThat(pr.get("resource").asText()).endsWith("/mcp");
        String issuer = pr.get("authorization_servers").get(0).asText();
        JsonNode as = json(mvc.perform(get("/.well-known/oauth-authorization-server")).andReturn());
        assertThat(as.get("issuer").asText()).isEqualTo(issuer);
        assertThat(as.get("code_challenge_methods_supported").get(0).asText()).isEqualTo("S256");
        assertThat(as.get("registration_endpoint").asText()).endsWith("/oauth/register");

        MvcResult no = mcp(null, Map.of("jsonrpc", "2.0", "id", 1, "method", "initialize", "params", Map.of()));
        assertThat(no.getResponse().getStatus()).isEqualTo(401);
        assertThat(no.getResponse().getHeader("WWW-Authenticate")).contains("resource_metadata=").contains("/.well-known/oauth-protected-resource/mcp");
        // An API sign-in token is not a connector token.
        MvcResult apiToken = mvc.perform(from(post("/mcp")).header("Authorization", bearer(fx.customer())).contentType(MediaType.APPLICATION_JSON).content("{}")).andReturn();
        assertThat(apiToken.getResponse().getStatus()).isEqualTo(401);
    }

    @Test
    void anAppDesignsTheSiteThroughMcpUntilTheOwnerDisconnectsIt() throws Exception {
        var shop = fx.liveBusiness("service");
        String clientId = register();
        String verifier = "v".repeat(20) + UUID.randomUUID().toString().replace("-", "");
        String code = approvedCode(clientId, verifier, shop.ownerId(), shop.businessId());

        JsonNode t = json(token(Map.of("grant_type", "authorization_code", "code", code, "client_id", clientId,
            "redirect_uri", REDIRECT, "code_verifier", verifier)));
        String access = t.get("access_token").asText(), refresh = t.get("refresh_token").asText();
        assertThat(t.get("token_type").asText()).isEqualTo("Bearer");
        // A code works once.
        assertThat(json(token(Map.of("grant_type", "authorization_code", "code", code, "client_id", clientId, "code_verifier", verifier)))
            .get("error").asText()).isEqualTo("invalid_grant");
        // A connector token is not an API token.
        assertThat(mvc.perform(get("/v1/business/" + shop.businessId() + "/site").header("Authorization", "Bearer " + access)).andReturn()
            .getResponse().getStatus()).isEqualTo(401);

        JsonNode init = json(mcp(access, Map.of("jsonrpc", "2.0", "id", 1, "method", "initialize",
            "params", Map.of("protocolVersion", "2025-06-18", "capabilities", Map.of(), "clientInfo", Map.of("name", "test", "version", "1")))));
        assertThat(init.at("/result/protocolVersion").asText()).isEqualTo("2025-06-18");
        assertThat(init.at("/result/capabilities/tools").isObject()).isTrue();
        assertThat(mcp(access, Map.of("jsonrpc", "2.0", "method", "notifications/initialized")).getResponse().getStatus()).isEqualTo(202);
        JsonNode listed = json(mcp(access, Map.of("jsonrpc", "2.0", "id", 2, "method", "tools/list")));
        assertThat(listed.at("/result/tools").findValuesAsText("name")).contains("get_site", "apply_template", "update_section", "add_section", "publish");

        JsonNode site = call(access, "get_site", Map.of());
        assertThat(site.get("isError").asBoolean()).isFalse();
        String heroId = site.at("/structuredContent/pages/0/sections/0/id").asText();
        assertThat(site.at("/structuredContent/pages/0/sections/0/type").asText()).isEqualTo("hero");

        JsonNode edited = call(access, "update_section", Map.of("section_id", heroId,
            "props", Map.of("headline", "Fresh fades on campus", "layout", "centered")));
        assertThat(edited.get("isError").asBoolean()).isFalse();
        JsonNode added = call(access, "add_section", Map.of("type", "faq",
            "props", Map.of("items", List.of(Map.of("q", "Do you take walk-ins?", "a", "Yes, when there's a free chair.")))));
        String faqId = added.at("/structuredContent/section/id").asText();
        assertThat(call(access, "set_brand_colour", Map.of("colour", "#123456")).get("isError").asBoolean()).isTrue(); // custom colours are Pro
        JsonNode wrong = call(access, "update_section", Map.of("section_id", "nope", "props", Map.of()));
        assertThat(wrong.get("isError").asBoolean()).isTrue();
        assertThat(wrong.at("/content/0/text").asText()).contains("get_site");

        SiteDocument.Doc draft = sites.view(shop.businessId()).draft();
        assertThat(draft.blocks().getFirst().props()).containsEntry("headline", "Fresh fades on campus").containsEntry("layout", "centered");
        assertThat(draft.blocks().stream().map(SiteDocument.Block::id)).contains(faqId);
        JsonNode preview = call(access, "preview_link", Map.of());
        assertThat(preview.at("/structuredContent/url").asText()).contains("preview=");

        // Refreshing replaces both tokens.
        JsonNode t2 = json(token(Map.of("grant_type", "refresh_token", "refresh_token", refresh, "client_id", clientId)));
        String access2 = t2.get("access_token").asText();
        assertThat(mcp(access, Map.of("jsonrpc", "2.0", "id", 3, "method", "ping")).getResponse().getStatus()).isEqualTo(401);
        assertThat(mcp(access2, Map.of("jsonrpc", "2.0", "id", 3, "method", "ping")).getResponse().getStatus()).isEqualTo(200);
        assertThat(json(token(Map.of("grant_type", "refresh_token", "refresh_token", refresh))).get("error").asText()).isEqualTo("invalid_grant");

        // The owner sees it in settings and disconnects it.
        JsonNode list = json(mvc.perform(get("/v1/business/" + shop.businessId() + "/connections").header("Authorization", bearer(shop.ownerId()))).andReturn());
        assertThat(list.findValuesAsText("clientName")).containsExactly("Claude");
        String connectionId = list.get(0).get("id").asText();
        assertThat(mvc.perform(delete("/v1/business/" + shop.businessId() + "/connections/" + connectionId).header("Authorization", bearer(shop.ownerId())))
            .andReturn().getResponse().getStatus()).isEqualTo(204);
        assertThat(mcp(access2, Map.of("jsonrpc", "2.0", "id", 4, "method", "ping")).getResponse().getStatus()).isEqualTo(401);
    }

    @Test
    void codesNeedTheRightVerifierAndOnlyTheOwnerCanApprove() throws Exception {
        var shop = fx.liveBusiness("service");
        String clientId = register();
        String verifier = "w".repeat(20) + UUID.randomUUID().toString().replace("-", "");
        String code = approvedCode(clientId, verifier, shop.ownerId(), shop.businessId());
        assertThat(json(token(Map.of("grant_type", "authorization_code", "code", code, "client_id", clientId,
            "code_verifier", "x".repeat(50)))).get("error").asText()).isEqualTo("invalid_grant");

        // Someone else can't hand over this business.
        MvcResult a = mvc.perform(from(get("/oauth/authorize")).param("response_type", "code").param("client_id", clientId)
            .param("redirect_uri", REDIRECT).param("code_challenge", challenge(verifier)).param("code_challenge_method", "S256")).andReturn();
        String request = query(a.getResponse().getHeader("Location")).get("request");
        MvcResult stranger = mvc.perform(from(post("/v1/connect/requests/" + request + "/approve")).header("Authorization", bearer(fx.customer()))
            .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(Map.of("businessId", shop.businessId())))).andReturn();
        assertThat(stranger.getResponse().getStatus()).isEqualTo(403);

        // An address the app didn't register is never redirected to.
        MvcResult evil = mvc.perform(from(get("/oauth/authorize")).param("response_type", "code").param("client_id", clientId)
            .param("redirect_uri", "https://evil.example/cb").param("code_challenge", challenge(verifier)).param("code_challenge_method", "S256")).andReturn();
        assertThat(evil.getResponse().getStatus()).isEqualTo(400);
        assertThat(evil.getResponse().getHeader("Location")).isNull();
        // No PKCE: back to the app with an error.
        MvcResult plain = mvc.perform(from(get("/oauth/authorize")).param("response_type", "code").param("client_id", clientId)
            .param("redirect_uri", REDIRECT).param("state", "s")).andReturn();
        assertThat(plain.getResponse().getHeader("Location")).startsWith(REDIRECT).contains("error=invalid_request").contains("state=s");
        // Registration refuses plain http to other machines.
        MvcResult http = mvc.perform(from(post("/oauth/register")).contentType(MediaType.APPLICATION_JSON)
            .content(mapper.writeValueAsString(Map.of("client_name", "x", "redirect_uris", List.of("http://evil.example/cb"))))).andReturn();
        assertThat(http.getResponse().getStatus()).isEqualTo(400);
    }
}
