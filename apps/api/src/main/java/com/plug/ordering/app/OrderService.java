package com.plug.ordering.app;

import com.plug.business.app.BusinessDirectory;
import com.plug.catalog.app.CatalogService;
import com.plug.inventory.app.InventoryService;
import com.plug.ordering.domain.DropItem;
import com.plug.ordering.domain.DropItemRepository;
import com.plug.ordering.domain.FoodDrop;
import com.plug.ordering.domain.FulfilmentSlotRepository;
import com.plug.ordering.domain.Order;
import com.plug.ordering.domain.OrderLine;
import com.plug.ordering.domain.OrderLineRepository;
import com.plug.ordering.domain.OrderRepository;
import com.plug.payments.app.PaymentService;
import com.plug.promotions.app.PromotionService;
import com.plug.shared.error.ApiException;
import com.plug.shared.events.Events;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Orders for food drops and shop products.
 *
 * <p>Placing an order is one transaction: the cut-off is checked, every plate is taken with
 * {@code UPDATE drop_item SET qty_left = qty_left - :n WHERE id = :id AND qty_left >= :n}, shop stock the same way
 * through inventory, and the slot with {@code orders_count < max_orders}. If any of them fails the whole order rolls
 * back, so stock can never go below zero or be sold twice. The payment is started after that transaction commits.
 * Stock and the slot place come back when the order is cancelled, refunded in full, or not paid within 15 minutes.
 */
@Service
public class OrderService {
    private static final Logger log = LoggerFactory.getLogger(OrderService.class);
    public static final int MAX_QTY_PER_LINE = 50;

    public record LineInput(UUID productId, UUID variantId, List<UUID> addonIds, int qty) {}

    public record PlaceOrder(UUID customerId, UUID businessId, UUID dropId, UUID slotId, String type, Map<String, Object> address,
                             List<LineInput> lines, String notes, String discountCode, boolean payInPerson, String source,
                             UUID storyLinkId, String returnUrl) {}

    public record ManualOrder(UUID businessId, UUID dropId, UUID slotId, String type, String guestName, String guestPhone,
                              UUID customerId, List<LineInput> lines, String notes, boolean paidInCash) {}

    public record OrderResult(OrderViews.OrderView order, PaymentService.PaymentView payment) {}

    private final OrderRepository orders;
    private final OrderLineRepository lines;
    private final DropItemRepository dropItems;
    private final FulfilmentSlotRepository slots;
    private final DropService drops;
    private final CatalogService catalog;
    private final InventoryService inventory;
    private final PromotionService promotions;
    private final PaymentService payments;
    private final BusinessDirectory directory;
    private final OrderViews views;
    private final JdbcClient jdbc;
    private final TransactionTemplate tx;
    private final ApplicationEventPublisher events;
    private final Clock clock;
    private final Duration paymentTimeout;

    public OrderService(OrderRepository orders, OrderLineRepository lines, DropItemRepository dropItems, FulfilmentSlotRepository slots,
                        DropService drops, CatalogService catalog, InventoryService inventory, PromotionService promotions,
                        PaymentService payments, BusinessDirectory directory, OrderViews views, JdbcClient jdbc, TransactionTemplate tx,
                        ApplicationEventPublisher events, Clock clock,
                        @Value("${plug.ordering.payment-timeout-minutes:15}") int timeoutMinutes) {
        this.orders = orders;
        this.lines = lines;
        this.dropItems = dropItems;
        this.slots = slots;
        this.drops = drops;
        this.catalog = catalog;
        this.inventory = inventory;
        this.promotions = promotions;
        this.payments = payments;
        this.directory = directory;
        this.views = views;
        this.jdbc = jdbc;
        this.tx = tx;
        this.events = events;
        this.clock = clock;
        this.paymentTimeout = Duration.ofMinutes(timeoutMinutes);
    }

    // ---- placing ----

