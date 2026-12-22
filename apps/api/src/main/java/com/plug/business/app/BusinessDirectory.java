package com.plug.business.app;

import com.plug.business.domain.Business;
import com.plug.business.domain.BusinessRepository;
import com.plug.business.domain.Location;
import com.plug.business.domain.LocationRepository;
import com.plug.business.domain.OpeningHours;
import com.plug.business.domain.OpeningHoursRepository;
import com.plug.business.domain.Staff;
import com.plug.business.domain.StaffRepository;
import com.plug.business.domain.TimeOff;
import com.plug.business.domain.TimeOffRepository;
import com.plug.shared.error.ApiException;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Read-only view of businesses for other modules. Returns records, never entities. */
@Service
@Transactional(readOnly = true)
public class BusinessDirectory {

    public record BusinessInfo(UUID id, UUID ownerId, String slug, String name, String type, String setup,
                               List<String> categories, String bio, String phone, String email, String instagram,
                               String country, String currency, String timezone, String status, String plan, String tabs,
                               Short hygieneRating, String foodRegNumber, boolean allergenInfoConfirmed,
                               String brandColour, String theme, boolean showPoweredBy, String coverUrl, String logoUrl,
                               List<String> photos, Map<String, Object> cancellationPolicy, Map<String, Object> depositRule,
                               int minNoticeMinutes, int maxAdvanceDays, boolean cashEnabled, BigDecimal ratingAvg,
                               int ratingCount, Integer replyMinutes, boolean verified, Instant createdAt, boolean autoAccept) {
        public boolean isLive() { return "live".equals(status); }
        public boolean isPro() { return "pro".equals(plan); }
        public ZoneId zone() { return ZoneId.of(timezone); }
        public int freeCancelHours() { return ((Number) cancellationPolicy.getOrDefault("freeCancelHours", 24)).intValue(); }
        public boolean keepDepositInside() { return Boolean.TRUE.equals(cancellationPolicy.getOrDefault("keepDepositInside", true)); }
        public boolean noShowKeepsDeposit() { return Boolean.TRUE.equals(cancellationPolicy.getOrDefault("noShowKeepsDeposit", true)); }
    }

    public record LocationInfo(UUID id, UUID businessId, String name, String addressLine1, String addressLine2,
                               String city, String postcode, String country, String areaLabel, double lat, double lng,
                               String timezone, boolean mobile, BigDecimal travelRadiusKm, boolean main,
                               boolean sharedServices, boolean sharedClients, boolean separateStock, String photoUrl) {
        public ZoneId zone() { return ZoneId.of(timezone); }
    }

    public record StaffInfo(UUID id, UUID businessId, UUID userId, UUID locationId, String displayName, String role,
                            Map<String, Boolean> permissions, List<UUID> services, String colour, boolean active) {}

    public record Shift(int weekday, LocalTime start, LocalTime end) {}

    public record Period(Instant start, Instant end) {}

    /** Everything the availability engine needs for one staff member. */
    public record StaffSchedule(StaffInfo staff, LocationInfo location, List<Shift> shifts, List<Period> timeOff) {}

    private final BusinessRepository businesses;
    private final LocationRepository locations;
    private final StaffRepository staff;
    private final OpeningHoursRepository hours;
    private final TimeOffRepository timeOff;

    public BusinessDirectory(BusinessRepository businesses, LocationRepository locations, StaffRepository staff,
                             OpeningHoursRepository hours, TimeOffRepository timeOff) {
        this.businesses = businesses;
        this.locations = locations;
        this.staff = staff;
        this.hours = hours;
        this.timeOff = timeOff;
    }

    public BusinessInfo get(UUID id) { return find(id).orElseThrow(() -> ApiException.notFound("Business")); }

    public Optional<BusinessInfo> find(UUID id) { return businesses.findById(id).map(BusinessDirectory::info); }

    public Optional<BusinessInfo> findBySlug(String slug) { return businesses.findBySlug(slug.toLowerCase()).map(BusinessDirectory::info); }

