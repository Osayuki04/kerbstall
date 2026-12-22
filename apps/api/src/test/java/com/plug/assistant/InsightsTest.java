package com.plug.assistant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.plug.Fixtures;
import com.plug.IntegrationTest;
import com.plug.assistant.app.InsightsService;
import com.plug.shared.error.ApiException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class InsightsTest extends IntegrationTest {
    @Autowired Fixtures fx;
    @Autowired InsightsService insights;

    private void visit(Fixtures.Shop shop, UUID service, UUID customer, String guest, String source, Instant start) {
        fx.jdbc().sql("""
            INSERT INTO appointment (business_id, location_id, staff_id, customer_id, guest_name, service_id, start_at, end_at,
                                     status, price, currency, source)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'completed', 5000, 'GBP', ?)""")
            .params(shop.businessId(), shop.locationId(), shop.staffId(), customer, guest, service,
                Timestamp.from(start), Timestamp.from(start.plus(Duration.ofMinutes(30))), source)
            .update();
    }

    @Test
    void countsReturningClientsSourcesAndBusiestDays() {
        var shop = fx.liveBusiness("service");
        UUID service = fx.service(shop.businessId(), 30, 5000, 0);
        UUID amara = fx.customer();
        UUID bola = fx.customer();
        Instant now = Instant.now();

        visit(shop, service, amara, null, "booking_page", now.minus(Duration.ofDays(400)));
        visit(shop, service, amara, null, "booking_page", now.minus(Duration.ofMinutes(60)));
        visit(shop, service, bola, null, "marketplace", now.minus(Duration.ofMinutes(180)));
        visit(shop, service, bola, null, "marketplace", now.minus(Duration.ofMinutes(120)));
        visit(shop, service, null, "Walk-in", "manual", now.minus(Duration.ofMinutes(240)));

        var year = insights.insights(shop.businessId(), "year");
        assertThat(year.bookings()).isEqualTo(4);
        assertThat(year.repeatPercent()).isEqualTo(67);
        assertThat(year.takings()).isEqualTo(20000);
        assertThat(year.busiestDays()).hasSize(7);
        assertThat(year.busiestDays().stream().mapToInt(InsightsService.Day::count).sum()).isEqualTo(4);
        assertThat(year.busiestDay()).isNotNull();
        assertThat(year.sources()).extracting(InsightsService.Source::key, InsightsService.Source::count)
            .containsExactly(
                org.assertj.core.groups.Tuple.tuple("link", 0),
                org.assertj.core.groups.Tuple.tuple("search", 1),
                org.assertj.core.groups.Tuple.tuple("returning", 2),
                org.assertj.core.groups.Tuple.tuple("manual", 1));

        assertThatThrownBy(() -> insights.insights(shop.businessId(), "decade")).isInstanceOf(ApiException.class);
    }
}
