package com.plug.site.app;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.plug.business.app.BusinessDirectory;
import com.plug.business.app.BusinessService;
import com.plug.shared.error.ApiException;
import com.plug.site.domain.Site;
import com.plug.site.domain.SiteRepository;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Booking site settings (B18, B43), custom domains, and the lookups the web app uses to render a site. */
@Service
public class SiteService {
    private static final Logger log = LoggerFactory.getLogger(SiteService.class);

    /** Brand colours on the free plan, matching brandPalette in @plug/design. Pro can use any colour. */
    public static final Map<String, String> PALETTE = new LinkedHashMap<>();
    static {
        PALETTE.put("Black", "#0B0B0B");
        PALETTE.put("Forest", "#2F4A2A");
        PALETTE.put("Clay", "#9A4F32");
        PALETTE.put("Ocean", "#1F4E63");
        PALETTE.put("Plum", "#5B2A4E");
        PALETTE.put("Ochre", "#8A6418");
    }

    public static final List<Theme> THEMES = SiteDocument.TEMPLATES.stream().map(t -> new Theme(t.key(), t.name(), t.description())).toList();

    private static final Pattern HOSTNAME = Pattern.compile("^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,63}$");
    static final Duration POLL_EVERY = Duration.ofMinutes(2);
    static final Duration GIVE_UP_AFTER = Duration.ofDays(3);

    public record Theme(String key, String name, String description) {}

    public record Section(String type, boolean enabled) {}

    public record DomainView(String domain, String status, List<DomainProvider.DnsRecord> records, String error, Instant checkedAt) {}

    public record SiteView(UUID businessId, String slug, String url, String shortUrl, String theme, String brandColour,
                           String brandColourName, boolean showPoweredBy, String headline, List<Section> sections, boolean published,
                           DomainView domain, boolean pro, List<Theme> themes, Map<String, String> palette,
                           SiteDocument.Doc draft, boolean unpublishedChanges, Instant publishedAt, Instant draftSavedAt,
                           List<SiteDocument.Template> templates, List<SiteDocument.BlockType> blockTypes,
                           Map<String, List<String>> styleOptions, Map<String, List<String>> blockStyleOptions, int pageLimit,
                           List<String> reservedSlugs, String family, String familyName) {}

    /** A template as it would look for this business: the document applying it would make. */
    public record TemplatePreview(String key, String name, String description, SiteDocument.Doc doc) {}

    public record TemplateRequest(String template, boolean reset) {}

    public record SiteUpdate(String theme, String brandColour, Boolean showPoweredBy, String headline, List<Section> sections, Boolean published) {}

    /** What the web app needs to render kerbstall.com/{slug} or a custom domain. Business details come from the profile endpoint. */
    public record PublicSite(UUID businessId, String slug, String name, String theme, String brandColour, boolean showPoweredBy,
                             String headline, List<String> sections, String canonicalUrl, List<SiteDocument.Block> blocks, Instant publishedAt,
                             List<SiteDocument.Page> pages, SiteDocument.Style style) {}

    private final SiteRepository sites;
    private final BusinessDirectory directory;
    private final BusinessService businesses;
    private final DomainProvider domains;
    private final Clock clock;
    private final ObjectMapper json;
    private final String web;
    private final Cache<String, Optional<String>> hostCache = Caffeine.newBuilder().expireAfterWrite(Duration.ofSeconds(60)).maximumSize(50_000).build();

    public SiteService(SiteRepository sites, BusinessDirectory directory, BusinessService businesses, DomainProvider domains, Clock clock,
                       ObjectMapper json, @Value("${plug.public-web-url}") String web) {
        this.json = json;
        this.sites = sites;
        this.directory = directory;
        this.businesses = businesses;
        this.domains = domains;
        this.clock = clock;
        this.web = web;
    }

    private Site load(UUID businessId) {
        return sites.findById(businessId).orElseGet(() -> {
            Site s = new Site();
            s.businessId = businessId;
            s.sections = defaultSections(directory.get(businessId).type());
            return sites.save(s);
        });
    }

