package com.plug.catalog.api;

import com.plug.catalog.app.CatalogService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/v1/business/{businessId}")
@Tag(name = "Catalog", description = "Services, products, add-ons and bundles (B16, B17, B32, B39)")
public class CatalogController {
    private final CatalogService catalog;

    public CatalogController(CatalogService catalog) { this.catalog = catalog; }

    public record ServiceRequest(@Size(min = 1, max = 80) String name, @Size(max = 2000) String description,
                                 @Size(max = 40) String category, @Min(5) @Max(1440) Integer durationMin,
                                 @Min(0) @Max(240) Integer bufferMin, @PositiveOrZero Long price, Boolean priceFrom,
                                 @Pattern(regexp = "none|fixed|percent") String depositType, @PositiveOrZero Long depositValue,
                                 @Size(max = 10) List<String> photos, Integer sortOrder, Boolean active) {
        CatalogService.ServiceInput input() {
            return new CatalogService.ServiceInput(name, description, category, durationMin, bufferMin, price, priceFrom,
                depositType, depositValue, photos, sortOrder, active);
        }
    }

    @GetMapping("/services")
    @PreAuthorize("@access.can(#businessId, 'member')")
    public List<CatalogService.ServiceView> services(@PathVariable UUID businessId) { return catalog.services(businessId, false); }

    @PostMapping("/services")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @ResponseStatus(HttpStatus.CREATED)
    public CatalogService.ServiceView createService(@PathVariable UUID businessId, @Valid @RequestBody ServiceRequest r) {
        return catalog.createService(businessId, r.input());
    }

    @PatchMapping("/services/{serviceId}")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @Operation(summary = "Edit duration, buffer, price, deposit and photos (B17)")
    public CatalogService.ServiceView updateService(@PathVariable UUID businessId, @PathVariable UUID serviceId, @Valid @RequestBody ServiceRequest r) {
        return catalog.updateService(businessId, serviceId, r.input());
    }

    @DeleteMapping("/services/{serviceId}")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void archiveService(@PathVariable UUID businessId, @PathVariable UUID serviceId) { catalog.archiveService(businessId, serviceId); }

    public record VariantRequest(UUID id, @Size(max = 60) String name, Long priceDelta, String sku, Boolean active) {}

    public record ProductRequest(@Pattern(regexp = "food|item") String kind, @Size(min = 1, max = 80) String name,
                                 @Size(max = 2000) String description, @PositiveOrZero Long price, @PositiveOrZero Long cost,
                                 @Size(max = 10) List<String> photos, @Size(max = 14) List<String> allergens,
                                 List<String> dietary, Boolean trackStock, @Size(max = 40) String sku, Integer sortOrder,
                                 Boolean active, @Size(max = 30) List<@Valid VariantRequest> variants,
                                 @PositiveOrZero Integer initialQty, @PositiveOrZero Integer lowAt) {
        CatalogService.ProductInput input() {
            return new CatalogService.ProductInput(kind, name, description, price, cost, photos, allergens, dietary, trackStock,
                sku, sortOrder, active, variants == null ? null : variants.stream()
                    .map(v -> new CatalogService.VariantInput(v.id(), v.name(), v.priceDelta(), v.sku(), v.active())).toList(),
                initialQty, lowAt);
        }
    }

    @GetMapping("/products")
    @PreAuthorize("@access.can(#businessId, 'member')")
    public List<CatalogService.ProductView> products(@PathVariable UUID businessId) { return catalog.products(businessId, false); }

    @GetMapping("/products/{productId}")
    @PreAuthorize("@access.can(#businessId, 'member')")
    public CatalogService.ProductView product(@PathVariable UUID businessId, @PathVariable UUID productId) { return catalog.product(productId); }

    @PostMapping("/products")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @ResponseStatus(HttpStatus.CREATED)
    public CatalogService.ProductView createProduct(@PathVariable UUID businessId, @Valid @RequestBody ProductRequest r) {
        return catalog.createProduct(businessId, r.input());
    }

    @PatchMapping("/products/{productId}")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @Operation(summary = "Edit a product, its cost and variants (B32)")
    public CatalogService.ProductView updateProduct(@PathVariable UUID businessId, @PathVariable UUID productId, @Valid @RequestBody ProductRequest r) {
        return catalog.updateProduct(businessId, productId, r.input());
    }

    @DeleteMapping("/products/{productId}")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void archiveProduct(@PathVariable UUID businessId, @PathVariable UUID productId) { catalog.archiveProduct(businessId, productId); }

    public record AddonRequest(@Size(min = 1, max = 60) String name, @PositiveOrZero Long price, @Min(0) @Max(240) Integer durationMin,
                               List<UUID> serviceIds, List<UUID> productIds, Boolean active) {}

    @GetMapping("/addons")
    @PreAuthorize("@access.can(#businessId, 'member')")
    public List<CatalogService.AddonView> addons(@PathVariable UUID businessId) { return catalog.addons(businessId); }

    @PostMapping("/addons")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @ResponseStatus(HttpStatus.CREATED)
    public CatalogService.AddonView createAddon(@PathVariable UUID businessId, @Valid @RequestBody AddonRequest r) {
        return catalog.saveAddon(businessId, null, new CatalogService.AddonInput(r.name(), r.price(), r.durationMin(), r.serviceIds(), r.productIds(), r.active()));
    }

    @PatchMapping("/addons/{addonId}")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    public CatalogService.AddonView updateAddon(@PathVariable UUID businessId, @PathVariable UUID addonId, @Valid @RequestBody AddonRequest r) {
        return catalog.saveAddon(businessId, addonId, new CatalogService.AddonInput(r.name(), r.price(), r.durationMin(), r.serviceIds(), r.productIds(), r.active()));
    }

    @DeleteMapping("/addons/{addonId}")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteAddon(@PathVariable UUID businessId, @PathVariable UUID addonId) { catalog.deleteAddon(businessId, addonId); }

    public record BundleRequest(@Size(min = 1, max = 80) String name, @Size(max = 500) String description,
                                @Size(min = 2, max = 10) List<Map<String, Object>> items, @PositiveOrZero Long price, Boolean active) {}

    @GetMapping("/bundles")
    @PreAuthorize("@access.can(#businessId, 'member')")
    public List<CatalogService.BundleView> bundles(@PathVariable UUID businessId) { return catalog.bundles(businessId); }

    @PostMapping("/bundles")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @ResponseStatus(HttpStatus.CREATED)
    public CatalogService.BundleView createBundle(@PathVariable UUID businessId, @Valid @RequestBody BundleRequest r) {
        return catalog.saveBundle(businessId, null, new CatalogService.BundleInput(r.name(), r.description(), r.items(), r.price(), r.active()));
    }

    @PatchMapping("/bundles/{bundleId}")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    public CatalogService.BundleView updateBundle(@PathVariable UUID businessId, @PathVariable UUID bundleId, @Valid @RequestBody BundleRequest r) {
        return catalog.saveBundle(businessId, bundleId, new CatalogService.BundleInput(r.name(), r.description(), r.items(), r.price(), r.active()));
    }

    @DeleteMapping("/bundles/{bundleId}")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteBundle(@PathVariable UUID businessId, @PathVariable UUID bundleId) { catalog.deleteBundle(businessId, bundleId); }
}
