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
import com.plug.identity.app.UserService;
import com.plug.identity.app.VerificationService;
import com.plug.shared.error.ApiException;
import com.plug.shared.events.Events;
import com.plug.shared.money.Country;
import com.plug.shared.security.CurrentUser;
import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.Instant;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Business profiles, locations, opening hours and time off (B02–B04, B11 block time, B24, B30, B42). */
@Service
public class BusinessService {
    static final Set<String> RESERVED_SLUGS = Set.of("admin", "api", "dashboard", "explore", "s", "login", "signup",
        "help", "about", "terms", "privacy", "app", "www", "verify", "business", "plug", "settings", "static", "_next",
        "resolve", "search", "shop", "book", "orders", "bookings", "inbox", "account", "auth", "checkout", "poster", "og");

    public record CreateBusiness(String name, String type, String setup, List<String> categories, String country,
                                 String slug, String phone, String email) {}

    public record UpdateBusiness(String name, String slug, String bio, List<String> categories, String phone, String email,
                                 String instagram, String coverUrl, String logoUrl, List<String> photos, String timezone,
                                 String tabLayout, String brandColour, String theme, Boolean showPoweredBy, String setup) {}

    public record Policies(Integer freeCancelHours, Boolean keepDepositInside, Boolean noShowKeepsDeposit,
                           Integer minNoticeMinutes, Integer maxAdvanceDays, Boolean cashEnabled, Map<String, Object> depositRule,
                           Boolean autoAccept) {}

    public record FoodSafety(String foodRegNumber, String foodRegCouncil, Short hygieneRating, Boolean allergenInfoConfirmed) {}

    public record LocationInput(String name, String addressLine1, String addressLine2, String city, String postcode,
                                String areaLabel, Double lat, Double lng, Boolean mobile, BigDecimal travelRadiusKm,
                                Boolean main, Boolean sharedServices, Boolean sharedClients, Boolean separateStock, String photoUrl) {}

    public record HoursInput(int weekday, LocalTime start, LocalTime end) {}

    private final BusinessRepository businesses;
    private final LocationRepository locations;
    private final StaffRepository staff;
    private final OpeningHoursRepository hours;
    private final TimeOffRepository timeOff;
    private final UserService users;
    private final VerificationService verifications;
    private final ApplicationEventPublisher events;
    private final BusinessAccess access;

    public BusinessService(BusinessRepository businesses, LocationRepository locations, StaffRepository staff,
                           OpeningHoursRepository hours, TimeOffRepository timeOff, UserService users,
                           VerificationService verifications, ApplicationEventPublisher events, BusinessAccess access) {
        this.businesses = businesses;
        this.locations = locations;
        this.staff = staff;
        this.hours = hours;
        this.timeOff = timeOff;
        this.users = users;
        this.verifications = verifications;
        this.events = events;
        this.access = access;
    }

    @Transactional
    public BusinessDirectory.BusinessInfo create(CreateBusiness c) {
        var me = users.ensureCurrent();
        Country country = Country.of(c.country() == null ? me.country() : c.country());
        Business b = new Business();
        b.ownerId = me.id();
        b.name = c.name().trim();
        b.type = Business.Type.valueOf(c.type());
        if (c.setup() != null) b.setup = Business.Setup.valueOf(c.setup());
        b.categories = c.categories() == null ? new ArrayList<>() : new ArrayList<>(Categories.validate(c.categories()));
        b.country = country.name();
        b.currency = country.currency;
        b.timezone = country.zone.getId();
        b.phone = c.phone() != null ? c.phone() : me.phone();
        b.email = c.email() != null ? c.email().toLowerCase() : me.email();
        b.slug = c.slug() != null ? validSlug(c.slug()) : uniqueSlug(b.name);
        businesses.saveAndFlush(b);

        Staff owner = new Staff();
        owner.businessId = b.id;
        owner.userId = me.id();
        owner.displayName = me.name() != null ? me.name() : b.name;
        owner.role = Staff.Role.owner;
        owner.permissions = new HashMap<>(Map.of("own_calendar", true, "all_bookings", true, "payouts", true, "edit_services", true));
        staff.save(owner);

        users.addRole(me.id(), "business_owner");
        users.update(new UserService.ProfileUpdate(null, null, null, null, null, null, null, null, null, "business"));
        // Signing in with phone OTP already proved the phone number.
        if (me.phone() != null) verifications.approveAutomatically(me.id(), b.id, "phone", "supabase");
        events.publishEvent(new Events.BusinessCreated(b.id, me.id(), b.type.name()));
        access.evict(b.id, me.id());
        return BusinessDirectory.info(b);
    }