    static List<Map<String, Object>> defaultSections(String type) {
        List<String> order = switch (type) {
            case "food" -> List.of("hero", "drops", "shop", "gallery", "reviews", "about", "location");
            case "products" -> List.of("hero", "shop", "gallery", "reviews", "about", "location");
            case "mixed" -> List.of("hero", "services", "drops", "shop", "gallery", "reviews", "about", "location");
            default -> List.of("hero", "services", "gallery", "reviews", "team", "about", "location");
        };
        List<Map<String, Object>> out = new ArrayList<>();
        for (String t : order) out.add(new LinkedHashMap<>(Map.of("type", t, "enabled", true)));
        return out;
    }

    private String host() { return web.replaceFirst("^https?://", ""); }

    @Transactional
    public SiteView view(UUID businessId) {
        return view(directory.get(businessId), load(businessId));
    }

    private SiteView view(BusinessDirectory.BusinessInfo b, Site s) {
        String colour = b.brandColour().toUpperCase(Locale.ROOT);
        String colourName = PALETTE.entrySet().stream().filter(e -> e.getValue().equals(colour)).map(Map.Entry::getKey).findFirst().orElse("Custom");
        DomainView domain = s.customDomain == null ? null
            : new DomainView(s.customDomain, s.domainStatus.name(), s.domainRecords == null ? List.of() : s.domainRecords.stream()
                .map(r -> new DomainProvider.DnsRecord((String) r.get("type"), (String) r.get("name"), (String) r.get("value"), (String) r.get("purpose"))).toList(),
                s.domainError, s.domainCheckedAt);
        String url = s.domainStatus == Site.DomainStatus.active ? "https://" + s.customDomain : web + "/" + b.slug();
        SiteDocument.Doc live = published(b, s);
        SiteDocument.Doc draft = draft(b, s);
        boolean changed = s.draft != null && !s.draft.equals(s.content);
        return new SiteView(b.id(), b.slug(), url, host() + "/" + b.slug(), live.template(), colour, colourName, b.showPoweredBy(),
            SiteDocument.headline(live), sections(s), s.published, domain, b.isPro(), THEMES, PALETTE,
            draft, changed, s.publishedAt, s.draftSavedAt, templatesFor(b, draft.template()), SiteDocument.BLOCK_TYPES,
            SiteDocument.STYLE_OPTIONS, SiteDocument.BLOCK_STYLE_OPTIONS, pageLimit(b), SiteDocument.RESERVED_SLUGS.stream().sorted().toList(),
            family(b), TemplateCatalog.familyName(family(b)));
    }

    // ---- the builder ----

    private SiteDocument.Doc toDoc(Map<String, Object> m) { return SiteDocument.normalise(json.convertValue(m, SiteDocument.Doc.class)); }

    private Map<String, Object> toMap(SiteDocument.Doc d) { return json.convertValue(d, new TypeReference<Map<String, Object>>() {}); }

    /** What the public sees: the published document, or one built from the settings made before the builder. */
    private SiteDocument.Doc published(BusinessDirectory.BusinessInfo b, Site s) {
        return s.content != null ? toDoc(s.content)
            : SiteDocument.fromLegacy(b.theme(), b.brandColour().toUpperCase(Locale.ROOT), s.sections, s.headline);
    }

    private SiteDocument.Doc draft(BusinessDirectory.BusinessInfo b, Site s) {
        return s.draft != null ? toDoc(s.draft) : published(b, s);
    }

    /** Extra pages allowed after the home page on this business's plan. */
    static int pageLimit(BusinessDirectory.BusinessInfo b) { return b.isPro() ? SiteDocument.MAX_PAGES : SiteDocument.FREE_PAGES; }

    private void checkColour(BusinessDirectory.BusinessInfo b, String colour) {
        if (!PALETTE.containsValue(colour) && !b.isPro()) throw ApiException.forbidden("Custom colours are part of Kerbstall Pro");
    }

    @Transactional
    public SiteView saveDraft(UUID businessId, SiteDocument.Doc in) {
        var b = directory.get(businessId);
        Site s = load(businessId);
        SiteDocument.Doc d = SiteDocument.clean(in, pageLimit(b));
        checkColour(b, d.brandColour());
        s.draft = toMap(d);
        s.draftSavedAt = clock.instant();
        sites.save(s);
        return view(b, s);
    }

