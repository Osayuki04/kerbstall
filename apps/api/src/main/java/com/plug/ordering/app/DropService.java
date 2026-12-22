package com.plug.ordering.app;

import com.plug.business.app.BusinessDirectory;
import com.plug.catalog.app.CatalogService;
import com.plug.ordering.domain.DropItem;
import com.plug.ordering.domain.DropItemRepository;
import com.plug.ordering.domain.FoodDrop;
import com.plug.ordering.domain.FoodDropRepository;
import com.plug.ordering.domain.FulfilmentSlot;
import com.plug.ordering.domain.FulfilmentSlotRepository;
import com.plug.ordering.domain.Order;
import com.plug.ordering.domain.OrderRepository;
import com.plug.shared.error.ApiException;
import com.plug.shared.events.Events;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Food drops (B25), their dishes and plate counts, and collection / delivery slots (B26). */
@Service
public class DropService {
    public static final Duration DEFAULT_SLOT = Duration.ofMinutes(30);
    public static final int DEFAULT_SLOT_CAP = 15;

    public record ItemInput(UUID productId, Integer qty, Long price) {}

    public record SlotInput(Instant start, Instant end, String type, Integer maxOrders) {}

    public record DropInput(String title, String description, LocalDate dropDate, Instant orderCutoff, Instant collectionStart,
                            Instant collectionEnd, Boolean deliveryEnabled, BigDecimal deliveryRadiusKm, Long deliveryFee,
                            String coverUrl, UUID locationId, List<ItemInput> items, List<SlotInput> slots) {}

    public record DropItemView(UUID id, UUID productId, String name, String description, String photo, List<String> allergens,
                               List<String> dietary, long price, int qtyTotal, int qtyLeft, boolean soldOut) {}

    public record SlotView(UUID id, Instant start, Instant end, String type, int maxOrders, int ordersCount, int placesLeft, boolean full) {}

    public record DropSummary(int orders, int platesSold, long takings) {}

    public record DropView(UUID id, UUID businessId, String title, String description, LocalDate dropDate, Instant orderCutoff,
                           Instant collectionStart, Instant collectionEnd, boolean deliveryEnabled, BigDecimal deliveryRadiusKm,
                           long deliveryFee, String currency, String coverUrl, String status, boolean takingOrders,
                           List<DropItemView> items, List<SlotView> slots, DropSummary summary) {}

    private final FoodDropRepository drops;
    private final DropItemRepository items;
    private final FulfilmentSlotRepository slots;
    private final OrderRepository orders;
    private final CatalogService catalog;
    private final BusinessDirectory directory;
    private final JdbcClient jdbc;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    public DropService(FoodDropRepository drops, DropItemRepository items, FulfilmentSlotRepository slots, OrderRepository orders,
                       CatalogService catalog, BusinessDirectory directory, JdbcClient jdbc, ApplicationEventPublisher events, Clock clock) {
        this.drops = drops;
        this.items = items;
        this.slots = slots;
        this.orders = orders;
        this.catalog = catalog;
        this.directory = directory;
        this.jdbc = jdbc;
        this.events = events;
        this.clock = clock;
    }

    // ---- business ----

    @Transactional
    public DropView create(UUID businessId, DropInput in) {
        var b = directory.get(businessId);
        if (in.title() == null || in.title().isBlank()) throw ApiException.badRequest("drop-title", "Give the drop a name");
        FoodDrop d = new FoodDrop();
        d.businessId = businessId;
        d.currency = b.currency();
        d.locationId = in.locationId() != null ? directory.location(in.locationId()).filter(l -> l.businessId().equals(businessId))
            .orElseThrow(() -> ApiException.notFound("Location")).id() : directory.mainLocation(businessId).id();
        apply(d, in, true);
        drops.saveAndFlush(d);
        if (in.items() != null) for (ItemInput it : in.items()) addItem(d, it);
        if (in.slots() != null && !in.slots().isEmpty()) {
            for (SlotInput s : in.slots()) addSlot(d, s);
        } else {
            generateSlots(d);
        }
        items.flush();
        slots.flush();
        return view(d, true);
    }

