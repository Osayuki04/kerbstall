package com.plug.ordering;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.plug.Fixtures;
import com.plug.IntegrationTest;
import com.plug.ordering.app.OrderService;
import com.plug.shared.error.ApiException;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** C29: a customer who closed the checkout can pay again while the order still holds its plates, and not after. */
class OrderPaymentRetryTest extends IntegrationTest {
    @Autowired Fixtures fx;
    @Autowired OrderService orders;

    @Test
    void retryStartsANewPaymentWhileTheHoldLastsThenRefuses() {
        var shop = fx.liveBusiness("food");
        UUID dish = fx.product(shop.businessId(), "food", "Pepper soup", 700, false);
        var drop = fx.liveDrop(shop, dish, 5, 10);
        UUID customer = fx.customer();
        var placed = orders.place(new OrderService.PlaceOrder(customer, shop.businessId(), drop.dropId(), drop.slotId(), "collection", null,
            List.of(new OrderService.LineInput(dish, null, List.of(), 2)), null, null, false, "marketplace", null, "plug://pay/return"));
        UUID orderId = placed.order().id();
        assertThat(placed.payment()).isNotNull();

        var again = orders.retryPayment(orderId, customer, "plug://pay/return");
        assertThat(again.id()).isNotEqualTo(placed.payment().id());
        assertThat(again.amount()).isEqualTo(1400);

        assertThatThrownBy(() -> orders.retryPayment(orderId, fx.customer(), null))
            .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("not-found"));

        fx.jdbc().sql("UPDATE orders SET expires_at = now() - interval '1 minute' WHERE id = ?").param(orderId).update();
        assertThatThrownBy(() -> orders.retryPayment(orderId, customer, null))
            .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("hold-expired"));
    }
}
