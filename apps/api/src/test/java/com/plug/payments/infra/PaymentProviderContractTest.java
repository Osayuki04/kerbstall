package com.plug.payments.infra;

import static com.github.tomakehurst.wiremock.client.WireMock.aResponse;
import static com.github.tomakehurst.wiremock.client.WireMock.containing;
import static com.github.tomakehurst.wiremock.client.WireMock.equalTo;
import static com.github.tomakehurst.wiremock.client.WireMock.equalToJson;
import static com.github.tomakehurst.wiremock.client.WireMock.matchingJsonPath;
import static com.github.tomakehurst.wiremock.client.WireMock.post;
import static com.github.tomakehurst.wiremock.client.WireMock.postRequestedFor;
import static com.github.tomakehurst.wiremock.client.WireMock.urlEqualTo;
import static com.github.tomakehurst.wiremock.client.WireMock.urlPathEqualTo;
import static com.plug.contracts.Contracts.fixture;
import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.core.WireMockConfiguration;
import com.plug.payments.app.PaymentProvider;
import com.plug.payments.app.PaymentProvider.EventKind;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Each live payment provider against recorded sandbox responses: what we send, and how we read what comes back. */
class PaymentProviderContractTest {
    static WireMockServer wm;
    static final ObjectMapper mapper = new ObjectMapper();
    static final UUID PAYMENT_ID = UUID.fromString("5b0c3f0e-1a2b-4c3d-9e8f-000000000001");

    @BeforeAll static void start() { wm = new WireMockServer(WireMockConfiguration.options().dynamicPort().http2PlainDisabled(true)); wm.start(); }
    @AfterAll static void stop() { wm.stop(); }
    @BeforeEach void reset() { wm.resetAll(); }

    private static PaymentProvider.PaymentRequest payment(String account, long amount, String currency, String email) {
        return new PaymentProvider.PaymentRequest(PAYMENT_ID, account, amount, currency, 255, email, "+447700900123", "Maya Johnson", null,
            "Knotless braids", "https://kerbstall.com/pay/return", true, Map.of("payment_id", PAYMENT_ID.toString()));
    }

