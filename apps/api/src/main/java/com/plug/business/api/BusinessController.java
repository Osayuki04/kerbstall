package com.plug.business.api;

import com.plug.business.app.BusinessDirectory;
import com.plug.business.app.BusinessService;
import com.plug.business.app.GoLiveService;
import com.plug.identity.app.IdentityCheckProvider;
import com.plug.identity.app.VerificationService;
import com.plug.shared.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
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
@Tag(name = "Business", description = "Business profile, policies and verification (B01–B10, B23, B24, B30)")
public class BusinessController {
    private final BusinessService businesses;
    private final BusinessDirectory directory;
    private final GoLiveService goLive;
    private final VerificationService verifications;

    public BusinessController(BusinessService businesses, BusinessDirectory directory, GoLiveService goLive,
                              VerificationService verifications) {
        this.businesses = businesses;
        this.directory = directory;
        this.goLive = goLive;
        this.verifications = verifications;
    }

    public record CreateRequest(@NotBlank @Size(max = 80) String name,
                                @NotNull @Pattern(regexp = "service|food|products|mixed") String type,
                                @Pattern(regexp = "solo|team|multi_location") String setup,
                                @Size(max = 8) List<@Size(max = 40) String> categories,
                                @Pattern(regexp = "GB|NG|GH") String country,
                                String slug, String phone, @jakarta.validation.constraints.Email String email) {}

    @PostMapping("/v1/business")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a business (B02, B03)")
    public BusinessDirectory.BusinessInfo create(@Valid @RequestBody CreateRequest r) {
        return businesses.create(new BusinessService.CreateBusiness(r.name(), r.type(), r.setup(), r.categories(), r.country(), r.slug(), r.phone(), r.email()));
    }

    @GetMapping("/v1/business/mine")
    @Operation(summary = "Businesses I own or work at")
    public List<Map<String, Object>> mine() { return businesses.mine(); }

    @GetMapping("/v1/business/slug-available")
    public Map<String, Boolean> slugAvailable(@RequestParam String slug) { return Map.of("available", businesses.slugAvailable(slug)); }

    @GetMapping("/v1/business/{businessId}")
    @PreAuthorize("@access.can(#businessId, 'member')")
    public BusinessDirectory.BusinessInfo get(@PathVariable UUID businessId) { return directory.get(businessId); }

    public record UpdateRequest(@Size(max = 80) String name, String slug, @Size(max = 1000) String bio,
                                @Size(max = 8) List<String> categories, String phone, @jakarta.validation.constraints.Email String email,
                                @Size(max = 60) String instagram, String coverUrl, String logoUrl, @Size(max = 30) List<String> photos,
                                String timezone, @Pattern(regexp = "auto|services|food") String tabLayout,
                                @Pattern(regexp = "#[0-9A-Fa-f]{6}") String brandColour,
                                @Pattern(regexp = "studio|evening|market|editorial") String theme, Boolean showPoweredBy,
                                @Pattern(regexp = "solo|team|multi_location") String setup) {}

    @PatchMapping("/v1/business/{businessId}")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    public BusinessDirectory.BusinessInfo update(@PathVariable UUID businessId, @Valid @RequestBody UpdateRequest r) {
        return businesses.update(businessId, new BusinessService.UpdateBusiness(r.name(), r.slug(), r.bio(), r.categories(),
            r.phone(), r.email(), r.instagram(), r.coverUrl(), r.logoUrl(), r.photos(), r.timezone(), r.tabLayout(),
            r.brandColour(), r.theme(), r.showPoweredBy(), r.setup()));
    }

    public record PoliciesRequest(@Min(0) @Max(168) Integer freeCancelHours, Boolean keepDepositInside, Boolean noShowKeepsDeposit,
                                  @Min(0) @Max(10080) Integer minNoticeMinutes, @Min(1) @Max(365) Integer maxAdvanceDays,
                                  Boolean cashEnabled, Map<String, Object> depositRule, Boolean autoAccept) {}

