package com.plug.seed;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * The track record a real student business would have built up: when it joined, the checks it passed for its trade
 * (a DBS check for the tutor, a Level 3 qualification for the trainer, council registration for the cooks) and the
 * bookings and orders it has finished, with some customers coming back. Runs every start and only fills what is missing.
 */
final class DemoHistory {

    /** Checks beyond ID, selfie and bank that each trade is expected to show: type and what was checked. */
    static final Map<String, List<String[]>> CHECKS = Map.ofEntries(
        Map.entry("ivyhair", List.<String[]>of(new String[] {"licence", "Level 2 Hairdressing NVQ"})),
        Map.entry("curlhouse", List.<String[]>of(new String[] {"licence", "Level 2 Hairdressing NVQ"})),
        Map.entry("sharplines", List.<String[]>of(new String[] {"licence", "Level 2 Barbering NVQ"})),
        Map.entry("fadefactory", List.<String[]>of(new String[] {"licence", "Level 2 Barbering NVQ"})),
        Map.entry("glosstheory", List.<String[]>of(new String[] {"licence", "Gel and BIAB nails training certificate"})),
        Map.entry("lashedbyzara", List.<String[]>of(new String[] {"licence", "Lash extensions training certificate"})),
        Map.entry("theglowroom", List.<String[]>of(new String[] {"licence", "Level 2 Beauty Therapy NVQ"})),
        Map.entry("topmarkstutoring", List.<String[]>of(new String[] {"licence", "Enhanced DBS check"})),
        Map.entry("liftlab", List.<String[]>of(new String[] {"licence", "Level 3 Personal Training qualification"}, new String[] {"licence", "Public liability insurance"})),
        Map.entry("framebytobi", List.<String[]>of(new String[] {"licence", "Public liability insurance"})),
        Map.entry("fixitcampus", List.<String[]>of(new String[] {"licence", "Public liability insurance"})),
        Map.entry("mamats", List.<String[]>of(new String[] {"food_registration", "Birmingham City Council"})),
        Map.entry("prepbydami", List.<String[]>of(new String[] {"food_registration", "Birmingham City Council"})),
        Map.entry("crumbandco", List.<String[]>of(new String[] {"food_registration", "Birmingham City Council"})),
        Map.entry("sugarrushbakes", List.<String[]>of(new String[] {"food_registration", "Nottingham City Council"})),
        Map.entry("spiceroute", List.<String[]>of(new String[] {"food_registration", "Camden Council"})));

    private final JdbcClient jdbc;

    DemoHistory(JdbcClient jdbc) { this.jdbc = jdbc; }

    void run(List<String> slugs) {
        List<UUID> customers = jdbc.sql("SELECT DISTINCT customer_id FROM review WHERE customer_id IS NOT NULL ORDER BY customer_id")
            .query(UUID.class).list();
        if (customers.isEmpty()) return;
        for (String slug : slugs) {
            var rows = jdbc.sql("SELECT id, owner_id FROM business WHERE slug = ?").param(slug).query().listOfRows();
            if (rows.isEmpty()) continue;
            var biz = rows.get(0);
            UUID id = (UUID) biz.get("id");
            UUID owner = (UUID) biz.get("owner_id");
            Random rnd = new Random(slug.hashCode());

            // Joined between four and eighteen months ago, the first time this runs.
            int months = 4 + rnd.nextInt(15);
            jdbc.sql("UPDATE business SET created_at = now() - make_interval(months => ?), verified_at = now() - make_interval(months => ?) + interval '6 days' "
                    + "WHERE id = ? AND created_at > now() - interval '60 days'")
                .params(months, months, id).update();
            Instant since = ((Timestamp) jdbc.sql("SELECT created_at FROM business WHERE id = ?").param(id).query().singleRow().get("created_at")).toInstant();

            jdbc.sql("""
                INSERT INTO verification (user_id, business_id, type, status, provider, decided_at)
                SELECT ?, ?, 'address', 'approved', 'seed', ? WHERE NOT EXISTS (SELECT 1 FROM verification WHERE business_id = ? AND type = 'address')""")
                .params(owner, id, Timestamp.from(since.plus(Duration.ofDays(5))), id).update();
            for (String[] c : CHECKS.getOrDefault(slug, List.of())) {
                jdbc.sql("""
                    INSERT INTO verification (user_id, business_id, type, status, provider, details, decided_at)
                    SELECT ?, ?, ?, 'approved', 'seed', jsonb_build_object('kind', ?::text), ?
                    WHERE NOT EXISTS (SELECT 1 FROM verification WHERE business_id = ? AND type = ? AND details->>'kind' = ?)""")
                    .params(owner, id, c[0], c[1], Timestamp.from(since.plus(Duration.ofDays(6))), id, c[0], c[1]).update();
                if (c[0].equals("food_registration")) {
                    jdbc.sql("UPDATE business SET food_reg_council = ?, food_reg_number = coalesce(food_reg_number, ?) WHERE id = ?")
                        .params(c[1], "FR-" + Math.abs(slug.hashCode() % 90000 + 10000), id).update();
                }
            }

            int target = 18 + rnd.nextInt(60);
            boolean books = jdbc.sql("SELECT count(*) FROM service WHERE business_id = ?").param(id).query(Integer.class).single() > 0;
            if (books) visits(id, since, target, customers, rnd);
            else orders(id, since, target, customers, rnd);
        }
    }

