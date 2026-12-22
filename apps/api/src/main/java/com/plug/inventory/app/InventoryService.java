package com.plug.inventory.app;

import com.plug.catalog.app.CatalogService;
import com.plug.inventory.domain.RecipeLine;
import com.plug.inventory.domain.RecipeLineRepository;
import com.plug.inventory.domain.Supply;
import com.plug.inventory.domain.SupplyRepository;
import com.plug.shared.error.ApiException;
import com.plug.shared.events.Events;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Stock for products sold outside drops, and supplies (ingredients and materials).
 *
 * <p>Every stock change is one conditional UPDATE ({@code ... AND qty >= :n}), so two buyers can never take the
 * last item twice, and a stock_movement row records why it changed. A product's stock row is the one for its
 * variant and location if that exists, otherwise the shared one (variant or location null).
 */
@Service
public class InventoryService {
    public static final Set<String> REASONS = Set.of("restock", "adjust", "waste");

    public record StockView(UUID productId, String name, String kind, String photo, UUID variantId, String variantName,
                            UUID locationId, int qty, int lowAt, boolean low, boolean soldOut, int soldLast7Days,
                            long price, String currency) {}

    public record MovementView(UUID id, UUID productId, UUID supplyId, int delta, String reason, UUID refId, Instant createdAt) {}

    public record SupplyView(UUID id, String name, String unit, BigDecimal qtyOnHand, BigDecimal lowAt, Long costPerUnit, boolean low,
                             List<String> usedIn) {}

    public record SupplyInput(String name, String unit, BigDecimal qtyOnHand, BigDecimal lowAt, Long costPerUnit) {}

    public record RecipeItem(UUID supplyId, BigDecimal qtyPerUnit) {}

    public record RecipeView(UUID supplyId, String supplyName, String unit, BigDecimal qtyPerUnit, long cost) {}

    /** B32: what one unit costs and earns. */
    public record ProfitView(UUID productId, String name, long price, String currency, Long cost, String costSource,
                             Long profit, Integer marginPercent, List<RecipeView> recipe, int qty, int soldLast30Days,
                             long revenueLast30Days) {}

    private final JdbcClient jdbc;
    private final SupplyRepository supplies;
    private final RecipeLineRepository recipes;
    private final CatalogService catalog;
    private final ApplicationEventPublisher events;

    public InventoryService(JdbcClient jdbc, SupplyRepository supplies, RecipeLineRepository recipes, CatalogService catalog,
                            ApplicationEventPublisher events) {
        this.jdbc = jdbc;
        this.supplies = supplies;
        this.recipes = recipes;
        this.catalog = catalog;
        this.events = events;
    }

    // ---- stock rows ----

    @EventListener
    @Transactional(propagation = Propagation.MANDATORY)
    public void on(Events.ProductCreated e) {
        var p = catalog.product(e.productId());
        if (!p.trackStock()) return;
        setLevel(e.productId(), null, null, e.initialQty() == null ? 0 : e.initialQty(), e.lowAt() == null ? 3 : e.lowAt(), null);
    }

    /** Sets the count (a stock take); records the difference as an adjustment. */
    @Transactional
    public StockView setLevel(UUID productId, UUID variantId, UUID locationId, int qty, Integer lowAt, UUID by) {
        if (qty < 0) throw ApiException.badRequest("bad-qty", "Stock cannot be below zero");
        var p = catalog.product(productId);
        Integer before = jdbc.sql("""
            SELECT qty FROM stock_level WHERE product_id = :p AND variant_id IS NOT DISTINCT FROM :v AND location_id IS NOT DISTINCT FROM :l
            FOR UPDATE""").param("p", productId).param("v", variantId).param("l", locationId).query(Integer.class).optional().orElse(null);
        if (before == null) {
            jdbc.sql("INSERT INTO stock_level (product_id, variant_id, location_id, qty, low_at) VALUES (:p, :v, :l, :q, :low)")
                .param("p", productId).param("v", variantId).param("l", locationId).param("q", qty).param("low", lowAt == null ? 3 : lowAt).update();
        } else {
            jdbc.sql("""
                UPDATE stock_level SET qty = :q, low_at = COALESCE(:low, low_at)
                WHERE product_id = :p AND variant_id IS NOT DISTINCT FROM :v AND location_id IS NOT DISTINCT FROM :l""")
                .param("q", qty).param("low", lowAt).param("p", productId).param("v", variantId).param("l", locationId).update();
        }
        int delta = qty - (before == null ? 0 : before);
        if (delta != 0) movement(p.businessId(), productId, null, locationId, delta, delta > 0 ? "restock" : "adjust", null, by);
        return level(p.businessId(), productId, variantId, locationId);
    }