    public OrderResult place(PlaceOrder r) {
        var b = directory.get(r.businessId());
        if (!b.isLive()) throw ApiException.unprocessable("not-live", "This business is not taking orders yet");
        if (r.payInPerson() && !b.cashEnabled()) throw ApiException.unprocessable("cash-off", "This business only takes payment online");
        Order o = tx.execute(s -> reserveAndInsert(r));
        if (o.status != Order.Status.pending_payment) {
            return new OrderResult(views.one(orders.findById(o.id).orElseThrow(), false), null);
        }
        if (!payments.canTakePayments(r.businessId())) {
            tx.executeWithoutResult(s -> orders.lock(o.id).ifPresent(x -> cancelInternal(x)));
            throw ApiException.unprocessable("payments-not-set-up", "This business cannot take payments yet");
        }
        try {
            var payment = payments.createPayment(new PaymentService.CreatePayment(r.businessId(), r.customerId(), "order", o.id, "full",
                o.total, o.currency, b.name(), r.returnUrl(), Map.of("kind", "order")));
            return new OrderResult(views.one(orders.findById(o.id).orElseThrow(), false), payment);
        } catch (RuntimeException e) {
            tx.executeWithoutResult(s -> orders.lock(o.id).ifPresent(this::cancelInternal));
            throw e;
        }
    }

    private Order reserveAndInsert(PlaceOrder r) {
        if (r.lines() == null || r.lines().isEmpty()) throw ApiException.badRequest("basket-empty", "Your basket is empty");
        Instant now = clock.instant();
        FoodDrop drop = null;
        UUID locationId;
        if (r.dropId() != null) {
            drop = drops.require(r.dropId());
            if (!drop.businessId.equals(r.businessId())) throw ApiException.notFound("Drop");
            if (!drop.takingOrders(now)) throw ApiException.unprocessable("cutoff-passed", "Orders for this drop have closed");
            locationId = drop.locationId;
        } else {
            locationId = directory.mainLocation(r.businessId()).id();
        }
        Order.Type type = Order.Type.valueOf(r.type() == null ? "collection" : r.type());
        long deliveryFee = 0;
        if (type == Order.Type.delivery) {
            requireAddress(r.address());
            if (drop != null) {
                if (!drop.deliveryEnabled) throw ApiException.unprocessable("no-delivery", "This drop is collection only");
                checkRadius(drop, locationId, r.address());
                deliveryFee = drop.deliveryFee;
            }
        }

        Order o = new Order();
        o.businessId = r.businessId();
        o.customerId = r.customerId();
        o.dropId = r.dropId();
        o.locationId = locationId;
        o.type = type;
        o.address = r.address();
        o.notes = r.notes();
        o.payInPerson = r.payInPerson();
        o.source = Order.Source.valueOf(r.source() == null ? "marketplace" : r.source());
        o.storyLinkId = r.storyLinkId();
        o.currency = directory.get(r.businessId()).currency();
        o.status = Order.Status.pending_payment;
        o.subtotal = 0;
        o.total = 0;
        orders.saveAndFlush(o);

        takeSlot(o, drop, r.slotId());
        List<OrderLine> built = takeLines(o, drop, r.lines());
        long subtotal = built.stream().mapToLong(OrderLine::lineTotal).sum();

        if (r.discountCode() != null && !r.discountCode().isBlank()) {
            var q = promotions.quote(r.businessId(), r.customerId(), r.discountCode(), subtotal, drop != null ? "food" : "products");
            o.discount = Math.min(q.discount(), subtotal);
            o.discountCodeId = q.discountCodeId();
            promotions.redeem(q.discountCodeId(), r.customerId(), "order", o.id, o.discount);
        }
        o.subtotal = subtotal;
        o.deliveryFee = deliveryFee;
        o.total = subtotal - o.discount + deliveryFee;
        if (o.payInPerson || o.total == 0) {
            confirmInternal(o, now, false);
        } else {
            o.expiresAt = now.plus(paymentTimeout);
        }
        return o;
    }

    private void takeSlot(Order o, FoodDrop drop, UUID slotId) {
        boolean dropHasSlots = drop != null && !slots.findByDropIdOrderByStartAt(drop.id).isEmpty();
        if (slotId == null) {
            if (dropHasSlots) throw ApiException.badRequest("slot-required", "Pick a time to " + (o.type == Order.Type.delivery ? "get it delivered" : "collect"));
            return;
        }
        int n = jdbc.sql("""
            UPDATE fulfilment_slot SET orders_count = orders_count + 1
            WHERE id = :id AND business_id = :b AND drop_id IS NOT DISTINCT FROM :d AND type = :t
              AND orders_count < max_orders AND end_at > now()""")
            .param("id", slotId).param("b", o.businessId).param("d", drop == null ? null : drop.id).param("t", o.type.name()).update();
        if (n == 0) throw ApiException.conflict("slot-full", "That time is full. Pick another.");
        o.slotId = slotId;
    }

