package com.plug.site.app;

import com.plug.business.app.BusinessDirectory;
import com.plug.shared.error.ApiException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

/**
 * Preview links: the owner sees their unpublished draft on the real site, from the phone or to show a friend. A link
 * is a random code kept in Redis for 30 minutes and only opens the site it was made for. Pages carry noindex.
 */
@Service
public class SitePreviewService {
    static final Duration TTL = Duration.ofMinutes(30);
    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    private static final Pattern CODE = Pattern.compile("^[A-Za-z0-9]{24}$");
    private static final SecureRandom RANDOM = new SecureRandom();

    public record Preview(String code, String url, Instant expiresAt) {}

    private final StringRedisTemplate redis;
    private final SiteService sites;
    private final BusinessDirectory directory;
    private final Clock clock;
    private final String web;

    public SitePreviewService(StringRedisTemplate redis, SiteService sites, BusinessDirectory directory, Clock clock,
                              @Value("${plug.public-web-url}") String web) {
        this.redis = redis;
        this.sites = sites;
        this.directory = directory;
        this.clock = clock;
        this.web = web;
    }

    public Preview create(UUID businessId) {
        var b = directory.get(businessId);
        StringBuilder code = new StringBuilder(24);
        for (int i = 0; i < 24; i++) code.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
        redis.opsForValue().set(key(code.toString()), businessId.toString(), TTL);
        return new Preview(code.toString(), web + "/" + b.slug() + "?preview=" + code, clock.instant().plus(TTL));
    }

    public SiteService.PublicSite open(String slug, String code) {
        if (code == null || !CODE.matcher(code).matches()) throw ApiException.notFound("Preview");
        String id = redis.opsForValue().get(key(code));
        var b = directory.findBySlug(slug).orElseThrow(() -> ApiException.notFound("Preview"));
        if (id == null || !id.equals(b.id().toString())) throw ApiException.notFound("Preview");
        return sites.draftSite(b.id());
    }

    private static String key(String code) { return "site-preview:" + code; }
}
