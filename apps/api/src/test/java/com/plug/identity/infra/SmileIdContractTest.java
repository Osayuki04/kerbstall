package com.plug.identity.infra;

import static com.github.tomakehurst.wiremock.client.WireMock.aResponse;
import static com.github.tomakehurst.wiremock.client.WireMock.equalTo;
import static com.github.tomakehurst.wiremock.client.WireMock.matchingJsonPath;
import static com.github.tomakehurst.wiremock.client.WireMock.post;
import static com.github.tomakehurst.wiremock.client.WireMock.postRequestedFor;
import static com.github.tomakehurst.wiremock.client.WireMock.urlEqualTo;
import static com.plug.contracts.Contracts.fixture;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.core.WireMockConfiguration;
import com.plug.identity.app.IdentityCheckProvider;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

class SmileIdContractTest {
    static WireMockServer wm;

    @BeforeAll static void start() { wm = new WireMockServer(WireMockConfiguration.options().dynamicPort().http2PlainDisabled(true)); wm.start(); }
    @AfterAll static void stop() { wm.stop(); }

    @Test
    void startsASignedSessionAndReadsResultCodes() throws Exception {
        wm.stubFor(post(urlEqualTo("/v1/token")).willReturn(aResponse().withHeader("Content-Type", "application/json").withBody(fixture("smileid/token.json"))));
        var smile = new SmileIdProvider("1234", "smile-api-key", wm.baseUrl(), "https://api.kerbstall.com", "https://kerbstall.com", new ObjectMapper());
        var session = smile.start(UUID.randomUUID(), UUID.randomUUID(), "NG", "plug://verify/done");
        assertThat(session.url()).contains("token=smile-web-token-contract");
        wm.verify(postRequestedFor(urlEqualTo("/v1/token")).withRequestBody(matchingJsonPath("$.partner_id", equalTo("1234")))
            .withRequestBody(matchingJsonPath("$.product", equalTo("doc_verification"))));

        String ts = "2026-12-20T10:00:00Z";
        String body = new ObjectMapper().writeValueAsString(Map.of("timestamp", ts, "signature", smile.signature(ts), "ResultCode", "0810",
            "ResultText", "Document Verified", "PartnerParams", Map.of("job_id", "plug-job-1")));
        var result = smile.parseWebhook(body, Map.of()).orElseThrow();
        assertThat(result.outcome()).isEqualTo(IdentityCheckProvider.Outcome.approved);
        assertThat(result.providerRef()).isEqualTo("plug-job-1");
        assertThatThrownBy(() -> smile.parseWebhook(body.replace(smile.signature(ts), "forged"), Map.of())).isInstanceOf(SecurityException.class);
    }
}
