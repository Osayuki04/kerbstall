package com.plug.business.api;

import com.plug.business.app.BusinessDirectory;
import com.plug.business.app.BusinessService;
import com.plug.business.app.StaffService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalTime;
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
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Team and locations", description = "Staff, invites, locations, hours and time off (B04, B11, B41, B42)")
public class TeamController {
    private final StaffService staff;
    private final BusinessService businesses;
    private final BusinessDirectory directory;

    public TeamController(StaffService staff, BusinessService businesses, BusinessDirectory directory) {
        this.staff = staff;
        this.businesses = businesses;
        this.directory = directory;
    }

    @GetMapping("/v1/business/{businessId}/staff")
    @PreAuthorize("@access.can(#businessId, 'member')")
    public List<StaffService.StaffView> staff(@PathVariable UUID businessId) { return staff.list(businessId); }

    public record InviteRequest(@NotBlank @Size(max = 60) String displayName, String phone,
                                @jakarta.validation.constraints.Email String email, String role,
                                Map<String, Boolean> permissions, List<UUID> services, UUID locationId, @Size(max = 40) String title) {}

    @PostMapping("/v1/business/{businessId}/staff")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Invite a team member by phone or email")
    public StaffService.StaffView invite(@PathVariable UUID businessId, @Valid @RequestBody InviteRequest r) {
        return staff.invite(businessId, new StaffService.Invite(r.displayName(), r.phone(), r.email(), r.role(), r.permissions(), r.services(), r.locationId(), r.title()));
    }

    public record StaffPatch(@Size(max = 60) String displayName, String role, Map<String, Boolean> permissions,
                             List<UUID> services, UUID locationId, String colour, Boolean active, @Size(max = 40) String title) {}

    @PatchMapping("/v1/business/{businessId}/staff/{staffId}")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    public StaffService.StaffView updateStaff(@PathVariable UUID businessId, @PathVariable UUID staffId, @Valid @RequestBody StaffPatch r) {
        return staff.update(businessId, staffId, new StaffService.StaffUpdate(r.displayName(), r.role(), r.permissions(), r.services(), r.locationId(), r.colour(), r.active(), r.title()));
    }

    @org.springframework.web.bind.annotation.GetMapping("/v1/staff-invites/{token}")
    @Operation(summary = "The business and role an invite is for, and whether it can still be used")
    public StaffService.InvitePreview invite(@PathVariable String token) { return staff.preview(token); }

    @PostMapping("/v1/staff-invites/{token}/accept")
    @Operation(summary = "Accept a team invite")
    public StaffService.StaffView accept(@PathVariable String token) { return staff.accept(token); }

    // ---- locations ----

    @GetMapping("/v1/business/{businessId}/locations")
    @PreAuthorize("@access.can(#businessId, 'member')")
    public List<BusinessDirectory.LocationInfo> locations(@PathVariable UUID businessId) { return directory.locations(businessId); }

    public record LocationRequest(@Size(max = 60) String name, @Size(max = 120) String addressLine1, @Size(max = 120) String addressLine2,
                                  @Size(max = 60) String city, @Size(max = 12) String postcode, @Size(max = 60) String areaLabel,
                                  @Min(-90) @Max(90) Double lat, @Min(-180) @Max(180) Double lng, Boolean mobile,
                                  BigDecimal travelRadiusKm, Boolean main, Boolean sharedServices, Boolean sharedClients,
                                  Boolean separateStock, @Size(max = 500) String photoUrl) {
        BusinessService.LocationInput input() {
            return new BusinessService.LocationInput(name, addressLine1, addressLine2, city, postcode, areaLabel, lat, lng,
                mobile, travelRadiusKm, main, sharedServices, sharedClients, separateStock, photoUrl);
        }
    }

    @GetMapping("/v1/business/{businessId}/locations/overview")
    @PreAuthorize("@access.can(#businessId, 'member')")
    @Operation(summary = "Locations with staff counts, open now, and what is shared (B42)")
    public BusinessDirectory.LocationsOverview locationsOverview(@PathVariable UUID businessId) {
        return directory.locationsOverview(businessId, java.time.Instant.now());
    }

