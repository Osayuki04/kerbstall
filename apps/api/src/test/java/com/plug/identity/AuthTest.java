package com.plug.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.IntegrationTest;
import com.plug.messaging.infra.FakeChannels;
import com.plug.shared.events.Events;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.event.ApplicationEvents;
import org.springframework.test.context.event.RecordApplicationEvents;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

@RecordApplicationEvents
class AuthTest extends IntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired JdbcClient jdbc;
    @Autowired ApplicationEvents events;
    @Autowired FakeChannels.FakeOutbox outbox;

    static final String PASSWORD = "braids-and-fades-42";

    private static String fresh() { return "user" + Integer.toString(ThreadLocalRandom.current().nextInt(1 << 30), 36); }

    private ResultActions postJson(String path, Object body) throws Exception {
        return mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(body))
            .with(r -> { r.setRemoteAddr("10.9." + ThreadLocalRandom.current().nextInt(255) + "." + ThreadLocalRandom.current().nextInt(255)); return r; }));
    }

    private JsonNode json(ResultActions a) throws Exception { return mapper.readTree(a.andReturn().getResponse().getContentAsString()); }

    private JsonNode signUp(String username) throws Exception {
        return json(postJson("/v1/auth/sign-up", Map.of("username", username, "email", username + "@example.com",
            "password", PASSWORD, "name", "Ada Lovelace")).andExpect(status().isCreated()));
    }

    private ResultActions me(String accessToken) throws Exception {
        return mvc.perform(get("/v1/me").header("Authorization", "Bearer " + accessToken));
    }

    @Test
    void signUpThenSignInWithUsernameOrEmail() throws Exception {
        String username = fresh();
        JsonNode t = signUp(username);
        assertThat(t.get("tokenType").asText()).isEqualTo("bearer");
        assertThat(t.get("expiresIn").asLong()).isEqualTo(900);
        me(t.get("accessToken").asText()).andExpect(status().isOk())
            .andExpect(jsonPath("$.username").value(username))
            .andExpect(jsonPath("$.name").value("Ada Lovelace"))
            .andExpect(jsonPath("$.roles[0]").value("customer"));

        String hash = jdbc.sql("SELECT password_hash FROM app_user WHERE username = ?").param(username).query(String.class).single();
        assertThat(hash).startsWith("$2a$12$").doesNotContain(PASSWORD);

        postJson("/v1/auth/sign-in", Map.of("login", username.toUpperCase(), "password", PASSWORD)).andExpect(status().isOk());
        postJson("/v1/auth/sign-in", Map.of("login", "@" + username, "password", PASSWORD)).andExpect(status().isOk());
        postJson("/v1/auth/sign-in", Map.of("login", username + "@EXAMPLE.com", "password", PASSWORD)).andExpect(status().isOk());
    }

    @Test
    void wrongPasswordAndUnknownUserGiveTheSameAnswer() throws Exception {
        String username = fresh();
        signUp(username);
        var wrong = json(postJson("/v1/auth/sign-in", Map.of("login", username, "password", "not-the-password"))
            .andExpect(status().isUnauthorized()));
        var unknown = json(postJson("/v1/auth/sign-in", Map.of("login", fresh(), "password", "not-the-password"))
            .andExpect(status().isUnauthorized()));
        assertThat(wrong.get("code").asText()).isEqualTo("bad-credentials");
        assertThat(unknown.get("detail")).isEqualTo(wrong.get("detail"));
    }

    @Test
    void usernamesAndEmailsAreUniqueAndPasswordsMustBeReasonable() throws Exception {
        String username = fresh();
        signUp(username);
        postJson("/v1/auth/sign-up", Map.of("username", username.toUpperCase(), "email", fresh() + "@example.com", "password", PASSWORD))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("username-taken"));
        postJson("/v1/auth/sign-up", Map.of("username", fresh(), "email", username + "@Example.com", "password", PASSWORD))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("email-taken"));
        postJson("/v1/auth/sign-up", Map.of("username", fresh(), "email", fresh() + "@example.com", "password", "short"))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("weak-password"));
        postJson("/v1/auth/sign-up", Map.of("username", fresh(), "email", fresh() + "@example.com", "password", "password123"))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("weak-password"));
        String u = fresh();
        postJson("/v1/auth/sign-up", Map.of("username", u, "email", fresh() + "@example.com", "password", u + "-secret"))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("weak-password"));
        postJson("/v1/auth/sign-up", Map.of("username", "a!", "email", fresh() + "@example.com", "password", PASSWORD))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("bad-username"));
        postJson("/v1/auth/sign-up", Map.of("username", "admin", "email", fresh() + "@example.com", "password", PASSWORD))
            .andExpect(status().isConflict());

        mvc.perform(get("/v1/auth/username-available").param("username", username)).andExpect(jsonPath("$.available").value(false));
        mvc.perform(get("/v1/auth/username-available").param("username", fresh())).andExpect(jsonPath("$.available").value(true));
    }

    @Test
    void refreshRotatesAndAReusedTokenEndsTheSession() throws Exception {
        JsonNode first = signUp(fresh());
        String r1 = first.get("refreshToken").asText();

        JsonNode second = json(postJson("/v1/auth/refresh", Map.of("refreshToken", r1)).andExpect(status().isOk()));
        String r2 = second.get("refreshToken").asText();
        assertThat(r2).isNotEqualTo(r1);
        me(second.get("accessToken").asText()).andExpect(status().isOk());

        // r1 was copied and replayed: r1 fails, and so does r2, which the real owner holds.
        postJson("/v1/auth/refresh", Map.of("refreshToken", r1)).andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.code").value("signed-out"));
        postJson("/v1/auth/refresh", Map.of("refreshToken", r2)).andExpect(status().isUnauthorized());
    }

    @Test
    void signOutEndsOnlyThatSignIn() throws Exception {
        String username = fresh();
        JsonNode phone = signUp(username);
        JsonNode laptop = json(postJson("/v1/auth/sign-in", Map.of("login", username, "password", PASSWORD)).andExpect(status().isOk()));
        postJson("/v1/auth/sign-out", Map.of("refreshToken", phone.get("refreshToken").asText())).andExpect(status().isNoContent());
        postJson("/v1/auth/refresh", Map.of("refreshToken", phone.get("refreshToken").asText())).andExpect(status().isUnauthorized());
        postJson("/v1/auth/refresh", Map.of("refreshToken", laptop.get("refreshToken").asText())).andExpect(status().isOk());
    }

    @Test
    void forgotPasswordEmailsASingleUseLinkThatSignsOutEverywhere() throws Exception {
        String username = fresh();
        JsonNode session = signUp(username);

        postJson("/v1/auth/password/forgot", Map.of("email", "nobody-" + fresh() + "@example.com")).andExpect(status().isAccepted());
        assertThat(events.stream(Events.PasswordResetRequested.class)).isEmpty();

        postJson("/v1/auth/password/forgot", Map.of("email", username + "@example.com")).andExpect(status().isAccepted());
        var sent = events.stream(Events.PasswordResetRequested.class).toList();
        assertThat(sent).hasSize(1);
        assertThat(sent.getFirst().toString()).doesNotContain("token");
        String link = sent.getFirst().link();
        assertThat(link).contains("/reset-password?token=");
        String token = link.substring(link.indexOf("token=") + 6);
        assertThat(jdbc.sql("SELECT count(*) FROM password_reset WHERE token_hash = ?").param(token).query(Integer.class).single())
            .as("only a hash is stored").isZero();
        var email = outbox.to(username + "@example.com");
        assertThat(email).hasSize(1);
        assertThat(email.getFirst().title()).isEqualTo("Reset your Kerbstall password");
        assertThat(email.getFirst().body()).contains(link).contains("@" + username);

        postJson("/v1/auth/password/reset", Map.of("token", token, "password", "a-brand-new-secret")).andExpect(status().isNoContent());
        postJson("/v1/auth/password/reset", Map.of("token", token, "password", "another-new-secret"))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("bad-reset-link"));

        postJson("/v1/auth/refresh", Map.of("refreshToken", session.get("refreshToken").asText())).andExpect(status().isUnauthorized());
        postJson("/v1/auth/sign-in", Map.of("login", username, "password", PASSWORD)).andExpect(status().isUnauthorized());
        postJson("/v1/auth/sign-in", Map.of("login", username, "password", "a-brand-new-secret")).andExpect(status().isOk());
    }

    @Test
    void expiredResetLinksDoNotWork() throws Exception {
        String username = fresh();
        signUp(username);
        postJson("/v1/auth/password/forgot", Map.of("email", username + "@example.com")).andExpect(status().isAccepted());
        String link = events.stream(Events.PasswordResetRequested.class).toList().getLast().link();
        UUID user = jdbc.sql("SELECT id FROM app_user WHERE username = ?").param(username).query(UUID.class).single();
        jdbc.sql("UPDATE password_reset SET expires_at = now() - interval '1 minute' WHERE user_id = ?").param(user).update();
        postJson("/v1/auth/password/reset", Map.of("token", link.substring(link.indexOf("token=") + 6), "password", "a-brand-new-secret"))
            .andExpect(status().isBadRequest());
    }

    @Test
    void changingPasswordNeedsTheCurrentOneAndSignsOutOtherDevices() throws Exception {
        String username = fresh();
        JsonNode other = signUp(username);
        JsonNode here = json(postJson("/v1/auth/sign-in", Map.of("login", username, "password", PASSWORD)));
        String access = here.get("accessToken").asText();

        mvc.perform(post("/v1/me/password").header("Authorization", "Bearer " + access).contentType(MediaType.APPLICATION_JSON)
            .content(mapper.writeValueAsString(Map.of("currentPassword", "wrong-one-here", "newPassword", "a-brand-new-secret"))))
            .andExpect(status().isBadRequest());
        JsonNode renewed = json(mvc.perform(post("/v1/me/password").header("Authorization", "Bearer " + access)
            .contentType(MediaType.APPLICATION_JSON)
            .content(mapper.writeValueAsString(Map.of("currentPassword", PASSWORD, "newPassword", "a-brand-new-secret"))))
            .andExpect(status().isOk()));

        postJson("/v1/auth/refresh", Map.of("refreshToken", other.get("refreshToken").asText())).andExpect(status().isUnauthorized());
        postJson("/v1/auth/refresh", Map.of("refreshToken", renewed.get("refreshToken").asText())).andExpect(status().isOk());
    }

    @Test
    void protectedRoutesNeedAValidToken() throws Exception {
        mvc.perform(get("/v1/me")).andExpect(status().isUnauthorized());
        me("not-a-jwt").andExpect(status().isUnauthorized());
        JsonNode t = signUp(fresh());
        // A refresh token is not an access token.
        me(t.get("refreshToken").asText()).andExpect(status().isUnauthorized());
        mvc.perform(get("/.well-known/jwks.json")).andExpect(status().isOk()).andExpect(jsonPath("$.keys[0].kty").value("RSA"))
            .andExpect(jsonPath("$.keys[0].d").doesNotExist());
    }

    @Test
    void deletedAccountsCannotSignInOrRefresh() throws Exception {
        String username = fresh();
        JsonNode t = signUp(username);
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete("/v1/me")
            .header("Authorization", "Bearer " + t.get("accessToken").asText())).andExpect(status().isNoContent());
        postJson("/v1/auth/sign-in", Map.of("login", username, "password", PASSWORD)).andExpect(status().isUnauthorized());
        postJson("/v1/auth/refresh", Map.of("refreshToken", t.get("refreshToken").asText())).andExpect(status().isUnauthorized());
    }
}
