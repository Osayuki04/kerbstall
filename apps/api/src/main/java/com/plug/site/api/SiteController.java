package com.plug.site.api;

import com.plug.site.app.ClientService;
import com.plug.site.app.SiteDocument;
import com.plug.site.app.SiteService;
import com.plug.site.app.StoryLinkService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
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
@Tag(name = "Site", description = "Booking site, custom domains, story links, QR posters and the client book (B15, B18, B19, B28, B29, B34, B43)")
public class SiteController {
    private final SiteService sites;
    private final StoryLinkService links;
    private final ClientService clients;
    private final com.plug.business.app.BusinessAccess access;
    private final com.plug.business.app.BusinessDirectory directory;

    public SiteController(SiteService sites, StoryLinkService links, ClientService clients, com.plug.business.app.BusinessAccess access,
                          com.plug.business.app.BusinessDirectory directory) {
        this.access = access;
        this.directory = directory;
        this.sites = sites;
        this.links = links;
        this.clients = clients;
    }

    // ---- business: site (B18, B43) ----

    @GetMapping("/v1/business/{businessId}/site")
    @PreAuthorize("@access.can(#businessId, 'member')")
    @Operation(summary = "Booking site settings, look and domain (B18, B43)")
    public SiteService.SiteView site(@PathVariable UUID businessId) { return sites.view(businessId); }

    @PatchMapping("/v1/business/{businessId}/site")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @Operation(summary = "Change theme, brand colour, sections, headline or 'Powered by plug'")
    public SiteService.SiteView updateSite(@PathVariable UUID businessId, @RequestBody SiteService.SiteUpdate in) {
        return sites.update(businessId, in);
    }

    @PutMapping("/v1/business/{businessId}/site/draft")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @Operation(summary = "Save the site builder's draft: template, colour and blocks. Nothing changes on the live site until publish.")
    public SiteService.SiteView saveDraft(@PathVariable UUID businessId, @RequestBody SiteDocument.Doc in) {
        return sites.saveDraft(businessId, in);
    }

    @GetMapping("/v1/business/{businessId}/site/templates")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @Operation(summary = "The ten templates for this kind of business, each as the document it would make, to preview with the business's own details")
    public List<SiteService.TemplatePreview> templates(@PathVariable UUID businessId) {
        return sites.templatePreviews(businessId);
    }

    @PostMapping("/v1/business/{businessId}/site/template")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @Operation(summary = "Switch the draft to another template. With reset, start again from the template's sections.")
    public SiteService.SiteView applyTemplate(@PathVariable UUID businessId, @RequestBody SiteService.TemplateRequest in) {
        return sites.applyTemplate(businessId, in);
    }

    @PostMapping("/v1/business/{businessId}/site/publish")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @Operation(summary = "Publish the draft to the live site")
    public SiteService.SiteView publish(@PathVariable UUID businessId) { return sites.publish(businessId); }

    @PostMapping("/v1/business/{businessId}/site/discard")
    @PreAuthorize("@access.can(#businessId, 'edit_services')")
    @Operation(summary = "Throw away changes made since the last publish")
    public SiteService.SiteView discard(@PathVariable UUID businessId) { return sites.discard(businessId); }

    public record DomainRequest(@NotBlank @Size(max = 253) String domain) {}

    @PostMapping("/v1/business/{businessId}/site/domain")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    @Operation(summary = "Connect a custom domain (Pro). Returns the DNS records to add.")
    public SiteService.SiteView connectDomain(@PathVariable UUID businessId, @Valid @RequestBody DomainRequest in) {
        return sites.connectDomain(businessId, in.domain());
    }

    @PostMapping("/v1/business/{businessId}/site/domain/check")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    @Operation(summary = "Check the custom domain's DNS now")
    public SiteService.SiteView checkDomain(@PathVariable UUID businessId) { return sites.checkDomain(businessId); }

    @DeleteMapping("/v1/business/{businessId}/site/domain")
    @PreAuthorize("@access.can(#businessId, 'owner')")
    public SiteService.SiteView removeDomain(@PathVariable UUID businessId) { return sites.removeDomain(businessId); }

    // ---- business: sharing (B28, B29) ----

    @GetMapping("/v1/business/{businessId}/story-links")
    @PreAuthorize("@access.can(#businessId, 'member')")
    @Operation(summary = "Share links with clicks, orders, bookings and takings")
    public List<StoryLinkService.LinkView> storyLinks(@PathVariable UUID businessId) { return links.list(businessId); }

