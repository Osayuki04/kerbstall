package com.plug.marketplace.app;

import com.plug.shared.error.ApiException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * What a customer wants to know before trusting a business they have never met: which checks Kerbstall has done,
 * how long they have been here, how much work they have finished and how many customers come back.
 * Only approved checks are listed, and the documents behind them are never shown.
 */
@Service
public class TrustService {

    /** One approved check: id_document, selfie, address, licence, food_registration, bank, phone or email. */
    public record Check(String type, String detail, Instant checkedAt) {}

    public record Trust(Instant memberSince, List<Check> checks, int bookingsDone, int ordersDone, int customers, int regulars,
                        String foodCouncil, Short hygieneRating) {}

    private final ProfileService profiles;
    private final JdbcClient jdbc;

    public TrustService(ProfileService profiles, JdbcClient jdbc) {
        this.profiles = profiles;
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public Trust trust(String idOrSlug) {
        var b = profiles.resolve(idOrSlug).filter(x -> x.isLive()).orElseThrow(() -> ApiException.notFound("Business"));
        UUID id = b.id();

        var row = jdbc.sql("SELECT created_at, food_reg_council, hygiene_rating FROM business WHERE id = ?").param(id).query().singleRow();
        Instant since = ((Timestamp) row.get("created_at")).toInstant();

        // The newest approved check of each kind, whether it was filed against the business or the owner's account.
        List<Check> checks = jdbc.sql("""
            SELECT DISTINCT ON (v.type) v.type, coalesce(v.details->>'kind', v.details->>'name') AS detail, coalesce(v.decided_at, v.updated_at) AS at
            FROM verification v
            WHERE v.status = 'approved' AND (v.business_id = ? OR (v.business_id IS NULL AND v.user_id = ?))
            ORDER BY v.type, coalesce(v.decided_at, v.updated_at) DESC""")
            .params(id, b.ownerId())
            .query((rs, i) -> new Check(rs.getString("type"), rs.getString("detail"), rs.getTimestamp("at").toInstant()))
            .list();

        int bookings = jdbc.sql("SELECT count(*) FROM appointment WHERE business_id = ? AND status = 'completed'").param(id).query(Integer.class).single();
        int orders = jdbc.sql("SELECT count(*) FROM orders WHERE business_id = ? AND status = 'completed'").param(id).query(Integer.class).single();
        var people = jdbc.sql("""
            SELECT count(*) AS customers, count(*) FILTER (WHERE n > 1) AS regulars FROM (
              SELECT customer_id, count(*) AS n FROM (
                SELECT customer_id FROM appointment WHERE business_id = ? AND status = 'completed' AND customer_id IS NOT NULL
                UNION ALL
                SELECT customer_id FROM orders WHERE business_id = ? AND status = 'completed' AND customer_id IS NOT NULL
              ) done GROUP BY customer_id
            ) per_customer""").params(id, id).query().singleRow();

        Object hygiene = row.get("hygiene_rating");
        return new Trust(since, checks, bookings, orders, ((Number) people.get("customers")).intValue(),
            ((Number) people.get("regulars")).intValue(), (String) row.get("food_reg_council"),
            hygiene == null ? null : ((Number) hygiene).shortValue());
    }
}