    /** Adds or removes stock with a reason (restock, adjust, waste). Never goes below zero. */
    @Transactional
    public StockView adjust(UUID businessId, UUID productId, UUID variantId, UUID locationId, int delta, String reason, UUID by) {
        if (!REASONS.contains(reason)) throw ApiException.badRequest("bad-reason", "Reason must be restock, adjust or waste");
        var p = catalog.product(productId);
        if (!p.businessId().equals(businessId)) throw ApiException.notFound("Product");
        int n = jdbc.sql("""
            UPDATE stock_level SET qty = qty + :d
            WHERE product_id = :p AND variant_id IS NOT DISTINCT FROM :v AND location_id IS NOT DISTINCT FROM :l AND qty + :d >= 0""")
            .param("d", delta).param("p", productId).param("v", variantId).param("l", locationId).update();
        if (n == 0) {
            if (delta < 0) throw ApiException.conflict("not-enough-stock", "There is not that much in stock");
            return setLevel(productId, variantId, locationId, delta, null, by);
        }
        movement(businessId, productId, null, locationId, delta, reason, null, by);
        checkLow(businessId, productId, p.name());
        return level(businessId, productId, variantId, locationId);
    }

    /**
     * Takes {@code qty} for an order. Returns false (and changes nothing) if there is not enough. Products that do
     * not track stock always succeed. Must run inside the caller's transaction.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean tryReserve(UUID businessId, UUID productId, UUID variantId, UUID locationId, int qty, UUID orderId) {
        if (!catalog.product(productId).trackStock()) return true;
        int n = jdbc.sql("""
            UPDATE stock_level SET qty = qty - :n
            WHERE id = (SELECT id FROM stock_level
                        WHERE product_id = :p AND (variant_id = :v OR variant_id IS NULL) AND (location_id = :l OR location_id IS NULL)
                        ORDER BY variant_id NULLS LAST, location_id NULLS LAST LIMIT 1)
              AND qty >= :n""")
            .param("n", qty).param("p", productId).param("v", variantId).param("l", locationId).update();
        if (n == 0) return false;
        movement(businessId, productId, null, locationId, -qty, "sale", orderId, null);
        return true;
    }

    /** Puts stock back when an order is cancelled, expires or is refunded. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void release(UUID businessId, UUID productId, UUID variantId, UUID locationId, int qty, UUID orderId) {
        if (!catalog.product(productId).trackStock()) return;
        int n = jdbc.sql("""
            UPDATE stock_level SET qty = qty + :n
            WHERE id = (SELECT id FROM stock_level
                        WHERE product_id = :p AND (variant_id = :v OR variant_id IS NULL) AND (location_id = :l OR location_id IS NULL)
                        ORDER BY variant_id NULLS LAST, location_id NULLS LAST LIMIT 1)""")
            .param("n", qty).param("p", productId).param("v", variantId).param("l", locationId).update();
        if (n > 0) movement(businessId, productId, null, locationId, qty, "refund", orderId, null);
    }

    /** After a sale is paid: low-stock alert, and supplies used up by the recipe. */
    @EventListener
    @Transactional(propagation = Propagation.MANDATORY)
    public void on(Events.ProductSold e) {
        var p = catalog.product(e.productId());
        if (p.trackStock()) checkLow(e.businessId(), e.productId(), p.name());
        for (RecipeLine r : recipes.findByProductId(e.productId())) {
            BigDecimal used = r.qtyPerUnit.multiply(BigDecimal.valueOf(e.qty()));
            // Supplies may run negative on paper (the cook had more than recorded); show zero rather than refuse a paid sale.
            jdbc.sql("UPDATE supply SET qty_on_hand = GREATEST(qty_on_hand - :u, 0) WHERE id = :id").param("u", used).param("id", r.supplyId).update();
            supplies.findById(r.supplyId).filter(Supply::low).ifPresent(s -> events.publishEvent(new Events.SupplyLow(s.businessId, s.id, s.name)));
        }
    }

    private void checkLow(UUID businessId, UUID productId, String name) {
        jdbc.sql("SELECT qty FROM stock_level WHERE product_id = :p AND qty <= low_at ORDER BY qty LIMIT 1")
            .param("p", productId).query(Integer.class).optional()
            .ifPresent(q -> events.publishEvent(new Events.StockLow(businessId, productId, name, q)));
    }

    private void movement(UUID businessId, UUID productId, UUID supplyId, UUID locationId, int delta, String reason, UUID ref, UUID by) {
        jdbc.sql("""
            INSERT INTO stock_movement (business_id, product_id, supply_id, location_id, delta, reason, ref_id, created_by)
            VALUES (:b, :p, :s, :l, :d, :r, :ref, :by)""")
            .param("b", businessId).param("p", productId).param("s", supplyId).param("l", locationId).param("d", delta)
            .param("r", reason).param("ref", ref).param("by", by).update();
    }

