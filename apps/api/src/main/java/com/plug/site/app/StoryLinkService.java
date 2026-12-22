package com.plug.site.app;

import com.plug.booking.app.BookingQueries;
import com.plug.business.app.BusinessDirectory;
import com.plug.catalog.app.CatalogService;
import com.plug.messaging.app.Formats;
import com.plug.ordering.app.DropService;
import com.plug.ordering.app.OrderQueries;
import com.plug.shared.error.ApiException;
import com.plug.shared.events.Events;
import com.plug.shared.money.Money;
import com.plug.site.domain.StoryLink;
import com.plug.site.domain.StoryLinkRepository;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/** Short links for stories, chats and QR posters (B28, B29), with click and sales counts. */
@Service
public class StoryLinkService {
    private static final String ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    public record LinkInput(String target, UUID targetId, String template, String channel) {}

    public record LinkView(UUID id, String code, String url, String shortUrl, String target, UUID targetId, String template, String channel,
                           int clicks, int orders, int bookings, long revenue, String revenueLabel, Instant lastClickAt, Instant createdAt) {}

    /** What the B28 story card shows. The image is drawn by the web app at /api/og/story. */
    public record StoryCard(String businessName, String title, String line, String imageUrl, String linkLabel, String url, String code,
                            String template, List<String> templates, String brandColour, String imageEndpoint) {}

    /** What /s/{code} opens. The web app shows guest checkout for drops, services and products. */
    public record Resolved(String code, UUID linkId, UUID businessId, String slug, String businessName, String target, UUID targetId,
                           String template, String path) {}

    private final StoryLinkRepository links;
    private final BusinessDirectory directory;
    private final DropService drops;
    private final CatalogService catalog;
    private final OrderQueries orders;
    private final BookingQueries bookings;
    private final JdbcClient jdbc;
    private final String web;
    private final String api;

    public StoryLinkService(StoryLinkRepository links, BusinessDirectory directory, DropService drops, CatalogService catalog,
                            OrderQueries orders, BookingQueries bookings, JdbcClient jdbc,
                            @Value("${plug.public-web-url}") String web, @Value("${plug.public-api-url}") String api) {
        this.links = links;
        this.directory = directory;
        this.drops = drops;
        this.catalog = catalog;
        this.orders = orders;
        this.bookings = bookings;
        this.jdbc = jdbc;
        this.web = web;
        this.api = api;
    }

    static String newCode() {
        StringBuilder sb = new StringBuilder(7);
        for (int i = 0; i < 7; i++) sb.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
        return sb.toString();
    }

    private String host() { return web.replaceFirst("^https?://", ""); }

    /** Returns the existing link for the same target, template and channel, so counts are not split. */
    @Transactional
    public LinkView create(UUID businessId, LinkInput in) {
        StoryLink.Target target = parse(StoryLink.Target.class, in.target() == null ? "profile" : in.target(), "target");
        StoryLink.Template template = parse(StoryLink.Template.class, in.template() == null ? defaultTemplate(target) : in.template(), "template");
        StoryLink.Channel channel = parse(StoryLink.Channel.class, in.channel() == null ? "link" : in.channel(), "channel");
        checkTarget(businessId, target, in.targetId());
        UUID targetId = target == StoryLink.Target.profile || target == StoryLink.Target.shop ? null : in.targetId();
        var existing = links.findFirstByBusinessIdAndTargetAndTargetIdAndTemplateAndChannel(businessId, target, targetId, template, channel);
        if (existing.isPresent()) return view(existing.get());
        for (int attempt = 0; attempt < 5; attempt++) {
            String code = newCode();
            if (links.findByCode(code).isPresent()) continue;
            StoryLink l = new StoryLink();
            l.businessId = businessId;
            l.code = code;
            l.target = target;
            l.targetId = targetId;
            l.template = template;
            l.channel = channel;
            l.utm = Map.of("source", channel.name(), "medium", channel == StoryLink.Channel.qr ? "print" : "social");
            return view(links.saveAndFlush(l));
        }
        throw new IllegalStateException("Could not allocate a link code");
    }

    private static String defaultTemplate(StoryLink.Target t) {
        return switch (t) {
            case drop -> "menu";
            case product, service -> "item";
            default -> "profile";
        };
    }

    private static <E extends Enum<E>> E parse(Class<E> type, String value, String field) {
        try {
            return Enum.valueOf(type, value);
        } catch (IllegalArgumentException e) {
            throw ApiException.badRequest("bad-" + field, "Unknown " + field + " " + value);
        }
    }

    private void checkTarget(UUID businessId, StoryLink.Target target, UUID id) {
        boolean ok = switch (target) {
            case profile, shop -> true;
            case drop -> id != null && drops.one(businessId, id).businessId().equals(businessId);
            case service -> id != null && catalog.findService(id).filter(s -> s.businessId().equals(businessId)).isPresent();
            case product -> id != null && catalog.product(id).businessId().equals(businessId);
        };
        if (!ok) throw ApiException.notFound(target.name());
    }

    public List<LinkView> list(UUID businessId) {
        return links.findByBusinessIdOrderByCreatedAtDesc(businessId).stream().map(this::view).toList();
    }

    private LinkView view(StoryLink l) {
        String currency = directory.get(l.businessId).currency();
        return new LinkView(l.id, l.code, web + "/s/" + l.code, host() + "/s/" + l.code, l.target.name(), l.targetId, l.template.name(),
            l.channel.name(), l.clicks, l.orders, l.bookings, l.revenue, Money.display(l.revenue, currency), l.lastClickAt, l.createdAt);
    }

