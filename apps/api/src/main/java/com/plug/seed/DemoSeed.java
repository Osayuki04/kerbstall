package com.plug.seed;

import com.plug.marketplace.app.SearchService;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Local demo data: a braider, a barber, a home cook with a live drop and a baker in Birmingham, the student businesses
 * in {@link DemoNetwork} across UK university cities, and customers with past visits, orders and reviews. Runs on every start with the {@code seed} profile and only adds what is missing; the
 * home cook's drop is renewed so there is always one taking orders. Sign in with the usernames in {@link #USERNAMES}
 * and the password {@link #DEMO_PASSWORD}.
 */
@Component
@Profile("seed")
public class DemoSeed implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(DemoSeed.class);
    static final ZoneId LONDON = ZoneId.of("Europe/London");

    public static final String IVY_OWNER = "+447700900101";
    public static final String BARBER_OWNER = "+447700900102";
    public static final String MAMA_T_OWNER = "+447700900103";
    public static final String BAKER_OWNER = "+447700900104";
    public static final String CUSTOMER = "+447700900201";
    public static final String ADMIN = "+447700900999";

    /** Every demo account signs in with this password. */
    public static final String DEMO_PASSWORD = "plugdemo123";
    public static final Map<String, String> USERNAMES = usernames();

    private static Map<String, String> usernames() {
        Map<String, String> all = new java.util.LinkedHashMap<>(Map.of(
            IVY_OWNER, "amara", BARBER_OWNER, "leon", MAMA_T_OWNER, "titi", BAKER_OWNER, "sade", CUSTOMER, "maya",
            "+447700900202", "chloe", "+447700900203", "priya", "+447700900204", "aisha", ADMIN, "plugadmin"));
        for (String[] c : DemoNetwork.CUSTOMERS) all.put(c[0], c[2]);
        for (DemoNetwork.Biz b : DemoNetwork.ALL) all.put(b.phone(), b.username());
        return java.util.Collections.unmodifiableMap(all);
    }

    private final JdbcClient jdbc;
    private final TransactionTemplate tx;
    private final SearchService search;
    private final org.springframework.context.ConfigurableApplicationContext context;
    private final boolean exitAfter;
    private final com.plug.identity.app.AuthService auth;
    private String demoHash;
    private final String photoBase;

    public DemoSeed(com.plug.identity.app.AuthService auth, JdbcClient jdbc, TransactionTemplate tx, SearchService search, org.springframework.context.ConfigurableApplicationContext context,
                    @org.springframework.beans.factory.annotation.Value("${plug.seed.exit:false}") boolean exitAfter,
                    @org.springframework.beans.factory.annotation.Value("${plug.seed.photo-base:${plug.supabase.url}/storage/v1/object/public/demo}") String photoBase) {
        this.photoBase = photoBase.replaceAll("/+$", "");
        this.auth = auth;
        this.jdbc = jdbc;
        this.tx = tx;
        this.search = search;
        this.context = context;
        this.exitAfter = exitAfter;
    }

    @Override
    public void run(ApplicationArguments args) {
        tx.executeWithoutResult(s -> {
            seed();
            credentials();
            photos();
            List<String> slugs = new java.util.ArrayList<>(List.of("ivyhair", "sharplines", "mamats", "crumbandco"));
            DemoNetwork.ALL.forEach(b -> slugs.add(b.slug()));
            new DemoHistory(jdbc).run(slugs);
        });
        search.refresh();
        log.info("Demo data ready. Sign in as amara, leon, titi or sade (businesses), maya (customer) or plugadmin, "
            + "password {}", DEMO_PASSWORD);
        if (exitAfter) System.exit(org.springframework.boot.SpringApplication.exit(context, () -> 0)); // ./gradlew seed
    }

    void seed() {
        UUID maya = user(CUSTOMER, "Maya Johnson", "maya@example.com");
        UUID chloe = user("+447700900202", "Chloe Bennett", null);
        UUID priya = user("+447700900203", "Priya Shah", null);
        UUID aisha = user("+447700900204", "Aisha Rahman", null);
        UUID admin = user(ADMIN, "Kerbstall Admin", null);
        jdbc.sql("INSERT INTO user_role (user_id, role) VALUES (?, 'admin') ON CONFLICT DO NOTHING").param(admin).update();

        // Ivy Hair Studio: braids in the Jewellery Quarter.
        UUID ivy = business(IVY_OWNER, "Amara Okafor", "ivyhair", "Ivy Hair Studio", "service", List.of("braids", "locs", "hair"),
            "Braids, twists and natural hair care in a calm studio in the Jewellery Quarter.",
            "14 Hall Street", "Birmingham", "B18 6BS", "Jewellery Quarter", 52.4862, -1.9096, LocalTime.of(9, 0), LocalTime.of(18, 0), 2, 7);
        if (ivy != null) {
            UUID knotless = service(ivy, "Knotless braids, mid-back", "Lightweight knotless braids that sit flat from the root. Hair can be supplied.", 300, 8500, 2000, 0);
            jdbc.sql("INSERT INTO addon (business_id, name, price, duration_min, service_ids) VALUES (?, 'Hair supplied', 1000, 0, ARRAY[?]::uuid[])")
                .params(ivy, knotless).update();
            jdbc.sql("INSERT INTO addon (business_id, name, price, duration_min, service_ids) VALUES (?, 'Wash and blow-dry', 1500, 30, ARRAY[?]::uuid[])")
                .params(ivy, knotless).update();
            service(ivy, "Box braids, shoulder", "Classic box braids to shoulder length.", 240, 7000, 1500, 1);
            service(ivy, "Cornrows", "Straight-back or simple patterns.", 90, 3500, 0, 2);
            service(ivy, "Kids' braids", "For under 12s, with beads if you like.", 120, 4000, 1000, 3);
            pastVisits(ivy, knotless, List.of(maya, chloe, aisha), 8500, new int[] {5, 5, 4},
                new String[] {"Neat parting and so gentle on my edges.", "Lasted seven weeks. Booking again.", "Lovely studio, ran a little late."});
        }

        // Sharp Lines: barber in Digbeth.
        UUID barber = business(BARBER_OWNER, "Leon Brooks", "sharplines", "Sharp Lines Barbers", "service", List.of("barber"),
            "Fades, beard work and hot towel shaves. Walk-ins when the chair is free.",
            "52 Digbeth High Street", "Birmingham", "B5 6DY", "Digbeth", 52.4752, -1.8840, LocalTime.of(9, 0), LocalTime.of(19, 0), 1, 6);
        if (barber != null) {
            UUID fade = service(barber, "Skin fade", "Fade with a scissor or clipper finish on top.", 45, 2200, 0, 0);
            service(barber, "Haircut", "Clipper and scissor cut.", 30, 1800, 0, 1);
            service(barber, "Beard trim and line-up", "Shape, line-up and hot towel.", 20, 1000, 0, 2);
            pastVisits(barber, fade, List.of(maya, priya), 2200, new int[] {5, 5},
                new String[] {"Best fade in Brum.", "Quick, clean and friendly."});
        }

        // Mama T's Kitchen: home cook with weekly drops.
        UUID mama = business(MAMA_T_OWNER, "Titi Adeyemi", "mamats", "Mama T's Kitchen", "food", List.of("home_cooking", "catering"),
            "West African home cooking. Jollof, stews and small chops, cooked fresh for collection on Fridays.",
            "7 Stratford Road", "Birmingham", "B11 1RD", "Sparkbrook", 52.4669, -1.8781, LocalTime.of(11, 0), LocalTime.of(20, 0), 1, 7);
        if (mama != null) {
            jdbc.sql("UPDATE business SET food_reg_number = 'BCC-FR-20931', hygiene_rating = 5, allergen_info_confirmed = true, cash_enabled = true WHERE id = ?")
                .param(mama).update();
            UUID jollof = product(mama, "food", "Jollof rice and chicken", "Smoky party jollof with grilled chicken thigh and coleslaw.", 1200, false, List.of("celery"), 0);
            jdbc.sql("INSERT INTO addon (business_id, name, price, duration_min, product_ids) VALUES (?, 'Extra chicken', 300, 0, ARRAY[?]::uuid[])")
                .params(mama, jollof).update();
            jdbc.sql("INSERT INTO addon (business_id, name, price, duration_min, product_ids) VALUES (?, 'Extra plantain', 100, 0, ARRAY[?]::uuid[])")
                .params(mama, jollof).update();
            product(mama, "food", "Fried plantain", "Sweet ripe plantain, fried to order.", 400, false, List.of(), 1);
            product(mama, "food", "Puff-puff (6)", "Soft, lightly sweet dough balls.", 500, false, List.of("gluten", "milk", "eggs"), 2);
            product(mama, "food", "Egusi soup and pounded yam", "Melon seed soup with spinach and beef.", 1400, false, List.of("fish"), 3);
        }
        if (mama == null) mama = jdbc.sql("SELECT id FROM business WHERE slug = 'mamats'").query(UUID.class).single();
        ensureLiveDrop(mama, "Sparkbrook");

        // Crumb & Co: bakery shop with stock.
        UUID baker = business(BAKER_OWNER, "Sade Obi", "crumbandco", "Crumb & Co", "products", List.of("baking", "cakes"),
            "Small-batch sourdough, buns and celebration cakes from a home bakery in Moseley.",
            "21 Alcester Road", "Birmingham", "B13 8AR", "Moseley", 52.4459, -1.8875, LocalTime.of(8, 0), LocalTime.of(16, 0), 3, 7);
        if (baker != null) {
            stockedProduct(baker, "Sourdough loaf", "48-hour ferment, crisp crust.", 550, 12, List.of("gluten"));
            stockedProduct(baker, "Cinnamon buns (4)", "Cardamom and cinnamon, glazed.", 900, 10, List.of("gluten", "milk", "eggs"));
            stockedProduct(baker, "Banana bread", "With walnuts. Whole loaf.", 800, 2, List.of("gluten", "nuts", "eggs"));
            product(baker, "item", "Celebration cake (8 inch)", "Vanilla or chocolate sponge, order 3 days ahead.", 4500, false, List.of("gluten", "milk", "eggs"), 9);
        }
        network(List.of(maya, chloe, priya, aisha));
    }

    /** The student businesses in {@link DemoNetwork}, each with its menu, past customers and reviews. */
    void network(List<UUID> earlier) {
        List<UUID> customers = new java.util.ArrayList<>(earlier);
        for (String[] c : DemoNetwork.CUSTOMERS) customers.add(user(c[0], c[1], null));
        int offset = 0;
        for (DemoNetwork.Biz b : DemoNetwork.ALL) {
            offset += 3;
            UUID biz = business(b.phone(), b.owner(), b.slug(), b.name(), b.type(), b.categories(), b.bio(), b.street(), b.city(),
                b.postcode(), b.area(), b.lat(), b.lng(), b.open(), b.close(), b.firstDay(), b.lastDay());
            if (biz == null) {
                if (b.type().equals("food")) ensureLiveDrop(jdbc.sql("SELECT id FROM business WHERE slug = ?").param(b.slug()).query(UUID.class).single(), b.area());
                continue;
            }
            List<UUID> who = new java.util.ArrayList<>();
            for (int i = 0; i < b.reviews().size(); i++) who.add(customers.get((offset + i * 2) % customers.size()));
            int[] ratings = b.reviews().stream().mapToInt(DemoNetwork.Review::rating).toArray();
            String[] bodies = b.reviews().stream().map(DemoNetwork.Review::body).toArray(String[]::new);
            int sort = 0;
            UUID first = null;
            for (DemoNetwork.Service s : b.services()) {
                UUID id = service(biz, s.name(), s.description(), s.minutes(), s.price(), s.deposit(), sort++);
                if (first == null) first = id;
            }
            if (first != null) pastVisits(biz, first, who, b.services().get(0).price(), ratings, bodies);
            String kind = b.type().equals("food") ? "food" : "item";
            UUID firstProduct = null;
            for (DemoNetwork.Product p : b.products()) {
                UUID id = product(biz, kind, p.name(), p.description(), p.price(), p.stock() != null, p.allergens(), sort++);
                if (p.stock() != null) jdbc.sql("INSERT INTO stock_level (product_id, qty, low_at) VALUES (?, ?, 3)").params(id, p.stock()).update();
                if (firstProduct == null) firstProduct = id;
            }
            if (firstProduct != null && first == null) pastOrders(biz, firstProduct, who, ratings, bodies);
            if (b.type().equals("food")) {
                jdbc.sql("UPDATE business SET hygiene_rating = 5, allergen_info_confirmed = true WHERE id = ?").param(biz).update();
                ensureLiveDrop(biz, b.area());
            }
        }
    }

    /**
     * Real photos (Unsplash, uploaded to Supabase Storage by infra/demo-photos/upload.py) on every demo business,
     * product and menu. Runs every start, so a database seeded before the photos existed gets them too.
     */
    void photos() {
        for (String slug : List.of("ivyhair", "sharplines", "mamats", "crumbandco")) {
            int count = slug.equals("mamats") ? 3 : slug.equals("crumbandco") ? 4 : 5;
            String[] gallery = new String[count];
            for (int i = 0; i < count; i++) gallery[i] = photo(slug + "/" + (i + 1) + ".jpg");
            jdbc.sql("UPDATE business SET cover_url = ?, photos = ? WHERE slug = ?").params(photo(slug + "/cover.jpg"), gallery, slug).update();
        }
        productPhoto("mamats", "Jollof rice and chicken", "mamats/jollof.jpg");
        productPhoto("mamats", "Egusi soup and pounded yam", "mamats/egusi.jpg");
        productPhoto("crumbandco", "Sourdough loaf", "crumbandco/sourdough.jpg");
        productPhoto("crumbandco", "Cinnamon buns (4)", "crumbandco/buns.jpg");
        productPhoto("crumbandco", "Celebration cake (8 inch)", "crumbandco/cake.jpg");
        jdbc.sql("UPDATE food_drop SET cover_url = ? WHERE business_id = (SELECT id FROM business WHERE slug = 'mamats')")
            .param(photo("mamats/cover.jpg")).update();
        for (DemoNetwork.Biz b : DemoNetwork.ALL) {
            String[] gallery = new String[b.gallery()];
            for (int i = 0; i < b.gallery(); i++) gallery[i] = photo(b.slug() + "/" + (i + 1) + ".jpg");
            jdbc.sql("UPDATE business SET cover_url = ?, photos = ? WHERE slug = ?").params(photo(b.slug() + "/cover.jpg"), gallery, b.slug()).update();
            for (DemoNetwork.Product p : b.products()) {
                if (p.photo() != null) productPhoto(b.slug(), p.name(), p.photo());
            }
            jdbc.sql("UPDATE food_drop SET cover_url = ? WHERE business_id = (SELECT id FROM business WHERE slug = ?)")
                .params(photo(b.slug() + "/cover.jpg"), b.slug()).update();
        }
    }

    private String photo(String path) { return photoBase + "/" + path; }

    private void productPhoto(String slug, String name, String path) {
        jdbc.sql("UPDATE product SET photos = ? WHERE name = ? AND business_id = (SELECT id FROM business WHERE slug = ?)")
            .params(new String[] {photo(path)}, name, slug).update();
    }

    /**
     * Every demo account gets its username, an email and the demo password, also on a database seeded before
     * sign-in moved to passwords. Accounts that already have a password keep it.
     */
    void credentials() {
        if (demoHash == null) demoHash = auth.hashPassword(DEMO_PASSWORD);
        USERNAMES.forEach((phone, username) -> jdbc.sql("""
            UPDATE app_user SET username = ?, email = coalesce(email, ?), password_hash = ?, password_changed_at = now(),
              email_verified_at = coalesce(email_verified_at, now())
            WHERE id = ? AND password_hash IS NULL AND (username IS NULL OR username = ?)""")
            .params(username, username + "@example.com", demoHash, userIdForPhone(phone), username).update());
    }

    // ---- helpers ----

    /** Same id for the same phone on every run, so seeding twice finds the same people. */
    static UUID userIdForPhone(String phone) {
        return UUID.nameUUIDFromBytes(("phone:" + phone).getBytes(StandardCharsets.UTF_8));
    }

    private UUID user(String phone, String name, String email) {
        UUID id = userIdForPhone(phone);
        String username = USERNAMES.get(phone);
        String mail = email != null ? email : username == null ? null : username + "@example.com";
        jdbc.sql("INSERT INTO app_user (id, phone, email, name) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO NOTHING")
            .params(id, phone, mail, name).update();

        jdbc.sql("INSERT INTO user_role (user_id, role) VALUES (?, 'customer') ON CONFLICT DO NOTHING").param(id).update();
        return id;
    }

    /** Returns the new business id, or null when it already exists. */
    private UUID business(String ownerPhone, String ownerName, String slug, String name, String type, List<String> categories, String bio,
                          String street, String city, String postcode, String area, double lat, double lng, LocalTime open, LocalTime close,
                          int firstDay, int lastDay) {
        if (jdbc.sql("SELECT count(*) FROM business WHERE slug = ?").param(slug).query(Integer.class).single() > 0) return null;
        UUID owner = user(ownerPhone, ownerName, null);
        jdbc.sql("INSERT INTO user_role (user_id, role) VALUES (?, 'business_owner') ON CONFLICT DO NOTHING").param(owner).update();
        jdbc.sql("UPDATE app_user SET default_mode = 'business' WHERE id = ?").param(owner).update();
        UUID biz = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO business (id, owner_id, slug, name, type, categories, bio, country, currency, status, min_notice_minutes, verified_at)
            VALUES (?, ?, ?, ?, ?, ?::text[], ?, 'GB', 'GBP', 'live', 60, now())""")
            .params(biz, owner, slug, name, type, "{" + String.join(",", categories) + "}", bio).update();
        UUID loc = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO location (id, business_id, name, address_line1, city, postcode, country, area_label, lat, lng, is_main)
            VALUES (?, ?, ?, ?, ?, ?, 'GB', ?, ?, ?, true)""").params(loc, biz, area, street, city, postcode, area, lat, lng).update();
        for (int d = firstDay; d <= lastDay; d++) {
            jdbc.sql("INSERT INTO opening_hours (location_id, weekday, start_time, end_time) VALUES (?, ?, ?, ?)").params(loc, d, open, close).update();
        }
        jdbc.sql("""
            INSERT INTO staff (id, business_id, user_id, display_name, role, permissions)
            VALUES (?, ?, ?, ?, 'owner', '{"own_calendar":true,"all_bookings":true,"payouts":true,"edit_services":true}')""")
            .params(UUID.randomUUID(), biz, owner, ownerName).update();
        jdbc.sql("""
            INSERT INTO payment_account (business_id, provider, provider_account_id, status, charges_enabled, payouts_enabled)
            VALUES (?, 'stripe', ?, 'active', true, true)""").params(biz, "fake_acct_" + slug).update();
        for (String check : List.of("phone", "email", "id_document", "selfie", "bank")) {
            jdbc.sql("""
                INSERT INTO verification (user_id, business_id, type, status, provider, decided_at) VALUES (?, ?, ?, 'approved', 'seed', now())""")
                .params(owner, biz, check).update();
        }
        jdbc.sql("INSERT INTO site (business_id) VALUES (?) ON CONFLICT DO NOTHING").param(biz).update();
        return biz;
    }

    private UUID service(UUID biz, String name, String description, int minutes, long price, long deposit, int sort) {
        UUID id = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO service (id, business_id, name, description, duration_min, price, currency, deposit_type, deposit_value, sort_order)
            VALUES (?, ?, ?, ?, ?, ?, 'GBP', ?, ?, ?)""")
            .params(id, biz, name, description, minutes, price, deposit > 0 ? "fixed" : "none", deposit, sort).update();
        return id;
    }

    private UUID product(UUID biz, String kind, String name, String description, long price, boolean trackStock, List<String> allergens, int sort) {
        UUID id = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO product (id, business_id, kind, name, description, price, currency, track_stock, allergens, sort_order)
            VALUES (?, ?, ?, ?, ?, ?, 'GBP', ?, ?::text[], ?)""")
            .params(id, biz, kind, name, description, price, trackStock, "{" + String.join(",", allergens) + "}", sort).update();
        return id;
    }

    private void stockedProduct(UUID biz, String name, String description, long price, int qty, List<String> allergens) {
        UUID id = product(biz, "item", name, description, price, true, allergens, 0);
        jdbc.sql("INSERT INTO stock_level (product_id, qty, low_at) VALUES (?, ?, 3)").params(id, qty).update();
    }

    /** Completed visits over the last few weeks, each with a review, so ratings and the client book have something in them. */
    private void pastVisits(UUID biz, UUID service, List<UUID> customers, long price, int[] ratings, String[] reviews) {
        var ids = jdbc.sql("SELECT l.id AS loc, s.id AS staff FROM location l JOIN staff s ON s.business_id = l.business_id WHERE l.business_id = ?")
            .param(biz).query().singleRow();
        int minutes = jdbc.sql("SELECT duration_min FROM service WHERE id = ?").param(service).query(Integer.class).single();
        for (int i = 0; i < customers.size(); i++) {
            Instant start = ZonedDateTime.of(LocalDate.now(LONDON).minusDays(7L * (i + 1) + 1), LocalTime.of(10, 0), LONDON).toInstant();
            UUID appt = UUID.randomUUID();
            jdbc.sql("""
                INSERT INTO appointment (id, business_id, location_id, staff_id, customer_id, service_id, start_at, end_at, status, price,
                                         amount_paid, currency, source, confirmed_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?, 'GBP', 'marketplace', ?)""")
                .params(appt, biz, ids.get("loc"), ids.get("staff"), customers.get(i), service, Timestamp.from(start),
                    Timestamp.from(start.plusSeconds(minutes * 60L)), price, price, Timestamp.from(start.minusSeconds(86400))).update();
            jdbc.sql("INSERT INTO review (business_id, customer_id, appointment_id, rating, body, created_at) VALUES (?, ?, ?, ?, ?, ?)")
                .params(biz, customers.get(i), appt, ratings[i], reviews[i], Timestamp.from(start.plusSeconds(6 * 3600))).update();
            jdbc.sql("INSERT INTO client (business_id, customer_id, name, phone) SELECT ?, id, name, phone FROM app_user WHERE id = ? ON CONFLICT DO NOTHING")
                .params(biz, customers.get(i)).update();
        }
        jdbc.sql("""
            UPDATE business SET rating_avg = (SELECT avg(rating) FROM review WHERE business_id = ?),
                                rating_count = (SELECT count(*) FROM review WHERE business_id = ?) WHERE id = ?""")
            .params(biz, biz, biz).update();
    }

    /** Past collected orders, each with a review, for businesses that sell rather than book. */
    private void pastOrders(UUID biz, UUID product, List<UUID> customers, int[] ratings, String[] reviews) {
        var row = jdbc.sql("SELECT p.name, p.price, l.id AS loc FROM product p JOIN location l ON l.business_id = p.business_id AND l.is_main WHERE p.id = ?")
            .param(product).query().singleRow();
        long price = ((Number) row.get("price")).longValue();
        for (int i = 0; i < customers.size(); i++) {
            Instant at = ZonedDateTime.of(LocalDate.now(LONDON).minusDays(6L * (i + 1)), LocalTime.of(17, 0), LONDON).toInstant();
            UUID order = UUID.randomUUID();
            jdbc.sql("""
                INSERT INTO orders (id, business_id, customer_id, location_id, type, status, subtotal, total, currency, source, paid_at, completed_at, created_at)
                VALUES (?, ?, ?, ?, 'collection', 'completed', ?, ?, 'GBP', 'marketplace', ?, ?, ?)""")
                .params(order, biz, customers.get(i), row.get("loc"), price, price, Timestamp.from(at), Timestamp.from(at.plusSeconds(7200)),
                    Timestamp.from(at)).update();
            jdbc.sql("INSERT INTO order_line (order_id, product_id, name, qty, unit_price) VALUES (?, ?, ?, 1, ?)")
                .params(order, product, row.get("name"), price).update();
            jdbc.sql("INSERT INTO review (business_id, customer_id, order_id, rating, body, created_at) VALUES (?, ?, ?, ?, ?, ?)")
                .params(biz, customers.get(i), order, ratings[i], reviews[i], Timestamp.from(at.plusSeconds(86400))).update();
            jdbc.sql("INSERT INTO client (business_id, customer_id, name, phone) SELECT ?, id, name, phone FROM app_user WHERE id = ? ON CONFLICT DO NOTHING")
                .params(biz, customers.get(i)).update();
        }
        jdbc.sql("""
            UPDATE business SET rating_avg = (SELECT avg(rating) FROM review WHERE business_id = ?),
                                rating_count = (SELECT count(*) FROM review WHERE business_id = ?) WHERE id = ?""")
            .params(biz, biz, biz).update();
    }

    /** Keeps a drop taking orders: order by tomorrow 2pm, collect 6–8pm, half-hour slots. */
    private void ensureLiveDrop(UUID biz, String area) {
        int live = jdbc.sql("SELECT count(*) FROM food_drop WHERE business_id = ? AND status = 'live' AND order_cutoff > now()")
            .param(biz).query(Integer.class).single();
        if (live > 0) return;
        jdbc.sql("UPDATE food_drop SET status = 'closed' WHERE business_id = ? AND status = 'live'").param(biz).update();
        LocalDate day = LocalDate.now(LONDON).plusDays(1);
        Instant cutoff = ZonedDateTime.of(day, LocalTime.of(14, 0), LONDON).toInstant();
        Instant from = ZonedDateTime.of(day, LocalTime.of(18, 0), LONDON).toInstant();
        UUID loc = jdbc.sql("SELECT id FROM location WHERE business_id = ? AND is_main").param(biz).query(UUID.class).single();
        UUID drop = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO food_drop (id, business_id, location_id, title, description, drop_date, order_cutoff, collection_start, collection_end,
                                   currency, status, published_at)
            VALUES (?, ?, ?, 'This week''s menu', ?, ?, ?, ?, ?, 'GBP', 'live', now())""")
            .params(drop, biz, loc, "Cooked fresh on the day. Collect from " + area + ".", java.sql.Date.valueOf(day), Timestamp.from(cutoff), Timestamp.from(from), Timestamp.from(from.plusSeconds(7200))).update();
        int[] plates = {20, 15, 12, 8};
        List<UUID> products = jdbc.sql("SELECT id FROM product WHERE business_id = ? AND active ORDER BY sort_order").param(biz).query(UUID.class).list();
        for (int i = 0; i < products.size() && i < plates.length; i++) {
            jdbc.sql("INSERT INTO drop_item (drop_id, product_id, qty_total, qty_left) VALUES (?, ?, ?, ?)")
                .params(drop, products.get(i), plates[i], i == 0 ? 6 : plates[i]).update();
        }
        for (int s = 0; s < 4; s++) {
            Instant start = from.plusSeconds(1800L * s);
            jdbc.sql("INSERT INTO fulfilment_slot (drop_id, business_id, start_at, end_at, type, max_orders) VALUES (?, ?, ?, ?, 'collection', 15)")
                .params(drop, biz, Timestamp.from(start), Timestamp.from(start.plusSeconds(1800))).update();
        }
    }
}
