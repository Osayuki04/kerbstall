package com.plug.ordering.app;

import com.plug.ordering.domain.FoodDrop;
import com.plug.ordering.domain.FoodDropRepository;
import com.plug.ordering.domain.Order;
import com.plug.ordering.domain.OrderRepository;
import com.plug.shared.error.ApiException;
import com.plug.shared.spi.CustomerRelationship;
import java.time.Instant;
import java.util.EnumSet;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Read side of ordering: the B27 board, a customer's orders, and order counts for other modules. */
@Service
public class OrderQueries implements CustomerRelationship {
    public record ItemLeft(UUID productId, String name, int qtyLeft, boolean soldOut) {}

    /** B27: header, plates left, and the three columns. */
    public record Board(DropService.DropView drop, List<ItemLeft> itemsLeft, List<OrderViews.OrderView> newOrders,
                        List<OrderViews.OrderView> preparing, List<OrderViews.OrderView> ready,
                        List<OrderViews.OrderView> outForDelivery) {}

    public record OrderStats(int orders, long takings, int customers, int repeatCustomers) {}

    private final OrderRepository orders;
    private final FoodDropRepository drops;
    private final DropService dropService;
    private final OrderViews views;
    private final JdbcClient jdbc;

    public OrderQueries(OrderRepository orders, FoodDropRepository drops, DropService dropService, OrderViews views, JdbcClient jdbc) {
        this.orders = orders;
        this.drops = drops;
        this.dropService = dropService;
        this.views = views;
        this.jdbc = jdbc;
    }