    private static String family(BusinessDirectory.BusinessInfo b) { return TemplateCatalog.familyOf(b.categories(), b.type()); }

    /** The looks, then the ten templates for this kind of business, and the one in use if it is neither. */
    private static List<SiteDocument.Template> templatesFor(BusinessDirectory.BusinessInfo b, String current) {
        String family = family(b);
        return SiteDocument.ALL_TEMPLATES.stream()
            .filter(t -> "look".equals(t.group()) || family.equals(t.family()) || t.key().equals(current))
            .toList();
    }

    /** Each of this business's templates as a document, so the builder can show it with the business's own photos and words. */
    @Transactional(readOnly = true)
    public List<TemplatePreview> templatePreviews(UUID businessId) {
        var b = directory.get(businessId);
        String family = family(b);
        String colour = b.brandColour().toUpperCase(Locale.ROOT);
        return TemplateCatalog.ALL.stream().filter(t -> family.equals(t.family()))
            .map(t -> new TemplatePreview(t.key(), t.name(), t.description(), SiteDocument.fromTemplate(t.key(), colour, b.type())))
            .toList();
    }

    /** One template as the whole public site, for a preview link. Pages and photos stay as they are in the draft. */
    @Transactional(readOnly = true)
    public PublicSite templateSite(UUID businessId, String templateKey) {
        var b = directory.get(businessId);
        Site s = load(businessId);
        SiteDocument.Doc current = draft(b, s);
        SiteDocument.Doc start = SiteDocument.fromTemplate(templateKey, current.brandColour(), b.type());
        return toPublic(b, s, new SiteDocument.Doc(start.template(), start.brandColour(), start.blocks(), List.of(), start.style(), current.media()));
    }

    /** Switch template. The blocks and what's in them stay unless reset is asked for, which starts again from the template. */
    @Transactional
    public SiteView applyTemplate(UUID businessId, TemplateRequest in) {
        var b = directory.get(businessId);
        Site s = load(businessId);
        SiteDocument.Template t = in == null ? null : SiteDocument.template(in.template());
        if (t == null) throw ApiException.badRequest("bad-template", "Choose Studio, Editorial, Evening or Market");
        SiteDocument.Doc current = draft(b, s);
        SiteDocument.Doc next;
        if (in.reset()) {
            SiteDocument.Doc start = SiteDocument.fromTemplate(t.key(), current.brandColour(), b.type());
            next = new SiteDocument.Doc(start.template(), start.brandColour(), start.blocks(), List.of(), start.style(), current.media());
        } else {
            List<SiteDocument.Block> blocks = current.blocks().stream().map(bl -> {
                if (!"hero".equals(bl.type())) return bl;
                Map<String, Object> props = new LinkedHashMap<>(bl.props() == null ? Map.of() : bl.props());
                props.put("layout", t.heroLayout());
                return new SiteDocument.Block(bl.id(), bl.type(), bl.enabled(), props, bl.style());
            }).toList();
            // A new template brings its own look; pages, sections and the photo library stay.
            next = current.withBlocks(blocks).withTemplate(t.key(), t.style());
        }
        s.draft = toMap(SiteDocument.clean(next, pageLimit(b)));
        s.draftSavedAt = clock.instant();
        sites.save(s);
        return view(b, s);
    }

    /** Put the draft live, on kerbstall.com/{slug} and on a connected domain. */
    @Transactional
    public SiteView publish(UUID businessId) {
        var b = directory.get(businessId);
        Site s = load(businessId);
        SiteDocument.Doc d = SiteDocument.clean(draft(b, s), pageLimit(b));
        checkColour(b, d.brandColour());
        goLive(businessId, s, d);
        return view(directory.get(businessId), s);
    }

    /** Throw away unpublished changes. */
    @Transactional
    public SiteView discard(UUID businessId) {
        Site s = load(businessId);
        s.draft = s.content;
        s.draftSavedAt = null;
        sites.save(s);
        return view(directory.get(businessId), s);
    }

