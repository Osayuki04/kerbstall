package com.plug.journeys;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.Fixtures;
import com.plug.Http;
import com.plug.IntegrationTest;
import com.plug.shared.events.Events;
import com.plug.shared.security.TokenKeys;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.test.context.event.ApplicationEvents;
import org.springframework.test.context.event.RecordApplicationEvents;
import org.springframework.test.web.servlet.MockMvc;

/**
 * A home cook's week over HTTP: put out a menu (a drop), a customer orders and pays, the cook works the order
 * through preparing, ready and collected, and the customer reviews it. Then the cook invites a helper, who joins
 * the team from the invite link and sees the orders.
 */
@RecordApplicationEvents
class FoodAndTeamJourneyTest extends IntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired Fixtures fx;
    @Autowired TokenKeys keys;
    @Autowired ApplicationEvents events;

    @Test
    void aDropIsOrderedPaidCollectedAndReviewed() throws Exception {
        Fixtures.Shop shop = fx.liveBusiness("food");
        String id = shop.businessId().toString();
        Http cook = Http.as(mvc, mapper, keys, shop.ownerId());

        JsonNode jollof = cook.post("/v1/business/{id}/products", Map.of("kind", "food", "name", "Jollof and chicken",
            "price", 1200, "allergens", List.of("celery")), id);
        String productId = jollof.get("id").asText();

        LocalDate day = LocalDate.now(ZoneOffset.UTC).plusDays(2);
        Instant open = day.atTime(17, 0).toInstant(ZoneOffset.UTC);
        JsonNode drop = cook.post("/v1/business/{id}/drops", Map.of("title", "Friday menu", "dropDate", day.toString(),
            "orderCutoff", day.atTime(12, 0).toInstant(ZoneOffset.UTC).toString(),
            "collectionStart", open.toString(), "collectionEnd", open.plusSeconds(7200).toString(),
            "locationId", shop.locationId().toString(),
            "items", List.of(Map.of("productId", productId, "qty", 10)),
            "slots", List.of(Map.of("start", open.toString(), "end", open.plusSeconds(3600).toString(), "type", "collection", "maxOrders", 5))), id);
        String dropId = drop.get("id").asText();
        cook.post("/v1/business/{id}/drops/{d}/publish", null, id, dropId);

        // ---- a customer sees the menu and orders two plates ----
        JsonNode menu = Http.anonymous(mvc, mapper).get("/v1/drops/{d}", dropId);
        assertThat(menu.get("takingOrders").asBoolean()).isTrue();
        String slotId = menu.get("slots").get(0).get("id").asText();
        Http customer = Http.newAccount(mvc, mapper, "Kwame Asante");
        JsonNode placed = customer.post("/v1/orders", Map.of("businessId", id, "dropId", dropId, "slotId", slotId,
            "type", "collection", "lines", List.of(Map.of("productId", productId, "qty", 2)), "returnUrl", "plug://pay/return"));
        String orderId = placed.get("order").get("id").asText();
        assertThat(placed.get("payment").get("amount").asLong()).isEqualTo(2400);

        String ref = placed.get("payment").get("clientSecret").asText().replace("fake_secret_", "");
        Http.anonymous(mvc, mapper).post("/v1/dev/payments/stripe/{ref}/succeed", null, ref);
        assertThat(customer.get("/v1/orders/{o}", orderId).get("status").asText()).isEqualTo("paid");
        assertThat(Http.anonymous(mvc, mapper).get("/v1/drops/{d}", dropId).get("items").get(0).get("qtyLeft").asInt()).isEqualTo(8);

        // ---- the cook works the order ----
        assertThat(cook.get("/v1/business/{id}/orders/board", id).toString()).contains(orderId);
        cook.post("/v1/business/{id}/orders/{o}/preparing", null, id, orderId);
        cook.post("/v1/business/{id}/orders/{o}/ready", null, id, orderId);
        cook.post("/v1/business/{id}/orders/{o}/complete", null, id, orderId);
        assertThat(customer.get("/v1/orders/{o}", orderId).get("status").asText()).isEqualTo("completed");
        assertThat(cook.get("/v1/business/{id}/transactions", id).toString()).contains("2400");

        JsonNode review = customer.post("/v1/reviews", Map.of("orderId", orderId, "rating", 5, "body", "Smoky and generous."));
        assertThat(review.get("rating").asInt()).isEqualTo(5);

        // ---- the cook moves to Kerbstall Pro, which a team needs ----
        String checkout = cook.post("/v1/business/{id}/plan/checkout", Map.of(), id).get("checkoutUrl").asText();
        java.net.URI hosted = java.net.URI.create(checkout);
        assertThat(Http.anonymous(mvc, mapper).status(HttpMethod.GET, hosted.getRawPath() + "?" + hosted.getRawQuery(), null)).isEqualTo(303);

        // ---- a helper joins the team from the invite link ----
        JsonNode helper = cook.post("/v1/business/{id}/staff", Map.of("displayName", "Ama", "email", "ama@example.com",
            "role", "staff", "permissions", Map.of("all_bookings", true)), id);
        assertThat(helper.get("id")).isNotNull();
        String link = events.stream(Events.StaffInvited.class).toList().getLast().link();
        String token = link.substring(link.lastIndexOf('/') + 1);

        JsonNode preview = Http.anonymous(mvc, mapper).get("/v1/staff-invites/{t}", token);
        assertThat(preview.get("businessName").asText()).isEqualTo("Test Studio");
        assertThat(preview.get("businessId").asText()).isEqualTo(id);
        assertThat(preview.get("status").asText()).isEqualTo("open");

        Http ama = Http.newAccount(mvc, mapper, "Ama Owusu");
        assertThat(ama.status(HttpMethod.GET, "/v1/business/" + id + "/orders/board", null)).isEqualTo(403);
        ama.post("/v1/staff-invites/{t}/accept", null, token);
        assertThat(ama.get("/v1/business/mine").toString()).contains(id);
        assertThat(ama.get("/v1/business/{id}/orders?from=" + Instant.now().minusSeconds(86400) + "&to=" + Instant.now().plusSeconds(86400 * 7), id).toString()).contains(orderId);
        assertThat(Http.anonymous(mvc, mapper).get("/v1/staff-invites/{t}", token).get("status").asText()).isEqualTo("used");
        assertThat(Http.newAccount(mvc, mapper, "Someone Else").status(HttpMethod.POST, "/v1/staff-invites/" + token + "/accept", null))
            .isEqualTo(409);
    }
}
