package com.plug.marketplace.app;

import com.plug.marketplace.domain.Report;
import com.plug.marketplace.domain.ReportRepository;
import com.plug.shared.error.ApiException;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** "Report" on businesses, reviews, messages and people. The admin queue works through these. */
@Service
public class ReportService {
    public static final Set<String> TARGETS = Set.of("business", "review", "message", "user");
    public static final Set<String> REASONS = Set.of("fake", "unsafe", "offensive", "spam", "scam", "not_as_described", "other");

    public record ReportView(UUID id, UUID reporterId, String targetType, UUID targetId, String reason, String status,
                             String resolution, Instant createdAt, Instant resolvedAt, long openOnTarget) {}

    private final ReportRepository reports;

    public ReportService(ReportRepository reports) { this.reports = reports; }

    @Transactional
    public ReportView report(UUID reporterId, String targetType, UUID targetId, String reason, String details) {
        if (!TARGETS.contains(targetType)) throw ApiException.badRequest("bad-target", "Unknown report target");
        if (!REASONS.contains(reason)) throw ApiException.badRequest("bad-reason", "Choose a reason");
        if (details != null && details.length() > 1000) throw ApiException.badRequest("too-long", "Keep it under 1,000 characters");
        Report r = new Report();
        r.reporterId = reporterId;
        r.targetType = targetType;
        r.targetId = targetId;
        r.reason = details == null || details.isBlank() ? reason : reason + ": " + details.strip();
        reports.save(r);
        return view(r);
    }

    @Transactional(readOnly = true)
    public List<ReportView> open() { return reports.findByStatusOrderByCreatedAtAsc("open").stream().map(this::view).toList(); }

    @Transactional
    public ReportView resolve(UUID id, UUID adminId, boolean actioned, String resolution) {
        Report r = reports.findById(id).orElseThrow(() -> ApiException.notFound("Report"));
        if (!"open".equals(r.status)) throw ApiException.conflict("already-resolved", "This report is already resolved");
        r.status = actioned ? "actioned" : "dismissed";
        r.resolvedBy = adminId;
        r.resolution = resolution;
        r.resolvedAt = Instant.now();
        return view(r);
    }

    private ReportView view(Report r) {
        return new ReportView(r.id, r.reporterId, r.targetType, r.targetId, r.reason, r.status, r.resolution, r.createdAt, r.resolvedAt,
            reports.countByTargetTypeAndTargetIdAndStatus(r.targetType, r.targetId, "open"));
    }
}
