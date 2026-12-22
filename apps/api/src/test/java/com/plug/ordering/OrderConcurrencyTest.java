package com.plug.ordering;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.plug.Fixtures;
import com.plug.IntegrationTest;
import com.plug.ordering.app.OrderService;
import com.plug.shared.error.ApiException;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class OrderConcurrencyTest extends IntegrationTest {
    @Autowired Fixtures fx;
    @Autowired OrderService orders;

    private OrderService.PlaceOrder order(UUID customer, Fixtures.Shop shop, Fixtures.Drop drop, UUID product, int qty) {
        return new OrderService.PlaceOrder(customer, shop.businessId(), drop.dropId(), drop.slotId(), "collection", null,
            List.of(new OrderService.LineInput(product, null, List.of(), qty)), null, null, false, "marketplace", null, "plug://pay/return");
    }

    @Test
    void fiftyBuyersForTheLastThreePlatesGetExactlyThree() throws Exception {
        var shop = fx.liveBusiness("food");
        UUID jollof = fx.product(shop.businessId(), "food", "Jollof rice & chicken", 1200, false);
        var drop = fx.liveDrop(shop, jollof, 3, 100);
        List<UUID> customers = new ArrayList<>();
        for (int i = 0; i < 50; i++) customers.add(fx.customer());

        // Watch qty_left the whole time: it must never be seen below zero.
        AtomicInteger lowest = new AtomicInteger(Integer.MAX_VALUE);
        CountDownLatch go = new CountDownLatch(1);
        List<Future<String>> results = new ArrayList<>();
        try (ExecutorService pool = Executors.newFixedThreadPool(51)) {
            var stop = new java.util.concurrent.atomic.AtomicBoolean(false);
            pool.submit(() -> {
                while (!stop.get()) {
                    int left = fx.jdbc().sql("SELECT qty_left FROM drop_item WHERE id = ?").param(drop.dropItemId()).query(Integer.class).single();
                    lowest.accumulateAndGet(left, Math::min);
                }
                return null;
            });
            for (UUID c : customers) {
                results.add(pool.submit(() -> {
                    go.await();
                    try {
                        orders.place(order(c, shop, drop, jollof, 1));
                        return "ok";
                    } catch (ApiException e) {
                        return e.code();
                    }
                }));
            }
            go.countDown();
            List<String> outcomes = new ArrayList<>();
            for (Future<String> f : results) outcomes.add(f.get(60, TimeUnit.SECONDS));
            stop.set(true);

            assertThat(outcomes).filteredOn("ok"::equals).hasSize(3);
            assertThat(outcomes).filteredOn(o -> !"ok".equals(o)).containsOnly("sold-out");
        }
        assertThat(lowest.get()).isGreaterThanOrEqualTo(0);
        assertThat(fx.jdbc().sql("SELECT qty_left FROM drop_item WHERE id = ?").param(drop.dropItemId()).query(Integer.class).single()).isZero();
        assertThat(fx.jdbc().sql("SELECT count(*) FROM orders WHERE drop_id = ?").param(drop.dropId()).query(Integer.class).single()).isEqualTo(3);
        assertThat(fx.jdbc().sql("SELECT orders_count FROM fulfilment_slot WHERE id = ?").param(drop.slotId()).query(Integer.class).single()).isEqualTo(3);
    }

    @Test
    void shopStockCannotBeOversoldEither() throws Exception {
        var shop = fx.liveBusiness("products");
        UUID candle = fx.product(shop.businessId(), "item", "Fig candle", 1800, true);
        fx.stock(candle, 2);
        List<Future<String>> results = new ArrayList<>();
        CountDownLatch go = new CountDownLatch(1);
        try (ExecutorService pool = Executors.newFixedThreadPool(20)) {
            for (int i = 0; i < 20; i++) {
                UUID c = fx.customer();
                results.add(pool.submit(() -> {
                    go.await();
                    try {
                        orders.place(new OrderService.PlaceOrder(c, shop.businessId(), null, null, "collection", null,
                            List.of(new OrderService.LineInput(candle, null, List.of(), 1)), null, null, false, null, null, "plug://pay/return"));
                        return "ok";
                    } catch (ApiException e) {
                        return e.code();
                    }
                }));
            }
            go.countDown();
            List<String> outcomes = new ArrayList<>();
            for (Future<String> f : results) outcomes.add(f.get(60, TimeUnit.SECONDS));
            assertThat(outcomes).filteredOn("ok"::equals).hasSize(2);
        }
        assertThat(fx.jdbc().sql("SELECT qty FROM stock_level WHERE product_id = ?").param(candle).query(Integer.class).single()).isZero();
    }

    @Test
    void aFailedOrderRollsBackEverything() {
        var shop = fx.liveBusiness("food");
        UUID jollof = fx.product(shop.businessId(), "food", "Jollof", 1200, false);
        UUID soup = fx.product(shop.businessId(), "food", "Pepper soup", 900, false);
        var drop = fx.liveDrop(shop, jollof, 5, 100);
        fx.jdbc().sql("INSERT INTO drop_item (drop_id, product_id, qty_total, qty_left) VALUES (?, ?, 1, 1)").params(drop.dropId(), soup).update();

        // Two soups when only one is left: the jollof taken first must be given back too.
        assertThatThrownBy(() -> orders.place(new OrderService.PlaceOrder(fx.customer(), shop.businessId(), drop.dropId(), drop.slotId(),
            "collection", null, List.of(new OrderService.LineInput(jollof, null, List.of(), 2), new OrderService.LineInput(soup, null, List.of(), 2)),
            null, null, false, null, null, "plug://pay/return")))
            .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("sold-out"));

        assertThat(fx.jdbc().sql("SELECT qty_left FROM drop_item WHERE id = ?").param(drop.dropItemId()).query(Integer.class).single()).isEqualTo(5);
        assertThat(fx.jdbc().sql("SELECT orders_count FROM fulfilment_slot WHERE id = ?").param(drop.slotId()).query(Integer.class).single()).isZero();
        assertThat(fx.jdbc().sql("SELECT count(*) FROM orders WHERE drop_id = ?").param(drop.dropId()).query(Integer.class).single()).isZero();
    }

    @Test
    void aFullSlotIsRefused() {
        var shop = fx.liveBusiness("food");
        UUID jollof = fx.product(shop.businessId(), "food", "Jollof", 1200, false);
        var drop = fx.liveDrop(shop, jollof, 10, 1);
        orders.place(order(fx.customer(), shop, drop, jollof, 1));
        assertThatThrownBy(() -> orders.place(order(fx.customer(), shop, drop, jollof, 1)))
            .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("slot-full"));
        assertThat(fx.jdbc().sql("SELECT qty_left FROM drop_item WHERE id = ?").param(drop.dropItemId()).query(Integer.class).single()).isEqualTo(9);
    }

    @Test
    void afterTheCutOffNoOrdersAreTaken() {
        var shop = fx.liveBusiness("food");
        UUID jollof = fx.product(shop.businessId(), "food", "Jollof", 1200, false);
        var drop = fx.liveDrop(shop, jollof, 10, 10);
        fx.jdbc().sql("UPDATE food_drop SET order_cutoff = now() - interval '1 minute' WHERE id = ?").param(drop.dropId()).update();
        assertThatThrownBy(() -> orders.place(order(fx.customer(), shop, drop, jollof, 1)))
            .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("cutoff-passed"));
    }

    @Test
    void unpaidOrdersExpireAndGiveThePlatesBack() {
        var shop = fx.liveBusiness("food");
        UUID jollof = fx.product(shop.businessId(), "food", "Jollof", 1200, false);
        var drop = fx.liveDrop(shop, jollof, 4, 10);
        var placed = orders.place(order(fx.customer(), shop, drop, jollof, 3));
        assertThat(placed.order().status()).isEqualTo("pending_payment");
        assertThat(fx.jdbc().sql("SELECT qty_left FROM drop_item WHERE id = ?").param(drop.dropItemId()).query(Integer.class).single()).isEqualTo(1);

        fx.jdbc().sql("UPDATE orders SET expires_at = now() - interval '1 second' WHERE id = ?").param(placed.order().id()).update();
        orders.expireUnpaid();

        assertThat(fx.jdbc().sql("SELECT status FROM orders WHERE id = ?").param(placed.order().id()).query(String.class).single()).isEqualTo("cancelled");
        assertThat(fx.jdbc().sql("SELECT qty_left FROM drop_item WHERE id = ?").param(drop.dropItemId()).query(Integer.class).single()).isEqualTo(4);
        assertThat(fx.jdbc().sql("SELECT orders_count FROM fulfilment_slot WHERE id = ?").param(drop.slotId()).query(Integer.class).single()).isZero();
    }
}
