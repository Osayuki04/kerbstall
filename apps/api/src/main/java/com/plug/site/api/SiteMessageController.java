package com.plug.site.api;

import com.plug.site.app.SiteMessageService;
import com.plug.site.app.SitePreviewService;
import com.plug.site.app.SiteService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Site", description = "Booking site, custom domains, story links, QR posters and the client book (B15, B18, B19, B28, B29, B34, B43)")
public class SiteMessageController {
    private final SiteMessageService messages;
    private final SitePreviewService previews;

    public SiteMessageController(SiteMessageService messages, SitePreviewService previews) {
        this.messages = messages;
        this.previews = previews;
    }

    @PostMapping("/v1/business/{businessId}/site/preview")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @Operation(summary = "A link to the unpublished draft on the real site, valid for 30 minutes")
    public SitePreviewService.Preview preview(@PathVariable UUID businessId, @RequestParam(required = false) String template) {
        return previews.create(businessId, template);
    }

    @GetMapping("/v1/sites/{slug}/preview/{code}")
    @Operation(summary = "The draft behind a preview link, shaped like the published site")
    public SiteService.PublicSite openPreview(@PathVariable String slug, @PathVariable String code) { return previews.open(slug, code); }

    @PostMapping("/v1/sites/{slug}/messages")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Send a site's contact form or email sign-up. Anyone may call it; it is rate limited.")
    public SiteMessageService.Sent send(@PathVariable String slug, @RequestBody SiteMessageService.Submission in) {
        return messages.submit(slug, in);
    }

    @GetMapping("/v1/business/{businessId}/site/messages")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @Operation(summary = "Messages and sign-ups from the site, newest first")
    public SiteMessageService.Inbox inbox(@PathVariable UUID businessId) { return messages.inbox(businessId); }

    @PostMapping("/v1/business/{businessId}/site/messages/{id}/read")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @Operation(summary = "Mark a site message read, or unread with read=false")
    public SiteMessageService.Inbox markRead(@PathVariable UUID businessId, @PathVariable UUID id,
                                            @RequestParam(defaultValue = "true") boolean read) {
        return messages.markRead(businessId, id, read);
    }

    @DeleteMapping("/v1/business/{businessId}/site/messages/{id}")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    public SiteMessageService.Inbox delete(@PathVariable UUID businessId, @PathVariable UUID id) { return messages.delete(businessId, id); }
}