    @Transactional
    public DropView update(UUID businessId, UUID dropId, DropInput in) {
        FoodDrop d = owned(businessId, dropId);
        if (d.status == FoodDrop.Status.closed) throw ApiException.conflict("drop-closed", "This drop has finished");
        apply(d, in, false);
        if (in.items() != null) {
            for (ItemInput it : in.items()) {
                var existing = items.findByDropIdAndProductId(d.id, it.productId());
                if (existing.isPresent()) setItemQty(d, existing.get(), it);
                else addItem(d, it);
            }
        }
        if (in.slots() != null && d.status == FoodDrop.Status.draft) {
            slots.deleteAll(slots.findByDropIdOrderByStartAt(d.id));
            slots.flush();
            for (SlotInput s : in.slots()) addSlot(d, s);
        }
        return view(d, true);
    }

    private void apply(FoodDrop d, DropInput in, boolean creating) {
        if (in.title() != null) d.title = in.title().trim();
        if (in.description() != null) d.description = in.description();
        if (in.dropDate() != null) d.dropDate = in.dropDate();
        if (in.orderCutoff() != null) d.orderCutoff = in.orderCutoff();
        if (in.collectionStart() != null) d.collectionStart = in.collectionStart();
        if (in.collectionEnd() != null) d.collectionEnd = in.collectionEnd();
        if (in.deliveryEnabled() != null) d.deliveryEnabled = in.deliveryEnabled();
        if (in.deliveryRadiusKm() != null) d.deliveryRadiusKm = in.deliveryRadiusKm();
        if (in.deliveryFee() != null) {
            if (in.deliveryFee() < 0) throw ApiException.badRequest("bad-fee", "Delivery fee cannot be negative");
            d.deliveryFee = in.deliveryFee();
        }
        if (in.coverUrl() != null) d.coverUrl = in.coverUrl();
        if (creating && (d.orderCutoff == null || d.collectionStart == null || d.collectionEnd == null)) {
            throw ApiException.badRequest("drop-times", "Set the order cut-off and the collection window");
        }
        if (d.dropDate == null) d.dropDate = d.collectionStart.atZone(directory.get(d.businessId).zone()).toLocalDate();
        if (!d.collectionEnd.isAfter(d.collectionStart)) throw ApiException.badRequest("drop-times", "Collection must end after it starts");
        if (d.orderCutoff.isAfter(d.collectionEnd)) throw ApiException.badRequest("drop-times", "The cut-off must be before collection ends");
        if (d.deliveryEnabled && (d.deliveryRadiusKm == null || d.deliveryRadiusKm.signum() <= 0)) {
            throw ApiException.badRequest("delivery-radius", "Set how far you deliver");
        }
    }

    private void addItem(FoodDrop d, ItemInput it) {
        var p = catalog.product(it.productId());
        if (!p.businessId().equals(d.businessId)) throw ApiException.notFound("Product");
        if (it.qty() == null || it.qty() < 0) throw ApiException.badRequest("bad-qty", "Say how many plates you are making");
        if (items.findByDropIdAndProductId(d.id, it.productId()).isPresent()) throw ApiException.conflict("duplicate-item", p.name() + " is already on this drop");
        DropItem i = new DropItem();
        i.dropId = d.id;
        i.productId = it.productId();
        i.qtyTotal = it.qty();
        i.qtyLeft = it.qty();
        i.price = it.price();
        items.saveAndFlush(i);
    }

    /** Changing the plate count moves qty_left by the same amount; it can drop to what is already sold, never lower. */
    private void setItemQty(FoodDrop d, DropItem i, ItemInput it) {
        if (it.price() != null) jdbc.sql("UPDATE drop_item SET price = :p WHERE id = :id").param("p", it.price()).param("id", i.id).update();
        if (it.qty() == null) return;
        int delta = it.qty() - i.qtyTotal;
        if (delta == 0) return;
        int n = jdbc.sql("""
            UPDATE drop_item SET qty_total = qty_total + :d, qty_left = qty_left + :d
            WHERE id = :id AND qty_left + :d >= 0""").param("d", delta).param("id", i.id).update();
        if (n == 0) throw ApiException.conflict("already-sold", "You have already sold more than that");
    }