    /** B28: the card for a drop. Templates: menu (whole drop), item (one dish), sold_out_soon. */
    @Transactional
    public StoryCard dropStory(UUID businessId, UUID dropId, String templateKey, UUID productId, String channel) {
        var b = directory.get(businessId);
        var d = drops.one(businessId, dropId);
        if ("draft".equals(d.status())) throw ApiException.unprocessable("not-published", "Publish the drop before sharing it");
        String template = templateKey == null ? "menu" : templateKey;
        int left = d.items().stream().mapToInt(DropService.DropItemView::qtyLeft).sum();
        String cutoff = Formats.time(d.orderCutoff(), b.zone());
        String title;
        String line;
        String image = d.coverUrl();
        switch (template) {
            case "menu" -> {
                title = d.title();
                line = (left == 0 ? "Sold out" : left + (left == 1 ? " plate left" : " plates left")) + " · order by " + cutoff;
            }
            case "item" -> {
                var item = d.items().stream().filter(i -> productId == null || i.productId().equals(productId)).findFirst()
                    .orElseThrow(() -> ApiException.notFound("Dish"));
                title = item.name();
                line = Money.display(item.price(), d.currency()) + " · " + (item.soldOut() ? "sold out" : item.qtyLeft() + " left") + " · order by " + cutoff;
                if (item.photo() != null) image = item.photo();
            }
            case "sold_out_soon" -> {
                title = left <= 5 && left > 0 ? "Almost gone" : d.title();
                line = (left == 0 ? "Sold out" : "Only " + left + " left") + " · order by " + cutoff;
            }
            default -> throw ApiException.badRequest("bad-template", "Use menu, item or sold_out_soon");
        }
        var link = create(businessId, new LinkInput("drop", dropId, template, channel == null ? "link" : channel));
        if (image == null) image = b.coverUrl();
        String og = web + "/api/og/story?code=" + link.code();
        return new StoryCard(b.name(), title, line, image, host() + "/" + b.slug(), link.url(), link.code(), template,
            List.of("menu", "item", "sold_out_soon"), b.brandColour(), og);
    }

    /** B29: what the QR poster prints. The code itself and the poster PDF are drawn by the web app. */
    public record QrPoster(String heading, String caption, String linkLabel, String url, String code, String brandColour,
                           List<String> formats, Map<String, String> posterUrls) {}

    @Transactional
    public QrPoster qr(UUID businessId) {
        var b = directory.get(businessId);
        var link = create(businessId, new LinkInput("profile", null, "poster", "qr"));
        boolean food = "food".equals(b.type()) || "products".equals(b.type());
        String heading = (food ? "Order from " : "Book with ") + b.name();
        String caption = food ? "Scan to see the menu and order" : "Scan to see prices and book";
        Map<String, String> posters = new java.util.LinkedHashMap<>();
        for (String f : List.of("sticker", "a5", "a4")) posters.put(f, web + "/api/poster/" + b.slug() + "?format=" + f + "&code=" + link.code());
        return new QrPoster(heading, caption, host() + "/" + b.slug(), link.url(), link.code(), b.brandColour(), List.of("sticker", "a5", "a4"), posters);
    }

    /** Public: /s/{code}. Counts the click. */
    @Transactional
    public Resolved open(String code, boolean countClick) {
        StoryLink l = links.findByCode(code).orElseThrow(() -> ApiException.notFound("Link"));
        var b = directory.find(l.businessId).filter(BusinessDirectory.BusinessInfo::isLive).orElseThrow(() -> ApiException.notFound("Link"));
        if (countClick) {
            jdbc.sql("UPDATE story_link SET clicks = clicks + 1, last_click_at = now() WHERE id = :id").param("id", l.id).update();
        }
        String path = switch (l.target) {
            case profile -> "/" + b.slug();
            case shop -> "/" + b.slug() + "/shop";
            case drop -> "/" + b.slug() + "/drops/" + l.targetId;
            case service -> "/" + b.slug() + "/book/" + l.targetId;
            case product -> "/" + b.slug() + "/shop/" + l.targetId;
        };
        return new Resolved(l.code, l.id, b.id(), b.slug(), b.name(), l.target.name(), l.targetId, l.template.name(), path + "?ref=" + l.code);
    }

    // ---- attribution ----

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.OrderPaid e) {
        orders.attribution(e.orderId()).filter(a -> a.storyLinkId() != null)
            .ifPresent(a -> convert(a.storyLinkId(), a.businessId(), "order", a.id(), a.value()));
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Events.AppointmentConfirmed e) {
        bookings.attribution(e.appointmentId()).filter(a -> a.storyLinkId() != null)
            .ifPresent(a -> convert(a.storyLinkId(), a.businessId(), "appointment", a.id(), a.value()));
    }

    /** Each order or booking counts once, even if the event is delivered again. */
    void convert(UUID linkId, UUID businessId, String refType, UUID refId, long value) {
        int inserted = jdbc.sql("""
            INSERT INTO story_link_conversion (story_link_id, ref_type, ref_id, value)
            SELECT id, :t, :r, :v FROM story_link WHERE id = :l AND business_id = :b
            ON CONFLICT DO NOTHING""")
            .param("l", linkId).param("b", businessId).param("t", refType).param("r", refId).param("v", value).update();
        if (inserted == 0) return;
        String counter = "order".equals(refType) ? "orders" : "bookings";
        jdbc.sql("UPDATE story_link SET " + counter + " = " + counter + " + 1, revenue = revenue + :v WHERE id = :l")
            .param("v", value).param("l", linkId).update();
    }
}
