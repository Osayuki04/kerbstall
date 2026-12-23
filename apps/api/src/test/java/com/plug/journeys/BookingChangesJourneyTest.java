package com.plug.journeys;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.Fixtures;
import com.plug.Http;
import com.plug.IntegrationTest;
import com.plug.shared.security.TokenKeys;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Plans change, over HTTP: the owner blocks out a morning, a customer books in the afternoon, moves the booking,
 * can't move it into the blocked time, then cancels. Taken and blocked times never show as free.
 */
class BookingChangesJourneyTest extends IntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired Fixtures fx;
    @Autowired TokenKeys keys;

    @Test
    void aBookingIsMovedAndCancelledAroundBlockedTime() throws Exception {
        Fixtures.Shop shop = fx.liveBusiness("service");
        String id = shop.businessId().toString();
        String serviceId = fx.service(shop.businessId(), 60, 4000, 1000).toString();
        Http owner = Http.as(mvc, mapper, keys, shop.ownerId());

        Instant ten = inThreeDaysAt(10), two = inThreeDaysAt(14), three = inThreeDaysAt(15);
        owner.post("/v1/business/{id}/time-off", Map.of("staffId", shop.staffId().toString(), "start", ten.toString(),
            "end", ten.plusSeconds(7200).toString(), "reason", "Dentist"), id);
        assertThat(free(id, serviceId)).doesNotContain(ten, ten.plusSeconds(3600)).contains(two, three);

        Http customer = Http.newAccount(mvc, mapper, "Efua Boateng");
        JsonNode booked = customer.post("/v1/bookings", Map.of("businessId", id, "serviceId", serviceId, "start", two.toString(),
            "source", "marketplace", "returnUrl", "plug://pay/return"));
        String bookingId = booked.get("booking").get("id").asText();
        String ref = booked.get("payment").get("clientSecret").asText().replace("fake_secret_", "");
        Http.anonymous(mvc, mapper).post("/v1/dev/payments/stripe/{ref}/succeed", null, ref);
        assertThat(free(id, serviceId)).doesNotContain(two);

        JsonNode moved = customer.post("/v1/bookings/{b}/reschedule", Map.of("start", three.toString()), bookingId);
        assertThat(Instant.parse(moved.get("start").asText())).isEqualTo(three);
        assertThat(free(id, serviceId)).contains(two).doesNotContain(three);
        assertThat(customer.status(HttpMethod.POST, "/v1/bookings/" + bookingId + "/reschedule", Map.of("start", ten.toString())))
            .isBetween(400, 499);

        JsonNode cancelled = customer.post("/v1/bookings/{b}/cancel", Map.of("reason", "Something came up"), bookingId);
        assertThat(cancelled.toString()).contains("cancelled");
        assertThat(customer.get("/v1/bookings/{b}", bookingId).get("status").asText()).isEqualTo("cancelled");
        assertThat(free(id, serviceId)).contains(three);
    }

    /** Far enough ahead that the usual 24-hour change window is open. */
    private static Instant inThreeDaysAt(int hour) {
        return Fixtures.tomorrowAt(hour).plus(java.time.Duration.ofDays(2));
    }

    /** Every free start time on that day, as anyone sees it. */
    private List<Instant> free(String businessId, String serviceId) throws Exception {
        String day = inThreeDaysAt(12).atZone(java.time.ZoneId.of("Europe/London")).toLocalDate().toString();
        JsonNode avail = Http.anonymous(mvc, mapper).get("/v1/businesses/{id}/availability?serviceId={s}&from={f}&days=1",
            businessId, serviceId, day);
        List<Instant> out = new ArrayList<>();
        for (JsonNode d : avail.get("days")) for (JsonNode s : d.get("slots")) out.add(Instant.parse(s.get("start").asText()));
        return out;
    }
}
