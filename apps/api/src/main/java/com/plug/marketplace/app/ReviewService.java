package com.plug.marketplace.app;

import com.plug.booking.app.BookingQueries;
import com.plug.business.app.BusinessService;
import com.plug.identity.app.UserService;
import com.plug.marketplace.domain.Review;
import com.plug.marketplace.domain.ReviewRepository;
import com.plug.ordering.app.OrderQueries;
import com.plug.shared.error.ApiException;
import com.plug.shared.text.Names;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.Limit;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** C18 leave a review, B21/B22 reviews and replies, and the rating shown everywhere. */
@Service
public class ReviewService {
    public record ReviewView(UUID id, int rating, String body, List<String> photos, String author, String initials,
                             String about, String reply, Instant repliedAt, Instant createdAt) {}

    public record Summary(BigDecimal average, int count, Map<Integer, Integer> stars) {}

    public record Page(Summary summary, List<ReviewView> reviews, String nextCursor) {}

    public record NewReview(UUID appointmentId, UUID orderId, int rating, String body, List<String> photos) {}

    private final ReviewRepository reviews;
    private final BookingQueries bookings;
    private final OrderQueries orders;
    private final BusinessService businesses;
    private final UserService users;
    private final JdbcClient jdbc;

    public ReviewService(ReviewRepository reviews, BookingQueries bookings, OrderQueries orders, BusinessService businesses,
                         UserService users, JdbcClient jdbc) {
        this.reviews = reviews;
        this.bookings = bookings;
        this.orders = orders;
        this.businesses = businesses;
        this.users = users;
        this.jdbc = jdbc;
    }

    @Transactional
    public ReviewView create(UUID customerId, NewReview in) {
        if ((in.appointmentId() == null) == (in.orderId() == null)) throw ApiException.badRequest("review-target", "Review one booking or one order");
        if (in.rating() < 1 || in.rating() > 5) throw ApiException.badRequest("bad-rating", "Choose 1 to 5 stars");
        if (in.body() != null && in.body().length() > 1500) throw ApiException.badRequest("review-too-long", "Keep it under 1,500 characters");
        if (in.photos() != null && in.photos().size() > 4) throw ApiException.badRequest("too-many-photos", "Add up to 4 photos");
        UUID businessId;
        if (in.appointmentId() != null) {
            var facts = bookings.reviewable(in.appointmentId(), customerId)
                .orElseThrow(() -> ApiException.unprocessable("not-reviewable", "You can review a booking after the visit"));
            businessId = (UUID) facts.get("businessId");
            if (reviews.findByAppointmentId(in.appointmentId()).isPresent()) throw ApiException.conflict("already-reviewed", "You've already reviewed this visit");
        } else {
            var o = orders.forCustomer(in.orderId(), customerId);
            if (!"completed".equals(o.status())) throw ApiException.unprocessable("not-reviewable", "You can review an order once you have it");
            businessId = o.business().id();
            if (reviews.findByOrderId(in.orderId()).isPresent()) throw ApiException.conflict("already-reviewed", "You've already reviewed this order");
        }
        Review r = new Review();
        r.businessId = businessId;
        r.customerId = customerId;
        r.appointmentId = in.appointmentId();
        r.orderId = in.orderId();
        r.rating = (short) in.rating();
        r.body = in.body() == null || in.body().isBlank() ? null : in.body().strip();
        r.photos = in.photos() == null ? new ArrayList<>() : new ArrayList<>(in.photos());
        reviews.saveAndFlush(r);
        recalculate(businessId);
        return views(List.of(r)).getFirst();
    }

    @Transactional
    public ReviewView reply(UUID businessId, UUID reviewId, String text) {
        Review r = reviews.findById(reviewId).filter(x -> x.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Review"));
        if (text == null || text.isBlank()) {
            r.reply = null;
            r.repliedAt = null;
        } else {
            if (text.length() > 1000) throw ApiException.badRequest("reply-too-long", "Keep replies under 1,000 characters");
            r.reply = text.strip();
            r.repliedAt = Instant.now();
        }
        return views(List.of(r)).getFirst();
    }

    /** Admin moderation. */
    @Transactional
    public void setHidden(UUID reviewId, boolean hidden) {
        Review r = reviews.findById(reviewId).orElseThrow(() -> ApiException.notFound("Review"));
        r.hidden = hidden;
        reviews.flush();
        recalculate(r.businessId);
    }

    private void recalculate(UUID businessId) {
        var row = jdbc.sql("SELECT COALESCE(avg(rating), 0) AS a, count(*) AS n FROM review WHERE business_id = :b AND NOT hidden")
            .param("b", businessId).query().singleRow();
        businesses.updateRating(businessId, new BigDecimal(row.get("a").toString()).setScale(2, RoundingMode.HALF_UP), ((Number) row.get("n")).intValue());
    }

    @Transactional(readOnly = true)
    public Summary summary(UUID businessId) {
        Map<Integer, Integer> stars = new LinkedHashMap<>();
        for (int s = 5; s >= 1; s--) stars.put(s, 0);
        jdbc.sql("SELECT rating, count(*) FROM review WHERE business_id = :b AND NOT hidden GROUP BY rating").param("b", businessId)
            .query((rs, i) -> stars.put(rs.getInt(1), rs.getInt(2))).list();
        int count = stars.values().stream().mapToInt(Integer::intValue).sum();
        double total = stars.entrySet().stream().mapToDouble(e -> e.getKey() * e.getValue()).sum();
        return new Summary(count == 0 ? BigDecimal.ZERO : BigDecimal.valueOf(total / count).setScale(1, RoundingMode.HALF_UP), count, stars);
    }

    @Transactional(readOnly = true)
    public Page page(UUID businessId, String cursor, int limit) {
        int n = Math.min(Math.max(limit, 1), 50);
        var c = com.plug.shared.web.CursorPage.Cursor.decode(cursor);
        List<Review> rows = reviews.page(businessId, c == null ? Instant.now().plusSeconds(60) : c.at(),
            c == null ? new UUID(Long.MAX_VALUE, Long.MAX_VALUE) : c.id(), Limit.of(n + 1));
        var p = com.plug.shared.web.CursorPage.of(rows, n, r -> new com.plug.shared.web.CursorPage.Cursor(r.createdAt, r.id));
        return new Page(summary(businessId), views(p.items()), p.nextCursor());
    }

    @Transactional(readOnly = true)
    public List<ReviewView> mine(UUID customerId) { return views(reviews.findByCustomerIdOrderByCreatedAtDesc(customerId)); }

    private List<ReviewView> views(List<Review> list) {
        var people = users.contacts(list.stream().map(r -> r.customerId).toList());
        var services = bookings.serviceNames(list.stream().map(r -> r.appointmentId).filter(java.util.Objects::nonNull).toList());
        List<ReviewView> out = new ArrayList<>();
        for (Review r : list) {
            var u = people.get(r.customerId);
            String name = u == null || u.name() == null ? "Kerbstall customer" : shortName(u.name());
            String about = r.appointmentId == null ? "Order" : services.get(r.appointmentId);
            out.add(new ReviewView(r.id, r.rating, r.body, r.photos, name, Names.initials(name), about, r.reply, r.repliedAt, r.createdAt));
        }
        return out;
    }

    /** "Maya Johnson" -> "Maya J." */
    static String shortName(String full) {
        String[] p = full.trim().split("\\s+");
        return p.length == 1 ? p[0] : p[0] + " " + p[p.length - 1].charAt(0) + ".";
    }
}
