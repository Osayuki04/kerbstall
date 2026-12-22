package com.plug.booking;

import static org.assertj.core.api.Assertions.assertThat;

import com.plug.Fixtures;
import com.plug.IntegrationTest;
import com.plug.booking.app.BookingService;
import com.plug.shared.events.Events;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.event.ApplicationEvents;
import org.springframework.test.context.event.RecordApplicationEvents;

@RecordApplicationEvents
class HoldExpiryTest extends IntegrationTest {
    @Autowired Fixtures fx;
    @Autowired BookingService bookings;
    @Autowired ApplicationEvents events;

    @Test
    void unpaidHoldIsCancelledAndTheSlotFreed() {
        var shop = fx.liveBusiness("service");
        UUID service = fx.service(shop.businessId(), 60, 5000, 1000);
        UUID customer = fx.customer();
        var start = Fixtures.tomorrowAt(11);
        var result = bookings.book(new BookingService.BookRequest(customer, shop.businessId(), service, shop.staffId(), start,
            List.of(), null, null, null, false, "marketplace", null, "plug://pay/return"));
        UUID id = result.booking().id();
        assertThat(result.booking().status()).isEqualTo("pending_payment");

        fx.jdbc().sql("UPDATE appointment SET hold_expires_at = now() - interval '1 minute' WHERE id = ?").param(id).update();
        int expired = bookings.expireHolds();

        assertThat(expired).isGreaterThanOrEqualTo(1);
        assertThat(fx.jdbc().sql("SELECT status FROM appointment WHERE id = ?").param(id).query(String.class).single()).isEqualTo("cancelled");
        assertThat(events.stream(Events.HoldExpired.class)).anyMatch(e -> e.appointmentId().equals(id) && e.customerId().equals(customer));

        // The abandoned-booking text is queued for an hour later (sent by the dispatcher, unless they book again first).
        var queued = fx.jdbc().sql("""
            SELECT channel, status, send_at FROM notification_log WHERE template = 'abandoned_booking' AND ref_id = ?""")
            .param(id).query().listOfRows();
        assertThat(queued).extracting(r -> r.get("channel")).contains("sms");
        assertThat(queued).allSatisfy(r -> {
            assertThat(r.get("status")).isEqualTo("queued");
            assertThat(((java.sql.Timestamp) r.get("send_at")).toInstant()).isAfter(java.time.Instant.now().plusSeconds(55 * 60));
        });

        // The slot can be booked again straight away (Redis hold released, constraint no longer applies).
        var again = bookings.book(new BookingService.BookRequest(fx.customer(), shop.businessId(), service, shop.staffId(), start,
            List.of(), null, null, null, false, "marketplace", null, "plug://pay/return"));
        assertThat(again.booking().status()).isEqualTo("pending_payment");
    }
}
