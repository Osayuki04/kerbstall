package com.plug.journeys;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.Fixtures;
import com.plug.Http;
import com.plug.IntegrationTest;
import com.plug.shared.security.TokenKeys;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.test.web.servlet.MockMvc;

/**
 * A small shop over HTTP: list an item with three in stock, a customer orders two for delivery and pays, the
 * stock goes down and nobody can buy more than is left, the owner sends the order out and then refunds it.
 */
class ShopJourneyTest extends IntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired Fixtures fx;
    @Autowired TokenKeys keys;

    static final Map<String, Object> HOME = Map.of("line1", "12 Rye Lane", "city", "London", "postcode", "SE15 4ST");

    @Test
    void anItemIsBoughtDeliveredAndRefunded() throws Exception {
        Fixtures.Shop shop = fx.liveBusiness("products");
        String id = shop.businessId().toString();
        Http owner = Http.as(mvc, mapper, keys, shop.ownerId());

        String candle = owner.post("/v1/business/{id}/products", Map.of("kind", "item", "name", "Fig candle",
            "price", 2400, "initialQty", 3, "lowAt", 1), id).get("id").asText();
        assertThat(Http.anonymous(mvc, mapper).get("/v1/businesses/{id}", id).toString()).contains("Fig candle");

        Http customer = Http.newAccount(mvc, mapper, "Zainab Bello");
        JsonNode placed = customer.post("/v1/orders", Map.of("businessId", id, "type", "delivery", "address", HOME,
            "lines", List.of(Map.of("productId", candle, "qty", 2)), "returnUrl", "plug://pay/return"));
        String orderId = placed.get("order").get("id").asText();
        assertThat(placed.get("payment").get("amount").asLong()).isEqualTo(4800);
        String ref = placed.get("payment").get("clientSecret").asText().replace("fake_secret_", "");
        Http.anonymous(mvc, mapper).post("/v1/dev/payments/stripe/{ref}/succeed", null, ref);
        assertThat(customer.get("/v1/orders/{o}", orderId).get("status").asText()).isEqualTo("paid");

        // Two sold, one left: an order for two more is turned away.
        assertThat(owner.get("/v1/business/{id}/stock", id).toString()).contains("\"qty\":1");
        assertThat(Http.newAccount(mvc, mapper, "Late Buyer").status(HttpMethod.POST, "/v1/orders", Map.of("businessId", id,
            "type", "delivery", "address", HOME, "lines", List.of(Map.of("productId", candle, "qty", 2)))))
            .isBetween(400, 499);

        owner.post("/v1/business/{id}/orders/{o}/preparing", null, id, orderId);
        owner.post("/v1/business/{id}/orders/{o}/out-for-delivery", null, id, orderId);
        assertThat(customer.get("/v1/orders/{o}", orderId).get("status").asText()).isEqualTo("out_for_delivery");
        owner.post("/v1/business/{id}/orders/{o}/complete", null, id, orderId);

        JsonNode money = owner.get("/v1/business/{id}/money", id);
        assertThat(money.toString()).contains("4800");
        owner.post("/v1/business/{id}/orders/{o}/refund", Map.of("amount", 4800, "reason", "Arrived broken"), id, orderId);
        assertThat(customer.get("/v1/me/payments").toString()).contains("refund");
    }
}
