package com.plug.booking;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.Fixtures;
import com.plug.IntegrationTest;
import com.plug.booking.app.BookingQueries;
import com.plug.booking.app.BookingService;
import com.plug.payments.infra.FakePaymentProviders;
import com.plug.shared.events.Events;
import java.time.Instant;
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
class BookingAcceptanceTest extends IntegrationTest {
    @Autowired Fixtures fx;
    @Autowired BookingService bookings;
    @Autowired BookingQueries queries;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired ApplicationEvents events;

    private UUID paidBooking(Fixtures.Shop shop, UUID service, Instant start) throws Exception {
        var r = bookings.book(new BookingService.BookRequest(fx.customer(), shop.businessId(), service, shop.staffId(),
            start, List.of(), null, null, null, false, "marketplace", null, "plug://pay/return"));
        String ref = fx.jdbc().sql("SELECT provider_ref FROM payment WHERE payable_id = ?").param(r.booking().id()).query(String.class).single();
        String body = FakePaymentProviders.event(mapper, "payment.succeeded", Map.of("ref", ref, "amount", 1000, "currency", "GBP"));
        mvc.perform(post("/v1/webhooks/stripe").contentType(MediaType.APPLICATION_JSON).content(body)
            .header(FakePaymentProviders.SIGNATURE_HEADER, FakePaymentProviders.sign(body))).andExpect(status().isOk());
        return r.booking().id();
    }

    @Test
    void instantBookingIsAcceptedOnPayment() throws Exception {
        var shop = fx.liveBusiness("service");
        UUID service = fx.service(shop.businessId(), 60, 5000, 1000);
        UUID id = paidBooking(shop, service, Fixtures.tomorrowAt(10));
        assertThat(queries.forBusiness(shop.businessId(), id).acceptedAt()).isNotNull();
    }

    @Test
    void reviewedBookingsWaitThenCanBeAcceptedOrDeclinedWithAFullRefund() throws Exception {
        var shop = fx.liveBusiness("service");
        fx.jdbc().sql("UPDATE business SET auto_accept = false WHERE id = ?").param(shop.businessId()).update();
        UUID service = fx.service(shop.businessId(), 60, 5000, 1000);
        UUID first = paidBooking(shop, service, Fixtures.tomorrowAt(10));
        UUID second = paidBooking(shop, service, Fixtures.tomorrowAt(12));

        var waiting = queries.requests(shop.businessId());
        assertThat(waiting).extracting(v -> v.id()).contains(first, second);
        assertThat(waiting).allMatch(v -> v.awaitingAcceptance());

        var accepted = bookings.accept(shop.businessId(), first);
        assertThat(accepted.acceptedAt()).isNotNull();
        bookings.accept(shop.businessId(), first);
        assertThat(events.stream(Events.AppointmentAccepted.class)).hasSize(1);

        var declined = bookings.decline(shop.businessId(), second, null, shop.ownerId());
        assertThat(declined.booking().status()).isEqualTo("cancelled");
        assertThat(declined.booking().cancelledBy()).isEqualTo("business");
        assertThat(declined.refunded()).isEqualTo(1000);

        var after = queries.requests(shop.businessId());
        assertThat(after).filteredOn(v -> v.id().equals(second)).singleElement().satisfies(v -> assertThat(v.status()).isEqualTo("cancelled"));
        assertThat(after).noneMatch(v -> v.awaitingAcceptance());
    }
}
