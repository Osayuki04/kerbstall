package com.plug.site;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.shared.error.ApiException;
import com.plug.site.app.SiteDocument;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** The site document's rules, without a database: pages, styles, section styles and the photo library. */
class SiteDocumentTest {
    private static final List<SiteDocument.Block> HOME = List.of(new SiteDocument.Block("hero", "hero", true, Map.of()));

    private static SiteDocument.Doc doc(List<SiteDocument.Page> pages, SiteDocument.Style style) {
        return new SiteDocument.Doc("studio", "#0b0b0b", HOME, pages, style, List.of());
    }

    private static String code(Runnable r) {
        try {
            r.run();
        } catch (ApiException e) {
            return e.code();
        }
        return null;
    }

    @Test
    void aDocumentFromBeforePagesReadsWithTheTemplatesLook() throws Exception {
        var json = new ObjectMapper();
        var old = json.readValue("{\"template\":\"market\",\"brandColour\":\"#0B0B0B\",\"blocks\":[{\"id\":\"hero\",\"type\":\"hero\",\"enabled\":true,\"props\":{}}]}",
            SiteDocument.Doc.class);
        var d = SiteDocument.normalise(old);
        assertThat(d.pages()).isEmpty();
        assertThat(d.media()).isEmpty();
        assertThat(d.style()).isEqualTo(new SiteDocument.Style("bold", "light", "round", "solid"));
        assertThat(SiteDocument.clean(old).style()).isEqualTo(d.style());
        // And it round-trips with its new fields.
        var back = json.readValue(json.writeValueAsString(SiteDocument.clean(old)), SiteDocument.Doc.class);
        assertThat(back).isEqualTo(SiteDocument.clean(old));
    }

    @Test
    void pagesAreCleanedAndChecked() {
        var page = new SiteDocument.Page("about", " About-Us ", "  About ", true,
            List.of(new SiteDocument.Block("story", "text", true, Map.of("body", " Hi "), Map.of("background", "muted", "other", "x"))));
        var clean = SiteDocument.clean(doc(List.of(page), null)).pages().getFirst();
        assertThat(clean.slug()).isEqualTo("about-us");
        assertThat(clean.title()).isEqualTo("About");
        assertThat(clean.blocks().getFirst().props()).containsEntry("body", "Hi");
        assertThat(clean.blocks().getFirst().style()).containsOnly(Map.entry("background", "muted"));

        assertThat(code(() -> SiteDocument.clean(doc(List.of(new SiteDocument.Page("a", "book", "Book", true, List.of())), null)))).isEqualTo("reserved-page-slug");
        assertThat(code(() -> SiteDocument.clean(doc(List.of(new SiteDocument.Page("a", "two words", "X", true, List.of())), null)))).isEqualTo("bad-page-slug");
        assertThat(code(() -> SiteDocument.clean(doc(List.of(new SiteDocument.Page("a", "x", " ", true, List.of())), null)))).isEqualTo("bad-page-title");
        assertThat(code(() -> SiteDocument.clean(doc(List.of(
            new SiteDocument.Page("a", "same", "One", true, List.of()), new SiteDocument.Page("b", "same", "Two", true, List.of())), null)))).isEqualTo("duplicate-page-slug");
        // Section ids are unique across pages: they are anchors and editor keys.
        assertThat(code(() -> SiteDocument.clean(doc(List.of(new SiteDocument.Page("a", "x", "X", true,
            List.of(new SiteDocument.Block("hero", "text", true, Map.of())))), null)))).isEqualTo("duplicate-section-id");
        // A page can have a section once that the home page also has.
        assertThat(SiteDocument.clean(doc(List.of(new SiteDocument.Page("a", "x", "X", true,
            List.of(new SiteDocument.Block("hero-2", "hero", true, Map.of())))), null)).pages()).hasSize(1);
    }

