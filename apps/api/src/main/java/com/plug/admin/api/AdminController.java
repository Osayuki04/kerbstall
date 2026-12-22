package com.plug.admin.api;

import com.plug.admin.app.AdminService;
import com.plug.business.app.BusinessDirectory;
import com.plug.identity.app.VerificationService;
import com.plug.marketplace.app.ReportService;
import com.plug.payments.app.PaymentService;
import com.plug.shared.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Admin", description = "Verification queue, reports, suspensions and review moderation. Admins only; every action is audited.")
public class AdminController {
    private final AdminService admin;

    public AdminController(AdminService admin) { this.admin = admin; }

    private static UUID me() { return CurrentUser.id(); }

    @GetMapping("/v1/admin/overview")
    public AdminService.Overview overview() { return admin.overview(); }

    @GetMapping("/v1/admin/verifications")
    @Operation(summary = "Checks waiting for a person: documents come as 15-minute signed links")
    public List<VerificationService.QueueItem> queue() { return admin.queue(); }

    public record Decision(@Pattern(regexp = "approved|rejected|needs_info") String decision, @Size(max = 1000) String notes) {}

    @PostMapping("/v1/admin/verifications/{id}/decision")
    public VerificationService.VerificationView decide(@PathVariable UUID id, @Valid @RequestBody Decision d) {
        return admin.decide(me(), id, d.decision(), d.notes());
    }

    @GetMapping("/v1/admin/businesses")
    public List<AdminService.BusinessRow> businesses(@RequestParam(required = false) String status, @RequestParam(required = false) @Size(max = 80) String q) {
        return admin.businesses(status, q);
    }

    @GetMapping("/v1/admin/businesses/{id}")
    public Map<String, Object> business(@PathVariable UUID id) { return admin.business(id); }

    public record Reason(@Size(max = 1000) String reason) {}

    @PostMapping("/v1/admin/businesses/{id}/suspend")
    public BusinessDirectory.BusinessInfo suspend(@PathVariable UUID id, @Valid @RequestBody Reason r) {
        return admin.suspend(me(), id, true, r.reason());
    }

    @PostMapping("/v1/admin/businesses/{id}/reinstate")
    public BusinessDirectory.BusinessInfo reinstate(@PathVariable UUID id, @Valid @RequestBody(required = false) Reason r) {
        return admin.suspend(me(), id, false, r == null ? null : r.reason());
    }

    @GetMapping("/v1/admin/reports")
    public List<ReportService.ReportView> reports() { return admin.reports(); }

    public record Resolution(@Pattern(regexp = "none|hide_review|suspend_business") String action, @NotBlank @Size(max = 1000) String resolution) {}

    @PostMapping("/v1/admin/reports/{id}/resolve")
    public ReportService.ReportView resolve(@PathVariable UUID id, @Valid @RequestBody Resolution r) {
        return admin.resolve(me(), id, r.action(), r.resolution());
    }

    @PostMapping("/v1/admin/reviews/{id}/hide")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void hide(@PathVariable UUID id, @Valid @RequestBody Reason r) { admin.hideReview(me(), id, true, r.reason()); }

    @PostMapping("/v1/admin/reviews/{id}/unhide")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unhide(@PathVariable UUID id) { admin.hideReview(me(), id, false, null); }

    @Operation(summary = "Webhooks that were delivered but not processed", description = "Oldest first, with the last error and how often they were tried.")
    @GetMapping("/v1/admin/webhooks")
    public List<PaymentService.StuckWebhook> webhooks() { return admin.stuckWebhooks(); }

    @Operation(summary = "Replay every stuck webhook", description = "Safe to repeat: an event changes state once however often it is replayed.")
    @PostMapping("/v1/admin/webhooks/replay")
    public List<PaymentService.ReplayResult> replayAll() { return admin.replayWebhooks(me(), null); }

    @Operation(summary = "Replay one stuck webhook")
    @PostMapping("/v1/admin/webhooks/{id}/replay")
    public List<PaymentService.ReplayResult> replayOne(@PathVariable UUID id) { return admin.replayWebhooks(me(), id); }

    @GetMapping("/v1/admin/audit")
    public List<AdminService.AuditEntry> audit(@RequestParam(required = false) UUID targetId) { return admin.audit(targetId); }
}
