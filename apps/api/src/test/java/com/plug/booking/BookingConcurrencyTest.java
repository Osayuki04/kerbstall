package com.plug.booking;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.plug.Fixtures;
import com.plug.IntegrationTest;
import com.plug.booking.app.BookingService;
import com.plug.shared.error.ApiException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;

class BookingConcurrencyTest extends IntegrationTest {
    @Autowired Fixtures fx;
    @Autowired BookingService bookings;

    @Test
    void fiftyCustomersRacingForOneSlotGiveExactlyOneBooking() throws Exception {
        var shop = fx.liveBusiness("service");
        UUID service = fx.service(shop.businessId(), 60, 5000, 1000);
        Instant start = Fixtures.tomorrowAt(10);
        List<UUID> customers = new ArrayList<>();
        for (int i = 0; i < 50; i++) customers.add(fx.customer());

        CountDownLatch go = new CountDownLatch(1);
        List<Future<String>> results = new ArrayList<>();
        try (ExecutorService pool = Executors.newFixedThreadPool(50)) {
            for (UUID c : customers) {
                results.add(pool.submit(() -> {
                    go.await();
                    try {
                        bookings.book(new BookingService.BookRequest(c, shop.businessId(), service, shop.staffId(), start,
                            List.of(), null, null, null, false, "marketplace", null, "plug://pay/return"));
                        return "ok";
                    } catch (ApiException e) {
                        return e.code();
                    }
                }));
            }
            go.countDown();
            pool.shutdown();
            assertThat(pool.awaitTermination(60, TimeUnit.SECONDS)).isTrue();
        }
        List<String> outcomes = new ArrayList<>();
        for (Future<String> f : results) outcomes.add(f.get());

        assertThat(outcomes).filteredOn("ok"::equals).hasSize(1);
        assertThat(outcomes).filteredOn(o -> !"ok".equals(o)).containsOnly("slot-taken");
        Integer holding = fx.jdbc().sql("""
            SELECT count(*) FROM appointment
            WHERE staff_id = ? AND status IN ('held','pending_payment','confirmed') AND during && tstzrange(?, ? , '[)')""")
            .params(shop.staffId(), java.sql.Timestamp.from(start), java.sql.Timestamp.from(start.plusSeconds(3600)))
            .query(Integer.class).single();
        assertThat(holding).isEqualTo(1);
    }

    @Test
    void overlappingTimesAreAlsoRefused() {
        var shop = fx.liveBusiness("service");
        UUID service = fx.service(shop.businessId(), 60, 5000, 1000);
        bookings.book(new BookingService.BookRequest(fx.customer(), shop.businessId(), service, shop.staffId(), Fixtures.tomorrowAt(10),
            List.of(), null, null, null, false, "marketplace", null, "plug://pay/return"));
        Instant halfPast = Fixtures.tomorrowAt(10).plusSeconds(30 * 60);
        assertThatThrownBy(() -> bookings.book(new BookingService.BookRequest(fx.customer(), shop.businessId(), service, shop.staffId(),
            halfPast, List.of(), null, null, null, false, "marketplace", null, "plug://pay/return")))
            .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("slot-taken"));
    }

    @Test
    void theDatabaseRefusesOverlapsEvenWithoutTheRedisHold() {
        var shop = fx.liveBusiness("service");
        UUID service = fx.service(shop.businessId(), 60, 5000, 0);
        UUID c = fx.customer();
        String insert = """
            INSERT INTO appointment (business_id, location_id, staff_id, customer_id, service_id, start_at, end_at, status, price, currency, source)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed', 5000, 'GBP', 'manual')""";
        Instant s = Fixtures.tomorrowAt(14);
        fx.jdbc().sql(insert).params(shop.businessId(), shop.locationId(), shop.staffId(), c, service,
            java.sql.Timestamp.from(s), java.sql.Timestamp.from(s.plusSeconds(3600))).update();
        assertThatThrownBy(() -> fx.jdbc().sql(insert).params(shop.businessId(), shop.locationId(), shop.staffId(), c, service,
            java.sql.Timestamp.from(s.plusSeconds(1800)), java.sql.Timestamp.from(s.plusSeconds(5400))).update())
            .isInstanceOf(DataIntegrityViolationException.class);
    }
}
