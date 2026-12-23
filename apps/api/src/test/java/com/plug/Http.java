package com.plug;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * Calls the API over HTTP the way the apps do: JSON in and out, signed in with a real access token from
 * /v1/auth/sign-up. Every call fails the test unless the status is the one expected.
 */
public final class Http {
    private final MockMvc mvc;
    private final ObjectMapper mapper;
    private final String token;
    private final String ip = "10.20." + ThreadLocalRandom.current().nextInt(255) + "." + ThreadLocalRandom.current().nextInt(255);

    private Http(MockMvc mvc, ObjectMapper mapper, String token) {
        this.mvc = mvc;
        this.mapper = mapper;
        this.token = token;
    }

    public static Http anonymous(MockMvc mvc, ObjectMapper mapper) { return new Http(mvc, mapper, null); }

    /** Signed in as an existing user (one made by {@link Fixtures}), with a token signed by the API's own key. */
    public static Http as(MockMvc mvc, ObjectMapper mapper, com.plug.shared.security.TokenKeys keys, java.util.UUID userId) {
        java.time.Instant now = java.time.Instant.now();
        String token = keys.sign(new com.nimbusds.jwt.JWTClaimsSet.Builder().issuer("plug")
            .audience(com.plug.shared.security.AuthProperties.AUDIENCE).subject(userId.toString())
            .issueTime(java.util.Date.from(now)).expirationTime(java.util.Date.from(now.plusSeconds(900))).claim("typ", "access").build());
        return new Http(mvc, mapper, token);
    }

    /** Signs up a new account and returns a client signed in as it. */
    public static Http newAccount(MockMvc mvc, ObjectMapper mapper, String name) throws Exception {
        String username = "u" + Long.toString(ThreadLocalRandom.current().nextLong(1L << 40), 36);
        JsonNode t = anonymous(mvc, mapper).call(HttpMethod.POST, "/v1/auth/sign-up", Map.of("username", username,
            "email", username + "@example.com", "password", "a-long-test-password", "name", name), 201);
        return new Http(mvc, mapper, t.get("accessToken").asText());
    }

    public JsonNode get(String path, Object... vars) throws Exception { return call(HttpMethod.GET, path(path, vars), null, 200); }

    public JsonNode post(String path, Object body, Object... vars) throws Exception { return call(HttpMethod.POST, path(path, vars), body, -1); }

    public JsonNode put(String path, Object body, Object... vars) throws Exception { return call(HttpMethod.PUT, path(path, vars), body, 200); }

    public JsonNode patch(String path, Object body, Object... vars) throws Exception { return call(HttpMethod.PATCH, path(path, vars), body, 200); }

    /** {@code expect} -1 means any 2xx. */
    public JsonNode call(HttpMethod method, String path, Object body, int expect) throws Exception {
        MockHttpServletRequestBuilder r = request(method, path).accept(MediaType.APPLICATION_JSON)
            .with(req -> { req.setRemoteAddr(ip); return req; });
        if (token != null) r.header("Authorization", "Bearer " + token);
        if (body != null) r.contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(body));
        MvcResult res = mvc.perform(r).andReturn();
        int status = res.getResponse().getStatus();
        String text = res.getResponse().getContentAsString();
        boolean ok = expect == -1 ? status >= 200 && status < 300 : status == expect;
        if (!ok) throw new AssertionError(method + " " + path + " answered " + status + ": " + text);
        return text.isBlank() ? mapper.createObjectNode() : mapper.readTree(text);
    }

    /** The status alone, for calls that are meant to fail. */
    public int status(HttpMethod method, String path, Object body) throws Exception {
        MockHttpServletRequestBuilder r = request(method, path).with(req -> { req.setRemoteAddr(ip); return req; });
        if (token != null) r.header("Authorization", "Bearer " + token);
        if (body != null) r.contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(body));
        return mvc.perform(r).andReturn().getResponse().getStatus();
    }

    private static String path(String template, Object... vars) {
        String out = template;
        for (Object v : vars) out = out.replaceFirst("\\{[^}]+}", String.valueOf(v));
        return out;
    }
}