    public List<Map<String, Object>> mine() {
        UUID me = CurrentUser.id();
        List<Map<String, Object>> out = new ArrayList<>();
        for (Staff s : staff.findByUserIdAndActiveTrue(me)) {
            businesses.findById(s.businessId).ifPresent(b -> out.add(Map.of(
                "business", BusinessDirectory.info(b), "staffId", s.id, "role", s.role.name(), "permissions", s.permissions)));
        }
        return out;
    }

    @Transactional
    public BusinessDirectory.BusinessInfo update(UUID id, UpdateBusiness u) {
        Business b = load(id);
        if (u.name() != null) b.name = u.name().trim();
        if (u.slug() != null && !u.slug().equals(b.slug)) b.slug = validSlug(u.slug());
        if (u.bio() != null) b.bio = u.bio();
        if (u.categories() != null) b.categories = new ArrayList<>(Categories.validate(u.categories()));
        if (u.phone() != null) b.phone = u.phone();
        if (u.email() != null) b.email = u.email().toLowerCase();
        if (u.instagram() != null) b.instagram = u.instagram().replace("@", "");
        if (u.coverUrl() != null) b.coverUrl = u.coverUrl();
        if (u.logoUrl() != null) b.logoUrl = u.logoUrl();
        if (u.photos() != null) b.photos = new ArrayList<>(u.photos());
        if (u.timezone() != null) b.timezone = java.time.ZoneId.of(u.timezone()).getId();
        if (u.tabLayout() != null) b.tabLayout = Business.TabLayout.valueOf(u.tabLayout());
        if (u.brandColour() != null) b.brandColour = u.brandColour();
        if (u.theme() != null) b.theme = Business.Theme.valueOf(u.theme());
        if (u.setup() != null) b.setup = Business.Setup.valueOf(u.setup());
        if (u.showPoweredBy() != null) {
            if (!u.showPoweredBy() && b.plan != Business.Plan.pro) {
                throw ApiException.unprocessable("pro-required", "Removing Powered by Plug needs Plug Pro");
            }
            b.showPoweredBy = u.showPoweredBy();
        }
        events.publishEvent(new Events.BusinessChanged(b.id));
        return BusinessDirectory.info(b);
    }

    @Transactional
    public BusinessDirectory.BusinessInfo updatePolicies(UUID id, Policies p) {
        Business b = load(id);
        Map<String, Object> policy = new HashMap<>(b.cancellationPolicy);
        if (p.freeCancelHours() != null) policy.put("freeCancelHours", Math.max(0, Math.min(p.freeCancelHours(), 168)));
        if (p.keepDepositInside() != null) policy.put("keepDepositInside", p.keepDepositInside());
        if (p.noShowKeepsDeposit() != null) policy.put("noShowKeepsDeposit", p.noShowKeepsDeposit());
        b.cancellationPolicy = policy;
        if (p.minNoticeMinutes() != null) b.minNoticeMinutes = Math.max(0, p.minNoticeMinutes());
        if (p.maxAdvanceDays() != null) b.maxAdvanceDays = Math.max(1, Math.min(p.maxAdvanceDays(), 365));
        if (p.cashEnabled() != null) b.cashEnabled = p.cashEnabled();
        if (p.autoAccept() != null) b.autoAccept = p.autoAccept();
        if (p.depositRule() != null) b.depositRule = new HashMap<>(p.depositRule());
        events.publishEvent(new Events.BusinessChanged(b.id));
        return BusinessDirectory.info(b);
    }

    @Transactional
    public BusinessDirectory.BusinessInfo updateFoodSafety(UUID id, FoodSafety f) {
        Business b = load(id);
        if (f.foodRegNumber() != null) b.foodRegNumber = f.foodRegNumber().trim();
        if (f.foodRegCouncil() != null) b.foodRegCouncil = f.foodRegCouncil().trim();
        if (f.hygieneRating() != null) b.hygieneRating = f.hygieneRating();
        if (f.allergenInfoConfirmed() != null) b.allergenInfoConfirmed = f.allergenInfoConfirmed();
        events.publishEvent(new Events.BusinessChanged(b.id));
        return BusinessDirectory.info(b);
    }

    @Transactional
    public void setPlan(UUID id, String plan) {
        Business b = load(id);
        b.plan = Business.Plan.valueOf(plan);
        if (b.plan == Business.Plan.free) b.showPoweredBy = true;
    }

    @Transactional
    public void setStatus(UUID id, Business.Status status) {
        Business b = load(id);
        b.status = status;
        if (status == Business.Status.live && b.verifiedAt == null) b.verifiedAt = Instant.now();
    }