    static String hmac(String algo, String secret, String body) throws Exception {
        Mac mac = Mac.getInstance(algo);
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), algo));
        return HexFormat.of().formatHex(mac.doFinal(body.getBytes(StandardCharsets.UTF_8)));
    }

    // ---- Stripe ----

    @Test
    void stripeCreatesADestinationChargeWithAnIdempotencyKey() {
        wm.stubFor(post(urlEqualTo("/v1/payment_intents")).willReturn(aResponse().withHeader("Content-Type", "application/json")
            .withBody(fixture("stripe/payment_intent.json"))));
        var stripe = new StripeProvider("sk_test_contract", wm.baseUrl(), "whsec_contract", "");
        var res = stripe.createPayment(payment("acct_1PcontractTest", 8500, "GBP", "maya@example.com"));
        assertThat(res.ref()).isEqualTo("pi_3PcontractTest");
        assertThat(res.clientSecret()).startsWith("pi_3PcontractTest_secret");
        wm.verify(postRequestedFor(urlEqualTo("/v1/payment_intents"))
            .withHeader("Idempotency-Key", equalTo("pi-" + PAYMENT_ID))
            .withRequestBody(containing("transfer_data[destination]=acct_1PcontractTest"))
            .withRequestBody(containing("application_fee_amount=255"))
            .withRequestBody(containing("currency=gbp")));
    }

    @Test
    void stripeRefundsReverseTheTransfer() {
        wm.stubFor(post(urlEqualTo("/v1/refunds")).willReturn(aResponse().withHeader("Content-Type", "application/json")
            .withBody(fixture("stripe/refund.json"))));
        var stripe = new StripeProvider("sk_test_contract", wm.baseUrl(), "whsec_contract", "");
        UUID refundId = UUID.fromString("7c1d2e3f-0000-4000-8000-000000000002");
        var res = stripe.refund(new PaymentProvider.RefundRequest("pi_3PcontractTest", null, 2000, "GBP", "Cancelled", refundId));
        assertThat(res.ref()).isEqualTo("re_3PcontractTest");
        wm.verify(postRequestedFor(urlEqualTo("/v1/refunds")).withRequestBody(containing("reverse_transfer=true"))
            .withHeader("Idempotency-Key", equalTo("re-" + refundId)));
    }

    @Test
    void stripeWebhooksNeedAValidSignatureAndParse() throws Exception {
        var stripe = new StripeProvider("sk_test_contract", wm.baseUrl(), "whsec_contract", "");
        String body = fixture("stripe/payment_intent_succeeded.json");
        long ts = System.currentTimeMillis() / 1000;
        String sig = "t=" + ts + ",v1=" + hmac("HmacSHA256", "whsec_contract", ts + "." + body);
        assertThat(stripe.verifyWebhook(body, Map.of("stripe-signature", sig))).isTrue();
        assertThat(stripe.verifyWebhook(body, Map.of("stripe-signature", "t=" + ts + ",v1=00"))).isFalse();
        assertThat(stripe.verifyWebhook(body.replace("8500", "1"), Map.of("stripe-signature", sig))).isFalse();
        var e = stripe.parseEvent(body);
        assertThat(e.kind()).isEqualTo(EventKind.payment_succeeded);
        assertThat(e.paymentRef()).isEqualTo("pi_3PcontractTest");
        assertThat(e.amount()).isEqualTo(8500L);
        assertThat(e.chargeId()).isEqualTo("ch_3PcontractTest");
        assertThat(e.metadata()).containsEntry("payment_id", PAYMENT_ID.toString());
    }

    // ---- Paystack ----

    @Test
    void paystackInitialisesASplitTransactionInKobo() {
        wm.stubFor(post(urlEqualTo("/transaction/initialize")).willReturn(aResponse().withHeader("Content-Type", "application/json")
            .withBody(fixture("paystack/initialize.json"))));
        var paystack = new PaystackProvider("sk_test_contract", wm.baseUrl(), mapper);
        var res = paystack.createPayment(payment("ACCT_contract", 900000, "NGN", "guest@guest.kerbstall.com"));
        assertThat(res.ref()).isEqualTo("plug_5b0c3f0e1a2b4c3d9e8f000000000001");
        assertThat(res.checkoutUrl()).isEqualTo("https://checkout.paystack.com/0peioxfhpn");
        wm.verify(postRequestedFor(urlEqualTo("/transaction/initialize"))
            .withHeader("Authorization", equalTo("Bearer sk_test_contract"))
            .withRequestBody(matchingJsonPath("$.amount", equalTo("900000")))
            .withRequestBody(matchingJsonPath("$.subaccount", equalTo("ACCT_contract")))
            .withRequestBody(matchingJsonPath("$.bearer", equalTo("subaccount")))
            .withRequestBody(matchingJsonPath("$.transaction_charge", equalTo("255"))));
    }

    @Test
    void paystackWebhooksAreHmacSha512AndParse() throws Exception {
        var paystack = new PaystackProvider("sk_test_contract", wm.baseUrl(), mapper);
        String body = fixture("paystack/charge_success.json");
        assertThat(paystack.verifyWebhook(body, Map.of("x-paystack-signature", hmac("HmacSHA512", "sk_test_contract", body)))).isTrue();
        assertThat(paystack.verifyWebhook(body, Map.of("x-paystack-signature", "abc"))).isFalse();
        var e = paystack.parseEvent(body);
        assertThat(e.kind()).isEqualTo(EventKind.payment_succeeded);
        assertThat(e.amount()).isEqualTo(900000L);
        assertThat(e.method()).isEqualTo("bank_transfer");
        assertThat(e.providerFee()).isEqualTo(13500L);
        // The same delivery twice has the same id, so the webhook inbox drops the repeat.
        assertThat(paystack.parseEvent(body).eventId()).isEqualTo(e.eventId());
    }

    @Test
    void paystackRefunds() {
        wm.stubFor(post(urlEqualTo("/refund")).willReturn(aResponse().withHeader("Content-Type", "application/json")
            .withBody(fixture("paystack/refund.json"))));
        var paystack = new PaystackProvider("sk_test_contract", wm.baseUrl(), mapper);
        var res = paystack.refund(new PaymentProvider.RefundRequest("plug_5b0c3f0e1a2b4c3d9e8f000000000001", null, 200000, "NGN", null, UUID.randomUUID()));
        assertThat(res.ref()).isEqualTo("13171522");
        assertThat(res.status()).isEqualTo("pending");
        wm.verify(postRequestedFor(urlEqualTo("/refund")).withRequestBody(equalToJson(
            "{\"transaction\":\"plug_5b0c3f0e1a2b4c3d9e8f000000000001\",\"amount\":200000,\"merchant_note\":\"Refund\"}")));
    }

    // ---- Flutterwave ----

    @Test
    void flutterwaveSendsMajorUnitsAndReadsMobileMoney() {
        wm.stubFor(post(urlPathEqualTo("/v3/payments")).willReturn(aResponse().withHeader("Content-Type", "application/json")
            .withBody(fixture("flutterwave/payment.json"))));
        var flw = new FlutterwaveProvider("FLWSECK_TEST-contract", "contract-hash", wm.baseUrl(), mapper);
        var res = flw.createPayment(payment("RS_contract", 15000, "GHS", "guest@guest.kerbstall.com"));
        assertThat(res.checkoutUrl()).startsWith("https://checkout.flutterwave.com/");
        wm.verify(postRequestedFor(urlPathEqualTo("/v3/payments"))
            .withRequestBody(matchingJsonPath("$[?(@.amount == 150)]"))
            .withRequestBody(matchingJsonPath("$.subaccounts[0].id", equalTo("RS_contract"))));

        String body = fixture("flutterwave/charge_completed.json");
        assertThat(flw.verifyWebhook(body, Map.of("verif-hash", "contract-hash"))).isTrue();
        assertThat(flw.verifyWebhook(body, Map.of("verif-hash", "wrong"))).isFalse();
        var e = flw.parseEvent(body);
        assertThat(e.kind()).isEqualTo(EventKind.payment_succeeded);
        assertThat(e.amount()).isEqualTo(15000L);
        assertThat(e.providerFee()).isEqualTo(210L);
        assertThat(e.method()).isEqualTo("mobile_money");
    }
}