    private void goLive(UUID businessId, Site s, SiteDocument.Doc d) {
        Map<String, Object> m = toMap(d);
        s.draft = m;
        s.content = m;
        s.published = true;
        s.publishedAt = clock.instant();
        // Keep the older columns in step for anything that still reads them.
        Set<String> seen = new HashSet<>();
        List<Map<String, Object>> legacy = new ArrayList<>();
        for (SiteDocument.Block bl : d.blocks()) {
            if (Site.SECTION_TYPES.contains(bl.type()) && seen.add(bl.type())) {
                legacy.add(new LinkedHashMap<>(Map.of("type", bl.type(), "enabled", bl.enabled())));
            }
        }
        s.sections = legacy;
        s.headline = SiteDocument.headline(d);
        sites.save(s);
        businesses.update(businessId, new BusinessService.UpdateBusiness(null, null, null, null, null, null, null, null, null, null,
            null, null, d.brandColour(), baseTheme(d.template()), null, null));
        evictHosts(s);
    }

    /** The business record keeps one of the four base looks, which older readers know; starters map to the look they build on. */
    private static String baseTheme(String template) {
        SiteDocument.Template t = SiteDocument.template(template);
        return t == null ? "studio" : t.theme();
    }

    private static List<Section> sections(Site s) {
        return s.sections.stream().map(m -> new Section((String) m.get("type"), !Boolean.FALSE.equals(m.get("enabled")))).toList();
    }

    /** The older settings call (mobile before the builder): edits the document and publishes it at once. */
    @Transactional
    public SiteView update(UUID businessId, SiteUpdate u) {
        var b = directory.get(businessId);
        Site s = load(businessId);
        SiteDocument.Doc d = draft(b, s);
        String colour = d.brandColour();
        if (u.brandColour() != null) {
            colour = u.brandColour().toUpperCase(Locale.ROOT);
            if (!colour.matches("^#[0-9A-F]{6}$")) throw ApiException.badRequest("bad-colour", "Use a colour like #0B0B0B");
            checkColour(b, colour);
        }
        String template = d.template();
        if (u.theme() != null) {
            if (SiteDocument.template(u.theme()) == null) throw ApiException.badRequest("bad-theme", "Choose Studio, Editorial, Evening or Market");
            template = u.theme();
        }
        List<SiteDocument.Block> blocks = new ArrayList<>(d.blocks());
        if (u.sections() != null) {
            Set<String> seen = new HashSet<>();
            List<SiteDocument.Block> next = new ArrayList<>();
            for (Section sec : u.sections()) {
                if (sec.type() == null || !Site.SECTION_TYPES.contains(sec.type())) throw ApiException.badRequest("bad-section", "Unknown section " + sec.type());
                if (!seen.add(sec.type())) throw ApiException.badRequest("duplicate-section", "Each section can appear once");
                SiteDocument.Block old = blocks.stream().filter(x -> x.type().equals(sec.type())).findFirst().orElse(null);
                next.add(new SiteDocument.Block(old == null ? sec.type() : old.id(), sec.type(), sec.enabled(), old == null ? new LinkedHashMap<>() : old.props(),
                    old == null ? null : old.style()));
            }
            if (next.isEmpty() || !"hero".equals(next.getFirst().type())) throw ApiException.badRequest("hero-first", "The header always comes first");
            // Blocks the older screen does not know about (text, questions, calls to action) stay.
            for (SiteDocument.Block x : blocks) if (!Site.SECTION_TYPES.contains(x.type())) next.add(x);
            blocks = next;
        }
        if (u.headline() != null) {
            String h = u.headline().strip();
            if (h.length() > 120) throw ApiException.badRequest("headline-too-long", "Keep the headline under 120 characters");
            blocks = blocks.stream().map(x -> {
                if (!"hero".equals(x.type())) return x;
                Map<String, Object> props = new LinkedHashMap<>(x.props() == null ? Map.of() : x.props());
                if (h.isEmpty()) props.remove("headline"); else props.put("headline", h);
                return new SiteDocument.Block(x.id(), x.type(), x.enabled(), props, x.style());
            }).toList();
        }
        if (u.showPoweredBy() != null) {
            // BusinessService enforces that only Pro can hide "Powered by plug".
            businesses.update(businessId, new BusinessService.UpdateBusiness(null, null, null, null, null, null, null, null, null, null,
                null, null, null, null, u.showPoweredBy(), null));
        }
        // Only a change to the look or layout publishes; switching the site on or off leaves a pending draft alone.
        if (u.theme() != null || u.brandColour() != null || u.sections() != null || u.headline() != null) {
            SiteDocument.Template t = SiteDocument.template(template);
            // Choosing a theme here brings its look, as in the builder; pages and the photo library stay.
            SiteDocument.Style style = u.theme() != null && !u.theme().equals(d.template()) ? t.style() : d.style();
            goLive(businessId, s, SiteDocument.clean(new SiteDocument.Doc(template, colour, blocks, d.pages(), style, d.media()), pageLimit(b)));
        }
        if (u.published() != null) {
            s.published = u.published();
            sites.save(s);
            evictHosts(s);
        }
        return view(directory.get(businessId), s);
    }

