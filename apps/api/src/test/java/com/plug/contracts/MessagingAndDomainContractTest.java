package com.plug.contracts;

import static com.github.tomakehurst.wiremock.client.WireMock.aResponse;
import static com.github.tomakehurst.wiremock.client.WireMock.containing;
import static com.github.tomakehurst.wiremock.client.WireMock.equalTo;
import static com.github.tomakehurst.wiremock.client.WireMock.get;
import static com.github.tomakehurst.wiremock.client.WireMock.matchingJsonPath;
import static com.github.tomakehurst.wiremock.client.WireMock.post;
import static com.github.tomakehurst.wiremock.client.WireMock.postRequestedFor;
import static com.github.tomakehurst.wiremock.client.WireMock.urlEqualTo;
import static com.github.tomakehurst.wiremock.client.WireMock.urlPathEqualTo;
import static com.plug.contracts.Contracts.fixture;
import static org.assertj.core.api.Assertions.assertThat;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.core.WireMockConfiguration;
import com.plug.messaging.infra.RealChannels;
import com.plug.site.infra.CloudflareDomains;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** SMS, email, push, WhatsApp and Cloudflare clients against recorded sandbox responses. */
class MessagingAndDomainContractTest {
    static WireMockServer wm;

    @BeforeAll static void start() { wm = new WireMockServer(WireMockConfiguration.options().dynamicPort().http2PlainDisabled(true)); wm.start(); }
    @AfterAll static void stop() { wm.stop(); }
    @BeforeEach void reset() { wm.resetAll(); }

    private static com.github.tomakehurst.wiremock.client.ResponseDefinitionBuilder json(String path) {
        return aResponse().withHeader("Content-Type", "application/json").withBody(fixture(path));
    }

    @Test
    void twilioSendsAFormPostWithBasicAuth() {
        wm.stubFor(post(urlEqualTo("/2010-04-01/Accounts/ACcontract/Messages.json")).willReturn(json("twilio/message.json")));
        var sms = new RealChannels.TwilioSms(wm.baseUrl(), "ACcontract", "token", "+447700900000");
        assertThat(sms.send("+447700900123", "Your booking is confirmed")).isEqualTo("SM0123456789abcdef0123456789abcdef");
        wm.verify(postRequestedFor(urlEqualTo("/2010-04-01/Accounts/ACcontract/Messages.json"))
            .withHeader("Authorization", containing("Basic "))
            .withRequestBody(containing("To=%2B447700900123")).withRequestBody(containing("From=%2B447700900000")));
    }

    @Test
    void termiiUsesTheDndRouteWithoutThePlus() {
        wm.stubFor(post(urlPathEqualTo("/api/sms/send")).willReturn(json("termii/send.json")));
        var sms = new RealChannels.TermiiSms(wm.baseUrl(), "TLcontract", "Kerbstall");
        assertThat(sms.send("+2348012345678", "Your order is ready")).isEqualTo("9122821270554876574");
        wm.verify(postRequestedFor(urlPathEqualTo("/api/sms/send"))
            .withRequestBody(matchingJsonPath("$.to", equalTo("2348012345678")))
            .withRequestBody(matchingJsonPath("$.from", equalTo("Kerbstall")))
            .withRequestBody(matchingJsonPath("$.api_key", equalTo("TLcontract"))));
    }

    @Test
    void resendSendsHtmlAndText() {
        wm.stubFor(post(urlEqualTo("/emails")).willReturn(json("resend/email.json")));
        var email = new RealChannels.ResendEmail(wm.baseUrl(), "re_contract", "Kerbstall <admin@kerbstall.com>");
        assertThat(email.send("maya@example.com", "Booking confirmed", "See you Saturday", "<p>See you Saturday</p>"))
            .isEqualTo("49a3999c-0ce1-4ea6-ab68-afcd6dc2e794");
        wm.verify(postRequestedFor(urlEqualTo("/emails")).withHeader("Authorization", equalTo("Bearer re_contract"))
            .withRequestBody(matchingJsonPath("$.to[0]", equalTo("maya@example.com"))));
    }

    @Test
    void expoReportsTokensThatAreNoLongerRegistered() {
        wm.stubFor(post(urlPathEqualTo("/--/api/v2/push/send")).willReturn(json("expo/push.json")));
        var push = new RealChannels.ExpoPush(wm.baseUrl(), "expo-contract");
        var res = push.send(List.of("ExponentPushToken[ok]", "ExponentPushToken[gone]"), "Order ready", "Collect from 6pm", Map.of("type", "order"), null);
        assertThat(res.invalidTokens()).containsExactly("ExponentPushToken[gone]");
        assertThat(res.ticketId()).isNotBlank();
    }

    @Test
    void whatsappSendsTemplatesAndChecksSignatures() throws Exception {
        wm.stubFor(post(urlEqualTo("/123456789/messages")).willReturn(json("whatsapp/message.json")));
        var wa = new RealChannels.WhatsAppCloud(wm.baseUrl(), "EAAcontract", "123456789", "app-secret");
        assertThat(wa.sendTemplate("+447700900123", "plug_order_ready", "en_GB", List.of("Maya", "MT-208")))
            .startsWith("wamid.");
        wm.verify(postRequestedFor(urlEqualTo("/123456789/messages"))
            .withRequestBody(matchingJsonPath("$.to", equalTo("447700900123")))
            .withRequestBody(matchingJsonPath("$.template.name", equalTo("plug_order_ready"))));
        String body = "{\"entry\":[]}";
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec("app-secret".getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String sig = "sha256=" + HexFormat.of().formatHex(mac.doFinal(body.getBytes(StandardCharsets.UTF_8)));
        assertThat(wa.verifySignature(body, sig)).isTrue();
        assertThat(wa.verifySignature(body, "sha256=00")).isFalse();
    }

    @Test
    void cloudflareCustomHostnamesGoFromPendingToActive() {
        wm.stubFor(post(urlEqualTo("/zones/zone123/custom_hostnames")).willReturn(json("cloudflare/custom_hostname_pending.json")));
        wm.stubFor(get(urlEqualTo("/zones/zone123/custom_hostnames/0d89c70d-ad9f-4843-b99f-6cc0252067e9"))
            .willReturn(json("cloudflare/custom_hostname_active.json")));
        var cf = new CloudflareDomains(wm.baseUrl(), "cf-token", "zone123", "sites.kerbstall.com");
        var pending = cf.create("ivyhairstudio.co.uk");
        assertThat(pending.status()).isEqualTo("pending");
        assertThat(pending.records()).extracting(r -> r.type() + " " + r.name())
            .containsExactly("CNAME ivyhairstudio.co.uk", "TXT _cf-custom-hostname.ivyhairstudio.co.uk", "TXT _acme-challenge.ivyhairstudio.co.uk");
        assertThat(pending.error()).contains("CNAME");
        wm.verify(postRequestedFor(urlEqualTo("/zones/zone123/custom_hostnames")).withHeader("Authorization", equalTo("Bearer cf-token"))
            .withRequestBody(matchingJsonPath("$.ssl.method", equalTo("txt"))));
        assertThat(cf.get(pending.id()).status()).isEqualTo("active");
    }
}
