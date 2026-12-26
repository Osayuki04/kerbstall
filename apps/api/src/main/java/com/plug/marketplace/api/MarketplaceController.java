package com.plug.marketplace.api;

import com.plug.business.app.Categories;
import com.plug.identity.app.UserService;
import com.plug.marketplace.app.ProfileService;
import com.plug.marketplace.app.ReportService;
import com.plug.marketplace.app.ReviewService;
import com.plug.marketplace.app.SearchService;
import com.plug.promotions.app.PromotionService;
import com.plug.marketplace.app.SocialService;
import com.plug.marketplace.app.TrustService;
import com.plug.shared.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Marketplace", description = "Home, search, business pages, reviews, saved and following (C08–C10, C18, C23)")
public class MarketplaceController {
    private final SearchService search;
    private final ProfileService profiles;
    private final ReviewService reviews;
    private final SocialService social;
    private final ReportService reports;
    private final UserService users;
    private final PromotionService promotions;
    private final TrustService trust;

    public MarketplaceController(SearchService search, ProfileService profiles, ReviewService reviews, SocialService social,
                                 ReportService reports, UserService users, PromotionService promotions, TrustService trust) {
        this.trust = trust;
        this.search = search;
        this.profiles = profiles;
        this.reviews = reviews;
        this.social = social;
        this.reports = reports;
        this.users = users;
        this.promotions = promotions;
    }

    @GetMapping("/v1/public/categories")
    public List<Categories.Category> categories() { return Categories.ALL; }

    @GetMapping("/v1/public/food")
    @Operation(summary = "Food near you (C25): drops taking orders, soonest cutoff first")
    public List<SearchService.DropCard> food(@RequestParam(required = false) Double lat, @RequestParam(required = false) Double lng,
                                             @RequestParam(required = false) @Pattern(regexp = "GB|NG|GH") String country,
                                             @RequestParam(required = false) @Pattern(regexp = "today|tomorrow") String day,
                                             @RequestParam(required = false) @Pattern(regexp = "collection|delivery") String fulfilment) {
        UUID viewer = CurrentUser.optionalId().orElse(null);
        return search.food(viewer, lat, lng, country, day, fulfilment);
    }

    @GetMapping("/v1/public/home")
    @Operation(summary = "Home feed (C08). Signed-in users also get 'Book again' and their interests first.")
    public SearchService.Home home(@RequestParam(required = false) Double lat, @RequestParam(required = false) Double lng,
                                   @RequestParam(required = false) @Pattern(regexp = "GB|NG|GH") String country) {
        UUID viewer = CurrentUser.optionalId().orElse(null);
        List<String> interests = viewer == null ? List.of() : users.me().interests();
        String c = country != null ? country : viewer != null ? users.me().country() : null;
        return search.home(viewer, lat, lng, c, interests);
    }

    @GetMapping("/v1/public/search")
    @Operation(summary = "Search (C09). Filters: today, maxPrice (minor units), minRating, mobile; sort: recommended, distance, rating, price, new")
    public SearchService.Results search(@RequestParam(required = false) @Size(max = 80) String q,
                                        @RequestParam(required = false) Double lat, @RequestParam(required = false) Double lng,
                                        @RequestParam(required = false) Double radiusKm,
                                        @RequestParam(required = false) @Pattern(regexp = "GB|NG|GH") String country,
                                        @RequestParam(required = false) @Pattern(regexp = "service|food|products") String type,
                                        @RequestParam(required = false) String category,
                                        @RequestParam(defaultValue = "false") boolean today,
                                        @RequestParam(required = false) Long maxPrice,
                                        @RequestParam(required = false) Double minRating,
                                        @RequestParam(defaultValue = "false") boolean mobile,
                                        @RequestParam(defaultValue = "recommended") @Pattern(regexp = "recommended|distance|rating|price|new") String sort,
                                        @RequestParam(required = false) String cursor,
                                        @RequestParam(defaultValue = "20") int limit) {
        return search.search(new SearchService.Query(q, lat, lng, radiusKm, country, type, category, today, maxPrice, minRating, mobile,
            sort, cursor, limit), CurrentUser.optionalId().orElse(null));
    }

