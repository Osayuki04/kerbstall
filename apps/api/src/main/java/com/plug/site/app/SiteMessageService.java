package com.plug.site.app;

import com.plug.shared.error.ApiException;
import com.plug.site.domain.SiteMessage;
import com.plug.site.domain.SiteMessageRepository;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The contact form and email sign-up on a business's site. A form only accepts messages while its section is live
 * on that page, so nobody can post to a business that never added one. The owner reads them in the site dashboard.
 */
@Service
public class SiteMessageService {
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]{1,64}@[^@\\s]+\\.[^@\\s]{2,}$");

    /** website is a hidden field people never see: anything in it means a bot filled the form. */
    public record Submission(String kind, String name, String email, String phone, String message, String page, String website) {}

    public record Sent(boolean ok, String kind) {}

    public record MessageView(UUID id, String kind, String name, String email, String phone, String message, String page,
                              Instant createdAt, boolean read) {}

    /** unread counts messages from the contact form; sign-ups have nothing to read. */
    public record Inbox(long unread, long contacts, long signups, List<MessageView> messages) {}

    private final SiteService sites;
    private final SiteMessageRepository messages;

    public SiteMessageService(SiteService sites, SiteMessageRepository messages) {
        this.sites = sites;
        this.messages = messages;
    }

    @Transactional
    public Sent submit(String slug, Submission in) {
        if (in == null || !("contact".equals(in.kind()) || "signup".equals(in.kind()))) {
            throw ApiException.badRequest("bad-form", "Send a contact message or a sign-up");
        }
        SiteService.PublicSite site = sites.publicSite(slug);
        String page = blank(in.page()) ? null : in.page().strip().toLowerCase(Locale.ROOT);
        List<SiteDocument.Block> blocks = page == null ? site.blocks()
            : site.pages().stream().filter(p -> p.slug().equals(page)).findFirst()
                .map(SiteDocument.Page::blocks).orElseThrow(() -> ApiException.notFound("Page"));
        if (blocks.stream().noneMatch(b -> b.type().equals(in.kind()))) throw ApiException.notFound("Form");
        if (!blank(in.website())) return new Sent(true, in.kind());

        String email = clean(in.email(), 254);
        if (email != null && !EMAIL.matcher(email).matches()) throw ApiException.badRequest("bad-email", "Check your email address");
        String name = clean(in.name(), 80);
        if ("signup".equals(in.kind())) {
            if (email == null) throw ApiException.badRequest("email-required", "Add your email address");
            if (messages.findSignup(site.businessId(), email).isPresent()) return new Sent(true, in.kind());
            save(site.businessId(), in.kind(), name, email, null, null, page);
            return new Sent(true, in.kind());
        }
        String phone = clean(in.phone(), 32);
        String message = clean(in.message(), 2000);
        if (message == null) throw ApiException.badRequest("message-required", "Write a message");
        if (email == null && phone == null) throw ApiException.badRequest("contact-required", "Add an email or a phone number so they can reply");
        if (name == null) throw ApiException.badRequest("name-required", "Add your name");
        save(site.businessId(), in.kind(), name, email, phone, message, page);
        return new Sent(true, in.kind());
    }

    @Transactional(readOnly = true)
    public Inbox inbox(UUID businessId) {
        List<MessageView> list = messages.findTop200ByBusinessIdOrderByCreatedAtDesc(businessId).stream()
            .map(m -> new MessageView(m.id, m.kind, m.name, m.email, m.phone, m.message, m.page, m.createdAt, m.readAt != null))
            .toList();
        return new Inbox(messages.countByBusinessIdAndKindAndReadAtIsNull(businessId, "contact"), messages.countByBusinessIdAndKind(businessId, "contact"),
            messages.countByBusinessIdAndKind(businessId, "signup"), list);
    }

    @Transactional
    public Inbox markRead(UUID businessId, UUID id, boolean read) {
        SiteMessage m = messages.findByIdAndBusinessId(id, businessId).orElseThrow(() -> ApiException.notFound("Message"));
        m.readAt = read ? (m.readAt == null ? Instant.now() : m.readAt) : null;
        messages.save(m);
        return inbox(businessId);
    }

    @Transactional
    public Inbox delete(UUID businessId, UUID id) {
        messages.delete(messages.findByIdAndBusinessId(id, businessId).orElseThrow(() -> ApiException.notFound("Message")));
        return inbox(businessId);
    }

    private void save(UUID businessId, String kind, String name, String email, String phone, String message, String page) {
        SiteMessage m = new SiteMessage();
        m.businessId = businessId;
        m.kind = kind;
        m.name = name;
        m.email = email;
        m.phone = phone;
        m.message = message;
        m.page = page;
        messages.save(m);
    }

    private static boolean blank(String s) { return s == null || s.isBlank(); }

    private static String clean(String s, int max) {
        if (blank(s)) return null;
        String t = s.strip();
        if (t.length() > max) throw ApiException.badRequest("too-long", "Keep it under " + max + " characters");
        return t;
    }
}
