package com.plug.marketplace.app;

import com.plug.booking.app.BookingService;
import com.plug.business.app.BusinessAccess;
import com.plug.business.app.BusinessDirectory;
import com.plug.business.app.Categories;
import com.plug.catalog.app.CatalogService;
import com.plug.inventory.app.InventoryService;
import com.plug.ordering.app.DropService;
import com.plug.promotions.app.PromotionService;
import com.plug.shared.error.ApiException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Everything a business's public page shows: C10 in the app, kerbstall.com/{slug} and custom domains on the web. */
@Service
public class ProfileService {
    public record Place(String area, String city, String postcode, boolean mobile, BigDecimal travelRadiusKm, Double lat, Double lng,
                        String distanceLabel) {}

    public record DayHours(String day, List<String> periods) {}

    public record ServiceItem(UUID id, String name, String description, String category, int durationMin, long price, boolean priceFrom,
                              long deposit, String currency, String photo, List<Addon> addons) {}

    /** An extra the customer can add to a service at booking time (C11, C12): "Hair supplied", "Wash". */
    public record Addon(UUID id, String name, long price, int durationMin) {}

    public record ServiceGroup(String name, List<ServiceItem> services) {}

    public record ProductItem(UUID id, String kind, String name, String description, long price, String currency, String photo,
                              List<String> allergens, List<String> dietary, Integer left, boolean soldOut, List<CatalogService.VariantView> variants) {}

    public record Policies(int freeCancelHours, boolean keepDepositInside, boolean noShowKeepsDeposit, boolean cashAccepted) {}

    public record Look(String brandColour, String theme, boolean showPoweredBy) {}

    public record Profile(UUID id, String slug, String name, String type, List<String> categories, String tagline, String bio,
                          String coverUrl, String logoUrl, List<String> photos, BigDecimal rating, int ratingCount, boolean verified,
                          Integer replyMinutes, String instagram, Place place, List<DayHours> hours, List<ServiceGroup> services,
                          List<ProductItem> products, List<DropService.DropView> drops, List<CatalogService.BundleView> bundles,
                          List<PromotionService.PackageView> packages, List<PromotionService.PlanView> memberships,
                          List<String> team, ReviewService.Page reviews, String availability, Instant nextAvailable,
                          Policies policies, Look look, boolean favourite, boolean following, int followers, String currency,
                          String status, Short hygieneRating, boolean foodRegistered, Map<UUID, List<Addon>> addonsByProduct) {}

    private final BusinessDirectory directory;
    private final BusinessAccess access;
    private final CatalogService catalog;
    private final InventoryService inventory;
    private final DropService drops;
    private final PromotionService promotions;
    private final ReviewService reviews;
    private final BookingService bookings;
    private final SocialService social;
    private final Clock clock;

    public ProfileService(BusinessDirectory directory, BusinessAccess access, CatalogService catalog, InventoryService inventory,
                          DropService drops, PromotionService promotions, ReviewService reviews, BookingService bookings,
                          SocialService social, Clock clock) {
        this.directory = directory;
        this.access = access;
        this.catalog = catalog;
        this.inventory = inventory;
        this.drops = drops;
        this.promotions = promotions;
        this.reviews = reviews;
        this.bookings = bookings;
        this.social = social;
        this.clock = clock;
    }

    public Optional<BusinessDirectory.BusinessInfo> resolve(String idOrSlug) {
        try {
            return directory.find(UUID.fromString(idOrSlug));
        } catch (IllegalArgumentException notUuid) {
            return directory.findBySlug(idOrSlug);
        }
    }

