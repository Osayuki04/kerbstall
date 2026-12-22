package com.plug.admin.app;

import com.plug.business.app.BusinessDirectory;
import com.plug.business.app.BusinessService;
import com.plug.identity.app.VerificationService;
import com.plug.marketplace.app.ReportService;
import com.plug.marketplace.app.ReviewService;
import com.plug.payments.app.PaymentService;
import com.plug.shared.error.ApiException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The /admin console: verification queue, reports, suspensions and review moderation. Every action is audited. */
@Service
public class AdminService {
    public static final Set<String> DECISIONS = Set.of("approved", "rejected", "needs_info");

    public record Overview(int verificationsWaiting, int reportsOpen, int businessesInReview, int businessesLive, int businessesSuspended) {}

    public record AuditEntry(UUID id, UUID adminId, String action, String targetType, UUID targetId, String notes, Instant createdAt) {}

    public record BusinessRow(UUID id, String name, String slug, String type, String country, String status, String plan,
                              boolean verified, java.math.BigDecimal rating, int reviews, Instant createdAt) {}

    private final VerificationService verifications;
    private final ReportService reports;
    private final ReviewService reviews;
    private final BusinessService businesses;
    private final BusinessDirectory directory;
    private final PaymentService payments;
    private final JdbcClient jdbc;

    public AdminService(VerificationService verifications, ReportService reports, ReviewService reviews, BusinessService businesses,
                        BusinessDirectory directory, PaymentService payments, JdbcClient jdbc) {
        this.payments = payments;
        this.verifications = verifications;
        this.reports = reports;
        this.reviews = reviews;
        this.businesses = businesses;
        this.directory = directory;
        this.jdbc = jdbc;
    }

    private void audit(UUID adminId, String action, String targetType, UUID targetId, String notes) {
        jdbc.sql("INSERT INTO admin_audit (admin_id, action, target_type, target_id, notes) VALUES (:a, :ac, :t, :id, :n)")
            .param("a", adminId).param("ac", action).param("t", targetType).param("id", targetId).param("n", notes).update();
    }

    public Overview overview() {
        int waiting = verifications.queue(1000).size();
        int open = reports.open().size();
        return new Overview(waiting, open, directory.search("in_review", null, 200).size(), directory.live().size(),
            directory.search("suspended", null, 200).size());
    }

    // ---- verification ----

    public List<VerificationService.QueueItem> queue() { return verifications.queue(100); }

    @Transactional
    public VerificationService.VerificationView decide(UUID adminId, UUID verificationId, String decision, String notes) {
        if (!DECISIONS.contains(decision)) throw ApiException.badRequest("bad-decision", "Use approved, rejected or needs_info");
        if (!"approved".equals(decision) && (notes == null || notes.isBlank())) {
            throw ApiException.badRequest("notes-required", "Tell the business what to fix");
        }
        var v = verifications.decide(verificationId, decision, notes, adminId);
        audit(adminId, "verification." + decision, "verification", verificationId, notes);
        return v;
    }

    // ---- businesses ----

    public List<BusinessRow> businesses(String status, String q) {
        if (status != null && !Set.of("draft", "in_review", "live", "suspended").contains(status)) {
            throw ApiException.badRequest("bad-status", "Unknown status");
        }
        return directory.search(status, q, 100).stream().map(b -> new BusinessRow(b.id(), b.name(), b.slug(), b.type(), b.country(),
            b.status(), b.plan(), b.verified(), b.ratingAvg(), b.ratingCount(), b.createdAt())).toList();
    }

    public Map<String, Object> business(UUID businessId) {
        var b = directory.get(businessId);
        return Map.of("business", b, "verifications", verifications.forBusiness(businessId), "audit", audit(businessId));
    }

    @Transactional
    public BusinessDirectory.BusinessInfo suspend(UUID adminId, UUID businessId, boolean suspended, String reason) {
        if (suspended && (reason == null || reason.isBlank())) throw ApiException.badRequest("reason-required", "Give a reason");
        var b = businesses.setSuspended(businessId, suspended);
        audit(adminId, suspended ? "business.suspend" : "business.reinstate", "business", businessId, reason);
        return b;
    }

    // ---- reports and reviews ----

    public List<ReportService.ReportView> reports() { return reports.open(); }

    /** Resolve a report, optionally taking action on what was reported (hide the review, suspend the business). */
    @Transactional
    public ReportService.ReportView resolve(UUID adminId, UUID reportId, String action, String resolution) {
        var r = reports.open().stream().filter(x -> x.id().equals(reportId)).findFirst()
            .orElseThrow(() -> ApiException.notFound("Open report"));
        boolean actioned = action != null && !"none".equals(action);
        if (actioned) {
            switch (action) {
                case "hide_review" -> {
                    if (!"review".equals(r.targetType())) throw ApiException.badRequest("bad-action", "That report is not about a review");
                    hideReview(adminId, r.targetId(), true, resolution);
                }
                case "suspend_business" -> {
                    if (!"business".equals(r.targetType())) throw ApiException.badRequest("bad-action", "That report is not about a business");
                    suspend(adminId, r.targetId(), true, resolution == null ? "Report " + reportId : resolution);
                }
                default -> throw ApiException.badRequest("bad-action", "Use none, hide_review or suspend_business");
            }
        }
        var out = reports.resolve(reportId, adminId, actioned, resolution);
        audit(adminId, "report.resolve", "report", reportId, (actioned ? action + ": " : "") + (resolution == null ? "" : resolution));
        return out;
    }

    @Transactional
    public void hideReview(UUID adminId, UUID reviewId, boolean hidden, String reason) {
        reviews.setHidden(reviewId, hidden);
        audit(adminId, hidden ? "review.hide" : "review.unhide", "review", reviewId, reason);
    }

    // ---- webhooks ----

    public List<PaymentService.StuckWebhook> stuckWebhooks() { return payments.stuckWebhooks(200); }

    /** Replays one stuck webhook, or every stuck one when {@code webhookId} is null. Each attempt is audited. */
    public List<PaymentService.ReplayResult> replayWebhooks(UUID adminId, UUID webhookId) {
        List<PaymentService.ReplayResult> results = webhookId == null
            ? payments.replayUnprocessed(500)
            : List.of(payments.replayWebhook(webhookId));
        for (PaymentService.ReplayResult r : results) {
            audit(adminId, "webhook.replay", "webhook_event", r.id(),
                r.eventId() + ": " + r.outcome() + (r.error() == null ? "" : " (" + r.error() + ")"));
        }
        return results;
    }

    // ---- audit ----

    public List<AuditEntry> audit(UUID targetId) {
        return jdbc.sql("""
            SELECT id, admin_id, action, target_type, target_id, notes, created_at FROM admin_audit
            WHERE (CAST(:t AS uuid) IS NULL OR target_id = CAST(:t AS uuid)) ORDER BY created_at DESC LIMIT 200""")
            .param("t", targetId)
            .query((rs, i) -> new AuditEntry(rs.getObject("id", UUID.class), rs.getObject("admin_id", UUID.class), rs.getString("action"),
                rs.getString("target_type"), rs.getObject("target_id", UUID.class), rs.getString("notes"), rs.getTimestamp("created_at").toInstant()))
            .list();
    }
}
