package com.plug.site;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.plug.Fixtures;
import com.plug.IntegrationTest;
import com.plug.booking.app.BookingService;
import com.plug.ordering.app.OrderService;
import com.plug.shared.error.ApiException;
import com.plug.shared.events.Events;
import com.plug.site.app.ClientService;
import com.plug.site.app.SiteDocument;
import com.plug.site.app.SiteService;
import com.plug.site.app.StoryLinkService;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class SiteTest extends IntegrationTest {
    @Autowired Fixtures fx;
    @Autowired SiteService sites;
    @Autowired StoryLinkService links;
    @Autowired ClientService clients;
    @Autowired OrderService orders;
    @Autowired BookingService bookings;

    private String slug(UUID businessId) {
        return fx.jdbc().sql("SELECT slug FROM business WHERE id = ?").param(businessId).query(String.class).single();
    }

    @Test
    void theBuilderSavesADraftAndOnlyPublishingChangesTheLiveSite() {
        var biz = fx.liveBusiness("service");
        UUID id = biz.businessId();
        String slug = slug(id);

        // A site made before the builder is turned into blocks, header first.
        var before = sites.view(id);
        assertThat(before.draft().blocks().getFirst().type()).isEqualTo("hero");
        assertThat(before.unpublishedChanges()).isFalse();
        assertThat(before.templates()).extracting(SiteDocument.Template::key).startsWith("studio", "editorial", "evening", "market");
        // Then the ten templates for this kind of business, and none for other kinds.
        assertThat(before.templates()).filteredOn(t -> "template".equals(t.group())).hasSize(10)
            .allSatisfy(t -> assertThat(t.family()).isEqualTo(before.family()));
        assertThat(sites.templatePreviews(id)).hasSize(10).allSatisfy(p -> assertThat(p.doc().blocks().getFirst().type()).isEqualTo("hero"));

        // Start from the Editorial template: a service business gets services but no shop.
        var fresh = sites.applyTemplate(id, new SiteService.TemplateRequest("editorial", true));
        assertThat(fresh.draft().template()).isEqualTo("editorial");
        assertThat(fresh.draft().blocks()).extracting(SiteDocument.Block::type).contains("services").doesNotContain("shop", "drops");
        assertThat(fresh.unpublishedChanges()).isTrue();

        // Edit the header, add a call to action, hide the gallery.
        List<SiteDocument.Block> blocks = new ArrayList<>();
        for (var b : fresh.draft().blocks()) {
            if (b.type().equals("hero")) blocks.add(new SiteDocument.Block(b.id(), "hero", true, Map.of("headline", "  Braids that last  ", "layout", "minimal", "junk", "x")));
            else blocks.add(new SiteDocument.Block(b.id(), b.type(), !b.type().equals("gallery"), b.props()));
        }
        blocks.add(new SiteDocument.Block("cta-1", "cta", true, Map.of("title", "Book before Christmas", "buttonLabel", "Book now")));
        var saved = sites.saveDraft(id, new SiteDocument.Doc("editorial", "#2f4a2a", blocks));
        assertThat(saved.draft().blocks().getFirst().props()).containsEntry("headline", "Braids that last").doesNotContainKey("junk");
        assertThat(saved.draft().brandColour()).isEqualTo("#2F4A2A");

        // Nothing is live yet.
        assertThat(sites.publicSite(slug).headline()).isNull();
        assertThat(sites.publicSite(slug).theme()).isEqualTo("studio");

        var live = sites.publish(id);
        assertThat(live.unpublishedChanges()).isFalse();
        assertThat(live.publishedAt()).isNotNull();
        var pub = sites.publicSite(slug);
        assertThat(pub.theme()).isEqualTo("editorial");
        assertThat(pub.brandColour()).isEqualTo("#2F4A2A");
        assertThat(pub.headline()).isEqualTo("Braids that last");
        assertThat(pub.blocks()).extracting(SiteDocument.Block::type).contains("cta").doesNotContain("gallery");

        // Discard throws away later edits.
        sites.saveDraft(id, new SiteDocument.Doc("evening", "#2F4A2A", blocks));
        assertThat(sites.discard(id).draft().template()).isEqualTo("editorial");

        // The rules: header first, single sections once, colours from the palette without Pro, known templates.
        assertThatThrownBy(() -> sites.saveDraft(id, new SiteDocument.Doc("editorial", "#2F4A2A", blocks.subList(1, blocks.size()))))
            .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("hero-first"));
        List<SiteDocument.Block> twice = new ArrayList<>(blocks);
        twice.add(new SiteDocument.Block("about-2", "about", true, Map.of()));
        assertThatThrownBy(() -> sites.saveDraft(id, new SiteDocument.Doc("editorial", "#2F4A2A", twice)))
            .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("duplicate-section"));
        assertThatThrownBy(() -> sites.saveDraft(id, new SiteDocument.Doc("editorial", "#123456", blocks))).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> sites.saveDraft(id, new SiteDocument.Doc("brutalist", "#2F4A2A", blocks)))
            .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("bad-template"));
    }

    @Test
    void sitesHavePagesAStyleAndAPhotoLibrary() {
        var biz = fx.liveBusiness("service");
        UUID id = biz.businessId();
        String slug = slug(id);
        var start = sites.view(id).draft();
        // Documents from before pages and styles read with the template's look and no pages.
        assertThat(start.pages()).isEmpty();
        assertThat(start.style()).isEqualTo(new SiteDocument.Style("clean", "light", "soft", "solid"));
        assertThat(sites.view(id).pageLimit()).isEqualTo(SiteDocument.FREE_PAGES);

        var about = new SiteDocument.Page("about", " About-Us ", " About us ", true, List.of(
            new SiteDocument.Block("about-text", "text", true, Map.of("title", "Who we are", "body", "Two sisters from Leicester."),
                Map.of("background", "dark", "spacing", "roomy", "align", "center", "junk", "x")),
            new SiteDocument.Block("about-photo-band", "cta", true, Map.of("title", "Book in"), Map.of("background", "image"))));
        var contact = new SiteDocument.Page("contact", "contact", "Contact", false, List.of(new SiteDocument.Block("where", "location", true, Map.of())));
        var doc = new SiteDocument.Doc("studio", "#0B0B0B", start.blocks(), List.of(about, contact),
            new SiteDocument.Style("classic", "cream", "round", "outline"), List.of("https://img.example/1.jpg", "https://img.example/1.jpg", " "));
        var saved = sites.saveDraft(id, doc).draft();
        var savedAbout = saved.pages().getFirst();
        assertThat(savedAbout.slug()).isEqualTo("about-us");
        assertThat(savedAbout.title()).isEqualTo("About us");
        assertThat(savedAbout.blocks().getFirst().style()).containsOnly(
            Map.entry("background", "dark"), Map.entry("spacing", "roomy"), Map.entry("align", "center"));
        // A photo background without a photo falls back to the usual background.
        assertThat(savedAbout.blocks().get(1).style()).isNull();
        assertThat(saved.style().font()).isEqualTo("classic");
        assertThat(saved.media()).containsExactly("https://img.example/1.jpg");

        // Mistakes the editor can make are refused with a reason.
        var reserved = new SiteDocument.Page("shop-page", "shop", "Shop", true, List.of());
        assertThatThrownBy(() -> sites.saveDraft(id, new SiteDocument.Doc("studio", "#0B0B0B", start.blocks(), List.of(reserved), null, List.of())))
            .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("reserved-page-slug"));
        var clash = new SiteDocument.Page("p2", "more", "More", true, List.of(new SiteDocument.Block(start.blocks().getFirst().id(), "text", true, Map.of())));
        assertThatThrownBy(() -> sites.saveDraft(id, new SiteDocument.Doc("studio", "#0B0B0B", start.blocks(), List.of(clash), null, List.of())))
            .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("duplicate-section-id"));
        assertThatThrownBy(() -> sites.saveDraft(id, new SiteDocument.Doc("studio", "#0B0B0B", start.blocks(), List.of(),
            new SiteDocument.Style("comic-sans", null, null, null), List.of())))
            .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("bad-style"));

        // The free plan has two extra pages; Pro has more.
        List<SiteDocument.Page> three = List.of(about, contact, new SiteDocument.Page("prices", "prices", "Prices", true, List.of()));
        assertThatThrownBy(() -> sites.saveDraft(id, new SiteDocument.Doc("studio", "#0B0B0B", start.blocks(), three, null, List.of())))
            .isInstanceOf(ApiException.class);
        fx.jdbc().sql("UPDATE business SET plan = 'pro' WHERE id = ?").param(id).update();
        assertThat(sites.saveDraft(id, new SiteDocument.Doc("studio", "#0B0B0B", start.blocks(), three, null, List.of())).draft().pages()).hasSize(3);
        sites.saveDraft(id, doc);

        // Switching template brings its look but keeps the pages and photos.
        var evening = sites.applyTemplate(id, new SiteService.TemplateRequest("evening", false)).draft();
        assertThat(evening.style().palette()).isEqualTo("dark");
        assertThat(evening.pages()).extracting(SiteDocument.Page::slug).containsExactly("about-us", "contact");
        assertThat(evening.media()).hasSize(1);

        // The older settings call (the app before pages) keeps pages too.
        sites.update(id, new SiteService.SiteUpdate(null, null, null, "Braids that last", null, null));
        var pub = sites.publicSite(slug);
        assertThat(pub.pages()).extracting(SiteDocument.Page::slug).containsExactly("about-us", "contact");
        assertThat(pub.style().palette()).isEqualTo("dark");

        // Hidden sections stay off the live page, and pages past the plan's limit are not served after a downgrade.
        fx.jdbc().sql("UPDATE business SET plan = 'free' WHERE id = ?").param(id).update();
        var hidden = new SiteDocument.Page("prices", "prices", "Prices", true, List.of(new SiteDocument.Block("price-note", "text", false, Map.of("title", "Soon"))));
        fx.jdbc().sql("UPDATE business SET plan = 'pro' WHERE id = ?").param(id).update();
        sites.saveDraft(id, new SiteDocument.Doc("studio", "#0B0B0B", start.blocks(), List.of(about, contact, hidden), null, List.of()));
        sites.publish(id);
        assertThat(sites.publicSite(slug).pages()).hasSize(3);
        assertThat(sites.publicSite(slug).pages().get(2).blocks()).isEmpty();
        fx.jdbc().sql("UPDATE business SET plan = 'free' WHERE id = ?").param(id).update();
        assertThat(sites.publicSite(slug).pages()).extracting(SiteDocument.Page::slug).containsExactly("about-us", "contact");
    }

    @Test
    void storyLinkCountsClicksAndEachOrderOnce() {
        var shop = fx.liveBusiness("food");
        fx.jdbc().sql("UPDATE business SET cash_enabled = true WHERE id = ?").param(shop.businessId()).update();
        UUID jollof = fx.product(shop.businessId(), "food", "Jollof", 1200, false);
        var drop = fx.liveDrop(shop, jollof, 6, 10);

        var card = links.dropStory(shop.businessId(), drop.dropId(), "menu", null, "snapchat");
        assertThat(card.line()).isEqualTo("6 plates left · order by 2pm");
        assertThat(card.linkLabel()).endsWith("/" + slug(shop.businessId()));
        assertThat(links.dropStory(shop.businessId(), drop.dropId(), "menu", null, "snapchat").code()).isEqualTo(card.code());

        var opened = links.open(card.code(), true);
        assertThat(opened.path()).isEqualTo("/" + slug(shop.businessId()) + "/drops/" + drop.dropId() + "?ref=" + card.code());
        links.open(card.code(), false);

        var order = orders.place(new OrderService.PlaceOrder(fx.customer(), shop.businessId(), drop.dropId(), drop.slotId(), "collection", null,
            List.of(new OrderService.LineInput(jollof, null, List.of(), 2)), null, null, true, "story_link", opened.linkId(), null));
        links.on(new Events.OrderPaid(order.order().id(), shop.businessId(), null, 2400, "GBP")); // delivered twice

        var stats = links.list(shop.businessId()).getFirst();
        assertThat(stats.clicks()).isEqualTo(1);
        assertThat(stats.orders()).isEqualTo(1);
        assertThat(stats.revenue()).isEqualTo(2400);
        assertThat(stats.revenueLabel()).isEqualTo("£24");
    }

    @Test
    void customDomainsArePro_onlyAndGoLiveAfterTheCheck() {
        var shop = fx.liveBusiness("service");
        String domain = "ivy" + UUID.randomUUID().toString().substring(0, 8) + ".co.uk";
        assertThatThrownBy(() -> sites.connectDomain(shop.businessId(), domain)).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> sites.update(shop.businessId(), new SiteService.SiteUpdate(null, "#123456", null, null, null, null)))
            .isInstanceOf(ApiException.class);

        fx.jdbc().sql("UPDATE business SET plan = 'pro' WHERE id = ?").param(shop.businessId()).update();
        var pending = sites.connectDomain(shop.businessId(), "https://" + domain.toUpperCase() + "/");
        assertThat(pending.domain().domain()).isEqualTo(domain);
        assertThat(pending.domain().status()).isEqualTo("pending");
        assertThat(pending.domain().records()).extracting(r -> r.type()).contains("CNAME", "TXT");
        assertThat(sites.slugForHost(domain)).isEmpty();

        // The poll skips domains checked in the last two minutes.
        assertThat(sites.pollPending()).isZero();
        fx.jdbc().sql("UPDATE site SET domain_checked_at = now() - interval '5 minutes' WHERE business_id = ?").param(shop.businessId()).update();
        assertThat(sites.pollPending()).isGreaterThanOrEqualTo(1);
        var site = sites.view(shop.businessId());
        assertThat(site.domain().status()).isEqualTo("active");
        assertThat(site.url()).isEqualTo("https://" + domain);
        assertThat(sites.slugForHost("www." + domain + ":443")).contains(slug(shop.businessId()));

        var other = fx.liveBusiness("service");
        fx.jdbc().sql("UPDATE business SET plan = 'pro' WHERE id = ?").param(other.businessId()).update();
        assertThatThrownBy(() -> sites.connectDomain(other.businessId(), domain))
            .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("domain-taken"));

        var failing = sites.connectDomain(other.businessId(), "broken.invalid");
        assertThat(sites.checkDomain(other.businessId()).domain().status()).isEqualTo("failed");
        assertThat(failing.domain().records()).isNotEmpty();

        var updated = sites.update(shop.businessId(), new SiteService.SiteUpdate("evening", "#123456", false, "Braids in the Jewellery Quarter",
            List.of(new SiteService.Section("hero", true), new SiteService.Section("services", true), new SiteService.Section("gallery", false)), null));
        assertThat(updated.theme()).isEqualTo("evening");
        assertThat(updated.brandColourName()).isEqualTo("Custom");
        assertThat(updated.showPoweredBy()).isFalse();
        assertThat(sites.publicSite(slug(shop.businessId())).sections()).containsExactly("hero", "services");
    }

    @Test
    void walkInsAndAppCustomersBecomeOneClient() {
        var shop = fx.liveBusiness("service");
        UUID service = fx.service(shop.businessId(), 60, 3500, 0);
        fx.jdbc().sql("UPDATE business SET cash_enabled = true WHERE id = ?").param(shop.businessId()).update();
        String phone = fx.jdbc().sql("SELECT '+4477' || lpad((floor(random() * 99999999))::int::text, 8, '0')").query(String.class).single();
        String local = "0" + phone.substring(3);

        var walkIn = bookings.addManual(new BookingService.ManualBooking(shop.businessId(), service, shop.staffId(), Fixtures.tomorrowAt(9),
            List.of(), null, "Maya Johnson", local.substring(0, 5) + " " + local.substring(5), null, null));
        bookings.complete(shop.businessId(), walkIn.id());

        var book = clients.list(shop.businessId(), "all", null);
        assertThat(book.clients()).hasSize(1);
        var maya = book.clients().getFirst();
        assertThat(maya.name()).isEqualTo("Maya Johnson");
        assertThat(maya.subtitle()).startsWith("1 visit · Last: ");
        assertThat(maya.spendLabel()).isEqualTo("£35");

        // Later she downloads the app with the same number and books again.
        UUID customer = UUID.randomUUID();
        fx.jdbc().sql("INSERT INTO app_user (id, phone, name) VALUES (?, ?, 'Maya J')").params(customer, phone).update();
        bookings.book(new BookingService.BookRequest(customer, shop.businessId(), service, shop.staffId(), Fixtures.tomorrowAt(11),
            List.of(), null, null, null, true, "marketplace", null, null));

        book = clients.list(shop.businessId(), "all", null);
        assertThat(book.clients()).hasSize(1);
        assertThat(book.clients().getFirst().customerId()).isEqualTo(customer);
        assertThat(book.clients().getFirst().subtitle()).startsWith("1 visit · Next: tomorrow 11am");
        assertThat(clients.list(shop.businessId(), "all", local.substring(1, 7)).clients()).hasSize(1);
        assertThat(clients.list(shop.businessId(), "regulars", null).clients()).isEmpty();

        var profile = clients.update(shop.businessId(), maya.id(), new ClientService.ClientUpdate(null, null, null,
            "Sensitive scalp, keep the front light.", List.of("Prefers size small")));
        assertThat(profile.notes()).isEqualTo("Sensitive scalp, keep the front light.");
        assertThat(profile.tags()).contains("New", "Prefers size small");
        assertThat(profile.history()).hasSize(2);
        assertThat(profile.history()).extracting(ClientService.HistoryItem::status).containsExactly("upcoming", "unpaid"); // cash not recorded yet
        assertThat(profile.since()).startsWith("Client since ");

        assertThatThrownBy(() -> clients.create(shop.businessId(), new ClientService.NewClient("Someone", local, null, null)))
            .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("client-exists"));
        assertThatThrownBy(() -> clients.delete(shop.businessId(), maya.id())).isInstanceOf(ApiException.class);
    }
}
