package com.plug.site;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.plug.shared.error.ApiException;
import com.plug.site.app.SiteDocument;
import com.plug.site.app.TemplateCatalog;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

/** Ten templates for each kind of business, each one a valid site for any business that picks it. */
class TemplateCatalogTest {
    private static List<SiteDocument.Template> catalogue() {
        return SiteDocument.ALL_TEMPLATES.stream().filter(t -> "template".equals(t.group())).toList();
    }

    @Test
    void everyKindOfBusinessHasTenTemplatesWithTheirOwnKeys() {
        Map<String, Long> byFamily = catalogue().stream().collect(Collectors.groupingBy(SiteDocument.Template::family, Collectors.counting()));
        assertThat(byFamily).hasSize(16).allSatisfy((family, count) -> assertThat(count).as(family).isEqualTo(10L));
        Set<String> keys = new HashSet<>();
        for (var t : SiteDocument.ALL_TEMPLATES) assertThat(keys.add(t.key())).as(t.key()).isTrue();
    }

    @Test
    void everyTemplateMakesAValidSiteForEveryKindOfBusiness() {
        for (var t : catalogue()) {
            for (String type : List.of("service", "food", "products", "mixed")) {
                var doc = SiteDocument.fromTemplate(t.key(), "#0B0B0B", type);
                var clean = SiteDocument.clean(doc);
                assertThat(clean.blocks().getFirst().type()).as(t.key()).isEqualTo("hero");
                assertThat(clean.blocks().getFirst().props().get("layout")).as(t.key()).isEqualTo(t.heroLayout());
                assertThat(clean.blocks().getFirst().props().get("headline")).as(t.key()).isNotNull();
            }
        }
    }

    @Test
    void templatesForOneBusinessLookDifferentFromEachOther() {
        var hair = catalogue().stream().filter(t -> "hair".equals(t.family())).toList();
        // Ten designs: no two share the same header, look and order of sections.
        Set<String> looks = hair.stream().map(t -> t.heroLayout() + t.style() + t.blocks()).collect(Collectors.toSet());
        assertThat(looks).hasSize(10);
        var editorial = SiteDocument.fromTemplate("hair-editorial", "#0B0B0B", "service");
        var services = editorial.blocks().stream().filter(b -> "services".equals(b.type())).findFirst().orElseThrow();
        assertThat(services.props()).containsEntry("layout", "menu");
        var reviews = editorial.blocks().stream().filter(b -> "reviews".equals(b.type())).findFirst().orElseThrow();
        assertThat(reviews.style()).containsEntry("background", "muted");
    }

    @Test
    void aBusinessSeesTemplatesForItsOwnKind() {
        assertThat(TemplateCatalog.familyOf(List.of("braids"), "service")).isEqualTo("hair");
        assertThat(TemplateCatalog.familyOf(List.of("unknown", "lashes"), "service")).isEqualTo("lashes");
        assertThat(TemplateCatalog.familyOf(List.of(), "food")).isEqualTo("food");
        assertThat(TemplateCatalog.familyOf(List.of(), "products")).isEqualTo("shop");
        assertThat(TemplateCatalog.familyOf(null, "service")).isEqualTo("general");
    }

    @Test
    void buttonsGoToBookingASectionOrALinkAndNothingElse() {
        var t = SiteDocument.type("cta");
        var blocks = List.of(new SiteDocument.Block("hero", "hero", true, Map.of()),
            new SiteDocument.Block("cta", "cta", true, Map.of("buttons", List.of(
                Map.of("label", "Book", "url", "book"), Map.of("label", "Prices", "url", "#services"),
                Map.of("label", "Insta", "url", "instagram.com/me"), Map.of("label", "", "url", "book"), Map.of("label", "Half", "url", "insta")))));
        var clean = SiteDocument.clean(new SiteDocument.Doc("studio", "#0B0B0B", blocks, List.of(), null, List.of()));
        assertThat(t).isNotNull();
        assertThat(clean.blocks().get(1).props().get("buttons")).isEqualTo(List.of(
            Map.of("label", "Book", "url", "book"), Map.of("label", "Prices", "url", "#services"),
            Map.of("label", "Insta", "url", "https://instagram.com/me")));
        var bad = List.of(new SiteDocument.Block("hero", "hero", true, Map.of("buttons", List.of(Map.of("label", "x", "url", "javascript:alert(1)")))));
        assertThatThrownBy(() -> SiteDocument.clean(new SiteDocument.Doc("studio", "#0B0B0B", bad, List.of(), null, List.of())))
            .isInstanceOf(ApiException.class);
    }
}
