package com.plug.assistant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.plug.Fixtures;
import com.plug.IntegrationTest;
import com.plug.assistant.app.AssistantService;
import com.plug.assistant.app.BusinessFacts;
import com.plug.shared.error.ApiException;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class AssistantTest extends IntegrationTest {
    @Autowired Fixtures fx;
    @Autowired AssistantService assistant;

    @Test
    void callsAreLoggedLimitedAndKeptToTheBusinessesOwnData() {
        var shop = fx.liveBusiness("service");
        UUID service = fx.service(shop.businessId(), 300, 8500, 1000);

        var answer = assistant.describe(shop.businessId(), shop.ownerId(), "service", service, "mid-back, hair included");
        assertThat(answer.text()).isNotBlank();
        assertThat(answer.usage().usedToday()).isEqualTo(1);
        assertThat(answer.usage().dailyLimit()).isEqualTo(20);
        assertThat(fx.jdbc().sql("SELECT input_tokens FROM assistant_usage WHERE business_id = ? AND feature = 'describe'")
            .param(shop.businessId()).query(Integer.class).single()).isPositive();

        var other = fx.liveBusiness("service");
        assertThatThrownBy(() -> assistant.describe(other.businessId(), other.ownerId(), "service", service, null))
            .isInstanceOf(ApiException.class);

        assertThat(assistant.ask(shop.businessId(), shop.ownerId(), "Which day is busiest?").text()).isNotBlank();
        assertThat(assistant.planWeek(shop.businessId(), shop.ownerId()).text()).isNotBlank();
        assertThat(assistant.draftReply(shop.businessId(), shop.ownerId(), null, "Are you free Saturday?").text()).isNotBlank();

        for (int i = 0; i < 16; i++) {
            fx.jdbc().sql("INSERT INTO assistant_usage (business_id, feature, model, input_tokens, output_tokens) VALUES (?, 'chat', 'x', 1, 1)")
                .param(shop.businessId()).update();
        }
        assertThat(assistant.usage(shop.businessId()).remaining()).isZero();
        assertThatThrownBy(() -> assistant.ask(shop.businessId(), shop.ownerId(), "Anything else?"))
            .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("assistant-limit"));

        fx.jdbc().sql("UPDATE business SET plan = 'pro' WHERE id = ?").param(shop.businessId()).update();
        assertThat(assistant.usage(shop.businessId()).remaining()).isEqualTo(180);
    }

    @Test
    void quietWeeksGetNoSummaryAndHeadlinesReadNaturally() {
        var shop = fx.liveBusiness("food");
        assertThat(assistant.latest(shop.businessId())).isEmpty();

        var week = new BusinessFacts.Week(LocalDate.of(2026, 11, 2), LocalDate.of(2026, 11, 8), 118000, "GBP", 42, 0, 1, 105400, 12,
            "Saturday", "Thursday mornings", List.of());
        assertThat(BusinessFacts.headline(week)).isEqualTo("£1,180 from 42 bookings, up 12%");
        var food = new BusinessFacts.Week(LocalDate.of(2026, 11, 2), LocalDate.of(2026, 11, 8), 54000, "GBP", 0, 1, 0, 60000, -10,
            null, null, List.of());
        assertThat(BusinessFacts.headline(food)).isEqualTo("£540 from 1 order, down 10%");
    }
}