    public List<BusinessInfo> all(Collection<UUID> ids) { return businesses.findAllById(ids).stream().map(BusinessDirectory::info).toList(); }

    /** Admin search by name or slug, optionally by status. */
    public List<BusinessInfo> search(String status, String q, int limit) {
        Business.Status st = status == null || status.isBlank() ? null : Business.Status.valueOf(status);
        String like = q == null || q.isBlank() ? null : "%" + q.strip().toLowerCase(java.util.Locale.ROOT) + "%";
        return businesses.adminSearch(st, like, org.springframework.data.domain.PageRequest.of(0, Math.min(limit, 200))).stream()
            .map(BusinessDirectory::info).toList();
    }

    public List<BusinessInfo> live() { return businesses.findByStatus(Business.Status.live).stream().map(BusinessDirectory::info).toList(); }

    public List<LocationInfo> locations(UUID businessId) {
        return locations.findByBusinessIdOrderByMainDescNameAsc(businessId).stream().map(BusinessDirectory::info).toList();
    }

    public LocationInfo mainLocation(UUID businessId) {
        return locations.findByBusinessIdAndMainTrue(businessId).map(BusinessDirectory::info)
            .orElseThrow(() -> ApiException.unprocessable("no-location", "Add where you work first"));
    }

    public Optional<LocationInfo> location(UUID id) { return locations.findById(id).map(BusinessDirectory::info); }

    public List<StaffInfo> staff(UUID businessId) {
        return staff.findByBusinessIdAndActiveTrueOrderByCreatedAtAsc(businessId).stream().map(BusinessDirectory::info).toList();
    }

    public Optional<StaffInfo> staffMember(UUID staffId) { return staff.findById(staffId).map(BusinessDirectory::info); }

    /** Businesses where the user is an active team member (owner included). */
    public List<UUID> businessesOf(UUID userId) {
        return staff.findByUserIdAndActiveTrue(userId).stream().map(s -> s.businessId).toList();
    }

    /** Staff hours fall back to their location's opening hours when they have none of their own. */
    public StaffSchedule schedule(UUID staffId, Instant from, Instant to) {
        Staff s = staff.findById(staffId).orElseThrow(() -> ApiException.notFound("Staff member"));
        Location loc = s.locationId != null ? locations.findById(s.locationId).orElseThrow()
            : locations.findByBusinessIdAndMainTrue(s.businessId).orElseThrow(() -> ApiException.unprocessable("no-location", "No location"));
        List<OpeningHours> own = hours.findByStaffIdOrderByWeekdayAscStartTimeAsc(staffId);
        List<OpeningHours> effective = own.isEmpty() ? hours.findByLocationIdOrderByWeekdayAscStartTimeAsc(loc.id) : own;
        List<Shift> shifts = effective.stream().map(h -> new Shift(h.weekday, h.startTime, h.endTime)).toList();
        List<Period> off = timeOff.overlapping(staffId, from, to).stream().map(t -> new Period(t.startAt, t.endAt)).toList();
        return new StaffSchedule(info(s), info(loc), shifts, off);
    }

    /** B42 list row. */
    public record LocationCard(UUID id, String name, String addressLine, int staffCount, String photoUrl, boolean main, boolean openNow,
                               String statusLabel) {}

    /** B42: shared across locations. One value for the business; the per-location columns are kept in step. */
    public record Sharing(boolean services, boolean clients, boolean stock) {}

    public record LocationsOverview(List<LocationCard> locations, Sharing sharing, boolean canAddMore) {}

