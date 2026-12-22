package com.plug.marketplace;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.plug.Fixtures;
import com.plug.IntegrationTest;
import com.plug.booking.app.BookingService;
import com.plug.marketplace.app.ProfileService;
import com.plug.marketplace.app.ReviewService;
import com.plug.marketplace.app.SearchService;
import com.plug.marketplace.app.SocialService;
import com.plug.ordering.app.DropService;
import com.plug.shared.error.ApiException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class MarketplaceTest extends IntegrationTest {
    @Autowired Fixtures fx;
    @Autowired SearchService search;
    @Autowired ProfileService profiles;
    @Autowired ReviewService reviews;
    @Autowired SocialService social;
    @Autowired BookingService bookings;
    @Autowired DropService drops;

    // Birmingham city centre, and a point about 1.5 km away.
    static final double LAT = 52.4797, LNG = -1.8980;

    private SearchService.Query q(String text, Double radiusKm) {
        return new SearchService.Query(text, LAT, LNG, radiusKm, "GB", null, null, false, null, null, false, "recommended", null, 20);
    }

    @Test
    void searchFindsLiveBusinessesNearbyByNameOrService() {
        String unique = "Zarabraid" + UUID.randomUUID().toString().substring(0, 6);
        var near = fx.liveBusinessAt("service", unique + " Studio", "braids", 52.4870, -1.9100);
        fx.service(near.businessId(), 120, 6000, 1000);
        var far = fx.liveBusinessAt("service", unique + " Leeds", "braids", 53.8008, -1.5491);
        fx.service(far.businessId(), 120, 5500, 1000);
        search.refresh();

        var nearby = search.search(q(unique, 8.0), null);
        assertThat(nearby.results()).extracting(SearchService.Card::id).containsExactly(near.businessId());
        var card = nearby.results().getFirst();
        assertThat(card.distanceLabel()).endsWith("mi");
        assertThat(card.fromPrice()).isEqualTo(6000);
        assertThat(card.tagline()).isEqualTo("Braids & natural hair");
        assertThat(card.availability()).isNotNull(); // open every day in the fixture
        assertThat(nearby.summary()).contains("within 5 miles");

        var everywhere = search.search(q(unique, 80.0 * 3), null);
        assertThat(everywhere.results()).hasSize(1); // radius is capped at 80 km, Leeds is ~150 km away

        // Typos still match through trigram similarity.
        var typo = search.search(q(unique.substring(0, unique.length() - 1) + "x studio", 8.0), null);
        assertThat(typo.results()).extracting(SearchService.Card::id).contains(near.businessId());

        assertThat(search.search(new SearchService.Query(unique, LAT, LNG, 8.0, "GB", null, null, false, 5000L, null, false,
            "recommended", null, 20), null).results()).isEmpty();
    }

    @Test
    void reviewsNeedACompletedVisitAndUpdateTheRating() {
        var shop = fx.liveBusiness("service");
        UUID service = fx.service(shop.businessId(), 60, 0, 0);
        UUID customer = fx.customer();
        var booked = bookings.book(new BookingService.BookRequest(customer, shop.businessId(), service, shop.staffId(), Fixtures.tomorrowAt(9),
            List.of(), null, null, null, false, "marketplace", null, null));
        UUID id = booked.booking().id();

        assertThatThrownBy(() -> reviews.create(customer, new ReviewService.NewReview(id, null, 5, "Lovely", List.of())))
            .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("not-reviewable"));

        bookings.complete(shop.businessId(), id);
        var r = reviews.create(customer, new ReviewService.NewReview(id, null, 4, "Neat parting, on time", List.of()));
        assertThat(r.about()).isEqualTo("Knotless braids");
        assertThat(fx.jdbc().sql("SELECT rating_avg FROM business WHERE id = ?").param(shop.businessId()).query(BigDecimal.class).single())
            .isEqualByComparingTo("4.00");
        assertThatThrownBy(() -> reviews.create(customer, new ReviewService.NewReview(id, null, 5, null, List.of())))
            .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("already-reviewed"));

        var reply = reviews.reply(shop.businessId(), r.id(), "Thank you, see you next time");
        assertThat(reply.reply()).isEqualTo("Thank you, see you next time");
    }

    @Test
    void followersHearAboutANewDropAndProfilesShowIt() {
        var shop = fx.liveBusiness("food");
        UUID jollof = fx.product(shop.businessId(), "food", "Jollof", 1200, false);
        UUID fan = fx.customer();
        social.follow(fan, shop.businessId(), true);

        var drop = drops.create(shop.businessId(), new DropService.DropInput("Friday menu", null, null, Fixtures.tomorrowAt(14),
            Fixtures.tomorrowAt(18), Fixtures.tomorrowAt(20), false, null, null, null, null,
            List.of(new DropService.ItemInput(jollof, 12, null)), null));
        assertThat(drop.slots()).hasSize(4); // half-hour slots made over the two-hour window
        drops.publish(shop.businessId(), drop.id());

        assertThat(fx.jdbc().sql("SELECT count(*) FROM notification WHERE user_id = ? AND kind = 'drop_published'").param(fan)
            .query(Integer.class).single()).isEqualTo(1);

        var page = profiles.profile(shop.businessId().toString(), fan, null, null);
        assertThat(page.following()).isTrue();
        assertThat(page.drops()).hasSize(1);
        assertThat(page.availability()).startsWith("Order by 2pm · collect 6–8pm");
        assertThat(page.place().postcode()).isEqualTo("B1"); // outward code only
    }

    @Test
    void draftBusinessesAreHiddenFromThePublic() {
        var shop = fx.liveBusiness("service");
        fx.jdbc().sql("UPDATE business SET status = 'draft' WHERE id = ?").param(shop.businessId()).update();
        assertThatThrownBy(() -> profiles.profile(shop.businessId().toString(), null, null, null)).isInstanceOf(ApiException.class);
        assertThat(Instant.now()).isNotNull();
    }

    @Test
    void foodNearYouFiltersByDayAndFulfilment() {
        String unique = "Kitchen" + UUID.randomUUID().toString().substring(0, 6);
        var cook = fx.liveBusinessAt("food", unique, "home_cooking", 55.9533, -3.1883);
        UUID dish = fx.product(cook.businessId(), "food", "Egusi", 1100, false);
        var drop = fx.liveDrop(cook, dish, 10, 20);
        search.refresh();

        var tomorrow = search.food(null, 55.9533, -3.1883, "GB", "tomorrow", null);
        assertThat(tomorrow).anySatisfy(c -> {
            assertThat(c.dropId()).isEqualTo(drop.dropId());
            assertThat(c.platesLeft()).isEqualTo(10);
            assertThat(c.delivery()).isFalse();
        });
        assertThat(search.food(null, 55.9533, -3.1883, "GB", "today", null)).noneMatch(c -> c.dropId().equals(drop.dropId()));
        assertThat(search.food(null, 55.9533, -3.1883, "GB", null, "collection")).anyMatch(c -> c.dropId().equals(drop.dropId()));
        assertThat(search.food(null, 55.9533, -3.1883, "GB", null, "delivery")).noneMatch(c -> c.dropId().equals(drop.dropId()));
    }

    @Test
    void profileListsAddOnsForEachProduct() {
        var cook = fx.liveBusiness("food");
        UUID jollof = fx.product(cook.businessId(), "food", "Jollof", 900, false);
        UUID plain = fx.product(cook.businessId(), "food", "Plantain", 400, false);
        fx.jdbc().sql("INSERT INTO addon (business_id, name, price, duration_min, product_ids) VALUES (?, 'Extra chicken', 300, 0, ARRAY[?]::uuid[])")
            .params(cook.businessId(), jollof).update();

        var p = profiles.profile(cook.businessId().toString(), null, null, null);
        assertThat(p.addonsByProduct()).containsOnlyKeys(jollof);
        assertThat(p.addonsByProduct().get(jollof)).singleElement().satisfies(a -> {
            assertThat(a.name()).isEqualTo("Extra chicken");
            assertThat(a.price()).isEqualTo(300);
        });
        assertThat(p.addonsByProduct()).doesNotContainKey(plain);
    }
}