    @PostMapping("/v1/business/{businessId}/story-links")
    @PreAuthorize("@access.can(#businessId, 'member')")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Get a share link for the profile, a drop, a service, a product or the shop")
    public StoryLinkService.LinkView createStoryLink(@PathVariable UUID businessId, @RequestBody StoryLinkService.LinkInput in) {
        return links.create(businessId, in);
    }

    @GetMapping("/v1/business/{businessId}/drops/{dropId}/story")
    @PreAuthorize("@access.can(#businessId, 'member')")
    @Operation(summary = "Story card for a drop (B28): menu, item or sold_out_soon")
    public StoryLinkService.StoryCard dropStory(@PathVariable UUID businessId, @PathVariable UUID dropId,
                                                @RequestParam(required = false) String template, @RequestParam(required = false) UUID productId,
                                                @RequestParam(required = false) String channel) {
        return links.dropStory(businessId, dropId, template, productId, channel);
    }

    @GetMapping("/v1/business/{businessId}/qr")
    @PreAuthorize("@access.can(#businessId, 'member')")
    @Operation(summary = "QR poster content and print links (B29)")
    public StoryLinkService.QrPoster qr(@PathVariable UUID businessId) { return links.qr(businessId); }

    // ---- business: clients (B15, B34) ----

    @GetMapping("/v1/business/{businessId}/clients")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @Operation(summary = "Client book (B15). filter: all, regulars, new, lapsed")
    public ClientService.ClientList clients(@PathVariable UUID businessId, @RequestParam(required = false) String filter,
                                            @RequestParam(required = false) @Size(max = 80) String q) {
        UUID scope = directory.clientScope(businessId, access.staffId(businessId).orElse(null)).orElse(null);
        return clients.list(businessId, filter, q, scope);
    }

    @PostMapping("/v1/business/{businessId}/clients")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @ResponseStatus(HttpStatus.CREATED)
    public ClientService.ClientProfile addClient(@PathVariable UUID businessId, @RequestBody ClientService.NewClient in) {
        return clients.create(businessId, in);
    }

    @GetMapping("/v1/business/{businessId}/clients/lookup")
    @PreAuthorize("@access.can(#businessId, 'member')")
    @Operation(summary = "Find a client by phone number (to prefill a manual booking or order)")
    public ResponseEntity<ClientService.ClientRow> lookup(@PathVariable UUID businessId, @RequestParam String phone) {
        return ResponseEntity.of(clients.findByPhone(businessId, phone));
    }

    @GetMapping("/v1/business/{businessId}/clients/{clientId}")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @Operation(summary = "Client profile with notes, tags and history (B34)")
    public ClientService.ClientProfile client(@PathVariable UUID businessId, @PathVariable UUID clientId) {
        return clients.profile(businessId, clientId);
    }

    @PatchMapping("/v1/business/{businessId}/clients/{clientId}")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    public ClientService.ClientProfile updateClient(@PathVariable UUID businessId, @PathVariable UUID clientId,
                                                    @RequestBody ClientService.ClientUpdate in) {
        return clients.update(businessId, clientId, in);
    }

    @DeleteMapping("/v1/business/{businessId}/clients/{clientId}")
    @PreAuthorize("@access.can(#businessId, 'all_bookings')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteClient(@PathVariable UUID businessId, @PathVariable UUID clientId) { clients.delete(businessId, clientId); }

    // ---- public ----

    @GetMapping("/v1/sites/{slug}")
    @Operation(summary = "Look and layout for kerbstall.com/{slug} or a custom domain (B19)")
    public SiteService.PublicSite publicSite(@PathVariable String slug) { return sites.publicSite(slug); }

    @GetMapping("/v1/sites/resolve")
    @Operation(summary = "Which business a custom domain serves (used by the web middleware)")
    public ResponseEntity<Map<String, String>> resolve(@RequestParam String host) {
        return ResponseEntity.of(sites.slugForHost(host).map(s -> Map.of("slug", s)));
    }

    @GetMapping("/v1/s/{code}")
    @Operation(summary = "Open a share link: where it goes, for guest checkout. Counts a click unless preview=true.")
    public StoryLinkService.Resolved open(@PathVariable @Size(max = 12) String code, @RequestParam(defaultValue = "false") boolean preview) {
        return links.open(code, !preview);
    }
}