    /** Public page. Not live: only the business's own team can see it (the B19 preview). */
    @Transactional(readOnly = true)
    public Profile profile(String idOrSlug, UUID viewer, Double lat, Double lng) {
        var b = resolve(idOrSlug).orElseThrow(() -> ApiException.notFound("Business"));
        if (!b.isLive() && (viewer == null || !access.can(b.id(), "member"))) throw ApiException.notFound("Business");
        ZoneId zone = b.zone();
        var loc = directory.mainLocation(b.id());

        List<DayHours> hours = new ArrayList<>();
        var shifts = directory.locationHours(loc.id());
        for (DayOfWeek d : DayOfWeek.values()) {
            List<String> periods = shifts.stream().filter(s -> s.weekday() == d.getValue())
                .map(s -> clock12(s.start()) + "–" + clock12(s.end())).toList();
            hours.add(new DayHours(d.getDisplayName(TextStyle.FULL, Locale.UK), periods));
        }

        Map<String, List<ServiceItem>> grouped = new LinkedHashMap<>();
        for (var s : catalog.services(b.id(), true)) {
            grouped.computeIfAbsent(s.category() == null || s.category().isBlank() ? "Services" : s.category(), k -> new ArrayList<>())
                .add(new ServiceItem(s.id(), s.name(), s.description(), s.category(), s.durationMin(), s.price(), s.priceFrom(), s.deposit(),
                    s.currency(), s.photos().isEmpty() ? null : s.photos().getFirst(),
                    catalog.addonsForService(b.id(), s.id()).stream().map(a -> new Addon(a.id(), a.name(), a.price(), a.durationMin())).toList()));
        }
        List<ServiceGroup> services = grouped.entrySet().stream().map(e -> new ServiceGroup(e.getKey(), e.getValue())).toList();

        var productList = catalog.products(b.id(), true);
        var left = inventory.available(productList.stream().filter(CatalogService.ProductView::trackStock).map(CatalogService.ProductView::id).toList());
        // Food sold through drops is shown on the drop, not as a standing product.
        List<ProductItem> products = productList.stream().filter(p -> "item".equals(p.kind()))
            .map(p -> new ProductItem(p.id(), p.kind(), p.name(), p.description(), p.price(), p.currency(),
                p.photos().isEmpty() ? null : p.photos().getFirst(), p.allergens(), p.dietary(), p.trackStock() ? left.getOrDefault(p.id(), 0) : null,
                p.trackStock() && left.getOrDefault(p.id(), 0) == 0, p.variants().stream().filter(CatalogService.VariantView::active).toList()))
            .toList();

        Instant next = "food".equals(b.type()) ? null : bookings.nextAvailable(b.id()).orElse(null);
        List<DropService.DropView> live = drops.live(b.id());
        String availability = next != null ? SearchService.availabilityLabel(next, zone, clock)
            : live.stream().filter(DropService.DropView::takingOrders).findFirst().map(d -> SearchService.dropLabel(d, zone)).orElse(null);

        String distance = lat == null || lng == null ? null
            : SearchService.distanceLabel(haversineMeters(lat, lng, loc.lat(), loc.lng()), b.country());
        List<String> team = directory.staff(b.id()).stream().filter(BusinessDirectory.StaffInfo::active)
            .map(BusinessDirectory.StaffInfo::displayName).collect(Collectors.toList());

        return new Profile(b.id(), b.slug(), b.name(), b.type(), b.categories(), Categories.tagline(b.categories()), b.bio(), b.coverUrl(),
            b.logoUrl(), b.photos(), b.ratingAvg(), b.ratingCount(), b.verified(), b.replyMinutes(), b.instagram(),
            new Place(loc.areaLabel(), loc.city(), loc.postcode() == null ? null : outward(loc.postcode()), loc.mobile(), loc.travelRadiusKm(),
                round(loc.lat()), round(loc.lng()), distance),
            hours, services, products, live, catalog.bundles(b.id()).stream().filter(CatalogService.BundleView::active).toList(),
            promotions.packages(b.id(), true), b.isPro() ? promotions.plans(b.id(), true) : List.of(), team,
            reviews.page(b.id(), null, 3), availability, next,
            new Policies(b.freeCancelHours(), b.keepDepositInside(), b.noShowKeepsDeposit(), b.cashEnabled()),
            new Look(b.brandColour(), b.theme(), !b.isPro() || b.showPoweredBy()),
            viewer != null && social.favouriteAmong(viewer, List.of(b.id())).contains(b.id()),
            viewer != null && social.follows(b.id(), viewer), social.followerCount(b.id()), b.currency(), b.status(),
            b.hygieneRating(), b.foodRegNumber() != null, productAddons(b.id(), productList));
    }

    /** Add-ons offered with each product, drop dishes included (C27). Products without any are left out. */
    private Map<UUID, List<Addon>> productAddons(UUID businessId, List<CatalogService.ProductView> productList) {
        var all = catalog.addons(businessId).stream().filter(CatalogService.AddonView::active).toList();
        if (all.isEmpty()) return Map.of();
        Map<UUID, List<Addon>> out = new java.util.LinkedHashMap<>();
        for (var p : productList) {
            var mine = all.stream().filter(a -> a.productIds() != null && a.productIds().contains(p.id()))
                .map(a -> new Addon(a.id(), a.name(), a.price(), a.durationMin())).toList();
            if (!mine.isEmpty()) out.put(p.id(), mine);
        }
        return out;
    }

    /** Public pages show the area, not the door: coordinates rounded to about 1 km, postcode to its outward part. */
    private static Double round(double v) { return Math.round(v * 100) / 100.0; }

    private static String outward(String postcode) {
        String p = postcode.trim().toUpperCase(Locale.UK);
        int space = p.indexOf(' ');
        return space > 0 ? p.substring(0, space) : p.length() > 3 ? p.substring(0, p.length() - 3) : p;
    }

    private static String clock12(LocalTime t) {
        int h = t.getHour() % 12 == 0 ? 12 : t.getHour() % 12;
        return h + (t.getMinute() == 0 ? "" : String.format(":%02d", t.getMinute())) + (t.getHour() < 12 ? "am" : "pm");
    }

    static double haversineMeters(double lat1, double lng1, double lat2, double lng2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
            + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return 6_371_000.0 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
}
