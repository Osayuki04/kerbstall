package com.plug.site.app;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.plug.business.app.BusinessDirectory;
import com.plug.business.app.BusinessService;
import com.plug.shared.error.ApiException;
import com.plug.site.domain.Site;
import com.plug.site.domain.SiteRepository;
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

    /** Brand colours on the free plan. Pro can use any colour. No pinks, per the design system. */
    public static final Map<String, String> PALETTE = new LinkedHashMap<>();
    static {
        PALETTE.put("Green", "#4F6D35");
        PALETTE.put("Forest", "#3A5226");
        PALETTE.put("Ink", "#1B1D18");
        PALETTE.put("Clay", "#9A5A3C");
        PALETTE.put("Ocean", "#2E5E6E");
        PALETTE.put("Ochre", "#A0782C");
    }

    public static final List<Theme> THEMES = List.of(
        new Theme("studio", "Studio", "Light and calm, photo first"),
        new Theme("evening", "Evening", "Dark and moody, for salons and studios"),
        new Theme("market", "Market", "Warm and bright, for food and shops"));

    private static final Pattern HOSTNAME = Pattern.compile("^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,63}$");
    static final Duration POLL_EVERY = Duration.ofMinutes(2);
    static final Duration GIVE_UP_AFTER = Duration.ofDays(3);

    public record Theme(String key, String name, String description) {}

    public record Section(String type, boolean enabled) {}

    public record DomainView(String domain, String status, List<DomainProvider.DnsRecord> records, String error, Instant checkedAt) {}

    public record SiteView(UUID businessId, String slug, String url, String shortUrl, String theme, String brandColour,
                           String brandColourName, boolean showPoweredBy, String headline, List<Section> sections, boolean published,
                           DomainView domain, boolean pro, List<Theme> themes, Map<String, String> palette) {}

    public record SiteUpdate(String theme, String brandColour, Boolean showPoweredBy, String headline, List<Section> sections, Boolean published) {}

    /** What the web app needs to render plug.to/{slug} or a custom domain. Business details come from the profile endpoint. */
    public record PublicSite(UUID businessId, String slug, String name, String theme, String brandColour, boolean showPoweredBy,
                             String headline, List<String> sections, String canonicalUrl) {}

    private final SiteRepository sites;
    private final BusinessDirectory directory;
    private final BusinessService businesses;
    private final DomainProvider domains;
    private final Clock clock;
    private final String web;
    private final Cache<String, Optional<String>> hostCache = Caffeine.newBuilder().expireAfterWrite(Duration.ofSeconds(60)).maximumSize(50_000).build();

    public SiteService(SiteRepository sites, BusinessDirectory directory, BusinessService businesses, DomainProvider domains, Clock clock,
                       @Value("${plug.public-web-url}") String web) {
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
        return new SiteView(b.id(), b.slug(), url, host() + "/" + b.slug(), b.theme(), colour, colourName, b.showPoweredBy(), s.headline,
            sections(s), s.published, domain, b.isPro(), THEMES, PALETTE);
    }

    private static List<Section> sections(Site s) {
        return s.sections.stream().map(m -> new Section((String) m.get("type"), !Boolean.FALSE.equals(m.get("enabled")))).toList();
    }

    @Transactional
    public SiteView update(UUID businessId, SiteUpdate u) {
        var b = directory.get(businessId);
        Site s = load(businessId);
        if (u.brandColour() != null) {
            String c = u.brandColour().toUpperCase(Locale.ROOT);
            if (!c.matches("^#[0-9A-F]{6}$")) throw ApiException.badRequest("bad-colour", "Use a colour like #4F6D35");
            if (!PALETTE.containsValue(c) && !b.isPro()) throw ApiException.forbidden("Custom colours are part of Plug Pro");
        }
        if (u.theme() != null && THEMES.stream().noneMatch(t -> t.key().equals(u.theme()))) {
            throw ApiException.badRequest("bad-theme", "Choose Studio, Evening or Market");
        }
        if (u.theme() != null || u.brandColour() != null || u.showPoweredBy() != null) {
            // BusinessService enforces that only Pro can hide "Powered by plug".
            businesses.update(businessId, new BusinessService.UpdateBusiness(null, null, null, null, null, null, null, null, null, null,
                null, null, u.brandColour() == null ? null : u.brandColour().toUpperCase(Locale.ROOT), u.theme(), u.showPoweredBy(), null));
        }
        if (u.headline() != null) {
            String h = u.headline().strip();
            if (h.length() > 120) throw ApiException.badRequest("headline-too-long", "Keep the headline under 120 characters");
            s.headline = h.isEmpty() ? null : h;
        }
        if (u.sections() != null) {
            Set<String> seen = new HashSet<>();
            List<Map<String, Object>> out = new ArrayList<>();
            for (Section sec : u.sections()) {
                if (sec.type() == null || !Site.SECTION_TYPES.contains(sec.type())) throw ApiException.badRequest("bad-section", "Unknown section " + sec.type());
                if (!seen.add(sec.type())) throw ApiException.badRequest("duplicate-section", "Each section can appear once");
                out.add(new LinkedHashMap<>(Map.of("type", sec.type(), "enabled", sec.enabled())));
            }
            if (out.isEmpty() || !"hero".equals(out.getFirst().get("type"))) throw ApiException.badRequest("hero-first", "The header always comes first");
            s.sections = out;
        }
        if (u.published() != null) s.published = u.published();
        sites.save(s);
        evictHosts(s);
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
        if (!b.isPro()) throw ApiException.forbidden("Custom domains are part of Plug Pro");
        String domain = normaliseDomain(raw);
        if (domain == null || !HOSTNAME.matcher(domain).matches()) throw ApiException.badRequest("bad-domain", "Enter a domain like ivyhairstudio.co.uk");
        if (domain.equals(host()) || domain.endsWith("." + host()) || domain.endsWith("plug.to")) {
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
        String canonical = s.domainStatus == Site.DomainStatus.active && b.isPro() ? "https://" + s.customDomain : web + "/" + b.slug();
        List<String> enabled = sections(s).stream().filter(Section::enabled).map(Section::type).toList();
        return new PublicSite(b.id(), b.slug(), b.name(), b.theme(), b.brandColour(), b.showPoweredBy() || !b.isPro(), s.headline, enabled, canonical);
    }
}