    private void addSlot(FoodDrop d, SlotInput s) {
        if (s.start() == null || s.end() == null || !s.end().isAfter(s.start())) throw ApiException.badRequest("bad-slot", "A slot needs a start and end");
        String type = s.type() == null ? "collection" : s.type();
        if ("delivery".equals(type) && !d.deliveryEnabled) throw ApiException.badRequest("delivery-off", "Turn on delivery first");
        FulfilmentSlot f = new FulfilmentSlot();
        f.dropId = d.id;
        f.businessId = d.businessId;
        f.startAt = s.start();
        f.endAt = s.end();
        f.type = FulfilmentSlot.Type.valueOf(type);
        f.maxOrders = s.maxOrders() == null ? DEFAULT_SLOT_CAP : Math.max(1, s.maxOrders());
        slots.save(f);
    }

    /** No slots given: half-hour collection slots over the window (and delivery ones when delivery is on). */
    private void generateSlots(FoodDrop d) {
        for (Instant t = d.collectionStart; t.isBefore(d.collectionEnd); t = t.plus(DEFAULT_SLOT)) {
            Instant end = t.plus(DEFAULT_SLOT).isAfter(d.collectionEnd) ? d.collectionEnd : t.plus(DEFAULT_SLOT);
            addSlot(d, new SlotInput(t, end, "collection", DEFAULT_SLOT_CAP));
            if (d.deliveryEnabled) addSlot(d, new SlotInput(t, end, "delivery", DEFAULT_SLOT_CAP));
        }
    }

    /** Cap a slot. Orders already taken stay; the cap can come down to them and no further. */
    @Transactional
    public DropView setSlotCap(UUID businessId, UUID dropId, UUID slotId, int maxOrders) {
        FoodDrop d = owned(businessId, dropId);
        if (d.status == FoodDrop.Status.closed) throw ApiException.conflict("drop-closed", "This drop has finished");
        if (slots.findById(slotId).filter(f -> f.dropId.equals(d.id)).isEmpty()) throw ApiException.notFound("Slot");
        int n = jdbc.sql("UPDATE fulfilment_slot SET max_orders = :m WHERE id = :id AND orders_count <= :m")
            .param("m", Math.max(1, maxOrders)).param("id", slotId).update();
        if (n == 0) throw ApiException.conflict("slot-booked", "More orders than that are already booked in this slot");
        return view(d, true);
    }

    @Transactional
    public DropView publish(UUID businessId, UUID dropId) {
        FoodDrop d = owned(businessId, dropId);
        if (d.status != FoodDrop.Status.draft) throw ApiException.conflict("not-draft", "This drop is already out");
        if (!directory.get(businessId).isLive()) throw ApiException.unprocessable("not-live", "Finish verification before taking orders");
        if (items.findByDropId(d.id).isEmpty()) throw ApiException.unprocessable("drop-empty", "Add at least one dish");
        if (!d.orderCutoff.isAfter(clock.instant())) throw ApiException.unprocessable("cutoff-passed", "The cut-off has already passed");
        d.status = FoodDrop.Status.live;
        d.publishedAt = clock.instant();
        events.publishEvent(new Events.DropPublished(d.id, businessId, d.title));
        return view(d, true);
    }

    @Transactional
    public DropView close(UUID businessId, UUID dropId) {
        FoodDrop d = owned(businessId, dropId);
        d.status = FoodDrop.Status.closed;
        return view(d, true);
    }

    /** Job: drops whose collection window has ended are closed. */
    @Transactional
    public int closeFinished() {
        List<FoodDrop> done = drops.finishedBefore(clock.instant());
        done.forEach(d -> d.status = FoodDrop.Status.closed);
        return done.size();
    }