    private List<OrderLine> takeLines(Order o, FoodDrop drop, List<LineInput> in) {
        var products = catalog.productsById(in.stream().map(LineInput::productId).toList());
        List<OrderLine> out = new ArrayList<>();
        for (LineInput li : in) {
            if (li.qty() < 1 || li.qty() > MAX_QTY_PER_LINE) throw ApiException.badRequest("bad-qty", "Choose between 1 and " + MAX_QTY_PER_LINE);
            var p = products.get(li.productId());
            if (p == null || !p.active() || !p.businessId().equals(o.businessId)) throw ApiException.badRequest("bad-item", "An item in your basket is no longer available");
            OrderLine line = new OrderLine();
            line.orderId = o.id;
            line.productId = p.id();
            line.qty = li.qty();
            long unit = p.price();
            String name = p.name();
            if (li.variantId() != null) {
                var v = p.variants().stream().filter(x -> x.id().equals(li.variantId()) && x.active()).findFirst()
                    .orElseThrow(() -> ApiException.badRequest("bad-variant", "That option is no longer available"));
                line.variantId = v.id();
                unit += v.priceDelta();
                name = name + " (" + v.name() + ")";
            }
            if (drop != null) {
                DropItem item = dropItems.findByDropIdAndProductId(drop.id, p.id())
                    .orElseThrow(() -> ApiException.badRequest("not-on-menu", p.name() + " is not on this menu"));
                int n = jdbc.sql("UPDATE drop_item SET qty_left = qty_left - :n WHERE id = :id AND qty_left >= :n")
                    .param("n", li.qty()).param("id", item.id).update();
                if (n == 0) throw ApiException.conflict("sold-out", soldOutMessage(p.name(), item.id));
                line.dropItemId = item.id;
                if (item.price != null) unit = item.price + (line.variantId == null ? 0 : unit - p.price());
            } else if (!inventory.tryReserve(o.businessId, p.id(), line.variantId, o.locationId, li.qty(), o.id)) {
                throw ApiException.conflict("sold-out", p.name() + " has sold out");
            }
            line.unitPrice = unit;
            line.name = name;
            for (var a : catalog.resolveAddons(o.businessId, li.addonIds(), null, p.id())) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", a.id().toString());
                m.put("name", a.name());
                m.put("price", a.price());
                line.addons.add(m);
            }
            lines.save(line);
            out.add(line);
        }
        lines.flush();
        return out;
    }

    private String soldOutMessage(String name, UUID dropItemId) {
        int left = jdbc.sql("SELECT qty_left FROM drop_item WHERE id = :id").param("id", dropItemId).query(Integer.class).single();
        return left == 0 ? name + " has sold out" : "Only " + left + " " + name + " left";
    }

    private static void requireAddress(Map<String, Object> a) {
        if (a == null || blank(a.get("line1")) || blank(a.get("postcode"))) {
            throw ApiException.badRequest("address-required", "Add the delivery address");
        }
    }

    private static boolean blank(Object o) { return o == null || o.toString().isBlank(); }

    private void checkRadius(FoodDrop drop, UUID locationId, Map<String, Object> address) {
        if (drop.deliveryRadiusKm == null) return;
        if (!(address.get("lat") instanceof Number lat) || !(address.get("lng") instanceof Number lng)) {
            throw ApiException.badRequest("address-location", "We could not find that address on the map");
        }
        var loc = directory.location(locationId).orElseThrow();
        double km = haversineKm(loc.lat(), loc.lng(), lat.doubleValue(), lng.doubleValue());
        if (km > drop.deliveryRadiusKm.doubleValue()) {
            throw ApiException.unprocessable("too-far", "This address is outside the delivery area. You can collect instead.");
        }
    }

    static double haversineKm(double lat1, double lng1, double lat2, double lng2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
            + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return 6371.0 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    /** B27 "add order" for walk-ins, calls and DMs. Same stock rules; paid in cash or on collection. */
    @Transactional
    public OrderViews.OrderView addManual(ManualOrder m) {
        if (m.customerId() == null && (m.guestName() == null || m.guestName().isBlank() || m.guestPhone() == null || m.guestPhone().isBlank())) {
            throw ApiException.badRequest("client-required", "Add the client's name and phone number");
        }
        var b = directory.get(m.businessId());
        FoodDrop drop = m.dropId() == null ? null : drops.require(m.dropId());
        if (drop != null && (!drop.businessId.equals(m.businessId()) || drop.status == FoodDrop.Status.closed)) {
            throw ApiException.conflict("drop-closed", "This drop has finished");
        }
        if ("delivery".equals(m.type())) throw ApiException.badRequest("manual-collection", "Orders you add are for collection");
        // Orders the business adds may come after the cut-off (the cook decides), but never beyond the plates left.
        Order o = new Order();
        o.businessId = m.businessId();
        o.customerId = m.customerId();
        o.guestName = m.guestName();
        if (m.customerId() == null) {
            o.guestPhone = com.plug.shared.text.Phones.normalise(m.guestPhone(), b.country());
            if (o.guestPhone == null) throw ApiException.badRequest("bad-phone", "Check the phone number");
        }
        o.dropId = m.dropId();
        o.locationId = drop != null ? drop.locationId : directory.mainLocation(m.businessId()).id();
        o.type = Order.Type.collection;
        o.notes = m.notes();
        o.payInPerson = true;
        o.source = Order.Source.manual;
        o.currency = b.currency();
        o.status = Order.Status.pending_payment;
        orders.saveAndFlush(o);
        if (m.slotId() != null) takeSlot(o, drop, m.slotId());
        List<OrderLine> built = takeLines(o, drop, m.lines());
        o.subtotal = built.stream().mapToLong(OrderLine::lineTotal).sum();
        o.total = o.subtotal;
        confirmInternal(o, clock.instant(), false);
        if (m.paidInCash() && o.total > 0) {
            payments.recordCash(o.businessId, o.customerId, "order", o.id, o.total, o.currency);
            o.paidAt = clock.instant();
        }
        return views.one(o, true);
    }

    // ---- payment ----

    @EventListener
    @Transactional
    public void on(Events.PaymentSucceeded e) {
        if (!"order".equals(e.payableType())) return;
        Order o = orders.lock(e.payableId()).orElse(null);
        if (o == null) return;
        if (o.status == Order.Status.pending_payment) {
            confirmInternal(o, clock.instant(), true);
            return;
        }
        if (o.status == Order.Status.cancelled && o.paidAt == null) {
            // Paid after the 15 minutes ran out: keep the order if the plates and slot are still there, else refund.
            if (retake(o)) {
                confirmInternal(o, clock.instant(), true);
                log.info("Late payment accepted for expired order");
            } else {
                payments.refundPayable("order", o.id, e.amount(), "Sold out before payment arrived", null);
            }
        }
    }

    @EventListener
    @Transactional
    public void on(Events.PaymentRefunded e) {
        if (!"order".equals(e.payableType()) || !e.full()) return;
        orders.lock(e.payableId()).ifPresent(o -> {
            if (o.status != Order.Status.refunded && o.status != Order.Status.cancelled) {
                if (o.status == Order.Status.paid || o.status == Order.Status.preparing) restoreAll(o);
                o.status = Order.Status.refunded;
            }
        });
    }

    private void confirmInternal(Order o, Instant now, boolean paidOnline) {
        o.status = Order.Status.paid;
        o.expiresAt = null;
        if (paidOnline || o.total == 0) o.paidAt = now;
        events.publishEvent(new Events.OrderPaid(o.id, o.businessId, o.customerId, o.total, o.currency));
        for (OrderLine l : lines.findByOrderId(o.id)) {
            events.publishEvent(new Events.ProductSold(o.businessId, l.productId, l.variantId, o.locationId, l.qty, o.id));
        }
    }

    /** Takes plates, stock and the slot again for a late payment. All or nothing. */
    private boolean retake(Order o) {
        List<Runnable> undo = new ArrayList<>();
        boolean ok = true;
        if (o.slotId != null) {
            int n = jdbc.sql("UPDATE fulfilment_slot SET orders_count = orders_count + 1 WHERE id = :id AND orders_count < max_orders")
                .param("id", o.slotId).update();
            if (n == 0) ok = false;
            else undo.add(() -> releaseSlot(o.slotId));
        }
        for (OrderLine l : ok ? lines.findByOrderId(o.id) : List.<OrderLine>of()) {
            if (l.dropItemId != null) {
                int n = jdbc.sql("UPDATE drop_item SET qty_left = qty_left - :n WHERE id = :id AND qty_left >= :n")
                    .param("n", l.qty).param("id", l.dropItemId).update();
                if (n == 0) { ok = false; break; }
                undo.add(() -> releaseDropItem(l.dropItemId, l.qty));
            } else {
                if (!inventory.tryReserve(o.businessId, l.productId, l.variantId, o.locationId, l.qty, o.id)) { ok = false; break; }
                undo.add(() -> inventory.release(o.businessId, l.productId, l.variantId, o.locationId, l.qty, o.id));
            }
        }
        if (!ok) undo.reversed().forEach(Runnable::run);
        return ok;
    }

    // ---- expiry and cancellation ----

    /** Job: orders not paid within 15 minutes are cancelled and their stock and slot place released. */
    @Transactional
    public int expireUnpaid() {
        List<UUID> ids = jdbc.sql("""
            SELECT id FROM orders WHERE status = 'pending_payment' AND expires_at < now()
            ORDER BY expires_at LIMIT 200 FOR UPDATE SKIP LOCKED""").query(UUID.class).list();
        for (UUID id : ids) {
            Order o = orders.findById(id).orElseThrow();
            cancelInternal(o);
        }
        return ids.size();
    }

    private void cancelInternal(Order o) {
        boolean holding = Order.ACTIVE.contains(o.status);
        o.status = Order.Status.cancelled;
        o.expiresAt = null;
        if (holding) restoreAll(o);
        promotions.release("order", o.id);
        payments.abandonPending("order", o.id);
        events.publishEvent(new Events.OrderCancelled(o.id, o.businessId, o.customerId));
    }

    private void restoreAll(Order o) {
        for (OrderLine l : lines.findByOrderId(o.id)) {
            if (l.dropItemId != null) releaseDropItem(l.dropItemId, l.qty);
            else inventory.release(o.businessId, l.productId, l.variantId, o.locationId, l.qty, o.id);
            events.publishEvent(new Events.ProductReturned(o.businessId, l.productId, l.variantId, o.locationId, l.qty, o.id));
        }
        if (o.slotId != null) releaseSlot(o.slotId);
    }

    private void releaseDropItem(UUID id, int qty) {
        jdbc.sql("UPDATE drop_item SET qty_left = LEAST(qty_left + :n, qty_total) WHERE id = :id").param("n", qty).param("id", id).update();
    }

    private void releaseSlot(UUID id) {
        jdbc.sql("UPDATE fulfilment_slot SET orders_count = orders_count - 1 WHERE id = :id AND orders_count > 0").param("id", id).update();
    }

    /** Starts a new payment attempt while the order still holds its stock (the first card was declined or closed). */
    public PaymentService.PaymentView retryPayment(UUID orderId, UUID customerId, String returnUrl) {
        Order o = orders.findById(orderId).filter(x -> customerId.equals(x.customerId)).orElseThrow(() -> ApiException.notFound("Order"));
        if (o.status != Order.Status.pending_payment || o.expiresAt == null || o.expiresAt.isBefore(clock.instant())) {
            throw ApiException.conflict("hold-expired", "This order was not paid in time, so the food went back on the menu. Order again.");
        }
        payments.abandonPending("order", o.id);
        return payments.createPayment(new PaymentService.CreatePayment(o.businessId, customerId, "order", o.id, "full",
            o.total, o.currency, directory.get(o.businessId).name(), returnUrl, Map.of("kind", "order")));
    }

    /** The customer may cancel until the business starts preparing (and, for a drop, before the cut-off). Full refund. */
    @Transactional
    public OrderViews.OrderView cancelByCustomer(UUID orderId, UUID customerId) {
        Order o = orders.lock(orderId).filter(x -> customerId.equals(x.customerId)).orElseThrow(() -> ApiException.notFound("Order"));
        if (o.status == Order.Status.pending_payment) {
            cancelInternal(o);
            return views.one(o, false);
        }
        if (o.status != Order.Status.paid) throw ApiException.conflict("not-cancellable", "The business has started on this order. Message them instead.");
        if (o.dropId != null && !clock.instant().isBefore(drops.require(o.dropId).orderCutoff)) {
            throw ApiException.conflict("not-cancellable", "Orders cannot be cancelled after the cut-off. Message the business instead.");
        }
        long paid = payments.paidFor("order", o.id);
        cancelInternal(o);
        payments.refundPayable("order", o.id, paid, "Cancelled by customer", customerId);
        return views.one(o, false);
    }

    @Transactional
    public OrderViews.OrderView cancelByBusiness(UUID businessId, UUID orderId, String reason, UUID by) {
        Order o = owned(businessId, orderId);
        if (!Order.ACTIVE.contains(o.status)) throw ApiException.conflict("not-cancellable", "This order is already closed");
        long paid = payments.paidFor("order", o.id);
        cancelInternal(o);
        payments.refundPayable("order", o.id, paid, reason == null ? "Cancelled by business" : reason, by);
        return views.one(o, true);
    }

    /** A partial or full refund after the fact (e.g. a missing item). A full refund marks the order refunded. */
    @Transactional
    public OrderViews.OrderView refund(UUID businessId, UUID orderId, long amount, String reason, UUID by) {
        Order o = owned(businessId, orderId);
        long paid = payments.paidFor("order", o.id);
        if (amount <= 0 || amount > paid) throw ApiException.badRequest("bad-amount", "Refund between 1 and " + paid);
        payments.refundPayable("order", o.id, amount, reason, by);
        if (amount == paid) o.status = Order.Status.refunded;
        return views.one(o, true);
    }

    // ---- the business works through the board (B27) ----

    @Transactional
    public OrderViews.OrderView startPreparing(UUID businessId, UUID orderId) {
        Order o = owned(businessId, orderId);
        require(o, Order.Status.paid);
        o.status = Order.Status.preparing;
        return views.one(o, true);
    }

    /** "Mark ready": the customer gets the order_ready message. */
    @Transactional
    public OrderViews.OrderView markReady(UUID businessId, UUID orderId) {
        Order o = owned(businessId, orderId);
        require(o, Order.Status.paid, Order.Status.preparing);
        o.status = Order.Status.ready;
        o.readyAt = clock.instant();
        events.publishEvent(new Events.OrderReady(o.id, o.businessId, o.customerId, o.type.name()));
        return views.one(o, true);
    }

    @Transactional
    public OrderViews.OrderView outForDelivery(UUID businessId, UUID orderId) {
        Order o = owned(businessId, orderId);
        if (o.type != Order.Type.delivery) throw ApiException.conflict("not-delivery", "This order is for collection");
        require(o, Order.Status.ready, Order.Status.preparing, Order.Status.paid);
        o.status = Order.Status.out_for_delivery;
        if (o.readyAt == null) o.readyAt = clock.instant();
        return views.one(o, true);
    }

    /** Collected or delivered. A pay-on-collection order records the cash at this point. */
    @Transactional
    public OrderViews.OrderView complete(UUID businessId, UUID orderId) {
        Order o = owned(businessId, orderId);
        require(o, Order.Status.paid, Order.Status.preparing, Order.Status.ready, Order.Status.out_for_delivery);
        if (o.payInPerson && o.paidAt == null && o.total > 0 && payments.paidFor("order", o.id) < o.total) {
            payments.recordCash(o.businessId, o.customerId, "order", o.id, o.total - payments.paidFor("order", o.id), o.currency);
        }
        if (o.paidAt == null) o.paidAt = clock.instant();
        o.status = Order.Status.completed;
        o.completedAt = clock.instant();
        events.publishEvent(new Events.OrderCompleted(o.id, o.businessId, o.customerId));
        return views.one(o, true);
    }

    /** Job: ready orders nobody marked collected within 12 hours are completed. */
    @Transactional
    public int autoComplete() {
        List<Order> stale = orders.readyBefore(clock.instant().minus(Duration.ofHours(12)));
        for (Order o : stale) {
            o.status = Order.Status.completed;
            o.completedAt = clock.instant();
            if (o.paidAt == null) o.paidAt = o.completedAt;
            events.publishEvent(new Events.OrderCompleted(o.id, o.businessId, o.customerId));
        }
        return stale.size();
    }

    private Order owned(UUID businessId, UUID orderId) {
        return orders.lock(orderId).filter(o -> o.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Order"));
    }

    private static void require(Order o, Order.Status... allowed) {
        for (Order.Status s : allowed) if (o.status == s) return;
        throw ApiException.conflict("wrong-status", "This order is " + o.status.name().replace('_', ' '));
    }
}
