package com.plug.marketplace.app;

import com.plug.booking.app.BookingQueries;
import com.plug.booking.app.BookingService;
import com.plug.business.app.Categories;
import com.plug.ordering.app.DropService;
import com.plug.ordering.app.OrderQueries;
import com.plug.shared.error.ApiException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Marketplace search over the {@code search_index} materialised view (refreshed every five minutes), with distance
 * from PostGIS and fuzzy text from pg_trgm. Cards carry what C08 and C09 show: photo, rating, area and distance,
 * "From £60", and when the business is next free (or, for cooks, the live drop's cut-off).
 */
@Service
public class SearchService {
    public static final double DEFAULT_RADIUS_KM = 8.0;
    public static final double MAX_RADIUS_KM = 80.0;
    static final double KM_PER_MILE = 1.609344;

    public record Query(String q, Double lat, Double lng, Double radiusKm, String country, String type, String category,
                        boolean availableToday, Long maxPrice, Double minRating, boolean mobile, String sort, String cursor, int limit) {}

    public record Card(UUID id, String slug, String name, String type, String tagline, List<String> categories, String coverUrl,
                       String logoUrl, BigDecimal rating, int ratingCount, boolean verified, String area, Integer distanceMeters,
                       String distanceLabel, Long fromPrice, String currency, String availability, Instant nextAvailable,
                       boolean mobile, boolean favourite) {}

    public record Results(List<Card> results, int total, String summary, String nextCursor) {}

    public record DropCard(UUID dropId, UUID businessId, String businessSlug, String businessName, String title, String coverUrl,
                           Instant orderCutoff, String label, int platesLeft, Long fromPrice, String currency, String distanceLabel,
                           LocalDate dropDate, Instant collectionStart, Instant collectionEnd, boolean delivery, String tagline,
                           BigDecimal rating, int ratingCount, boolean favourite) {}

    public record CategoryChip(String key, String label, String kind) {}

    public record Home(List<CategoryChip> categories, List<DropCard> foodToday, List<Card> bookAgain, List<Card> nearYou,
                       List<Card> topRated) {}

    private record Row(UUID id, String slug, String name, String type, List<String> categories, String country, String currency,
                       BigDecimal rating, int ratingCount, String cover, String logo, boolean verified, String area, String city,
                       boolean mobile, Long fromPrice, Double distance, String timezone) {}

    private final JdbcClient jdbc;
    private final BookingService bookings;
    private final BookingQueries bookingQueries;
    private final OrderQueries orderQueries;
    private final DropService drops;
    private final SocialService social;
    private final Clock clock;

    public SearchService(JdbcClient jdbc, BookingService bookings, BookingQueries bookingQueries, OrderQueries orderQueries,
                         DropService drops, SocialService social, Clock clock) {
        this.jdbc = jdbc;
        this.bookings = bookings;
        this.bookingQueries = bookingQueries;
        this.orderQueries = orderQueries;
        this.drops = drops;
        this.social = social;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public Results search(Query in, UUID viewer) {
        String q = in.q() == null || in.q().isBlank() ? null : in.q().strip().toLowerCase(Locale.ROOT);
        if (q != null && q.length() > 80) throw ApiException.badRequest("query-too-long", "Search for something shorter");
        if (in.category() != null && !Categories.BY_KEY.containsKey(in.category())) throw ApiException.badRequest("bad-category", "Unknown category");
        boolean located = in.lat() != null && in.lng() != null;
        double radiusKm = Math.min(in.radiusKm() == null ? DEFAULT_RADIUS_KM : in.radiusKm(), MAX_RADIUS_KM);
        int limit = Math.min(Math.max(in.limit(), 1), 50);
        int offset = decodeOffset(in.cursor());
        String sort = in.sort() == null ? "recommended" : in.sort();

        // "Today" needs the live availability check, so it filters a wider candidate set in memory.
        int fetch = in.availableToday() ? 200 : limit + 1;
        int skip = in.availableToday() ? 0 : offset;
        List<Row> rows = query(q, located ? in.lat() : null, located ? in.lng() : null, located ? radiusKm * 1000 : null, in.country(),
            in.type(), in.category(), in.maxPrice(), in.minRating(), in.mobile(), sort, fetch, skip);
        int total = count(q, located ? in.lat() : null, located ? in.lng() : null, located ? radiusKm * 1000 : null, in.country(),
            in.type(), in.category(), in.maxPrice(), in.minRating(), in.mobile());

        List<Card> cards = cards(rows, viewer);
        String next;
        if (in.availableToday()) {
            cards = cards.stream().filter(c -> c.nextAvailable() != null && isToday(c.nextAvailable(), zoneOf(rows, c.id()))).toList();
            total = cards.size();
            next = offset + limit < cards.size() ? encodeOffset(offset + limit) : null;
            cards = cards.subList(Math.min(offset, cards.size()), Math.min(offset + limit, cards.size()));
        } else {
            next = cards.size() > limit ? encodeOffset(offset + limit) : null;
            if (cards.size() > limit) cards = cards.subList(0, limit);
        }
        String summary = total + (total == 1 ? " result" : " results") + (located ? " within " + radiusLabel(radiusKm, in.country()) : "");
        return new Results(cards, total, summary, next);
    }

    private static final String WHERE = """
        WHERE (CAST(:country AS text) IS NULL OR country = CAST(:country AS text))
          AND (CAST(:type AS text) IS NULL OR type = CAST(:type AS text) OR type = 'mixed')
          AND (CAST(:cat AS text) IS NULL OR CAST(:cat AS text) = ANY(categories))
          AND (CAST(:q AS text) IS NULL OR document LIKE '%' || CAST(:q AS text) || '%' OR name % CAST(:q AS text)
               OR CAST(:q AS text) <% document)
          AND (CAST(:minRating AS numeric) IS NULL OR rating_avg >= CAST(:minRating AS numeric))
          AND (CAST(:maxPrice AS bigint) IS NULL OR from_price <= CAST(:maxPrice AS bigint))
          AND (NOT CAST(:mobile AS boolean) OR mobile)
          AND (CAST(:lat AS double precision) IS NULL
               OR ST_DWithin(geog, ST_SetSRID(ST_MakePoint(CAST(:lng AS double precision), CAST(:lat AS double precision)), 4326)::geography,
                             CAST(:radius AS double precision)))
        """;

    private List<Row> query(String q, Double lat, Double lng, Double radius, String country, String type, String cat, Long maxPrice,
                            Double minRating, boolean mobile, String sort, int limit, int offset) {
        String order = switch (sort) {
            case "distance" -> "dist NULLS LAST, rating_avg DESC";
            case "rating" -> "rating_avg DESC, rating_count DESC";
            case "price" -> "from_price NULLS LAST, rating_avg DESC";
            case "new" -> "created_at DESC";
            default -> "rel DESC, (rating_avg * ln(rating_count + 2)) / (1 + COALESCE(dist, 0) / 3000.0) DESC";
        };
        return jdbc.sql("""
            SELECT * FROM (SELECT business_id, slug, name, type, categories, country, currency, rating_avg, rating_count, cover_url, logo_url, verified,
                   area_label, city, mobile, from_price, timezone, created_at,
                   CASE WHEN CAST(:lat AS double precision) IS NULL THEN NULL
                        ELSE ST_Distance(geog, ST_SetSRID(ST_MakePoint(CAST(:lng AS double precision), CAST(:lat AS double precision)), 4326)::geography) END AS dist,
                   CASE WHEN CAST(:q AS text) IS NULL THEN 0
                        ELSE GREATEST(similarity(name, CAST(:q AS text)), word_similarity(CAST(:q AS text), document)) END AS rel
            FROM search_index
            """ + WHERE + ") ranked ORDER BY " + order + ", business_id LIMIT :limit OFFSET :offset")
            .param("q", q).param("lat", lat).param("lng", lng).param("radius", radius).param("country", country).param("type", type)
            .param("cat", cat).param("maxPrice", maxPrice).param("minRating", minRating == null ? null : BigDecimal.valueOf(minRating))
            .param("mobile", mobile).param("limit", limit).param("offset", offset)
            .query((rs, i) -> new Row(rs.getObject("business_id", UUID.class), rs.getString("slug"), rs.getString("name"), rs.getString("type"),
                List.of((String[]) rs.getArray("categories").getArray()), rs.getString("country"), rs.getString("currency"),
                rs.getBigDecimal("rating_avg"), rs.getInt("rating_count"), rs.getString("cover_url"), rs.getString("logo_url"),
                rs.getBoolean("verified"), rs.getString("area_label"), rs.getString("city"), rs.getBoolean("mobile"),
                (Long) rs.getObject("from_price"), (Double) rs.getObject("dist"), rs.getString("timezone")))
            .list();
    }

    private int count(String q, Double lat, Double lng, Double radius, String country, String type, String cat, Long maxPrice,
                      Double minRating, boolean mobile) {
        return jdbc.sql("SELECT count(*) FROM search_index " + WHERE)
            .param("q", q).param("lat", lat).param("lng", lng).param("radius", radius).param("country", country).param("type", type)
            .param("cat", cat).param("maxPrice", maxPrice).param("minRating", minRating == null ? null : BigDecimal.valueOf(minRating))
            .param("mobile", mobile).query(Integer.class).single();
    }

    private List<Card> cards(List<Row> rows, UUID viewer) {
        Set<UUID> favs = social.favouriteAmong(viewer, rows.stream().map(Row::id).toList());
        List<Card> out = new ArrayList<>();
        for (Row r : rows) {
            ZoneId zone = ZoneId.of(r.timezone());
            String availability = null;
            Instant next = null;
            if (!"food".equals(r.type())) {
                next = bookings.nextAvailable(r.id()).orElse(null);
                availability = next == null ? null : availabilityLabel(next, zone, clock);
            }
            if (availability == null && ("food".equals(r.type()) || "mixed".equals(r.type()))) {
                availability = drops.live(r.id()).stream().filter(DropService.DropView::takingOrders).findFirst()
                    .map(d -> dropLabel(d, zone)).orElse(null);
            }
            out.add(new Card(r.id(), r.slug(), r.name(), r.type(), Categories.tagline(r.categories()), r.categories(), r.cover(), r.logo(),
                r.rating(), r.ratingCount(), r.verified(), r.area() != null ? r.area() : r.city(),
                r.distance() == null ? null : (int) Math.round(r.distance()), distanceLabel(r.distance(), r.country()), r.fromPrice(),
                r.currency(), availability, next, r.mobile(), favs.contains(r.id())));
        }
        return out;
    }

    private static ZoneId zoneOf(List<Row> rows, UUID id) {
        return rows.stream().filter(r -> r.id().equals(id)).findFirst().map(r -> ZoneId.of(r.timezone())).orElse(ZoneId.of("Europe/London"));
    }

    private boolean isToday(Instant t, ZoneId zone) { return t.atZone(zone).toLocalDate().equals(LocalDate.now(clock.withZone(zone))); }

    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("h:mma", Locale.UK);
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("EEE", Locale.UK);

    /** "Available today", "Tomorrow, 10:00am", "Fri, 10:00am". */
    static String availabilityLabel(Instant next, ZoneId zone, Clock clock) {
        LocalDate today = LocalDate.now(clock.withZone(zone));
        var t = next.atZone(zone);
        if (t.toLocalDate().equals(today)) return "Available today";
        String time = TIME.format(t).toLowerCase(Locale.ROOT);
        if (t.toLocalDate().equals(today.plusDays(1))) return "Tomorrow, " + time;
        return DAY.format(t) + ", " + time;
    }

    /** "Order by 2pm · collect 6–8pm" (the first am/pm is dropped only when both times share it). */
    static String dropLabel(DropService.DropView d, ZoneId zone) {
        String from = short12(d.collectionStart(), zone);
        String to = short12(d.collectionEnd(), zone);
        if (from.substring(from.length() - 2).equals(to.substring(to.length() - 2))) from = from.substring(0, from.length() - 2);
        return "Order by " + short12(d.orderCutoff(), zone) + " · collect " + from + "–" + to;
    }

    private static String short12(Instant t, ZoneId zone) {
        var z = t.atZone(zone);
        int h = z.getHour() % 12 == 0 ? 12 : z.getHour() % 12;
        return h + (z.getMinute() == 0 ? "" : String.format(":%02d", z.getMinute())) + (z.getHour() < 12 ? "am" : "pm");
    }

    static String distanceLabel(Double meters, String country) {
        if (meters == null) return null;
        if ("GB".equals(country)) {
            double mi = meters / 1000 / KM_PER_MILE;
            return mi < 0.1 ? "0.1 mi" : String.format(Locale.UK, "%.1f mi", mi);
        }
        double km = meters / 1000;
        return km < 0.1 ? "0.1 km" : String.format(Locale.UK, "%.1f km", km);
    }

    static String radiusLabel(double km, String country) {
        if (country == null || "GB".equals(country)) {
            long mi = Math.round(km / KM_PER_MILE);
            return mi + (mi == 1 ? " mile" : " miles");
        }
        return Math.round(km) + " km";
    }

    private static String encodeOffset(int o) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(("o:" + o).getBytes(StandardCharsets.UTF_8));
    }

    private static int decodeOffset(String c) {
        if (c == null || c.isBlank()) return 0;
        try {
            String s = new String(Base64.getUrlDecoder().decode(c), StandardCharsets.UTF_8);
            return Math.max(0, Integer.parseInt(s.substring(2)));
        } catch (RuntimeException e) {
            throw ApiException.badRequest("bad-cursor", "The cursor is not valid");
        }
    }

    // ---- Food near you (C25) ----

    /**
     * Drops taking orders near a point, soonest cutoff first. day: today, tomorrow or null for any day (each
     * judged in the cook's own timezone). fulfilment: collection, delivery or null for either.
     */
    @Transactional(readOnly = true)
    public List<DropCard> food(UUID viewer, Double lat, Double lng, String country, String day, String fulfilment) {
        List<DropCard> food = new ArrayList<>();
        var cooks = query(null, lat, lng, lat == null ? null : 15000.0, country, "food", null, null, null, false, "distance", 40, 0);
        Set<UUID> favs = viewer == null ? Set.of() : social.favouriteAmong(viewer, cooks.stream().map(Row::id).toList());
        for (Row r : cooks) {
            ZoneId zone = ZoneId.of(r.timezone());
            LocalDate today = LocalDate.now(clock.withZone(zone));
            for (DropService.DropView d : drops.live(r.id())) {
                if (!d.takingOrders()) continue;
                if ("today".equals(day) && !d.dropDate().equals(today)) continue;
                if ("tomorrow".equals(day) && !d.dropDate().equals(today.plusDays(1))) continue;
                if ("delivery".equals(fulfilment) && !d.deliveryEnabled()) continue;
                if ("collection".equals(fulfilment) && d.slots().stream().noneMatch(sl -> !"delivery".equals(sl.type()))) continue;
                int left = d.items().stream().mapToInt(DropService.DropItemView::qtyLeft).sum();
                Long from = d.items().stream().map(DropService.DropItemView::price).min(Long::compare).orElse(null);
                food.add(new DropCard(d.id(), r.id(), r.slug(), r.name(), d.title(), d.coverUrl() != null ? d.coverUrl() : r.cover(),
                    d.orderCutoff(), dropLabel(d, zone), left, from, d.currency(), distanceLabel(r.distance(), r.country()),
                    d.dropDate(), d.collectionStart(), d.collectionEnd(), d.deliveryEnabled(), Categories.tagline(r.categories()),
                    r.rating(), r.ratingCount(), favs.contains(r.id())));
            }
        }
        food.sort(java.util.Comparator.comparing(DropCard::orderCutoff));
        return food;
    }

    // ---- Home (C08) ----

    @Transactional(readOnly = true)
    public Home home(UUID viewer, Double lat, Double lng, String country, List<String> interests) {
        List<CategoryChip> chips = new ArrayList<>();
        Set<String> first = new LinkedHashSet<>(interests == null ? List.of() : interests);
        first.forEach(k -> { var c = Categories.BY_KEY.get(k); if (c != null) chips.add(new CategoryChip(c.key(), c.label(), c.kind())); });
        Categories.ALL.stream().filter(c -> !first.contains(c.key())).forEach(c -> chips.add(new CategoryChip(c.key(), c.label(), c.kind())));

        Query near = new Query(null, lat, lng, 15.0, country, null, null, false, null, null, false, "recommended", null, 10);
        List<Card> nearYou = search(near, viewer).results();
        List<Card> topRated = search(new Query(null, lat, lng, 40.0, country, null, null, false, null, 4.5, false, "rating", null, 10), viewer).results();

        List<DropCard> food = food(viewer, lat, lng, country, "today", null);

        List<Card> again = List.of();
        if (viewer != null) {
            Set<UUID> ids = new LinkedHashSet<>();
            bookingQueries.mine(viewer, false).forEach(b -> ids.add(b.business().id()));
            orderQueries.mine(viewer).forEach(o -> ids.add(o.business().id()));
            if (!ids.isEmpty()) again = byIds(List.copyOf(ids).subList(0, Math.min(ids.size(), 10)), viewer, lat, lng);
        }
        return new Home(chips, food.size() > 10 ? food.subList(0, 10) : food, again, nearYou, topRated);
    }

    /** Cards for given businesses, in the given order (C23 saved, "Book again"). Businesses no longer live are left out. */
    @Transactional(readOnly = true)
    public List<Card> byIds(List<UUID> ids, UUID viewer, Double lat, Double lng) {
        if (ids.isEmpty()) return List.of();
        List<Row> rows = jdbc.sql("""
            SELECT business_id, slug, name, type, categories, country, currency, rating_avg, rating_count, cover_url, logo_url, verified,
                   area_label, city, mobile, from_price, timezone, created_at,
                   CASE WHEN CAST(:lat AS double precision) IS NULL THEN NULL
                        ELSE ST_Distance(geog, ST_SetSRID(ST_MakePoint(CAST(:lng AS double precision), CAST(:lat AS double precision)), 4326)::geography) END AS dist
            FROM search_index WHERE business_id IN (:ids)""")
            .param("ids", ids).param("lat", lat).param("lng", lng)
            .query((rs, i) -> new Row(rs.getObject("business_id", UUID.class), rs.getString("slug"), rs.getString("name"), rs.getString("type"),
                List.of((String[]) rs.getArray("categories").getArray()), rs.getString("country"), rs.getString("currency"),
                rs.getBigDecimal("rating_avg"), rs.getInt("rating_count"), rs.getString("cover_url"), rs.getString("logo_url"),
                rs.getBoolean("verified"), rs.getString("area_label"), rs.getString("city"), rs.getBoolean("mobile"),
                (Long) rs.getObject("from_price"), (Double) rs.getObject("dist"), rs.getString("timezone")))
            .list();
        List<Row> ordered = ids.stream().flatMap(id -> rows.stream().filter(r -> r.id().equals(id))).toList();
        return cards(ordered, viewer);
    }

    /** Refreshes the search view; run every five minutes and when a business goes live or changes. */
    public void refresh() {
        jdbc.sql("REFRESH MATERIALIZED VIEW CONCURRENTLY search_index").update();
    }
}