    // ---- custom domains (B43) ----

    static String normaliseDomain(String raw) {
        if (raw == null) return null;
        String d = raw.strip().toLowerCase(Locale.ROOT).replaceFirst("^https?://", "");
        int slash = d.indexOf('/');
        if (slash >= 0) d = d.substring(0, slash);
        if (d.endsWith(".")) d = d.substring(0, d.length() - 1);
        return d;
    }

    @Transactional
    public SiteView connectDomain(UUID businessId, String raw) {
        var b = directory.get(businessId);
        if (!b.isPro()) throw ApiException.forbidden("Custom domains are part of Kerbstall Pro");
        String domain = normaliseDomain(raw);
        if (domain == null || !HOSTNAME.matcher(domain).matches()) throw ApiException.badRequest("bad-domain", "Enter a domain like ivyhairstudio.co.uk");
        if (domain.equals(host()) || domain.endsWith("." + host()) || domain.endsWith("kerbstall.com")) {
            throw ApiException.badRequest("bad-domain", "Use a domain you own");
        }
        Site s = load(businessId);
        if (domain.equals(s.customDomain)) return view(b, s);
        sites.findByCustomDomain(domain).filter(o -> !o.businessId.equals(businessId)).ifPresent(o -> {
            throw ApiException.conflict("domain-taken", "That domain is already connected to another business");
        });
        if (s.cfHostnameId != null) safeDelete(s.cfHostnameId);
        evictHosts(s);
        DomainProvider.Hostname h = domains.create(domain);
        s.customDomain = domain;
        s.cfHostnameId = h.id();
        s.domainRequestedAt = clock.instant();
        apply(s, h);
        sites.save(s);
        return view(b, s);
    }

    @Transactional
    public SiteView removeDomain(UUID businessId) {
        Site s = load(businessId);
        if (s.cfHostnameId != null) safeDelete(s.cfHostnameId);
        evictHosts(s);
        s.customDomain = null;
        s.cfHostnameId = null;
        s.domainStatus = Site.DomainStatus.none;
        s.domainRecords = null;
        s.domainError = null;
        s.domainRequestedAt = null;
        s.domainCheckedAt = null;
        sites.save(s);
        return view(directory.get(businessId), s);
    }

    /** "Check again" on B43, and the polling job. */
    @Transactional
    public SiteView checkDomain(UUID businessId) {
        Site s = load(businessId);
        if (s.cfHostnameId == null) throw ApiException.unprocessable("no-domain", "Connect a domain first");
        check(s);
        return view(directory.get(businessId), s);
    }

    private void check(Site s) {
        Site.DomainStatus before = s.domainStatus;
        try {
            apply(s, domains.get(s.cfHostnameId));
        } catch (RuntimeException e) {
            log.warn("Domain check failed for business {}: {}", s.businessId, e.getClass().getSimpleName());
            s.domainCheckedAt = clock.instant();
        }
        if (s.domainStatus == Site.DomainStatus.pending && s.domainRequestedAt != null
            && s.domainRequestedAt.plus(GIVE_UP_AFTER).isBefore(clock.instant())) {
            s.domainStatus = Site.DomainStatus.failed;
            s.domainError = "We could not see the DNS records after 3 days. Check them and try again.";
        }
        sites.save(s);
        if (before != s.domainStatus) evictHosts(s);
    }

