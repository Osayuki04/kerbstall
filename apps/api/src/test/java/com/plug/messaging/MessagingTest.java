package com.plug.messaging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.plug.Fixtures;
import com.plug.IntegrationTest;
import com.plug.booking.app.BookingService;
import com.plug.messaging.app.InboxService;
import com.plug.messaging.app.Notifier;
import com.plug.messaging.infra.FakeChannels;
import com.plug.ordering.app.OrderService;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

class MessagingTest extends IntegrationTest {
    @Autowired Fixtures fx;
    @Autowired Notifier notifier;
    @Autowired FakeChannels.FakeOutbox outbox;
    @Autowired BookingService bookings;
    @Autowired OrderService orders;
    @Autowired InboxService inbox;
    @Autowired MockMvc mvc;

    private String phoneOf(UUID user) {
        return fx.jdbc().sql("SELECT phone FROM app_user WHERE id = ?").param(user).query(String.class).single();
    }

    @Test
    void theSameDedupeKeyIsSentOnce() {
        UUID user = fx.customer();
        for (int i = 0; i < 3; i++) {
            notifier.enqueue(Notifier.to(user).template("email_code").param("code", "123456").channels("sms").dedupe("test-once:" + user));
        }
        assertThat(outbox.to(phoneOf(user))).hasSize(1);
        assertThat(outbox.to(phoneOf(user)).getFirst().body()).contains("123456");
    }

    @Test
    void aReminderForACancelledBookingIsSkipped() {
        var shop = fx.liveBusiness("service");
        UUID service = fx.service(shop.businessId(), 60, 0, 0);
        UUID customer = fx.customer();
        // Free service: confirmed straight away, so reminders are queued for later.
        var start = Fixtures.tomorrowAt(16).plusSeconds(86400 * 2);
        var booked = bookings.book(new BookingService.BookRequest(customer, shop.businessId(), service, shop.staffId(), start,
            List.of(), null, null, null, false, "marketplace", null, "plug://pay/return"));
        assertThat(booked.booking().status()).isEqualTo("confirmed");
        assertThat(outbox.to(phoneOf(customer))).anyMatch(s -> s.body().contains("You're booked"));

        UUID id = booked.booking().id();
        bookings.cancelByCustomer(id, customer, "Can't make it");
        // Pretend the reminder time has come.
        fx.jdbc().sql("UPDATE notification_log SET send_at = now() - interval '1 second' WHERE ref_id = ? AND status = 'queued'").param(id).update();
        int before = outbox.to(phoneOf(customer)).size();
        notifier.dispatchDue();
        assertThat(outbox.to(phoneOf(customer))).hasSize(before);
        assertThat(fx.jdbc().sql("SELECT count(*) FROM notification_log WHERE ref_id = ? AND template LIKE 'appointment_reminder%' AND status = 'queued'")
            .param(id).query(Integer.class).single()).isZero();
    }

    @Test
    void markReadyTextsTheCustomer() {
        var shop = fx.liveBusiness("food");
        fx.jdbc().sql("UPDATE business SET cash_enabled = true WHERE id = ?").param(shop.businessId()).update();
        UUID jollof = fx.product(shop.businessId(), "food", "Jollof rice", 1200, false);
        var drop = fx.liveDrop(shop, jollof, 10, 10);
        UUID customer = fx.customer();
        var placed = orders.place(new OrderService.PlaceOrder(customer, shop.businessId(), drop.dropId(), drop.slotId(), "collection", null,
            List.of(new OrderService.LineInput(jollof, null, List.of(), 2)), null, null, true, null, null, null));
        assertThat(placed.order().status()).isEqualTo("paid");

        orders.markReady(shop.businessId(), placed.order().id());

        assertThat(outbox.to(phoneOf(customer))).anyMatch(s -> s.body().contains("is ready") && s.body().contains(placed.order().code()));
    }

    @Test
    void whatsAppRepliesUseATemplateOutsideTheWindowAndTextInside() throws Exception {
        var shop = fx.liveBusiness("service");
        String phone = "+447700" + (100000 + new java.util.Random().nextInt(899999));
        var convo = inbox.openAsBusiness(shop.businessId(), null, phone, "Ada");

        var first = inbox.sendAsBusiness(shop.businessId(), convo.id(), shop.ownerId(), "Hi Ada, your braids are ready to book", null);
        assertThat(first.sentAsTemplate()).isTrue();
        assertThat(outbox.to(phone)).anyMatch(s -> s.title().equals("plug_whatsapp_reply_notice"));

        // Ada replies on WhatsApp: the signed webhook opens the 24-hour window.
        String body = """
            {"entry":[{"changes":[{"value":{"contacts":[{"profile":{"name":"Ada"}}],
              "messages":[{"from":"%s","id":"wamid.test-%s","timestamp":"%d","type":"text","text":{"body":"Yes please, Saturday?"}}]}}]}]}"""
            .formatted(phone.substring(1), UUID.randomUUID(), Instant.now().getEpochSecond());
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec("fake-whatsapp-secret".getBytes(), "HmacSHA256"));
        String sig = "sha256=" + java.util.HexFormat.of().formatHex(mac.doFinal(body.getBytes()));
        mvc.perform(post("/v1/webhooks/whatsapp").contentType(MediaType.APPLICATION_JSON).content(body).header("X-Hub-Signature-256", sig))
            .andExpect(status().isOk());
        mvc.perform(post("/v1/webhooks/whatsapp").contentType(MediaType.APPLICATION_JSON).content(body).header("X-Hub-Signature-256", "sha256=00"))
            .andExpect(status().isUnauthorized());

        var thread = inbox.threadForBusiness(shop.businessId(), convo.id(), null, 20);
        assertThat(thread.conversation().windowOpen()).isTrue();
        assertThat(thread.messages()).extracting(InboxService.MessageView::body).contains("Yes please, Saturday?");

        var second = inbox.sendAsBusiness(shop.businessId(), convo.id(), shop.ownerId(), "Saturday 10am works", null);
        assertThat(second.sentAsTemplate()).isFalse();
        assertThat(outbox.to(phone)).anyMatch(s -> s.body().endsWith("Saturday 10am works"));
    }

    @Test
    void theInboxFiltersByChannel() {
        var shop = fx.liveBusiness("service");
        var viaApp = inbox.openAsCustomer(fx.customer(), shop.businessId(), "plug");
        inbox.sendAsCustomer(viaApp.id(), customerOf(viaApp.id()), "Is there parking?", null);
        var viaPage = inbox.openAsCustomer(fx.customer(), shop.businessId(), "booking_page");
        inbox.sendAsCustomer(viaPage.id(), customerOf(viaPage.id()), "Can I collect at 7?", null);

        assertThat(inbox.forBusiness(shop.businessId(), "plug")).extracting(InboxService.ConversationView::id).containsExactly(viaApp.id());
        assertThat(inbox.forBusiness(shop.businessId(), "booking_page")).extracting(InboxService.ConversationView::id).containsExactly(viaPage.id());
        assertThat(inbox.forBusiness(shop.businessId(), "all")).hasSize(2);
        assertThat(inbox.forBusiness(shop.businessId(), "whatsapp")).isEmpty();
    }

    private UUID customerOf(UUID conversationId) {
        return fx.jdbc().sql("SELECT customer_id FROM conversation WHERE id = ?").param(conversationId).query(UUID.class).single();
    }
}