    // ---- reads ----

    /** B31: every product with its stock. Products that do not track stock are left out. */
    @Transactional(readOnly = true)
    public List<StockView> stock(UUID businessId, UUID locationId) {
        return jdbc.sql("""
            SELECT p.id AS product_id, p.name, p.kind, p.photos[1] AS photo, s.variant_id, v.name AS variant_name, s.location_id,
                   s.qty, s.low_at, p.price + COALESCE(v.price_delta, 0) AS price, p.currency,
                   COALESCE((SELECT -sum(m.delta) FROM stock_movement m WHERE m.product_id = p.id AND m.reason IN ('sale','refund')
                             AND m.created_at > now() - interval '7 days'), 0) AS sold
            FROM product p JOIN stock_level s ON s.product_id = p.id LEFT JOIN product_variant v ON v.id = s.variant_id
            WHERE p.business_id = :b AND p.active AND p.track_stock AND (:l::uuid IS NULL OR s.location_id = :l OR s.location_id IS NULL)
            ORDER BY (s.qty <= s.low_at) DESC, p.sort_order, p.name""")
            .param("b", businessId).param("l", locationId)
            .query((rs, i) -> new StockView(rs.getObject("product_id", UUID.class), rs.getString("name"), rs.getString("kind"),
                rs.getString("photo"), rs.getObject("variant_id", UUID.class), rs.getString("variant_name"),
                rs.getObject("location_id", UUID.class), rs.getInt("qty"), rs.getInt("low_at"), rs.getInt("qty") <= rs.getInt("low_at"),
                rs.getInt("qty") == 0, Math.max(0, rs.getInt("sold")), rs.getLong("price"), rs.getString("currency")))
            .list();
    }

    private StockView level(UUID businessId, UUID productId, UUID variantId, UUID locationId) {
        return stock(businessId, null).stream()
            .filter(s -> s.productId().equals(productId) && java.util.Objects.equals(s.variantId(), variantId)
                && java.util.Objects.equals(s.locationId(), locationId))
            .findFirst().orElseThrow(() -> ApiException.notFound("Stock"));
    }

    /** Units available, per product, for showing "6 left" on shop pages. Untracked products are absent. */
    @Transactional(readOnly = true)
    public Map<UUID, Integer> available(Collection<UUID> productIds) {
        Map<UUID, Integer> out = new HashMap<>();
        if (productIds.isEmpty()) return out;
        jdbc.sql("SELECT product_id, sum(qty) AS q FROM stock_level WHERE product_id IN (:ids) GROUP BY product_id")
            .param("ids", productIds).query((rs, i) -> out.put(rs.getObject("product_id", UUID.class), rs.getInt("q"))).list();
        return out;
    }

    @Transactional(readOnly = true)
    public List<MovementView> movements(UUID businessId, UUID productId) {
        return jdbc.sql("""
            SELECT id, product_id, supply_id, delta, reason, ref_id, created_at FROM stock_movement
            WHERE business_id = :b AND (:p::uuid IS NULL OR product_id = :p) ORDER BY created_at DESC LIMIT 100""")
            .param("b", businessId).param("p", productId)
            .query((rs, i) -> new MovementView(rs.getObject("id", UUID.class), rs.getObject("product_id", UUID.class),
                rs.getObject("supply_id", UUID.class), rs.getInt("delta"), rs.getString("reason"), rs.getObject("ref_id", UUID.class),
                rs.getTimestamp("created_at").toInstant()))
            .list();
    }

    // ---- supplies (B33) ----

    @Transactional(readOnly = true)
    public List<SupplyView> supplies(UUID businessId) {
        List<Supply> list = supplies.findByBusinessIdOrderByNameAsc(businessId);
        Map<UUID, List<String>> usedIn = new HashMap<>();
        if (!list.isEmpty()) {
            jdbc.sql("SELECT r.supply_id, p.name FROM recipe_line r JOIN product p ON p.id = r.product_id WHERE r.supply_id IN (:ids) ORDER BY p.name")
                .param("ids", list.stream().map(s -> s.id).toList())
                .query((rs, i) -> usedIn.computeIfAbsent(rs.getObject("supply_id", UUID.class), k -> new ArrayList<>()).add(rs.getString("name")))
                .list();
        }
        return list.stream().map(s -> view(s, usedIn.getOrDefault(s.id, List.of()))).toList();
    }