    /** Finished appointments spread since the business joined; a third of them by customers who came back. */
    private void visits(UUID biz, Instant since, int target, List<UUID> customers, Random rnd) {
        int have = jdbc.sql("SELECT count(*) FROM appointment WHERE business_id = ? AND status = 'completed'").param(biz).query(Integer.class).single();
        if (have >= target) return;
        var found = jdbc.sql("SELECT l.id AS loc, s.id AS staff FROM location l JOIN staff s ON s.business_id = l.business_id WHERE l.business_id = ? AND l.is_main LIMIT 1")
            .param(biz).query().listOfRows();
        if (found.isEmpty()) return;
        var ids = found.get(0);
        var services = jdbc.sql("SELECT id, duration_min, price FROM service WHERE business_id = ? ORDER BY sort_order").param(biz).query().listOfRows();
        List<UUID> regulars = customers.subList(0, Math.min(customers.size(), 3 + rnd.nextInt(4)));
        for (int i = have; i < target; i++) {
            var sv = services.get(rnd.nextInt(services.size()));
            UUID who = rnd.nextInt(3) == 0 ? regulars.get(rnd.nextInt(regulars.size())) : customers.get(rnd.nextInt(customers.size()));
            Instant start = when(since, rnd, LocalTime.of(10 + rnd.nextInt(7), 0));
            int minutes = ((Number) sv.get("duration_min")).intValue();
            long price = ((Number) sv.get("price")).longValue();
            jdbc.sql("""
                INSERT INTO appointment (id, business_id, location_id, staff_id, customer_id, service_id, start_at, end_at, status, price,
                                         amount_paid, currency, source, confirmed_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?, 'GBP', 'marketplace', ?)""")
                .params(UUID.randomUUID(), biz, ids.get("loc"), ids.get("staff"), who, sv.get("id"),
                    Timestamp.from(start), Timestamp.from(start.plusSeconds(minutes * 60L)), price, price, Timestamp.from(start.minus(Duration.ofDays(2))))
                .update();
            client(biz, who);
        }
    }

    /** Finished collection orders for businesses that sell rather than book. */
    private void orders(UUID biz, Instant since, int target, List<UUID> customers, Random rnd) {
        int have = jdbc.sql("SELECT count(*) FROM orders WHERE business_id = ? AND status = 'completed'").param(biz).query(Integer.class).single();
        if (have >= target) return;
        var loc = jdbc.sql("SELECT id FROM location WHERE business_id = ? AND is_main LIMIT 1").param(biz).query(UUID.class).optional();
        var products = jdbc.sql("SELECT id, name, price FROM product WHERE business_id = ? ORDER BY sort_order").param(biz).query().listOfRows();
        if (loc.isEmpty() || products.isEmpty()) return;
        List<UUID> regulars = customers.subList(0, Math.min(customers.size(), 3 + rnd.nextInt(5)));
        for (int i = have; i < target; i++) {
            var p = products.get(rnd.nextInt(products.size()));
            UUID who = rnd.nextInt(3) == 0 ? regulars.get(rnd.nextInt(regulars.size())) : customers.get(rnd.nextInt(customers.size()));
            Instant at = when(since, rnd, LocalTime.of(12 + rnd.nextInt(7), 0));
            int qty = 1 + rnd.nextInt(2);
            long price = ((Number) p.get("price")).longValue();
            UUID order = UUID.randomUUID();
            jdbc.sql("""
                INSERT INTO orders (id, business_id, customer_id, location_id, type, status, subtotal, total, currency, source, paid_at, completed_at, created_at)
                VALUES (?, ?, ?, ?, 'collection', 'completed', ?, ?, 'GBP', 'marketplace', ?, ?, ?)""")
                .params(order, biz, who, loc.get(), price * qty, price * qty, Timestamp.from(at), Timestamp.from(at.plusSeconds(7200)), Timestamp.from(at))
                .update();
            jdbc.sql("INSERT INTO order_line (order_id, product_id, name, qty, unit_price) VALUES (?, ?, ?, ?, ?)")
                .params(order, p.get("id"), p.get("name"), qty, price).update();
            client(biz, who);
        }
    }

    /** A day between joining and two weeks ago, at the given time. */
    private static Instant when(Instant since, Random rnd, LocalTime at) {
        LocalDate first = since.atZone(DemoSeed.LONDON).toLocalDate().plusDays(7);
        LocalDate last = LocalDate.now(DemoSeed.LONDON).minusDays(14);
        long span = Math.max(1, last.toEpochDay() - first.toEpochDay());
        LocalDate day = first.plusDays((long) (rnd.nextDouble() * span));
        return ZonedDateTime.of(day, at, DemoSeed.LONDON).toInstant();
    }

    private void client(UUID biz, UUID who) {
        jdbc.sql("INSERT INTO client (business_id, customer_id, name, phone) SELECT ?, id, name, phone FROM app_user WHERE id = ? ON CONFLICT DO NOTHING")
            .params(biz, who).update();
    }
}