    @Transactional
    public void updateRating(UUID id, BigDecimal avg, int count) {
        Business b = load(id);
        b.ratingAvg = avg;
        b.ratingCount = count;
    }

    @Transactional
    public void updateReplyMinutes(UUID id, Integer minutes) { load(id).replyMinutes = minutes; }

    public boolean slugAvailable(String slug) {
        String s = slug.toLowerCase(Locale.ROOT);
        return s.matches("^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])$") && !RESERVED_SLUGS.contains(s) && !businesses.existsBySlug(s);
    }

    // ---- locations (B04, B42) ----

    @Transactional
    public BusinessDirectory.LocationInfo addLocation(UUID businessId, LocationInput in) {
        Business b = load(businessId);
        long existing = locations.countByBusinessId(businessId);
        if (existing >= 1 && b.plan != Business.Plan.pro) {
            throw ApiException.unprocessable("pro-required", "More than one location needs Plug Pro");
        }
        Location l = new Location();
        l.businessId = businessId;
        l.country = b.country;
        l.timezone = b.timezone;
        apply(l, in);
        if (existing == 0) l.main = true;
        if (Boolean.TRUE.equals(in.main()) && existing > 0) clearMain(businessId);
        if (in.lat() == null || in.lng() == null) throw ApiException.badRequest("location-required", "Pick your location on the map");
        locations.save(l);
        if (existing == 0) seedDefaultHours(l.id);
        return BusinessDirectory.info(l);
    }

