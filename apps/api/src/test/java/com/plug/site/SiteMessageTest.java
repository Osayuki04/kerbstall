package com.plug.site;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.plug.Fixtures;
import com.plug.IntegrationTest;
import com.plug.shared.error.ApiException;
import com.plug.site.app.SiteDocument;
import com.plug.site.app.SiteMessageService;
import com.plug.site.app.SiteMessageService.Submission;
import com.plug.site.app.SitePreviewService;
import com.plug.site.app.SiteService;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** Starter templates publish, and a site's contact form and sign-up reach the owner. */
class SiteMessageTest extends IntegrationTest {
    @Autowired Fixtures fx;
    @Autowired SiteService sites;
    @Autowired SiteMessageService messages;
    @Autowired SitePreviewService previews;

    private String slug(UUID businessId) {
        return fx.jdbc().sql("SELECT slug FROM business WHERE id = ?").param(businessId).query(String.class).single();
    }

    private static String code(Runnable r) {
        try {
            r.run();
        } catch (ApiException e) {
            return e.code() == null ? e.getMessage() : e.code();
        }
        return null;
    }

    @Test
    void aStarterTemplateBringsItsWordsAndPublishesWithItsBaseLook() {
        UUID id = fx.liveBusiness("service").businessId();
        var view = sites.applyTemplate(id, new SiteService.TemplateRequest("tutor", true));
        var draft = view.draft();
        assertThat(draft.template()).isEqualTo("tutor");
        assertThat(draft.blocks().stream().map(SiteDocument.Block::type)).contains("pricing", "contact");
        assertThat(draft.blocks().getFirst().props()).containsEntry("headline", "Get the grade, without the stress");
        assertThat(view.templates()).anyMatch(t -> "starter".equals(t.group()));

        sites.publish(id);
        String theme = fx.jdbc().sql("SELECT theme FROM business WHERE id = ?").param(id).query(String.class).single();
        assertThat(theme).isEqualTo("studio");
        assertThat(sites.publicSite(slug(id)).theme()).isEqualTo("tutor");
    }

    @Test
    void contactFormsAndSignUpsReachTheOwnerOnlyWhileTheFormIsLive() {
        UUID id = fx.liveBusiness("service").businessId();
        String slug = slug(id);
        var start = sites.view(id).draft();

        // No form on the site yet: nothing gets in.
        assertThat(code(() -> messages.submit(slug, new Submission("contact", "Ade", "ade@example.com", null, "Hi", null, null))))
            .isEqualTo("not-found");

        List<SiteDocument.Block> home = new ArrayList<>(start.blocks());
        home.add(new SiteDocument.Block("signup", "signup", true, Map.of()));
        var contactPage = new SiteDocument.Page("contact", "contact", "Contact", true, List.of(new SiteDocument.Block("form", "contact", true, Map.of())));
        sites.saveDraft(id, new SiteDocument.Doc(start.template(), start.brandColour(), home, List.of(contactPage), start.style(), List.of()));
        // Saved but not published: still closed.
        assertThat(code(() -> messages.submit(slug, new Submission("signup", null, "a@example.com", null, null, null, null)))).isEqualTo("not-found");
        sites.publish(id);

        messages.submit(slug, new Submission("contact", " Ade ", "ade@example.com", null, "Can I book for Saturday?", "contact", null));
        messages.submit(slug, new Submission("signup", null, "Fan@Example.com", null, null, null, null));
        messages.submit(slug, new Submission("signup", null, "fan@example.com", null, null, null, null));
        // A bot filling the hidden field is told it worked, and nothing is kept.
        messages.submit(slug, new Submission("signup", null, "bot@example.com", null, null, null, "https://spam.example"));

        // The contact form is on the contact page, not the home page.
        assertThat(code(() -> messages.submit(slug, new Submission("contact", "Ade", "ade@example.com", null, "Hi", null, null)))).isEqualTo("not-found");
        assertThat(code(() -> messages.submit(slug, new Submission("contact", "Ade", null, null, "Hi", "contact", null)))).isEqualTo("contact-required");
        assertThat(code(() -> messages.submit(slug, new Submission("signup", null, "not-an-email", null, null, null, null)))).isEqualTo("bad-email");

        var inbox = messages.inbox(id);
        assertThat(inbox.contacts()).isEqualTo(1);
        assertThat(inbox.signups()).isEqualTo(1);
        assertThat(inbox.unread()).isEqualTo(1);
        var contact = inbox.messages().stream().filter(m -> m.kind().equals("contact")).findFirst().orElseThrow();
        assertThat(contact.name()).isEqualTo("Ade");
        assertThat(contact.page()).isEqualTo("contact");

        assertThat(messages.markRead(id, contact.id(), true).unread()).isZero();
        assertThat(messages.delete(id, contact.id()).contacts()).isZero();
        // Another business cannot touch these.
        UUID other = fx.liveBusiness("service").businessId();
        UUID signupId = messages.inbox(id).messages().getFirst().id();
        assertThatThrownBy(() -> messages.delete(other, signupId)).isInstanceOf(ApiException.class);
    }

    @Test
    void aPreviewLinkShowsTheDraftOfItsOwnSiteOnly() {
        UUID id = fx.liveBusiness("service").businessId();
        String slug = slug(id);
        var start = sites.view(id).draft();
        List<SiteDocument.Block> home = new ArrayList<>(start.blocks());
        home.add(new SiteDocument.Block("links", "links", true, Map.of("items", List.of(Map.of("label", "Insta", "url", "instagram.com/x")))));
        sites.saveDraft(id, new SiteDocument.Doc(start.template(), start.brandColour(), home, List.of(), start.style(), List.of()));

        var p = previews.create(id);
        assertThat(p.url()).endsWith("/" + slug + "?preview=" + p.code());
        // The draft shows through the link; the live site does not have it yet.
        assertThat(previews.open(slug, p.code()).blocks()).anyMatch(b -> b.type().equals("links"));
        assertThat(sites.publicSite(slug).blocks()).noneMatch(b -> b.type().equals("links"));

        String other = slug(fx.liveBusiness("service").businessId());
        assertThat(code(() -> previews.open(other, p.code()))).isEqualTo("not-found");
        assertThat(code(() -> previews.open(slug, "x".repeat(24)))).isEqualTo("not-found");
        assertThat(code(() -> previews.open(slug, "../../etc"))).isEqualTo("not-found");
    }
}
