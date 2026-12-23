package com.plug.journeys;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.Http;
import com.plug.IntegrationTest;
import com.plug.messaging.infra.FakeChannels;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;

/**
 * The whole life of a service business, over HTTP with real tokens, as the apps drive it: a new owner signs up,
 * sets up the business, passes every check and goes live; a new customer finds it, books, pays the deposit,
 * messages the business and reviews the visit; the owner sees it all in the calendar, inbox and money screens.
 */
class ServiceBusinessJourneyTest extends IntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired JdbcClient jdbc;
    @Autowired FakeChannels.FakeOutbox outbox;
    @Autowired com.plug.identity.app.UserService users;

    private static String code(List<FakeChannels.Sent> sent) {
        Matcher m = Pattern.compile("\\b(\\d{6})\\b").matcher(sent.getLast().body());
        assertThat(m.find()).as("a 6-digit code in: %s", sent.getLast().body()).isTrue();
        return m.group(1);
    }

    @Test
    void aNewBusinessGoesLiveAndTakesItsFirstPaidBooking() throws Exception {
        // ---- the owner signs up and creates the business ----
        Http owner = Http.newAccount(mvc, mapper, "Zainab Bello");
        String phone = "+4477009" + (10000 + (int) (Math.random() * 89999));
        String email = "studio-" + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
        JsonNode biz = owner.post("/v1/business", Map.of("name", "Zee Braids", "type", "service", "setup", "solo",
            "categories", List.of("braids"), "country", "GB", "phone", phone, "email", email));
        String id = biz.get("id").asText();
        assertThat(owner.get("/v1/me").get("roles").toString()).contains("business_owner");

        JsonNode summary = owner.get("/v1/business/{id}/verification", id).get("summary");
        assertThat(summary.get("missing").toString()).contains("phone", "email", "location");

        // ---- phone and email codes ----
        owner.post("/v1/business/{id}/verification/phone/start", null, id);
        owner.post("/v1/business/{id}/verification/phone/confirm", Map.of("code", code(outbox.to(phone))), id);
        owner.post("/v1/business/{id}/verification/email/start", null, id);
        assertThat(owner.status(HttpMethod.POST, "/v1/business/" + id + "/verification/email/confirm", Map.of("code", "000000")))
            .isEqualTo(400);
        owner.post("/v1/business/{id}/verification/email/confirm", Map.of("code", code(outbox.to(email))), id);

        // ---- where and when ----
        JsonNode loc = owner.post("/v1/business/{id}/locations", Map.of("name", "Studio", "addressLine1", "9 Lionel Street",
            "city", "Birmingham", "postcode", "B3 1AQ", "areaLabel", "City Centre", "lat", 52.4823, "lng", -1.9022, "main", true), id);
        String locationId = loc.get("id").asText();
        owner.put("/v1/business/{id}/locations/{loc}/hours", IntStream.rangeClosed(1, 7)
            .mapToObj(d -> Map.of("weekday", d, "start", "08:00", "end", "20:00")).toList(), id, locationId);
        owner.put("/v1/business/{id}/policies", Map.of("minNoticeMinutes", 0, "autoAccept", true), id);

        // ---- ID, proof of address and payouts ----
        JsonNode idCheck = owner.post("/v1/business/{id}/verification/id-check", Map.of("returnUrl", "plug://done"), id);
        String provider = jdbc.sql("SELECT provider FROM verification WHERE business_id = ?::uuid AND type = 'id_document'")
            .param(id).query(String.class).single();
        assertThat(Http.anonymous(mvc, mapper).status(HttpMethod.GET, "/v1/dev/identity/" + provider + "/" + idCheck.get("providerRef").asText(), null))
            .isEqualTo(200);
        owner.post("/v1/business/{id}/verification/documents", Map.of("type", "address",
            "documents", List.of("private/" + id + "/address.pdf")), id);
        owner.post("/v1/business/{id}/payments/accounts", Map.of("provider", "stripe", "returnUrl", "plug://payouts"), id);

        summary = owner.post("/v1/business/{id}/submit", null, id);
        assertThat(summary.get("businessStatus").asText()).isEqualTo("in_review");

        // ---- Kerbstall's team approves the address ----
        Http admin = Http.newAccount(mvc, mapper, "Kerbstall Reviewer");
        UUID adminId = UUID.fromString(admin.get("/v1/me").get("id").asText());
        users.addRole(adminId, "admin");
        String addressCheck = jdbc.sql("SELECT id FROM verification WHERE business_id = ?::uuid AND type = 'address'")
            .param(id).query(String.class).single();
        assertThat(owner.status(HttpMethod.POST, "/v1/admin/verifications/" + addressCheck + "/decision", Map.of("decision", "approved")))
            .isEqualTo(403);
        admin.post("/v1/admin/verifications/{v}/decision", Map.of("decision", "approved"), addressCheck);
        assertThat(owner.get("/v1/business/{id}/verification", id).get("summary").get("businessStatus").asText()).isEqualTo("live");

        // ---- a service ----
        JsonNode service = owner.post("/v1/business/{id}/services", Map.of("name", "Knotless braids", "durationMin", 180,
            "price", 9000, "depositType", "fixed", "depositValue", 2500), id);
        String serviceId = service.get("id").asText();

        // ---- a customer finds it and books ----
        Http customer = Http.newAccount(mvc, mapper, "Ruth Mensah");
        JsonNode profile = Http.anonymous(mvc, mapper).get("/v1/businesses/{slug}", biz.get("slug").asText());
        assertThat(profile.get("name").asText()).isEqualTo("Zee Braids");
        JsonNode avail = customer.get("/v1/businesses/{id}/availability?serviceId={s}&from={f}&days=7", id, serviceId, java.time.LocalDate.now().plusDays(1));
        String start = null;
        for (JsonNode day : avail.get("days")) {
            if (day.get("slots").size() > 0) {
                start = day.get("slots").get(0).get("start").asText();
                break;
            }
        }
        assertThat(start).as("an open time in the next week").isNotNull();
        JsonNode booked = customer.post("/v1/bookings", Map.of("businessId", id, "serviceId", serviceId, "start", start,
            "source", "marketplace", "returnUrl", "plug://pay/return"));
        String bookingId = booked.get("booking").get("id").asText();
        JsonNode payment = booked.get("payment");
        assertThat(payment.get("amount").asLong()).isEqualTo(2500);
        assertThat(payment.get("purpose").asText()).isEqualTo("deposit");

        // Someone else can't see it.
        Http stranger = Http.newAccount(mvc, mapper, "Nosy Neighbour");
        assertThat(stranger.status(HttpMethod.GET, "/v1/bookings/" + bookingId, null)).isIn(403, 404);
        assertThat(stranger.status(HttpMethod.GET, "/v1/business/" + id + "/calendar?from=" + start + "&to=" + start, null)).isEqualTo(403);

        // ---- the deposit is paid ----
        String ref = payment.get("clientSecret").asText().replace("fake_secret_", "");
        Http.anonymous(mvc, mapper).post("/v1/dev/payments/stripe/{ref}/succeed", null, ref);
        assertThat(customer.get("/v1/bookings/{b}", bookingId).get("status").asText()).isEqualTo("confirmed");
        assertThat(customer.get("/v1/bookings").toString()).contains(bookingId);

        // ---- the owner sees it ----
        java.time.Instant at = java.time.Instant.parse(start);
        assertThat(owner.get("/v1/business/{id}/calendar?from={f}&to={t}", id, at.minusSeconds(3600), at.plusSeconds(86400)).toString())
            .contains(bookingId);
        assertThat(owner.get("/v1/business/{id}/money", id).toString()).isNotBlank();
        assertThat(owner.get("/v1/business/{id}/transactions", id).toString()).contains("2500");

        // ---- messages both ways ----
        JsonNode convo = customer.post("/v1/conversations", Map.of("businessId", id));
        String convoId = convo.get("id").asText();
        customer.post("/v1/conversations/{c}/messages", Map.of("body", "Can I bring my own hair?"), convoId);
        JsonNode inbox = owner.get("/v1/business/{id}/conversations", id);
        assertThat(inbox.toString()).contains(convoId);
        owner.post("/v1/business/{id}/conversations/{c}/messages", Map.of("body", "Yes, 3 packs of 26 inch."), id, convoId);
        assertThat(customer.get("/v1/conversations/{c}", convoId).toString()).contains("3 packs of 26 inch");

        // ---- the visit happens and is reviewed ----
        jdbc.sql("UPDATE appointment SET start_at = start_at - interval '8 days', end_at = end_at - interval '8 days' WHERE id = ?::uuid")
            .param(bookingId).update();
        owner.post("/v1/business/{id}/bookings/{b}/complete", null, id, bookingId);
        JsonNode review = customer.post("/v1/reviews", Map.of("appointmentId", bookingId, "rating", 5, "body", "Neat and quick."));
        owner.put("/v1/business/{id}/reviews/{r}/reply", Map.of("reply", "Thank you, Ruth!"), id, review.get("id").asText());
        JsonNode reviews = Http.anonymous(mvc, mapper).get("/v1/businesses/{id}/reviews", id);
        assertThat(reviews.toString()).contains("Neat and quick.", "Thank you, Ruth!");
        assertThat(customer.status(HttpMethod.POST, "/v1/reviews", Map.of("appointmentId", bookingId, "rating", 4))).isEqualTo(409);
    }
}