    @Transactional
    public SupplyView saveSupply(UUID businessId, UUID id, SupplyInput in) {
        Supply s = id == null ? new Supply() : supplies.findById(id).filter(x -> x.businessId.equals(businessId))
            .orElseThrow(() -> ApiException.notFound("Supply"));
        if (id == null) {
            if (in.name() == null || in.name().isBlank() || in.unit() == null) throw ApiException.badRequest("supply-incomplete", "Add a name and unit");
            s.businessId = businessId;
        }
        if (in.name() != null) s.name = in.name().trim();
        if (in.unit() != null) {
            if (!Set.of("g", "kg", "ml", "l", "pcs", "pack").contains(in.unit())) throw ApiException.badRequest("bad-unit", "Unit must be g, kg, ml, l, pcs or pack");
            s.unit = in.unit();
        }
        BigDecimal before = s.qtyOnHand;
        if (in.qtyOnHand() != null) {
            if (in.qtyOnHand().signum() < 0) throw ApiException.badRequest("bad-qty", "Amount cannot be below zero");
            s.qtyOnHand = in.qtyOnHand();
        }
        if (in.lowAt() != null) s.lowAt = in.lowAt();
        if (in.costPerUnit() != null) s.costPerUnit = in.costPerUnit();
        supplies.saveAndFlush(s);
        if (id != null && in.qtyOnHand() != null && before.compareTo(s.qtyOnHand) != 0) {
            movement(businessId, null, s.id, null, s.qtyOnHand.subtract(before).setScale(0, RoundingMode.HALF_UP).intValue(), "adjust", null, null);
        }
        return view(s, List.of());
    }

    @Transactional
    public void deleteSupply(UUID businessId, UUID id) {
        supplies.findById(id).filter(x -> x.businessId.equals(businessId)).ifPresent(supplies::delete);
    }

    private static SupplyView view(Supply s, List<String> usedIn) {
        return new SupplyView(s.id, s.name, s.unit, s.qtyOnHand, s.lowAt, s.costPerUnit, s.low(), usedIn);
    }

    // ---- recipes and profit (B32) ----

    @Transactional
    public ProfitView setRecipe(UUID businessId, UUID productId, List<RecipeItem> items) {
        var p = catalog.product(productId);
        if (!p.businessId().equals(businessId)) throw ApiException.notFound("Product");
        recipes.deleteByProductId(productId);
        recipes.flush();
        for (RecipeItem it : items == null ? List.<RecipeItem>of() : items) {
            supplies.findById(it.supplyId()).filter(s -> s.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Supply"));
            if (it.qtyPerUnit() == null || it.qtyPerUnit().signum() <= 0) throw ApiException.badRequest("bad-qty", "Amount per item must be above zero");
            RecipeLine r = new RecipeLine();
            r.productId = productId;
            r.supplyId = it.supplyId();
            r.qtyPerUnit = it.qtyPerUnit();
            recipes.save(r);
        }
        return profit(businessId, productId);
    }

    @Transactional(readOnly = true)
    public ProfitView profit(UUID businessId, UUID productId) {
        var p = catalog.product(productId);
        if (!p.businessId().equals(businessId)) throw ApiException.notFound("Product");
        List<RecipeView> recipe = new ArrayList<>();
        long recipeCost = 0;
        boolean costed = true;
        for (RecipeLine r : recipes.findByProductId(productId)) {
            Supply s = supplies.findById(r.supplyId).orElse(null);
            if (s == null) continue;
            long c = s.costPerUnit == null ? 0 : r.qtyPerUnit.multiply(BigDecimal.valueOf(s.costPerUnit)).setScale(0, RoundingMode.HALF_UP).longValue();
            if (s.costPerUnit == null) costed = false;
            recipeCost += c;
            recipe.add(new RecipeView(s.id, s.name, s.unit, r.qtyPerUnit, c));
        }
        Long cost;
        String source;
        if (!recipe.isEmpty() && costed) {
            cost = recipeCost;
            source = "recipe";
        } else if (p.cost() != null) {
            cost = p.cost();
            source = "entered";
        } else {
            cost = null;
            source = "unknown";
        }
        Long profit = cost == null ? null : p.price() - cost;
        Integer margin = cost == null || p.price() == 0 ? null : (int) Math.round(100.0 * (p.price() - cost) / p.price());
        int qty = available(List.of(productId)).getOrDefault(productId, 0);
        Instant since = Instant.now().minus(30, ChronoUnit.DAYS);
        int sold = jdbc.sql("""
            SELECT COALESCE(-sum(delta), 0) FROM stock_movement WHERE product_id = :p AND reason IN ('sale','refund') AND created_at > :since""")
            .param("p", productId).param("since", java.sql.Timestamp.from(since)).query(Integer.class).single();
        return new ProfitView(productId, p.name(), p.price(), p.currency(), cost, source, profit, margin, recipe, qty,
            Math.max(0, sold), Math.max(0, sold) * p.price());
    }
}