    @Transactional(readOnly = true)
    public List<DropView> forBusiness(UUID businessId) {
        return drops.findByBusinessIdOrderByDropDateDesc(businessId).stream().map(d -> view(d, true)).toList();
    }

    @Transactional(readOnly = true)
    public DropView one(UUID businessId, UUID dropId) { return view(owned(businessId, dropId), true); }

    // ---- public ----

    /** Live drops that are still to be collected. */
    @Transactional(readOnly = true)
    public List<DropView> live(UUID businessId) {
        return drops.liveFor(businessId, clock.instant()).stream().map(d -> view(d, false)).toList();
    }

    @Transactional(readOnly = true)
    public DropView publicDrop(UUID dropId) {
        FoodDrop d = drops.findById(dropId).filter(x -> x.status != FoodDrop.Status.draft).orElseThrow(() -> ApiException.notFound("Drop"));
        return view(d, false);
    }

    // ---- used by OrderService ----

    FoodDrop require(UUID dropId) { return drops.findById(dropId).orElseThrow(() -> ApiException.notFound("Drop")); }

    Map<UUID, FoodDrop> byIds(Collection<UUID> ids) {
        return drops.findAllById(ids).stream().collect(Collectors.toMap(d -> d.id, d -> d));
    }

    private FoodDrop owned(UUID businessId, UUID dropId) {
        return drops.findById(dropId).filter(d -> d.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Drop"));
    }

    DropView view(FoodDrop d, boolean withSummary) {
        // Re-read counters: they change through SQL, not through the entity.
        List<DropItem> list = items.findByDropId(d.id);
        Map<UUID, int[]> counts = new java.util.HashMap<>();
        if (!list.isEmpty()) {
            jdbc.sql("SELECT id, qty_total, qty_left FROM drop_item WHERE drop_id = :d").param("d", d.id)
                .query((rs, i) -> counts.put(rs.getObject("id", UUID.class), new int[] {rs.getInt("qty_total"), rs.getInt("qty_left")})).list();
        }
        var products = catalog.productsById(list.stream().map(i -> i.productId).toList());
        List<DropItemView> itemViews = new ArrayList<>();
        for (DropItem i : list) {
            var p = products.get(i.productId);
            if (p == null) continue;
            int[] c = counts.getOrDefault(i.id, new int[] {i.qtyTotal, i.qtyLeft});
            itemViews.add(new DropItemView(i.id, i.productId, p.name(), p.description(), p.photos().isEmpty() ? null : p.photos().getFirst(),
                p.allergens(), p.dietary(), i.price != null ? i.price : p.price(), c[0], c[1], c[1] == 0));
        }
        List<SlotView> slotViews = jdbc.sql("""
            SELECT id, start_at, end_at, type, max_orders, orders_count FROM fulfilment_slot WHERE drop_id = :d ORDER BY start_at, type""")
            .param("d", d.id)
            .query((rs, i) -> {
                int max = rs.getInt("max_orders");
                int count = rs.getInt("orders_count");
                return new SlotView(rs.getObject("id", UUID.class), rs.getTimestamp("start_at").toInstant(), rs.getTimestamp("end_at").toInstant(),
                    rs.getString("type"), max, count, max - count, count >= max);
            }).list();
        DropSummary summary = null;
        if (withSummary) {
            var paid = orders.findByDropId(d.id).stream()
                .filter(o -> o.status != Order.Status.pending_payment && o.status != Order.Status.cancelled && o.status != Order.Status.refunded)
                .toList();
            int plates = itemViews.stream().mapToInt(i -> i.qtyTotal() - i.qtyLeft()).sum();
            summary = new DropSummary(paid.size(), plates, paid.stream().mapToLong(o -> o.total).sum());
        }
        return new DropView(d.id, d.businessId, d.title, d.description, d.dropDate, d.orderCutoff, d.collectionStart, d.collectionEnd,
            d.deliveryEnabled, d.deliveryRadiusKm, d.deliveryFee, d.currency, d.coverUrl, d.status.name(), d.takingOrders(clock.instant()),
            itemViews, slotViews, summary);
    }
}