    @GetMapping("/v1/businesses/{idOrSlug}")
    @Operation(summary = "A business's public page (C10, kerbstall.com/{slug}). ETag-cached.")
    public ProfileService.Profile profile(@PathVariable String idOrSlug, @RequestParam(required = false) Double lat,
                                          @RequestParam(required = false) Double lng) {
        return profiles.profile(idOrSlug, CurrentUser.optionalId().orElse(null), lat, lng);
    }

    @GetMapping("/v1/businesses/{idOrSlug}/trust")
    @Operation(summary = "Why a customer can trust a business: approved checks, time on Kerbstall, work finished and regulars")
    public TrustService.Trust trust(@PathVariable String idOrSlug) {
        return trust.trust(idOrSlug);
    }

    @GetMapping("/v1/businesses/{businessId}/reviews")
    public ReviewService.Page reviews(@PathVariable UUID businessId, @RequestParam(required = false) String cursor,
                                      @RequestParam(defaultValue = "20") int limit) {
        return reviews.page(businessId, cursor, limit);
    }

    // ---- customer ----

    public record NewReview(UUID appointmentId, UUID orderId, @Min(1) @Max(5) int rating, @Size(max = 1500) String body,
                            @Size(max = 4) List<String> photos) {}

    @PostMapping("/v1/reviews")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Review a completed visit or order (C18)")
    public ReviewService.ReviewView review(@Valid @RequestBody NewReview r) {
        return reviews.create(CurrentUser.id(), new ReviewService.NewReview(r.appointmentId(), r.orderId(), r.rating(), r.body(), r.photos()));
    }

    @GetMapping("/v1/me/reviews")
    public List<ReviewService.ReviewView> myReviews() { return reviews.mine(CurrentUser.id()); }

    @PutMapping("/v1/me/favourites/{businessId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void save(@PathVariable UUID businessId) { social.favourite(CurrentUser.id(), businessId, true); }

    @DeleteMapping("/v1/me/favourites/{businessId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unsave(@PathVariable UUID businessId) { social.favourite(CurrentUser.id(), businessId, false); }

    @PutMapping("/v1/me/following/{businessId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void follow(@PathVariable UUID businessId) { social.follow(CurrentUser.id(), businessId, true); }

    @DeleteMapping("/v1/me/following/{businessId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unfollow(@PathVariable UUID businessId) { social.follow(CurrentUser.id(), businessId, false); }

    @GetMapping("/v1/me/saved")
    @Operation(summary = "Saved and following (C23)")
    public Map<String, List<SearchService.Card>> saved(@RequestParam(required = false) Double lat, @RequestParam(required = false) Double lng) {
        UUID me = CurrentUser.id();
        return Map.of("saved", search.byIds(social.favourites(me), me, lat, lng), "following", search.byIds(social.following(me), me, lat, lng));
    }

    @GetMapping("/v1/me/offers")
    @Operation(summary = "Live codes from businesses I saved or follow (C32)")
    public List<PromotionService.SavedCodeView> offers() {
        UUID me = CurrentUser.id();
        List<UUID> ids = java.util.stream.Stream.concat(social.following(me).stream(), social.favourites(me).stream()).distinct().toList();
        return promotions.publicOffers(ids);
    }

    public record NewReport(@NotNull @Pattern(regexp = "business|review|message|user") String targetType, @NotNull UUID targetId,
                            @NotNull String reason, @Size(max = 1000) String details) {}

    @PostMapping("/v1/reports")
    @ResponseStatus(HttpStatus.CREATED)
    public ReportService.ReportView report(@Valid @RequestBody NewReport r) {
        return reports.report(CurrentUser.id(), r.targetType(), r.targetId(), r.reason(), r.details());
    }

    // ---- business ----

    @GetMapping("/v1/business/{businessId}/reviews")
    @PreAuthorize("@access.can(#businessId, 'member')")
    @Operation(summary = "Reviews with the star breakdown (B21/B22)")
    public ReviewService.Page businessReviews(@PathVariable UUID businessId, @RequestParam(required = false) String cursor,
                                              @RequestParam(defaultValue = "20") int limit) {
        return reviews.page(businessId, cursor, limit);
    }

    public record Reply(@Size(max = 1000) String reply) {}

    @PutMapping("/v1/business/{businessId}/reviews/{reviewId}/reply")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    public ReviewService.ReviewView reply(@PathVariable UUID businessId, @PathVariable UUID reviewId, @Valid @RequestBody Reply r) {
        return reviews.reply(businessId, reviewId, r.reply());
    }
}
