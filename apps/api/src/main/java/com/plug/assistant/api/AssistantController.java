package com.plug.assistant.api;

import com.plug.assistant.app.AssistantService;
import com.plug.assistant.app.InsightsService;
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
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Assistant", description = "Weekly summary, descriptions, reply drafts, week planning and questions (B44). Own data only.")
public class AssistantController {
    private final AssistantService assistant;
    private final InsightsService insights;

    public AssistantController(AssistantService assistant, InsightsService insights) {
        this.assistant = assistant;
        this.insights = insights;
    }

    @GetMapping("/v1/business/{businessId}/insights")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @Operation(summary = "Bookings, repeat clients, busiest days and where bookings come from (B22). period=week|month|year")
    public InsightsService.Insights insights(@PathVariable UUID businessId, @RequestParam(defaultValue = "month") String period) {
        return insights.insights(businessId, period);
    }

    private static UUID me() { return CurrentUser.optionalId().orElse(null); }

    @GetMapping("/v1/business/{businessId}/assistant/summary")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @Operation(summary = "Last week's round-up card. 204 when there was nothing to report.")
    public ResponseEntity<AssistantService.WeeklySummary> summary(@PathVariable UUID businessId) {
        return assistant.latest(businessId).map(ResponseEntity::ok).orElse(ResponseEntity.noContent().build());
    }

    @GetMapping("/v1/business/{businessId}/assistant/usage")
    @PreAuthorize("@access.can(#businessId, 'member')")
    public AssistantService.Usage usage(@PathVariable UUID businessId) { return assistant.usage(businessId); }

    @GetMapping("/v1/business/{businessId}/assistant/tokens")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    @Operation(summary = "Requests and tokens by feature over the last 30 days")
    public List<Map<String, Object>> tokens(@PathVariable UUID businessId) { return assistant.tokenReport(businessId); }

    public record AskRequest(@NotBlank @Size(max = 500) String question) {}

    @PostMapping("/v1/business/{businessId}/assistant/ask")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @Operation(summary = "Ask anything about your business")
    public AssistantService.Answer ask(@PathVariable UUID businessId, @Valid @RequestBody AskRequest r) {
        return assistant.ask(businessId, me(), r.question());
    }

    public record DescribeRequest(@Pattern(regexp = "service|product") String kind, UUID id, @Size(max = 300) String notes) {}

    @PostMapping("/v1/business/{businessId}/assistant/describe")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @Operation(summary = "Write a description for a service or menu item")
    public AssistantService.Answer describe(@PathVariable UUID businessId, @Valid @RequestBody DescribeRequest r) {
        return assistant.describe(businessId, me(), r.kind(), r.id(), r.notes());
    }

    public record ReplyRequest(UUID conversationId, @Size(max = 1000) String message) {}

    @PostMapping("/v1/business/{businessId}/assistant/reply-draft")
    @PreAuthorize("@access.can(#businessId, 'member')")
    @Operation(summary = "Draft a reply to a customer message. Never sent automatically.")
    public AssistantService.Answer replyDraft(@PathVariable UUID businessId, @Valid @RequestBody ReplyRequest r) {
        return assistant.draftReply(businessId, me(), r.conversationId(), r.message());
    }

    @PostMapping("/v1/business/{businessId}/assistant/plan-week")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @Operation(summary = "Suggestions for the coming seven days")
    public AssistantService.Answer planWeek(@PathVariable UUID businessId) { return assistant.planWeek(businessId, me()); }
}
