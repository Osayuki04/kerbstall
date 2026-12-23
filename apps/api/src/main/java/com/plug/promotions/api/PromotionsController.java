package com.plug.promotions.api;

import com.plug.payments.app.PaymentService;
import com.plug.promotions.app.PromotionService;
import com.plug.promotions.app.PromotionService.CodeInput;
import com.plug.promotions.app.PromotionService.PackageInput;
import com.plug.promotions.app.PromotionService.PlanInput;
import com.plug.shared.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Promotions", description = "Discount codes, packages and memberships (B38–B40, C32, C33)")
public class PromotionsController {
    private final PromotionService promotions;

    public PromotionsController(PromotionService promotions) { this.promotions = promotions; }

    // ---- business ----

    @GetMapping("/v1/business/{businessId}/discount-codes")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    public List<PromotionService.CodeView> codes(@PathVariable UUID businessId) { return promotions.codes(businessId); }

    @PostMapping("/v1/business/{businessId}/discount-codes")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a discount code (B38)")
    public PromotionService.CodeView createCode(@PathVariable UUID businessId, @RequestBody CodeInput in) {
        return promotions.saveCode(businessId, null, in);
    }

    @PatchMapping("/v1/business/{businessId}/discount-codes/{id}")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    public PromotionService.CodeView updateCode(@PathVariable UUID businessId, @PathVariable UUID id, @RequestBody CodeInput in) {
        return promotions.saveCode(businessId, id, in);
    }

    @GetMapping("/v1/business/{businessId}/packages")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    public List<PromotionService.PackageView> packages(@PathVariable UUID businessId) { return promotions.packages(businessId, false); }

    @PostMapping("/v1/business/{businessId}/packages")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a package of sessions (B39)")
    public PromotionService.PackageView createPackage(@PathVariable UUID businessId, @RequestBody PackageInput in) {
        return promotions.savePackage(businessId, null, in);
    }

    @PatchMapping("/v1/business/{businessId}/packages/{id}")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    public PromotionService.PackageView updatePackage(@PathVariable UUID businessId, @PathVariable UUID id, @RequestBody PackageInput in) {
        return promotions.savePackage(businessId, id, in);
    }

    @GetMapping("/v1/business/{businessId}/membership-plans")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    public List<PromotionService.PlanView> plans(@PathVariable UUID businessId) { return promotions.plans(businessId, false); }

    @PostMapping("/v1/business/{businessId}/membership-plans")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a membership plan; needs Kerbstall Pro (B40)")
    public PromotionService.PlanView createPlan(@PathVariable UUID businessId, @RequestBody PlanInput in) {
        return promotions.savePlan(businessId, null, in);
    }

    @PatchMapping("/v1/business/{businessId}/membership-plans/{id}")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    public PromotionService.PlanView updatePlan(@PathVariable UUID businessId, @PathVariable UUID id, @RequestBody PlanInput in) {
        return promotions.savePlan(businessId, id, in);
    }

    // ---- public ----

    @GetMapping("/v1/businesses/{businessId}/packages")
    public List<PromotionService.PackageView> publicPackages(@PathVariable UUID businessId) { return promotions.packages(businessId, true); }

    @GetMapping("/v1/businesses/{businessId}/membership-plans")
    public List<PromotionService.PlanView> publicPlans(@PathVariable UUID businessId) { return promotions.plans(businessId, true); }

    // ---- customer ----

    public record CheckCode(@NotBlank @Size(max = 20) String code, @PositiveOrZero long subtotal, String scope) {}

    @PostMapping("/v1/businesses/{businessId}/discount-codes/check")
    @Operation(summary = "Check a code against a basket before paying")
    public PromotionService.Quote check(@PathVariable UUID businessId, @Valid @RequestBody CheckCode r) {
        return promotions.quote(businessId, CurrentUser.id(), r.code(), r.subtotal(), r.scope() == null ? "services" : r.scope());
    }

    /** businessSlug is optional: a code is matched across Kerbstall, and only needs the business when two share it. */
    public record SaveCode(@NotBlank @Size(max = 20) String code, String businessSlug) {}

    @PostMapping("/v1/me/saved-codes")
    @ResponseStatus(HttpStatus.CREATED)
    public PromotionService.SavedCodeView saveCode(@Valid @RequestBody SaveCode r) {
        return promotions.saveForCustomer(CurrentUser.id(), r.code(), r.businessSlug());
    }

    @GetMapping("/v1/me/saved-codes")
    @Operation(summary = "Codes I saved (C32)")
    public List<PromotionService.SavedCodeView> savedCodes() { return promotions.savedCodes(CurrentUser.id()); }

    public record Checkout(String returnUrl) {}

    @PostMapping("/v1/packages/{packageId}/purchase")
    @Operation(summary = "Buy a package (C33). Send an Idempotency-Key.")
    public PaymentService.PaymentView buy(@PathVariable UUID packageId, @RequestBody(required = false) Checkout r) {
        return promotions.buyPackage(packageId, CurrentUser.id(), r == null ? null : r.returnUrl());
    }

    @GetMapping("/v1/me/packages")
    public List<PromotionService.PurchaseView> myPackages() { return promotions.myPackages(CurrentUser.id()); }

    @PostMapping("/v1/membership-plans/{planId}/subscribe")
    @Operation(summary = "Join a membership. Send an Idempotency-Key.")
    public PaymentService.PaymentView subscribe(@PathVariable UUID planId, @RequestBody(required = false) Checkout r) {
        return promotions.subscribe(planId, CurrentUser.id(), r == null ? null : r.returnUrl());
    }

    @GetMapping("/v1/me/memberships")
    public List<PromotionService.MembershipView> myMemberships() { return promotions.myMemberships(CurrentUser.id()); }

    @PostMapping("/v1/me/memberships/{id}/cancel")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancel(@PathVariable UUID id) {
        promotions.cancelMembership(id, CurrentUser.id());
    }
}