    public LocationsOverview locationsOverview(UUID businessId, java.time.Instant now) {
        BusinessInfo b = get(businessId);
        List<Location> all = locations.findByBusinessIdOrderByMainDescNameAsc(businessId);
        List<Staff> team = staff.findByBusinessIdAndActiveTrueOrderByCreatedAtAsc(businessId);
        List<LocationCard> cards = new java.util.ArrayList<>();
        for (Location l : all) {
            int count = (int) team.stream().filter(s -> l.id.equals(s.locationId) || (s.locationId == null && l.main)).count();
            boolean open = openAt(locationHours(l.id), now.atZone(ZoneId.of(l.timezone)));
            String street = l.addressLine1 == null ? (l.areaLabel == null ? "" : l.areaLabel) : l.addressLine1;
            String outward = l.postcode == null ? null : l.postcode.split(" ")[0];
            String address = outward == null ? street : street + ", " + outward;
            cards.add(new LocationCard(l.id, l.name, address + " · " + count + " staff", count, l.photoUrl, l.main, open,
                l.main ? "Main" : open ? "Open" : "Closed"));
        }
        Location main = all.stream().filter(x -> x.main).findFirst().orElse(all.isEmpty() ? null : all.getFirst());
        Sharing sharing = main == null ? new Sharing(true, true, true)
            : new Sharing(main.sharedServices, main.sharedClients, !main.separateStock);
        return new LocationsOverview(cards, sharing, b.isPro() || all.isEmpty());
    }

    static boolean openAt(List<Shift> shifts, java.time.ZonedDateTime t) {
        int day = t.getDayOfWeek().getValue();
        LocalTime time = t.toLocalTime();
        return shifts.stream().anyMatch(s -> s.weekday() == day && !time.isBefore(s.start()) && time.isBefore(s.end()));
    }

    /** Which location's clients a staff member may see, when the business keeps client lists per location. Empty = all. */
    public Optional<UUID> clientScope(UUID businessId, UUID staffId) {
        if (staffId == null) return Optional.empty();
        Location main = locations.findByBusinessIdAndMainTrue(businessId).orElse(null);
        if (main == null || main.sharedClients) return Optional.empty();
        return staff.findById(staffId).filter(s -> s.role == Staff.Role.staff)
            .map(s -> s.locationId == null ? main.id : s.locationId);
    }

    public List<Shift> locationHours(UUID locationId) {
        return hours.findByLocationIdOrderByWeekdayAscStartTimeAsc(locationId).stream().map(h -> new Shift(h.weekday, h.startTime, h.endTime)).toList();
    }

    /** A team member's own working hours; empty means they work the location's opening hours. */
    public List<Shift> staffHours(UUID businessId, UUID staffId) {
        staff.findById(staffId).filter(s -> s.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Staff member"));
        return hours.findByStaffIdOrderByWeekdayAscStartTimeAsc(staffId).stream().map(h -> new Shift(h.weekday, h.startTime, h.endTime)).toList();
    }

    static BusinessInfo info(Business b) {
        return new BusinessInfo(b.id, b.ownerId, b.slug, b.name, b.type.name(), b.setup.name(), List.copyOf(b.categories), b.bio,
            b.phone, b.email, b.instagram, b.country, b.currency, b.timezone, b.status.name(), b.plan.name(), b.effectiveTabs(),
            b.hygieneRating, b.foodRegNumber, b.allergenInfoConfirmed, b.brandColour, b.theme.name(), b.showPoweredBy,
            b.coverUrl, b.logoUrl, List.copyOf(b.photos), Map.copyOf(b.cancellationPolicy), Map.copyOf(b.depositRule),
            b.minNoticeMinutes, b.maxAdvanceDays, b.cashEnabled, b.ratingAvg, b.ratingCount, b.replyMinutes,
            b.verifiedAt != null, b.createdAt, b.autoAccept);
    }

    static LocationInfo info(Location l) {
        return new LocationInfo(l.id, l.businessId, l.name, l.addressLine1, l.addressLine2, l.city, l.postcode, l.country,
            l.areaLabel, l.lat, l.lng, l.timezone, l.mobile, l.travelRadiusKm, l.main, l.sharedServices, l.sharedClients, l.separateStock, l.photoUrl);
    }

    static StaffInfo info(Staff s) {
        return new StaffInfo(s.id, s.businessId, s.userId, s.locationId, s.displayName, s.role.name(), Map.copyOf(s.permissions),
            List.copyOf(s.services), s.colour, s.active);
    }
}
