package com.plug.payments;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.Fixtures;
import com.plug.IntegrationTest;
import com.plug.admin.app.AdminService;
import com.plug.booking.app.BookingService;
import com.plug.payments.infra.FakePaymentProviders;
import com.plug.shared.events.Events;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.event.ApplicationEvents;
import org.springframework.test.context.event.RecordApplicationEvents;
import org.springframework.test.web.servlet.MockMvc;

@RecordApplicationEvents
class WebhookIdempotencyTest extends IntegrationTest {
    @Autowired Fixtures fx;
    @Autowired BookingService bookings;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired ApplicationEvents events;
    @Autowired AdminService admin;

    @Test
    void theSameWebhookTwiceChangesStateOnce() throws Exception {
        var shop = fx.liveBusiness("service");
        UUID service = fx.service(shop.businessId(), 60, 5000, 1000);
        var result = bookings.book(new BookingService.BookRequest(fx.customer(), shop.businessId(), service, shop.staffId(),
            Fixtures.tomorrowAt(15), List.of(), null, null, null, false, "marketplace", null, "plug://pay/return"));
        UUID appointment = result.booking().id();
        String ref = fx.jdbc().sql("SELECT provider_ref FROM payment WHERE payable_id = ?").param(appointment).query(String.class).single();

        String body = FakePaymentProviders.event(mapper, "payment.succeeded", Map.of("ref", ref, "amount", 1000, "currency", "GBP"));
        String sig = FakePaymentProviders.sign(body);

        mvc.perform(post("/v1/webhooks/stripe").contentType(MediaType.APPLICATION_JSON).content(body).header(FakePaymentProviders.SIGNATURE_HEADER, sig))
            .andExpect(status().isOk()).andExpect(jsonPath("$.result").value("processed"));
        mvc.perform(post("/v1/webhooks/stripe").contentType(MediaType.APPLICATION_JSON).content(body).header(FakePaymentProviders.SIGNATURE_HEADER, sig))
            .andExpect(status().isOk()).andExpect(jsonPath("$.result").value("duplicate"));

        var row = fx.jdbc().sql("SELECT status, amount_paid FROM appointment WHERE id = ?").param(appointment).query().singleRow();
        assertThat(row.get("status")).isEqualTo("confirmed");
        assertThat(((Number) row.get("amount_paid")).longValue()).isEqualTo(1000);
        assertThat(events.stream(Events.PaymentSucceeded.class)).hasSize(1);
        assertThat(events.stream(Events.AppointmentConfirmed.class)).hasSize(1);
        assertThat(fx.jdbc().sql("SELECT count(*) FROM webhook_event WHERE provider = 'stripe' AND event_id = ?")
            .param("stripe:" + mapper.readTree(body).path("id").asText()).query(Integer.class).single()).isEqualTo(1);
    }

    @Test
    void aBadSignatureIsRejectedAndChangesNothing() throws Exception {
        String body = FakePaymentProviders.event(mapper, "payment.succeeded", Map.of("ref", "fake_nope", "amount", 1000));
        mvc.perform(post("/v1/webhooks/stripe").contentType(MediaType.APPLICATION_JSON).content(body).header(FakePaymentProviders.SIGNATURE_HEADER, "00"))
            .andExpect(status().is4xxClientError());
        assertThat(events.stream(Events.PaymentSucceeded.class)).isEmpty();
    }

    @Test
    void aStuckWebhookIsReplayedOnceAndEachReplayIsAudited() throws Exception {
        var shop = fx.liveBusiness("service");
        UUID service = fx.service(shop.businessId(), 60, 5000, 1000);
        var result = bookings.book(new BookingService.BookRequest(fx.customer(), shop.businessId(), service, shop.staffId(),
            Fixtures.tomorrowAt(16), List.of(), null, null, null, false, "marketplace", null, "plug://pay/return"));
        UUID appointment = result.booking().id();
        String ref = fx.jdbc().sql("SELECT provider_ref FROM payment WHERE payable_id = ?").param(appointment).query(String.class).single();
        String body = FakePaymentProviders.event(mapper, "payment.succeeded", Map.of("ref", ref, "amount", 1000, "currency", "GBP"));
        // Stored as a failed delivery would leave it: received, never processed.
        UUID stuck = fx.jdbc().sql("""
            INSERT INTO webhook_event (provider, event_id, type, payload, attempts, error)
            VALUES ('stripe', ?, 'payment.succeeded', CAST(? AS jsonb), 1, 'RuntimeException: database went away') RETURNING id""")
            .params("stripe:" + mapper.readTree(body).path("id").asText(), body).query(UUID.class).single();
        UUID adminId = fx.customer();

        assertThat(admin.stuckWebhooks()).extracting(w -> w.id()).contains(stuck);
        assertThat(admin.replayWebhooks(adminId, stuck)).singleElement().satisfies(r -> assertThat(r.outcome()).isEqualTo("processed"));
        assertThat(admin.replayWebhooks(adminId, stuck)).singleElement().satisfies(r -> assertThat(r.outcome()).isEqualTo("already_processed"));

        assertThat(fx.jdbc().sql("SELECT status FROM appointment WHERE id = ?").param(appointment).query(String.class).single()).isEqualTo("confirmed");
        assertThat(events.stream(Events.PaymentSucceeded.class)).hasSize(1);
        assertThat(admin.stuckWebhooks()).extracting(w -> w.id()).doesNotContain(stuck);
        assertThat(admin.audit(stuck)).extracting(AdminService.AuditEntry::action).containsExactly("webhook.replay", "webhook.replay");
    }
}
