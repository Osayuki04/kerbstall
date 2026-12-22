package com.plug.inventory.api;

import com.plug.inventory.app.InventoryService;
import com.plug.shared.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Inventory", description = "Stock, supplies and item profit (B31–B33)")
public class InventoryController {
    private final InventoryService inventory;

    public InventoryController(InventoryService inventory) { this.inventory = inventory; }

    @GetMapping("/v1/business/{businessId}/stock")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @Operation(summary = "Stock for every tracked product, low stock first (B31)")
    public List<InventoryService.StockView> stock(@PathVariable UUID businessId, @RequestParam(required = false) UUID locationId) {
        return inventory.stock(businessId, locationId);
    }

    public record Adjust(@NotNull UUID productId, UUID variantId, UUID locationId, int delta,
                         @Pattern(regexp = "restock|adjust|waste") String reason) {}

    @PostMapping("/v1/business/{businessId}/stock/adjust")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    public InventoryService.StockView adjust(@PathVariable UUID businessId, @Valid @RequestBody Adjust a) {
        return inventory.adjust(businessId, a.productId(), a.variantId(), a.locationId(), a.delta(), a.reason() == null ? "adjust" : a.reason(), CurrentUser.id());
    }

    public record Count(@NotNull UUID productId, UUID variantId, UUID locationId, @PositiveOrZero int qty, Integer lowAt) {}

    @PutMapping("/v1/business/{businessId}/stock")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @Operation(summary = "Set the count after a stock take")
    public InventoryService.StockView count(@PathVariable UUID businessId, @Valid @RequestBody Count c) {
        return inventory.setLevel(c.productId(), c.variantId(), c.locationId(), c.qty(), c.lowAt(), CurrentUser.id());
    }

    @GetMapping("/v1/business/{businessId}/stock/movements")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    public List<InventoryService.MovementView> movements(@PathVariable UUID businessId, @RequestParam(required = false) UUID productId) {
        return inventory.movements(businessId, productId);
    }

    @GetMapping("/v1/business/{businessId}/products/{productId}/profit")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @Operation(summary = "Cost, profit and margin per item (B32)")
    public InventoryService.ProfitView profit(@PathVariable UUID businessId, @PathVariable UUID productId) {
        return inventory.profit(businessId, productId);
    }

    @PutMapping("/v1/business/{businessId}/products/{productId}/recipe")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    public InventoryService.ProfitView recipe(@PathVariable UUID businessId, @PathVariable UUID productId,
                                             @RequestBody List<InventoryService.RecipeItem> items) {
        return inventory.setRecipe(businessId, productId, items);
    }

    @GetMapping("/v1/business/{businessId}/supplies")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @Operation(summary = "Supplies (B33)")
    public List<InventoryService.SupplyView> supplies(@PathVariable UUID businessId) { return inventory.supplies(businessId); }

    @PostMapping("/v1/business/{businessId}/supplies")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @ResponseStatus(HttpStatus.CREATED)
    public InventoryService.SupplyView addSupply(@PathVariable UUID businessId, @RequestBody InventoryService.SupplyInput in) {
        return inventory.saveSupply(businessId, null, in);
    }

    @PatchMapping("/v1/business/{businessId}/supplies/{id}")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    public InventoryService.SupplyView updateSupply(@PathVariable UUID businessId, @PathVariable UUID id, @RequestBody InventoryService.SupplyInput in) {
        return inventory.saveSupply(businessId, id, in);
    }

    @DeleteMapping("/v1/business/{businessId}/supplies/{id}")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteSupply(@PathVariable UUID businessId, @PathVariable UUID id) { inventory.deleteSupply(businessId, id); }
}
