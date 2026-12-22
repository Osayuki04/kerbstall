package com.plug;

import java.time.LocalTime;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Inserts test data straight into the database, so a test states only what it cares about. */
@Component
public class Fixtures {
    private final JdbcClient jdbc;

    public Fixtures(JdbcClient jdbc) { this.jdbc = jdbc; }

    public record Shop(UUID ownerId, UUID businessId, UUID locationId, UUID staffId) {}

    public UUID customer() {
        UUID id = UUID.randomUUID();
        jdbc.sql("INSERT INTO app_user (id, phone, name) VALUES (?, ?, 'Test Customer')")
            .params(id, "+447" + (100000000 + ThreadLocalRandom.current().nextInt(899999999))).update();
        return id;
    }

    /** A live UK business that takes card payments, open 08:00–20:00 every day, with no minimum notice. */
    public Shop liveBusiness(String type) {
        UUID owner = customer();
        UUID biz = UUID.randomUUID();
        String slug = "test-" + biz.toString().substring(0, 8);
        jdbc.sql("""
            INSERT INTO business (id, owner_id, slug, name, type, country, currency, status, min_notice_minutes, verified_at)
            VALUES (?, ?, ?, 'Test Studio', ?, 'GB', 'GBP', 'live', 0, now())""").params(biz, owner, slug, type).update();
        UUID loc = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO location (id, business_id, name, address_line1, city, postcode, country, area_label, lat, lng, is_main)
            VALUES (?, ?, 'Main', '1 Test Street', 'Birmingham', 'B1 1AA', 'GB', 'Digbeth', 52.475, -1.885, true)""")
            .params(loc, biz).update();
        for (int d = 1; d <= 7; d++) hours(loc, d, LocalTime.of(8, 0), LocalTime.of(20, 0));
        UUID staff = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO staff (id, business_id, user_id, display_name, role, permissions)
            VALUES (?, ?, ?, 'Owner', 'owner', '{"own_calendar":true,"all_bookings":true,"payouts":true,"edit_services":true}')""")
            .params(staff, biz, owner).update();
        jdbc.sql("""
            INSERT INTO payment_account (business_id, provider, provider_account_id, status, charges_enabled, payouts_enabled)
            VALUES (?, 'stripe', ?, 'active', true, true)""").params(biz, "fake_acct_" + biz).update();
        return new Shop(owner, biz, loc, staff);
    }

    /** Same as {@link #liveBusiness} but named, categorised and placed (for search tests). */
    public Shop liveBusinessAt(String type, String name, String category, double lat, double lng) {
        Shop s = liveBusiness(type);
        jdbc.sql("UPDATE business SET name = ?, categories = ARRAY[?]::text[] WHERE id = ?").params(name, category, s.businessId()).update();
        jdbc.sql("UPDATE location SET lat = ?, lng = ? WHERE id = ?").params(lat, lng, s.locationId()).update();
        return s;
    }

    public void hours(UUID locationId, int weekday, LocalTime start, LocalTime end) {
        jdbc.sql("INSERT INTO opening_hours (location_id, weekday, start_time, end_time) VALUES (?, ?, ?, ?)")
            .params(locationId, weekday, start, end).update();
    }

    /** A service; {@code deposit} in pence (0 means pay in full when booking). */
    public UUID service(UUID businessId, int minutes, long price, long deposit) {
        UUID id = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO service (id, business_id, name, duration_min, price, currency, deposit_type, deposit_value)
            VALUES (?, ?, 'Knotless braids', ?, ?, 'GBP', ?, ?)""")
            .params(id, businessId, minutes, price, deposit > 0 ? "fixed" : "none", deposit).update();
        return id;
    }

    public UUID product(UUID businessId, String kind, String name, long price, boolean trackStock) {
        UUID id = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO product (id, business_id, kind, name, price, currency, track_stock) VALUES (?, ?, ?, ?, ?, 'GBP', ?)""")
            .params(id, businessId, kind, name, price, trackStock).update();
        return id;
    }

    public void stock(UUID productId, int qty) {
        jdbc.sql("INSERT INTO stock_level (product_id, qty) VALUES (?, ?)").params(productId, qty).update();
    }

    public record Drop(UUID dropId, UUID dropItemId, UUID slotId) {}

    /** A live drop: order by tomorrow 14:00, collect 18:00–20:00, one dish with {@code plates} plates and one big slot. */
    public Drop liveDrop(Shop shop, UUID productId, int plates, int slotCap) {
        UUID drop = UUID.randomUUID();
        java.time.Instant cutoff = tomorrowAt(14);
        jdbc.sql("""
            INSERT INTO food_drop (id, business_id, location_id, title, drop_date, order_cutoff, collection_start, collection_end, currency, status, published_at)
            VALUES (?, ?, ?, 'Friday menu', ?, ?, ?, ?, 'GBP', 'live', now())""")
            .params(drop, shop.businessId(), shop.locationId(), java.sql.Date.valueOf(java.time.LocalDate.now().plusDays(1)),
                java.sql.Timestamp.from(cutoff), java.sql.Timestamp.from(tomorrowAt(18)), java.sql.Timestamp.from(tomorrowAt(20))).update();
        UUID item = UUID.randomUUID();
        jdbc.sql("INSERT INTO drop_item (id, drop_id, product_id, qty_total, qty_left) VALUES (?, ?, ?, ?, ?)")
            .params(item, drop, productId, plates, plates).update();
        UUID slot = UUID.randomUUID();
        jdbc.sql("INSERT INTO fulfilment_slot (id, drop_id, business_id, start_at, end_at, type, max_orders) VALUES (?, ?, ?, ?, ?, 'collection', ?)")
            .params(slot, drop, shop.businessId(), java.sql.Timestamp.from(tomorrowAt(18)), java.sql.Timestamp.from(tomorrowAt(20)), slotCap).update();
        return new Drop(drop, item, slot);
    }

    /** Tomorrow at {@code hour}:00 London time. */
    public static java.time.Instant tomorrowAt(int hour) {
        java.time.ZoneId london = java.time.ZoneId.of("Europe/London");
        return java.time.ZonedDateTime.of(java.time.LocalDate.now(london).plusDays(1), LocalTime.of(hour, 0), london).toInstant();
    }

    public JdbcClient jdbc() { return jdbc; }
}