    @Transactional
    public BusinessDirectory.LocationInfo updateLocation(UUID businessId, UUID locationId, LocationInput in) {
        Location l = locations.findById(locationId).filter(x -> x.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Location"));
        if (Boolean.TRUE.equals(in.main()) && !l.main) {
            clearMain(businessId);
            locations.flush();
        }
        apply(l, in);
        events.publishEvent(new Events.BusinessChanged(businessId));
        return BusinessDirectory.info(l);
    }

    @Transactional
    public void deleteLocation(UUID businessId, UUID locationId) {
        Location l = locations.findById(locationId).filter(x -> x.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Location"));
        if (l.main) throw ApiException.unprocessable("main-location", "Choose another main location first");
        locations.delete(l);
    }

    /**
     * Admin: a suspended business disappears from search and its pages, and takes no new bookings or orders. Existing
     * bookings stay, so customers can still contact it or ask for refunds. Reinstating returns it to live if it had
     * passed verification, otherwise to review.
     */
    @Transactional
    public BusinessDirectory.BusinessInfo setSuspended(UUID businessId, boolean suspended) {
        Business b = load(businessId);
        if (suspended) {
            b.status = Business.Status.suspended;
        } else if (b.status == Business.Status.suspended) {
            b.status = b.verifiedAt != null ? Business.Status.live : Business.Status.in_review;
        }
        events.publishEvent(new Events.BusinessChanged(businessId));
        return BusinessDirectory.info(b);
    }

    /** B42 toggles: services and clients shared, stock tracked together or per location. Applies to every location. */
    @Transactional
    public BusinessDirectory.Sharing setSharing(UUID businessId, BusinessDirectory.Sharing in) {
        load(businessId);
        for (Location l : locations.findByBusinessIdOrderByMainDescNameAsc(businessId)) {
            l.sharedServices = in.services();
            l.sharedClients = in.clients();
            l.separateStock = !in.stock();
        }
        return in;
    }

    private void clearMain(UUID businessId) {
        locations.findByBusinessIdAndMainTrue(businessId).ifPresent(m -> m.main = false);
    }

    private static void apply(Location l, LocationInput in) {
        if (in.name() != null) l.name = in.name();
        if (l.name == null) l.name = "Main";
        if (in.addressLine1() != null) l.addressLine1 = in.addressLine1();
        if (in.addressLine2() != null) l.addressLine2 = in.addressLine2();
        if (in.city() != null) l.city = in.city();
        if (in.postcode() != null) l.postcode = in.postcode().toUpperCase(Locale.ROOT);
        if (in.areaLabel() != null) l.areaLabel = in.areaLabel();
        if (in.lat() != null) l.lat = in.lat();
        if (in.lng() != null) l.lng = in.lng();
        if (in.mobile() != null) l.mobile = in.mobile();
        if (in.travelRadiusKm() != null) l.travelRadiusKm = in.travelRadiusKm();
        if (in.main() != null) l.main = in.main();
        if (in.sharedServices() != null) l.sharedServices = in.sharedServices();
        if (in.sharedClients() != null) l.sharedClients = in.sharedClients();
        if (in.separateStock() != null) l.separateStock = in.separateStock();
        if (in.photoUrl() != null) l.photoUrl = in.photoUrl().isBlank() ? null : in.photoUrl();
    }

    /** Tuesday to Saturday, 9 to 6, until the owner sets their own. */
    private void seedDefaultHours(UUID locationId) {
        for (int d = 2; d <= 6; d++) {
            OpeningHours h = new OpeningHours();
            h.locationId = locationId;
            h.weekday = (short) d;
            h.startTime = LocalTime.of(9, 0);
            h.endTime = LocalTime.of(18, 0);
            hours.save(h);
        }
    }

    // ---- hours and time off ----

    @Transactional
    public List<BusinessDirectory.Shift> setLocationHours(UUID businessId, UUID locationId, List<HoursInput> in) {
        locations.findById(locationId).filter(x -> x.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Location"));
        hours.deleteByLocationId(locationId);
        hours.flush();
        for (HoursInput h : in) hours.save(hoursRow(h, locationId, null));
        return in.stream().map(h -> new BusinessDirectory.Shift(h.weekday(), h.start(), h.end())).toList();
    }

    @Transactional
    public List<BusinessDirectory.Shift> setStaffHours(UUID businessId, UUID staffId, List<HoursInput> in) {
        staff.findById(staffId).filter(x -> x.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Staff member"));
        hours.deleteByStaffId(staffId);
        hours.flush();
        for (HoursInput h : in) hours.save(hoursRow(h, null, staffId));
        return in.stream().map(h -> new BusinessDirectory.Shift(h.weekday(), h.start(), h.end())).toList();
    }

    private static OpeningHours hoursRow(HoursInput h, UUID locationId, UUID staffId) {
        if (h.weekday() < 1 || h.weekday() > 7) throw ApiException.badRequest("bad-weekday", "weekday is 1 (Monday) to 7 (Sunday)");
        if (h.start().equals(h.end())) throw ApiException.badRequest("bad-hours", "Start and end cannot be the same");
        OpeningHours o = new OpeningHours();
        o.locationId = locationId;
        o.staffId = staffId;
        o.weekday = (short) h.weekday();
        o.startTime = h.start();
        o.endTime = h.end();
        return o;
    }

    public record TimeOffView(UUID id, UUID staffId, Instant start, Instant end, String reason) {}

    @Transactional
    public TimeOffView blockTime(UUID businessId, UUID staffId, Instant start, Instant end, String reason) {
        staff.findById(staffId).filter(x -> x.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Staff member"));
        if (!end.isAfter(start)) throw ApiException.badRequest("bad-period", "End must be after start");
        TimeOff t = new TimeOff();
        t.staffId = staffId;
        t.startAt = start;
        t.endAt = end;
        t.reason = reason;
        timeOff.save(t);
        return new TimeOffView(t.id, staffId, start, end, reason);
    }

    /** Blocked time for one staff member, or for everyone in the business when staffId is null (B12 "Everyone"). */
    public List<TimeOffView> timeOff(UUID businessId, UUID staffId, Instant from, Instant to) {
        List<UUID> ids;
        if (staffId != null) {
            staff.findById(staffId).filter(x -> x.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Staff member"));
            ids = List.of(staffId);
        } else {
            ids = staff.findByBusinessIdOrderByCreatedAtAsc(businessId).stream().map(x -> x.id).toList();
        }
        return ids.stream().flatMap(id -> timeOff.overlapping(id, from, to).stream())
            .sorted(java.util.Comparator.comparing((TimeOff t) -> t.startAt))
            .map(t -> new TimeOffView(t.id, t.staffId, t.startAt, t.endAt, t.reason)).toList();
    }

    @Transactional
    public void removeTimeOff(UUID businessId, UUID timeOffId) {
        TimeOff t = timeOff.findById(timeOffId).orElseThrow(() -> ApiException.notFound("Time off"));
        staff.findById(t.staffId).filter(x -> x.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Time off"));
        timeOff.delete(t);
    }

    // ---- helpers ----

    Business load(UUID id) { return businesses.findById(id).orElseThrow(() -> ApiException.notFound("Business")); }

    private String validSlug(String slug) {
        String s = slug.toLowerCase(Locale.ROOT).trim();
        if (!slugAvailable(s)) throw ApiException.conflict("slug-taken", "That link is taken or not allowed");
        return s;
    }

    String uniqueSlug(String name) {
        String base = Normalizer.normalize(name, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
            .toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("(^-|-$)", "");
        if (base.length() < 3) base = (base + "-plug").replaceAll("^-", "");
        if (base.length() > 40) base = base.substring(0, 40).replaceAll("-$", "");
        String candidate = base;
        for (int i = 2; !slugAvailable(candidate); i++) candidate = base + "-" + i;
        return candidate;
    }
}
