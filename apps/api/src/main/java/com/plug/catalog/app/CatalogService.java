package com.plug.catalog.app;

import com.plug.business.app.BusinessDirectory;
import com.plug.catalog.domain.Addon;
import com.plug.catalog.domain.AddonRepository;
import com.plug.catalog.domain.Bundle;
import com.plug.catalog.domain.BundleRepository;
import com.plug.catalog.domain.Product;
import com.plug.catalog.domain.ProductRepository;
import com.plug.catalog.domain.ProductVariant;
import com.plug.catalog.domain.ProductVariantRepository;
import com.plug.catalog.domain.ServiceOffering;
import com.plug.catalog.domain.ServiceRepository;
import com.plug.shared.error.ApiException;
import com.plug.shared.events.Events;
import com.plug.shared.storage.StorageService;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Services, products, variants, add-ons and bundles (B16, B17, B32, B39). */
@Service
@Transactional(readOnly = true)
public class CatalogService {

    public record ServiceView(UUID id, UUID businessId, String name, String description, String category, int durationMin,
                              int bufferMin, long price, String currency, boolean priceFrom, String depositType,
                              long depositValue, long deposit, List<String> photos, int sortOrder, boolean active) {}

    public record VariantView(UUID id, String name, long priceDelta, String sku, boolean active) {}

    public record ProductView(UUID id, UUID businessId, String kind, String name, String description, long price, Long cost,
                              Integer marginPercent, String currency, List<String> photos, List<String> allergens,
                              List<String> dietary, boolean trackStock, String sku, boolean active, List<VariantView> variants) {}

    public record AddonView(UUID id, UUID businessId, String name, long price, int durationMin, List<UUID> serviceIds,
                            List<UUID> productIds, boolean active) {}

    public record BundleView(UUID id, UUID businessId, String name, String description, List<Map<String, Object>> items,
                             long price, long saving, boolean active) {}

    public record ServiceInput(String name, String description, String category, Integer durationMin, Integer bufferMin,
                               Long price, Boolean priceFrom, String depositType, Long depositValue, List<String> photos,
                               Integer sortOrder, Boolean active) {}

    public record ProductInput(String kind, String name, String description, Long price, Long cost, List<String> photos,
                               List<String> allergens, List<String> dietary, Boolean trackStock, String sku, Integer sortOrder,
                               Boolean active, List<VariantInput> variants, Integer initialQty, Integer lowAt) {}

    public record VariantInput(UUID id, String name, Long priceDelta, String sku, Boolean active) {}

    public record AddonInput(String name, Long price, Integer durationMin, List<UUID> serviceIds, List<UUID> productIds, Boolean active) {}

    public record BundleInput(String name, String description, List<Map<String, Object>> items, Long price, Boolean active) {}

    private final ServiceRepository services;
    private final ProductRepository products;
    private final ProductVariantRepository variants;
    private final AddonRepository addons;
    private final BundleRepository bundles;
    private final BusinessDirectory directory;
    private final StorageService storage;
    private final ApplicationEventPublisher events;

    public CatalogService(ServiceRepository services, ProductRepository products, ProductVariantRepository variants,
                          AddonRepository addons, BundleRepository bundles, BusinessDirectory directory,
                          StorageService storage, ApplicationEventPublisher events) {
        this.services = services;
        this.products = products;
        this.variants = variants;
        this.addons = addons;
        this.bundles = bundles;
        this.directory = directory;
        this.storage = storage;
        this.events = events;
    }

    // ---- services ----

    public List<ServiceView> services(UUID businessId, boolean activeOnly) {
        return services.findByBusinessIdOrderBySortOrderAscNameAsc(businessId).stream()
            .filter(s -> !activeOnly || s.active).map(this::view).toList();
    }

    public ServiceView service(UUID id) { return services.findById(id).map(this::view).orElseThrow(() -> ApiException.notFound("Service")); }

    public Optional<ServiceView> findService(UUID id) { return services.findById(id).map(this::view); }