    private void apply(Site s, DomainProvider.Hostname h) {
        s.domainStatus = Site.DomainStatus.valueOf(h.status());
        s.domainError = h.error();
        s.domainRecords = h.records().stream().map(r -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("type", r.type());
            m.put("name", r.name());
            m.put("value", r.value());
            m.put("purpose", r.purpose());
            return m;
        }).toList();
        s.domainCheckedAt = clock.instant();
    }

    private void safeDelete(String id) {
        try {
            domains.delete(id);
        } catch (RuntimeException e) {
            log.warn("Could not delete custom hostname: {}", e.getClass().getSimpleName());
        }
    }

    /** Job: re-check pending domains every couple of minutes. Returns how many were checked. */
    @Transactional
    public int pollPending() {
        List<Site> due = sites.pendingDomains(clock.instant().minus(POLL_EVERY));
        due.stream().limit(100).forEach(this::check);
        return Math.min(due.size(), 100);
    }

    /** Plan dropped to free: the domain stops serving but is kept so upgrading again restores it. */
    @Transactional
    public void planChanged(UUID businessId, String plan) {
        if ("pro".equals(plan)) return;
        sites.findById(businessId).ifPresent(this::evictHosts);
    }

    // ---- public ----

    private void evictHosts(Site s) {
        if (s.customDomain != null) hostCache.invalidate(s.customDomain);
    }

    /** Next.js middleware: which business does this host serve? Only active domains of live Pro businesses. */
    public Optional<String> slugForHost(String rawHost) {
        String host = normaliseDomain(rawHost);
        if (host == null) return Optional.empty();
        int colon = host.indexOf(':');
        String h = colon >= 0 ? host.substring(0, colon) : host;
        return hostCache.get(h, k -> sites.findByCustomDomain(k)
            .or(() -> k.startsWith("www.") ? sites.findByCustomDomain(k.substring(4)) : Optional.empty())
            .filter(s -> s.domainStatus == Site.DomainStatus.active && s.published)
            .flatMap(s -> directory.find(s.businessId))
            .filter(b -> b.isLive() && b.isPro())
            .map(BusinessDirectory.BusinessInfo::slug));
    }

    @Transactional
    public PublicSite publicSite(String slug) {
        var b = directory.findBySlug(slug).filter(BusinessDirectory.BusinessInfo::isLive).orElseThrow(() -> ApiException.notFound("Site"));
        Site s = load(b.id());
        if (!s.published) throw ApiException.notFound("Site");
        return toPublic(b, s, published(b, s));
    }

    /** The draft as the public would see it once published, for a preview link. Works before the site is live. */
    @Transactional
    public PublicSite draftSite(UUID businessId) {
        var b = directory.get(businessId);
        Site s = load(b.id());
        return toPublic(b, s, draft(b, s));
    }

    private PublicSite toPublic(BusinessDirectory.BusinessInfo b, Site s, SiteDocument.Doc d) {
        String canonical = s.domainStatus == Site.DomainStatus.active && b.isPro() ? "https://" + s.customDomain : web + "/" + b.slug();
        List<SiteDocument.Block> blocks = d.blocks().stream().filter(SiteDocument.Block::enabled).toList();
        List<String> enabled = blocks.stream().map(SiteDocument.Block::type).distinct().toList();
        // A custom colour stays on the site only while the business is on Pro.
        String colour = PALETTE.containsValue(d.brandColour()) || b.isPro() ? d.brandColour() : PALETTE.get("Black");
        // Pages past the plan's limit (after a downgrade) stay in the document but are not served.
        List<SiteDocument.Page> pages = d.pages().stream().limit(pageLimit(b))
            .map(pg -> new SiteDocument.Page(pg.id(), pg.slug(), pg.title(), pg.inNav(), pg.blocks().stream().filter(SiteDocument.Block::enabled).toList()))
            .toList();
        return new PublicSite(b.id(), b.slug(), b.name(), d.template(), colour, b.showPoweredBy() || !b.isPro(), SiteDocument.headline(d),
            enabled, canonical, blocks, s.publishedAt, pages, d.style());
    }
}