    @Test
    void thePageLimitComesFromThePlan() {
        List<SiteDocument.Page> three = List.of(new SiteDocument.Page("a", "a", "A", true, List.of()),
            new SiteDocument.Page("b", "b", "B", true, List.of()), new SiteDocument.Page("c", "c", "C", true, List.of()));
        assertThatThrownBy(() -> SiteDocument.clean(doc(three, null), SiteDocument.FREE_PAGES))
            .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getMessage()).contains("Pro"));
        assertThat(SiteDocument.clean(doc(three, null), SiteDocument.MAX_PAGES).pages()).hasSize(3);
    }

    @Test
    void stylesOnlyTakeKnownValues() {
        var partial = SiteDocument.clean(doc(List.of(), new SiteDocument.Style("editorial", null, "round", null))).style();
        assertThat(partial).isEqualTo(new SiteDocument.Style("editorial", "light", "round", "solid"));
        assertThat(code(() -> SiteDocument.clean(doc(List.of(), new SiteDocument.Style(null, "neon", null, null))))).isEqualTo("bad-style");
        var bad = List.of(new SiteDocument.Block("hero", "hero", true, Map.of(), Map.of("spacing", "huge")));
        assertThat(code(() -> SiteDocument.clean(new SiteDocument.Doc("studio", "#000000", bad, List.of(), null, List.of())))).isEqualTo("bad-style");
        var photo = List.of(new SiteDocument.Block("hero", "hero", true, Map.of(), Map.of("background", "image", "backgroundImage", "javascript:alert(1)")));
        assertThat(code(() -> SiteDocument.clean(new SiteDocument.Doc("studio", "#000000", photo, List.of(), null, List.of())))).isEqualTo("bad-image");
    }

    @Test
    void thePhotoLibraryDropsBlanksAndRepeats() {
        var d = new SiteDocument.Doc("studio", "#000000", HOME, List.of(), null, List.of("https://a/1.jpg", " https://a/1.jpg ", "", "https://a/2.jpg"));
        assertThat(SiteDocument.clean(d).media()).containsExactly("https://a/1.jpg", "https://a/2.jpg");
        var bad = new SiteDocument.Doc("studio", "#000000", HOME, List.of(), null, List.of("ftp://a/1.jpg"));
        assertThat(code(() -> SiteDocument.clean(bad))).isEqualTo("bad-image");
    }

    private static SiteDocument.Doc withBlock(String type, Map<String, Object> props) {
        return new SiteDocument.Doc("studio", "#0B0B0B", List.of(new SiteDocument.Block("hero", "hero", true, Map.of()),
            new SiteDocument.Block("x", type, true, props)), List.of(), null, List.of());
    }

    private static Map<String, Object> propsOf(SiteDocument.Doc d) { return d.blocks().get(1).props(); }

    @Test
    void linkButtonsGainHttpsAndRefuseOddAddresses() {
        var d = SiteDocument.clean(withBlock("links", Map.of("items", List.of(
            Map.of("label", "Instagram", "url", "instagram.com/ivyhair"),
            Map.of("label", "", "url", "https://open.spotify.com/x"),
            Map.of("label", "Email me", "url", "mailto:hi@example.com"),
            Map.of("label", "", "url", "")))));
        assertThat(propsOf(d).get("items")).isEqualTo(List.of(
            Map.of("label", "Instagram", "url", "https://instagram.com/ivyhair"),
            Map.of("label", "https://open.spotify.com/x", "url", "https://open.spotify.com/x"),
            Map.of("label", "Email me", "url", "mailto:hi@example.com")));
        assertThat(code(() -> SiteDocument.clean(withBlock("links", Map.of("items", List.of(Map.of("label", "x", "url", "javascript:alert(1)")))))))
            .isEqualTo("bad-link");
        assertThat(code(() -> SiteDocument.clean(withBlock("links", Map.of("items", List.of(Map.of("label", "x", "url", "data:text/html,hi")))))))
            .isEqualTo("bad-link");
        // Half-typed links are left out rather than refused, because autosave runs while typing.
        assertThat(propsOf(SiteDocument.clean(withBlock("links", Map.of("items", List.of(
            Map.of("label", "Shop", "url", ""), Map.of("label", "Insta", "url", "insta")))))))
            .doesNotContainKey("items");
        assertThat(propsOf(SiteDocument.clean(withBlock("links", Map.of("items", List.of(Map.of("label", "Local", "url", "localhost:3000/x")))))))
            .doesNotContainKey("items");
    }

    @Test
    void videosMustBeFromYouTubeVimeoOrTikTok() {
        for (String ok : List.of("https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://youtu.be/dQw4w9WgXcQ?t=3",
                "https://youtube.com/shorts/abcdefghijk", "https://vimeo.com/76979871", "https://www.tiktok.com/@ivy.hair/video/7212345678901234567")) {
            assertThat(propsOf(SiteDocument.clean(withBlock("video", Map.of("url", ok)))).get("url")).isEqualTo(ok);
        }
        for (String bad : List.of("http://youtube.com/watch?v=dQw4w9WgXcQ", "https://evil.example/youtube.com/watch?v=dQw4w9WgXcQ",
                "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ")) {
            assertThat(code(() -> SiteDocument.clean(withBlock("video", Map.of("url", bad))))).isEqualTo("bad-video");
        }
    }

    @Test
    void priceListsCountdownsAndBeforeAndAfterKeepWhatTheyNeed() {
        var prices = SiteDocument.clean(withBlock("pricing", Map.of("items", List.of(
            Map.of("name", "GCSE", "price", "£25", "note", ""), Map.of("name", "", "price", "", "note", "")))));
        assertThat(propsOf(prices).get("items")).isEqualTo(List.of(Map.of("name", "GCSE", "price", "£25")));

        var countdown = SiteDocument.clean(withBlock("countdown", Map.of("until", "2027-01-15T18:00:00.000Z", "title", "Drop")));
        assertThat(propsOf(countdown)).containsEntry("until", "2027-01-15T18:00:00Z");
        assertThat(code(() -> SiteDocument.clean(withBlock("countdown", Map.of("until", "next friday"))))).isEqualTo("bad-date");

        var ba = SiteDocument.clean(withBlock("beforeafter", Map.of("before", "https://img.example/a.jpg", "after", "https://img.example/b.jpg")));
        assertThat(propsOf(ba)).containsKeys("before", "after");
        // Contact forms and sign-ups appear once a page; price lists and videos can repeat.
        assertThat(SiteDocument.type("contact").repeatable()).isFalse();
        assertThat(SiteDocument.type("pricing").repeatable()).isTrue();
    }

    @Test
    void everyStarterTemplateMakesAValidSiteForEveryKindOfBusiness() {
        assertThat(SiteDocument.ALL_TEMPLATES).hasSizeGreaterThanOrEqualTo(14);
        for (var t : SiteDocument.ALL_TEMPLATES) {
            assertThat(List.of("studio", "editorial", "evening", "market")).contains(t.theme());
            for (String kind : List.of("service", "food", "products", "mixed")) {
                var d = SiteDocument.fromTemplate(t.key(), "#0B0B0B", kind);
                assertThat(SiteDocument.clean(d)).isEqualTo(d);
                assertThat(d.style()).isEqualTo(t.style());
            }
            if ("starter".equals(t.group())) {
                var hero = SiteDocument.fromTemplate(t.key(), "#0B0B0B", "service").blocks().getFirst();
                assertThat(hero.props()).containsKey("subheadline");
            }
        }
    }
}