    /** The board for one drop, or for the nearest live drop (falls back to all open orders when there is none). */
    @Transactional(readOnly = true)
    public Board board(UUID businessId, UUID dropId) {
        FoodDrop drop = dropId != null
            ? drops.findById(dropId).filter(d -> d.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Drop"))
            : drops.liveFor(businessId, Instant.now()).stream().findFirst().orElse(null);
        UUID filter = drop == null ? null : drop.id;
        var open = views.many(orders.board(businessId,
            EnumSet.of(Order.Status.paid, Order.Status.preparing, Order.Status.ready, Order.Status.out_for_delivery), filter), true);
        DropService.DropView dv = drop == null ? null : dropService.view(drop, true);
        List<ItemLeft> left = dv == null ? List.of()
            : dv.items().stream().map(i -> new ItemLeft(i.productId(), i.name(), i.qtyLeft(), i.soldOut())).toList();
        return new Board(dv, left,
            open.stream().filter(o -> o.status().equals("paid")).toList(),
            open.stream().filter(o -> o.status().equals("preparing")).toList(),
            open.stream().filter(o -> o.status().equals("ready")).toList(),
            open.stream().filter(o -> o.status().equals("out_for_delivery")).toList());
    }

    @Transactional(readOnly = true)
    public List<OrderViews.OrderView> history(UUID businessId, Instant from, Instant to) {
        return views.many(orders.createdBetween(businessId, from, to), true);
    }

    @Transactional(readOnly = true)
    public OrderViews.OrderView forBusiness(UUID businessId, UUID orderId) {
        return views.one(orders.findById(orderId).filter(o -> o.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Order")), true);
    }

    @Transactional(readOnly = true)
    public List<OrderViews.OrderView> mine(UUID customerId) {
        return views.many(orders.findByCustomerIdOrderByCreatedAtDesc(customerId).stream()
            .filter(o -> !(o.status == Order.Status.cancelled && o.paidAt == null && o.createdAt.isBefore(Instant.now().minusSeconds(86400))))
            .toList(), false);
    }

    @Transactional(readOnly = true)
    public OrderViews.OrderView forCustomer(UUID orderId, UUID customerId) {
        return views.one(orders.findById(orderId).filter(o -> customerId.equals(o.customerId)).orElseThrow(() -> ApiException.notFound("Order")), false);
    }

    /** B34 client profile: this client's orders with the business. */
    @Transactional(readOnly = true)
    public List<OrderViews.OrderView> clientOrders(UUID businessId, UUID customerId) {
        return views.many(orders.findByBusinessIdAndCustomerIdOrderByCreatedAtDesc(businessId, customerId), true);
    }

    public record Activity(UUID customerId, String guestPhone, String guestName, int orders, long spend, Instant lastOrder) {}

    /** One row per client (customer, or guest by phone) for the CRM (B15, B34). */
    public List<Activity> clientActivity(UUID businessId) { return clientActivity(businessId, null); }

    /** @param locationId only orders from this location, or null for all. */
    public List<Activity> clientActivity(UUID businessId, UUID locationId) {
        return jdbc.sql("""
            SELECT customer_id, CASE WHEN customer_id IS NULL THEN guest_phone END AS phone, max(guest_name) AS guest_name,
                   count(*) AS n, coalesce(sum(total), 0) AS spend, max(created_at) AS last_order
            FROM orders
            WHERE business_id = :b AND status IN ('paid','preparing','ready','out_for_delivery','completed')
              AND (CAST(:l AS uuid) IS NULL OR location_id = CAST(:l AS uuid))
            GROUP BY 1, 2""")
            .param("b", businessId).param("l", locationId)
            .query((rs, i) -> new Activity(rs.getObject("customer_id", UUID.class), rs.getString("phone"), rs.getString("guest_name"),
                rs.getInt("n"), rs.getLong("spend"), rs.getTimestamp("last_order") == null ? null : rs.getTimestamp("last_order").toInstant()))
            .list();
    }

    public record Attribution(UUID id, UUID businessId, UUID customerId, String guestName, String guestPhone, UUID storyLinkId, long value) {}

    public Optional<Attribution> attribution(UUID orderId) {
        return orders.findById(orderId)
            .map(o -> new Attribution(o.id, o.businessId, o.customerId, o.guestName, o.guestPhone, o.storyLinkId, o.total));
    }

    public List<OrderViews.OrderView> historyForPhone(UUID businessId, String phone) {
        return views.many(orders.findByBusinessIdAndGuestPhoneOrderByCreatedAtDesc(businessId, phone), true);
    }

    /** One paid order, for B22 insights: where it came from and whether the customer had ordered before. */
    public record Visit(String source, boolean returning, int isoWeekday, String who) {}

    @Transactional(readOnly = true)
    public List<Visit> visits(UUID businessId, String timezone, Instant from, Instant to) {
        return jdbc.sql("""
            SELECT o.source,
                   EXISTS (SELECT 1 FROM orders p
                           WHERE p.business_id = o.business_id AND p.id <> o.id
                             AND p.status IN ('paid','preparing','ready','out_for_delivery','completed')
                             AND p.created_at < o.created_at
                             AND ((o.customer_id IS NOT NULL AND p.customer_id = o.customer_id)
                               OR (o.customer_id IS NULL AND o.guest_phone IS NOT NULL AND p.guest_phone = o.guest_phone))) AS returning,
                   extract(isodow FROM o.created_at AT TIME ZONE :tz)::int AS dow,
                   COALESCE(o.customer_id::text, o.guest_phone, o.id::text) AS who
            FROM orders o
            WHERE o.business_id = :b AND o.status IN ('paid','preparing','ready','out_for_delivery','completed')
              AND o.created_at >= :f AND o.created_at < :t""")
            .param("b", businessId).param("tz", timezone)
            .param("f", java.sql.Timestamp.from(from)).param("t", java.sql.Timestamp.from(to))
            .query((rs, i) -> new Visit(rs.getString("source"), rs.getBoolean("returning"), rs.getInt("dow"), rs.getString("who")))
            .list();
    }

    /** B22 insights and the weekly summary. */
    @Transactional(readOnly = true)
    public OrderStats stats(UUID businessId, Instant from, Instant to) {
        return jdbc.sql("""
            WITH o AS (SELECT customer_id, total FROM orders
                       WHERE business_id = :b AND status IN ('paid','preparing','ready','out_for_delivery','completed')
                         AND created_at >= :f AND created_at < :t)
            SELECT count(*) AS n, COALESCE(sum(total), 0) AS takings, count(DISTINCT customer_id) AS customers,
                   (SELECT count(*) FROM (SELECT customer_id FROM o WHERE customer_id IS NOT NULL GROUP BY customer_id HAVING count(*) > 1) r) AS repeat
            FROM o""")
            .param("b", businessId).param("f", java.sql.Timestamp.from(from)).param("t", java.sql.Timestamp.from(to))
            .query((rs, i) -> new OrderStats(rs.getInt("n"), rs.getLong("takings"), rs.getInt("customers"), rs.getInt("repeat"))).single();
    }

    @Override
    public int visits(UUID businessId, UUID customerId) {
        return (int) orders.countForCustomer(businessId, customerId,
            EnumSet.of(Order.Status.paid, Order.Status.preparing, Order.Status.ready, Order.Status.out_for_delivery, Order.Status.completed));
    }
}