    @PutMapping("/v1/business/{businessId}/policies")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    @Operation(summary = "Cancellation policy, deposits, notice, cash and auto-accept (B13, B24, B37)")
    public BusinessDirectory.BusinessInfo policies(@PathVariable UUID businessId, @Valid @RequestBody PoliciesRequest r) {
        return businesses.updatePolicies(businessId, new BusinessService.Policies(r.freeCancelHours(), r.keepDepositInside(),
            r.noShowKeepsDeposit(), r.minNoticeMinutes(), r.maxAdvanceDays(), r.cashEnabled(), r.depositRule(), r.autoAccept()));
    }

    public record FoodSafetyRequest(@Size(max = 40) String foodRegNumber, @Size(max = 80) String foodRegCouncil,
                                    @Min(0) @Max(5) Short hygieneRating, Boolean allergenInfoConfirmed) {}

    @PutMapping("/v1/business/{businessId}/food-safety")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    @Operation(summary = "Food registration, hygiene rating and allergen confirmation (B30)")
    public BusinessDirectory.BusinessInfo foodSafety(@PathVariable UUID businessId, @Valid @RequestBody FoodSafetyRequest r) {
        return businesses.updateFoodSafety(businessId, new BusinessService.FoodSafety(r.foodRegNumber(), r.foodRegCouncil(), r.hygieneRating(), r.allergenInfoConfirmed()));
    }

    // ---- verification ----

    @GetMapping("/v1/business/{businessId}/verification")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    @Operation(summary = "Required checks and their status (B09)")
    public Map<String, Object> verification(@PathVariable UUID businessId) {
        return Map.of("summary", goLive.summary(businessId), "checks", verifications.forBusiness(businessId));
    }

    public record IdCheckRequest(@NotBlank String returnUrl) {}

    @PostMapping("/v1/business/{businessId}/verification/id-check")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    @Operation(summary = "Start the ID document and selfie check (B05, B06)")
    public IdentityCheckProvider.Session idCheck(@PathVariable UUID businessId, @Valid @RequestBody IdCheckRequest r) {
        var b = directory.get(businessId);
        return verifications.startIdCheck(CurrentUser.id(), businessId, b.country(), r.returnUrl());
    }

    public record DocumentsRequest(@NotNull @Pattern(regexp = "address|licence|food_registration") String type,
                                   @NotNull @Size(min = 1, max = 6) List<String> documents, Map<String, Object> details) {}

    @PostMapping("/v1/business/{businessId}/verification/documents")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Submit proof of address, a licence or food registration for review (B04, B07, B30)")
    public VerificationService.VerificationView documents(@PathVariable UUID businessId, @Valid @RequestBody DocumentsRequest r) {
        return verifications.submit(CurrentUser.id(), businessId, new VerificationService.Submission(r.type(), r.documents(), r.details()));
    }

    @PostMapping("/v1/business/{businessId}/verification/email/start")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void emailStart(@PathVariable UUID businessId) { goLive.startEmailCheck(businessId); }

    public record CodeRequest(@NotBlank @Pattern(regexp = "[0-9]{6}") String code) {}

    @PostMapping("/v1/business/{businessId}/verification/phone/start")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    @ResponseStatus(HttpStatus.ACCEPTED)
    @io.swagger.v3.oas.annotations.Operation(summary = "Text a 6-digit code to the business phone")
    public void phoneStart(@PathVariable UUID businessId) { goLive.startPhoneCheck(businessId); }

    @PostMapping("/v1/business/{businessId}/verification/phone/confirm")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    public Map<String, Object> phoneConfirm(@PathVariable UUID businessId, @Valid @RequestBody CodeRequest r) {
        goLive.confirmPhone(businessId, r.code());
        return Map.of("summary", goLive.summary(businessId));
    }

    @PostMapping("/v1/business/{businessId}/verification/email/confirm")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    public Map<String, Object> emailConfirm(@PathVariable UUID businessId, @Valid @RequestBody CodeRequest r) {
        goLive.confirmEmail(businessId, r.code());
        return Map.of("summary", goLive.summary(businessId));
    }

    @PostMapping("/v1/business/{businessId}/submit")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    @Operation(summary = "Send the business for review; goes live when every check is approved (B09, B10)")
    public GoLiveService.VerificationSummary submit(@PathVariable UUID businessId) { return goLive.submitForReview(businessId); }
}