    public Map<UUID, ServiceView> servicesById(Collection<UUID> ids) {
        return services.findAllById(ids).stream().map(this::view).collect(Collectors.toMap(ServiceView::id, s -> s));
    }

    /** Deposit for a total, using the service's own deposit rule. */
    public long depositFor(UUID serviceId, long total) {
        return services.findById(serviceId).map(s -> s.depositFor(total)).orElse(0L);
    }

    @Transactional
    public ServiceView createService(UUID businessId, ServiceInput in) {
        var b = directory.get(businessId);
        ServiceOffering s = new ServiceOffering();
        s.businessId = businessId;
        s.currency = b.currency();
        if (in.name() == null || in.durationMin() == null || in.price() == null) {
            throw ApiException.badRequest("validation", "Name, duration and price are required");
        }
        apply(s, in);
        return view(services.save(s));
    }

    @Transactional
    public ServiceView updateService(UUID businessId, UUID id, ServiceInput in) {
        ServiceOffering s = services.findById(id).filter(x -> x.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Service"));
        apply(s, in);
        return view(s);
    }

    @Transactional
    public void archiveService(UUID businessId, UUID id) {
        services.findById(id).filter(x -> x.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Service")).active = false;
    }

    private static void apply(ServiceOffering s, ServiceInput in) {
        if (in.name() != null) s.name = in.name().trim();
        if (in.description() != null) s.description = in.description();
        if (in.category() != null) s.category = in.category();
        if (in.durationMin() != null) s.durationMin = in.durationMin();
        if (in.bufferMin() != null) s.bufferMin = in.bufferMin();
        if (in.price() != null) s.price = in.price();
        if (in.priceFrom() != null) s.priceFrom = in.priceFrom();
        if (in.depositType() != null) s.depositType = ServiceOffering.DepositType.valueOf(in.depositType());
        if (in.depositValue() != null) s.depositValue = in.depositValue();
        if (s.depositType == ServiceOffering.DepositType.percent && s.depositValue > 100) {
            throw ApiException.badRequest("bad-deposit", "A percentage deposit cannot be over 100");
        }
        if (in.photos() != null) s.photos = new ArrayList<>(in.photos());
        if (in.sortOrder() != null) s.sortOrder = in.sortOrder();
        if (in.active() != null) s.active = in.active();
    }

    // ---- products ----

    public List<ProductView> products(UUID businessId, boolean activeOnly) {
        List<Product> list = products.findByBusinessIdOrderBySortOrderAscNameAsc(businessId).stream().filter(p -> !activeOnly || p.active).toList();
        Map<UUID, List<ProductVariant>> vs = variants.findByProductIdIn(list.stream().map(p -> p.id).toList()).stream()
            .collect(Collectors.groupingBy(v -> v.productId));
        return list.stream().map(p -> view(p, vs.getOrDefault(p.id, List.of()))).toList();
    }

    public ProductView product(UUID id) {
        Product p = products.findById(id).orElseThrow(() -> ApiException.notFound("Product"));
        return view(p, variants.findByProductIdOrderBySortOrderAsc(id));
    }

    public Map<UUID, ProductView> productsById(Collection<UUID> ids) {
        List<Product> list = products.findAllById(ids);
        Map<UUID, List<ProductVariant>> vs = variants.findByProductIdIn(ids).stream().collect(Collectors.groupingBy(v -> v.productId));
        return list.stream().map(p -> view(p, vs.getOrDefault(p.id, List.of()))).collect(Collectors.toMap(ProductView::id, p -> p));
    }

    @Transactional
    public ProductView createProduct(UUID businessId, ProductInput in) {
        var b = directory.get(businessId);
        if (in.name() == null || in.price() == null || in.kind() == null) throw ApiException.badRequest("validation", "Kind, name and price are required");
        Product p = new Product();
        p.businessId = businessId;
        p.currency = b.currency();
        apply(p, in);
        products.saveAndFlush(p); // inventory writes stock rows with plain SQL in this transaction
        syncVariants(p.id, in.variants());
        events.publishEvent(new Events.ProductCreated(p.id, businessId, in.initialQty(), in.lowAt()));
        return product(p.id);
    }

    @Transactional
    public ProductView updateProduct(UUID businessId, UUID id, ProductInput in) {
        Product p = products.findById(id).filter(x -> x.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Product"));
        apply(p, in);
        if (in.variants() != null) syncVariants(p.id, in.variants());
        return product(p.id);
    }

    @Transactional
    public void archiveProduct(UUID businessId, UUID id) {
        products.findById(id).filter(x -> x.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Product")).active = false;
    }

    private static void apply(Product p, ProductInput in) {
        if (in.kind() != null) p.kind = Product.Kind.valueOf(in.kind());
        if (in.name() != null) p.name = in.name().trim();
        if (in.description() != null) p.description = in.description();
        if (in.price() != null) p.price = in.price();
        if (in.cost() != null) p.cost = in.cost();
        if (in.photos() != null) p.photos = new ArrayList<>(in.photos());
        if (in.allergens() != null) p.allergens = new ArrayList<>(in.allergens());
        if (in.dietary() != null) p.dietary = new ArrayList<>(in.dietary());
        if (in.trackStock() != null) p.trackStock = in.trackStock();
        if (in.sku() != null) p.sku = in.sku().isBlank() ? null : in.sku().trim();
        if (in.sortOrder() != null) p.sortOrder = in.sortOrder();
        if (in.active() != null) p.active = in.active();
    }

    private void syncVariants(UUID productId, List<VariantInput> in) {
        if (in == null) return;
        Map<UUID, ProductVariant> existing = variants.findByProductIdOrderBySortOrderAsc(productId).stream()
            .collect(Collectors.toMap(v -> v.id, v -> v));
        int order = 0;
        for (VariantInput vi : in) {
            ProductVariant v = vi.id() != null && existing.containsKey(vi.id()) ? existing.remove(vi.id()) : new ProductVariant();
            v.productId = productId;
            if (vi.name() != null) v.name = vi.name();
            if (vi.priceDelta() != null) v.priceDelta = vi.priceDelta();
            if (vi.sku() != null) v.sku = vi.sku();
            if (vi.active() != null) v.active = vi.active();
            v.sortOrder = order++;
            variants.save(v);
        }
        // Variants left out are switched off, not deleted, so past orders keep their reference.
        existing.values().forEach(v -> v.active = false);
    }

    // ---- add-ons ----

    public List<AddonView> addons(UUID businessId) {
        return addons.findByBusinessIdOrderByNameAsc(businessId).stream().map(CatalogService::view).toList();
    }

    public List<AddonView> addonsForService(UUID businessId, UUID serviceId) {
        return addons.findByBusinessIdOrderByNameAsc(businessId).stream().filter(a -> a.active && a.appliesToService(serviceId)).map(CatalogService::view).toList();
    }

    public List<AddonView> addonsForProduct(UUID businessId, UUID productId) {
        return addons.findByBusinessIdOrderByNameAsc(businessId).stream().filter(a -> a.active && a.appliesToProduct(productId)).map(CatalogService::view).toList();
    }

    /** Resolves add-on ids for a service or product; unknown or inapplicable ids are an error. */
    public List<AddonView> resolveAddons(UUID businessId, Collection<UUID> ids, UUID serviceId, UUID productId) {
        if (ids == null || ids.isEmpty()) return List.of();
        List<Addon> found = addons.findAllById(ids);
        if (found.size() != new java.util.HashSet<>(ids).size()) throw ApiException.badRequest("bad-addon", "An add-on is no longer available");
        for (Addon a : found) {
            boolean ok = a.active && a.businessId.equals(businessId)
                && (serviceId == null || a.appliesToService(serviceId)) && (productId == null || a.appliesToProduct(productId));
            if (!ok) throw ApiException.badRequest("bad-addon", "An add-on is no longer available");
        }
        return found.stream().map(CatalogService::view).toList();
    }

    @Transactional
    public AddonView saveAddon(UUID businessId, UUID id, AddonInput in) {
        Addon a = id == null ? new Addon() : addons.findById(id).filter(x -> x.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Add-on"));
        a.businessId = businessId;
        if (in.name() != null) a.name = in.name();
        if (in.price() != null) a.price = in.price();
        if (in.durationMin() != null) a.durationMin = in.durationMin();
        if (in.serviceIds() != null) a.serviceIds = new ArrayList<>(in.serviceIds());
        if (in.productIds() != null) a.productIds = new ArrayList<>(in.productIds());
        if (in.active() != null) a.active = in.active();
        if (a.name == null) throw ApiException.badRequest("validation", "Name is required");
        return view(addons.save(a));
    }

    @Transactional
    public void deleteAddon(UUID businessId, UUID id) {
        addons.findById(id).filter(x -> x.businessId.equals(businessId)).ifPresent(addons::delete);
    }

    // ---- bundles ----

    public List<BundleView> bundles(UUID businessId) {
        return bundles.findByBusinessIdOrderByCreatedAtDesc(businessId).stream().map(CatalogService::view).toList();
    }

    @Transactional
    public BundleView saveBundle(UUID businessId, UUID id, BundleInput in) {
        Bundle b = id == null ? new Bundle() : bundles.findById(id).filter(x -> x.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Bundle"));
        b.businessId = businessId;
        if (in.name() != null) b.name = in.name();
        if (in.description() != null) b.description = in.description();
        if (in.items() != null) b.items = new ArrayList<>(in.items());
        if (in.price() != null) b.price = in.price();
        if (in.active() != null) b.active = in.active();
        b.saving = Math.max(0, listPrice(businessId, b.items) - b.price);
        return view(bundles.save(b));
    }

    @Transactional
    public void deleteBundle(UUID businessId, UUID id) {
        bundles.findById(id).filter(x -> x.businessId.equals(businessId)).ifPresent(bundles::delete);
    }

    private long listPrice(UUID businessId, List<Map<String, Object>> items) {
        long total = 0;
        for (Map<String, Object> item : items) {
            UUID itemId = UUID.fromString(String.valueOf(item.get("id")));
            int qty = item.get("qty") == null ? 1 : ((Number) item.get("qty")).intValue();
            long price = "service".equals(item.get("type"))
                ? services.findById(itemId).filter(s -> s.businessId.equals(businessId)).map(s -> s.price).orElseThrow(() -> ApiException.badRequest("bad-item", "Unknown service in bundle"))
                : products.findById(itemId).filter(p -> p.businessId.equals(businessId)).map(p -> p.price).orElseThrow(() -> ApiException.badRequest("bad-item", "Unknown product in bundle"));
            total += price * qty;
        }
        return total;
    }

    // ---- views ----

    ServiceView view(ServiceOffering s) {
        return new ServiceView(s.id, s.businessId, s.name, s.description, s.category, s.durationMin, s.bufferMin, s.price,
            s.currency, s.priceFrom, s.depositType.name(), s.depositValue, s.depositFor(s.price),
            s.photos.stream().map(p -> storage.publicUrl(p, 800)).toList(), s.sortOrder, s.active);
    }

    ProductView view(Product p, List<ProductVariant> vs) {
        Integer margin = p.cost == null || p.price == 0 ? null : (int) Math.round(100.0 * (p.price - p.cost) / p.price);
        return new ProductView(p.id, p.businessId, p.kind.name(), p.name, p.description, p.price, p.cost, margin, p.currency,
            p.photos.stream().map(x -> storage.publicUrl(x, 800)).toList(), p.allergens, p.dietary, p.trackStock, p.sku, p.active,
            vs.stream().map(v -> new VariantView(v.id, v.name, v.priceDelta, v.sku, v.active)).toList());
    }

    static AddonView view(Addon a) {
        return new AddonView(a.id, a.businessId, a.name, a.price, a.durationMin, a.serviceIds, a.productIds, a.active);
    }

    static BundleView view(Bundle b) {
        return new BundleView(b.id, b.businessId, b.name, b.description, b.items, b.price, b.saving, b.active);
    }
}