    @PutMapping("/v1/business/{businessId}/locations/sharing")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    @Operation(summary = "Share services and clients across locations, and track stock together or per location (B42)")
    public BusinessDirectory.Sharing setSharing(@PathVariable UUID businessId, @RequestBody BusinessDirectory.Sharing in) {
        return businesses.setSharing(businessId, in);
    }

    @PostMapping("/v1/business/{businessId}/locations")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    @ResponseStatus(HttpStatus.CREATED)
    public BusinessDirectory.LocationInfo addLocation(@PathVariable UUID businessId, @Valid @RequestBody LocationRequest r) {
        return businesses.addLocation(businessId, r.input());
    }

    @PatchMapping("/v1/business/{businessId}/locations/{locationId}")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    public BusinessDirectory.LocationInfo updateLocation(@PathVariable UUID businessId, @PathVariable UUID locationId, @Valid @RequestBody LocationRequest r) {
        return businesses.updateLocation(businessId, locationId, r.input());
    }

    @DeleteMapping("/v1/business/{businessId}/locations/{locationId}")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteLocation(@PathVariable UUID businessId, @PathVariable UUID locationId) {
        businesses.deleteLocation(businessId, locationId);
    }

    // ---- hours ----

    public record HoursRow(@Min(1) @Max(7) int weekday, @NotNull LocalTime start, @NotNull LocalTime end) {}

    @GetMapping("/v1/business/{businessId}/locations/{locationId}/hours")
    @PreAuthorize("@access.can(#businessId, 'member')")
    public List<BusinessDirectory.Shift> locationHours(@PathVariable UUID businessId, @PathVariable UUID locationId) {
        return directory.locationHours(locationId);
    }

    @PutMapping("/v1/business/{businessId}/locations/{locationId}/hours")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    public List<BusinessDirectory.Shift> setLocationHours(@PathVariable UUID businessId, @PathVariable UUID locationId,
                                                          @Valid @RequestBody List<@Valid HoursRow> rows) {
        return businesses.setLocationHours(businessId, locationId, rows.stream().map(h -> new BusinessService.HoursInput(h.weekday(), h.start(), h.end())).toList());
    }

    @GetMapping("/v1/business/{businessId}/staff/{staffId}/hours")
    @PreAuthorize("@access.can(#businessId, 'member')")
    @Operation(summary = "A team member's working hours (B41). Empty: they work the location's opening hours.")
    public List<BusinessDirectory.Shift> staffHours(@PathVariable UUID businessId, @PathVariable UUID staffId) {
        return directory.staffHours(businessId, staffId);
    }

    @PutMapping("/v1/business/{businessId}/staff/{staffId}/hours")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    public List<BusinessDirectory.Shift> setStaffHours(@PathVariable UUID businessId, @PathVariable UUID staffId,
                                                       @Valid @RequestBody List<@Valid HoursRow> rows) {
        return businesses.setStaffHours(businessId, staffId, rows.stream().map(h -> new BusinessService.HoursInput(h.weekday(), h.start(), h.end())).toList());
    }

    // ---- time off / block time ----

    public record BlockRequest(@NotNull UUID staffId, @NotNull Instant start, @NotNull Instant end, @Size(max = 120) String reason) {}

    @PostMapping("/v1/business/{businessId}/time-off")
    @PreAuthorize("@access.can(#businessId, 'own_calendar')")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Block time (B11)")
    public BusinessService.TimeOffView block(@PathVariable UUID businessId, @Valid @RequestBody BlockRequest r) {
        return businesses.blockTime(businessId, r.staffId(), r.start(), r.end(), r.reason());
    }

    @GetMapping("/v1/business/{businessId}/time-off")
    @PreAuthorize("@access.can(#businessId, 'member')")
    public List<BusinessService.TimeOffView> timeOff(@PathVariable UUID businessId, @RequestParam(required = false) UUID staffId,
                                                     @RequestParam Instant from, @RequestParam Instant to) {
        return businesses.timeOff(businessId, staffId, from, to);
    }

    @DeleteMapping("/v1/business/{businessId}/time-off/{timeOffId}")
    @PreAuthorize("@access.can(#businessId, 'own_calendar')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unblock(@PathVariable UUID businessId, @PathVariable UUID timeOffId) { businesses.removeTimeOff(businessId, timeOffId); }
}
