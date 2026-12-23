package com.plug.messaging.api;

import com.plug.messaging.app.AutomationService;
import com.plug.messaging.app.InboxService;
import com.plug.messaging.app.NotificationFeed;
import com.plug.shared.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Messaging", description = "Inbox, notifications and automations (C16, C17, C19, B35, B36)")
public class MessagingController {
    private final InboxService inbox;
    private final NotificationFeed feed;
    private final AutomationService automations;

    public MessagingController(InboxService inbox, NotificationFeed feed, AutomationService automations) {
        this.inbox = inbox;
        this.feed = feed;
        this.automations = automations;
    }

    public record SendRequest(@Size(max = InboxService.MAX_BODY) String body, @Size(max = 6) List<Map<String, Object>> attachments) {}

    // ---- customer ----

    public record OpenRequest(@NotNull UUID businessId, @Pattern(regexp = "plug|booking_page") String channel) {}

    @PostMapping("/v1/conversations")
    @Operation(summary = "Open (or find) my thread with a business")
    public InboxService.ConversationView open(@Valid @RequestBody OpenRequest r) {
        return inbox.openAsCustomer(CurrentUser.id(), r.businessId(), r.channel());
    }

    @GetMapping("/v1/conversations")
    @Operation(summary = "My inbox (C16)")
    public List<InboxService.ConversationView> mine() { return inbox.forCustomer(CurrentUser.id()); }

    @GetMapping("/v1/conversations/{id}")
    @Operation(summary = "A thread, newest page first; marks it read (C17)")
    public InboxService.Thread thread(@PathVariable UUID id, @RequestParam(required = false) Instant before,
                                      @RequestParam(defaultValue = "40") int limit) {
        return inbox.threadForCustomer(id, CurrentUser.id(), before, limit);
    }

    @PostMapping("/v1/conversations/{id}/messages")
    @ResponseStatus(HttpStatus.CREATED)
    public InboxService.SendResult send(@PathVariable UUID id, @Valid @RequestBody SendRequest r) {
        return inbox.sendAsCustomer(id, CurrentUser.id(), r.body(), r.attachments());
    }

    @GetMapping("/v1/me/badges")
    @Operation(summary = "Unread counts for the tab bar")
    public Map<String, Integer> badges() {
        return Map.of("inbox", inbox.unreadForCustomer(CurrentUser.id()), "notifications", feed.unread(CurrentUser.id()));
    }

    @GetMapping("/v1/notifications")
    @Operation(summary = "Notification feed (C19)")
    public NotificationFeed.Page notifications(@RequestParam(required = false) Instant before, @RequestParam(defaultValue = "30") int limit) {
        return feed.list(CurrentUser.id(), before, limit);
    }

    public record ReadRequest(List<UUID> ids) {}

    @PostMapping("/v1/notifications/read")
    @Operation(summary = "Mark notifications read; no ids marks all")
    public Map<String, Integer> read(@RequestBody(required = false) ReadRequest r) {
        return Map.of("updated", feed.markRead(CurrentUser.id(), r == null ? null : r.ids()));
    }

    // ---- business ----

    @GetMapping("/v1/business/{businessId}/conversations")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @Operation(summary = "Business inbox (B35). filter: all, unread, archived, or a channel: whatsapp, plug, booking_page")
    public List<InboxService.ConversationView> businessInbox(@PathVariable UUID businessId,
                                                             @RequestParam(defaultValue = "all") @Pattern(regexp = "all|unread|archived|whatsapp|plug|booking_page") String filter) {
        return inbox.forBusiness(businessId, filter);
    }

    public record StartRequest(UUID customerId, @Pattern(regexp = "\\+\\d{8,15}") String phone, @Size(max = 80) String name) {}

    @PostMapping("/v1/business/{businessId}/conversations")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @Operation(summary = "Start a thread with a client: in Kerbstall if they have an account, else WhatsApp")
    public InboxService.ConversationView start(@PathVariable UUID businessId, @Valid @RequestBody StartRequest r) {
        return inbox.openAsBusiness(businessId, r.customerId(), r.phone(), r.name());
    }

    @GetMapping("/v1/business/{businessId}/conversations/{id}")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    public InboxService.Thread businessThread(@PathVariable UUID businessId, @PathVariable UUID id,
                                              @RequestParam(required = false) Instant before, @RequestParam(defaultValue = "40") int limit) {
        return inbox.threadForBusiness(businessId, id, before, limit);
    }

    @PostMapping("/v1/business/{businessId}/conversations/{id}/messages")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Reply. On WhatsApp outside the 24-hour window the client gets a template and sentAsTemplate is true.")
    public InboxService.SendResult reply(@PathVariable UUID businessId, @PathVariable UUID id, @Valid @RequestBody SendRequest r) {
        return inbox.sendAsBusiness(businessId, id, CurrentUser.id(), r.body(), r.attachments());
    }

    public record ArchiveRequest(boolean archived) {}

    @PostMapping("/v1/business/{businessId}/conversations/{id}/archive")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void archive(@PathVariable UUID businessId, @PathVariable UUID id, @RequestBody ArchiveRequest r) {
        inbox.archive(businessId, id, r.archived());
    }

    @GetMapping("/v1/business/{businessId}/inbox/unread")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    public Map<String, Integer> businessUnread(@PathVariable UUID businessId) { return Map.of("unread", inbox.unreadForBusiness(businessId)); }

    public record QuickReplyRequest(@NotBlank @Size(max = 40) String title, @NotBlank @Size(max = 1000) String body) {}

    @GetMapping("/v1/business/{businessId}/quick-replies")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    public List<InboxService.QuickReplyView> quickReplies(@PathVariable UUID businessId) { return inbox.quickReplies(businessId); }

    @PostMapping("/v1/business/{businessId}/quick-replies")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @ResponseStatus(HttpStatus.CREATED)
    public InboxService.QuickReplyView addQuickReply(@PathVariable UUID businessId, @Valid @RequestBody QuickReplyRequest r) {
        return inbox.saveQuickReply(businessId, null, r.title(), r.body());
    }

    @PutMapping("/v1/business/{businessId}/quick-replies/{id}")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    public InboxService.QuickReplyView updateQuickReply(@PathVariable UUID businessId, @PathVariable UUID id, @Valid @RequestBody QuickReplyRequest r) {
        return inbox.saveQuickReply(businessId, id, r.title(), r.body());
    }

    @DeleteMapping("/v1/business/{businessId}/quick-replies/{id}")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteQuickReply(@PathVariable UUID businessId, @PathVariable UUID id) { inbox.deleteQuickReply(businessId, id); }

    @GetMapping("/v1/business/{businessId}/automations")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @Operation(summary = "The six automatic messages and their switches (B36)")
    public List<AutomationService.AutomationView> automations(@PathVariable UUID businessId) { return automations.list(businessId); }

    @PatchMapping("/v1/business/{businessId}/automations/{kind}")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    public AutomationService.AutomationView updateAutomation(@PathVariable UUID businessId, @PathVariable String kind,
                                                             @RequestBody AutomationService.AutomationUpdate in) {
        return automations.update(businessId, kind, in);
    }
}
