package com.plug.site.app;

import com.plug.shared.error.ApiException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * The site builder's document: a template, a brand colour and an ordered list of blocks. Each block has a type and
 * props the owner edits. Empty props mean "use the business's own details", so a new site is never blank.
 */
public final class SiteDocument {
    private SiteDocument() {}

    public record Block(String id, String type, boolean enabled, Map<String, Object> props) {}

    public record Doc(String template, String brandColour, List<Block> blocks) {}

    /** One editable field of a block type, so both apps can draw the editor from the API. */
    public record Field(String key, String label, String kind, int max, List<String> options) {}

    public record BlockType(String type, String name, String description, boolean repeatable, List<Field> fields) {}

    public record Template(String key, String name, String description, String heroLayout, List<String> blocks) {}

    public static final int MAX_BLOCKS = 24;
    private static final Pattern ID = Pattern.compile("^[a-z0-9-]{1,40}$");
    private static final Pattern COLOUR = Pattern.compile("^#[0-9A-F]{6}$");

    private static Field text(String key, String label, int max) { return new Field(key, label, "text", max, List.of()); }
    private static Field longText(String key, String label, int max) { return new Field(key, label, "longtext", max, List.of()); }
    private static Field image(String key, String label) { return new Field(key, label, "image", 500, List.of()); }
    private static Field choice(String key, String label, String... options) { return new Field(key, label, "choice", 20, List.of(options)); }
    private static Field faq() { return new Field("items", "Questions", "faq", 12, List.of()); }

    private static final Field TITLE = text("title", "Title", 60);
    private static final Field INTRO = longText("intro", "Intro", 240);

    public static final List<BlockType> BLOCK_TYPES = List.of(
        new BlockType("hero", "Header", "Your name, a headline and the main button", false, List.of(
            text("headline", "Headline", 120), longText("subheadline", "Line under the headline", 240), image("imageUrl", "Photo"),
            text("buttonLabel", "Button", 30), choice("layout", "Layout", "split", "full", "minimal"))),
        new BlockType("services", "Services", "Your services and prices, each with a Book button", false, List.of(TITLE, INTRO)),
        new BlockType("drops", "Menu drops", "This week's menu while it is taking orders", false, List.of(TITLE, INTRO)),
        new BlockType("shop", "Shop", "Products people can buy", false, List.of(TITLE, INTRO)),
        new BlockType("gallery", "Gallery", "Your photos", false, List.of(TITLE, choice("layout", "Layout", "grid", "strip"))),
        new BlockType("reviews", "Reviews", "What clients said", false, List.of(TITLE)),
        new BlockType("about", "About", "Your story", false, List.of(TITLE, longText("body", "Text", 2000), image("imageUrl", "Photo"))),
        new BlockType("team", "Team", "The people who work with you", false, List.of(TITLE, INTRO)),
        new BlockType("location", "Location and hours", "Where to find you and when you are open", false, List.of(TITLE, INTRO)),
        new BlockType("faq", "Questions", "Answers to what people ask", false, List.of(TITLE, faq())),
        new BlockType("text", "Text", "A title and a paragraph", true, List.of(TITLE, longText("body", "Text", 2000))),
        new BlockType("cta", "Call to action", "A bold band with one button", true, List.of(
            text("title", "Title", 80), longText("body", "Text", 240), text("buttonLabel", "Button", 30))));

    public static final List<Template> TEMPLATES = List.of(
        new Template("studio", "Studio", "Clean and light, your photo beside your name", "split",
            List.of("hero", "services", "gallery", "reviews", "about", "team", "location")),
        new Template("editorial", "Editorial", "Large type and plenty of space, like a magazine", "minimal",
            List.of("hero", "about", "services", "gallery", "reviews", "faq", "location")),
        new Template("evening", "Evening", "Dark and moody, for salons, barbers and studios", "full",
            List.of("hero", "services", "gallery", "reviews", "team", "location")),
        new Template("market", "Market", "Bold and bright, for food, bakes and shops", "full",
            List.of("hero", "drops", "shop", "gallery", "reviews", "about", "location")));

    public static BlockType type(String type) {
        return BLOCK_TYPES.stream().filter(t -> t.type().equals(type)).findFirst().orElse(null);
    }

    public static Template template(String key) {
        return TEMPLATES.stream().filter(t -> t.key().equals(key)).findFirst().orElse(null);
    }

    /** Sections a business of this type has content for, in the template's order. */
    static List<String> starterBlocks(Template t, String businessType) {
        Set<String> skip = switch (businessType) {
            case "food" -> Set.of("services", "team");
            case "products" -> Set.of("services", "drops", "team");
            case "service" -> Set.of("drops", "shop");
            default -> Set.of();
        };
        List<String> out = new ArrayList<>();
        for (String b : t.blocks()) if (!skip.contains(b)) out.add(b);
        // A food business on a template without menu blocks still needs somewhere to order from.
        if (("food".equals(businessType)) && !out.contains("drops")) out.add(1, "drops");
        if (("food".equals(businessType) || "products".equals(businessType)) && !out.contains("shop")) out.add(Math.min(2, out.size()), "shop");
        if (("service".equals(businessType) || "mixed".equals(businessType)) && !out.contains("services")) out.add(1, "services");
        return out;
    }

    /** A fresh document from a template, with empty props so it shows the business's own details. */
    public static Doc fromTemplate(String templateKey, String brandColour, String businessType) {
        Template t = template(templateKey);
        if (t == null) throw ApiException.badRequest("bad-template", "Choose Studio, Editorial, Evening or Market");
        List<Block> blocks = new ArrayList<>();
        for (String type : starterBlocks(t, businessType)) {
            Map<String, Object> props = new LinkedHashMap<>();
            if ("hero".equals(type)) props.put("layout", t.heroLayout());
            blocks.add(new Block(type, type, true, props));
        }
        return new Doc(t.key(), brandColour, blocks);
    }

    /** The document for a site made before the builder: its section list and headline. */
    public static Doc fromLegacy(String theme, String brandColour, List<Map<String, Object>> sections, String headline) {
        Template t = template(theme) == null ? TEMPLATES.getFirst() : template(theme);
        List<Block> blocks = new ArrayList<>();
        for (Map<String, Object> m : sections) {
            String type = (String) m.get("type");
            if (type(type) == null) continue;
            Map<String, Object> props = new LinkedHashMap<>();
            if ("hero".equals(type)) {
                props.put("layout", t.heroLayout());
                if (headline != null) props.put("headline", headline);
            }
            blocks.add(new Block(type, type, !Boolean.FALSE.equals(m.get("enabled")), props));
        }
        if (blocks.isEmpty() || !"hero".equals(blocks.getFirst().type())) blocks.addFirst(new Block("hero", "hero", true, new LinkedHashMap<>(Map.of("layout", t.heroLayout()))));
        return new Doc(t.key(), brandColour, blocks);
    }

    /** Checks and cleans a document from a client. Unknown props are dropped; text is trimmed; limits are enforced. */
    public static Doc clean(Doc in) {
        if (in == null || in.blocks() == null) throw ApiException.badRequest("bad-site", "Send the site's blocks");
        if (template(in.template()) == null) throw ApiException.badRequest("bad-template", "Choose Studio, Editorial, Evening or Market");
        String colour = in.brandColour() == null ? null : in.brandColour().toUpperCase(Locale.ROOT);
        if (colour == null || !COLOUR.matcher(colour).matches()) throw ApiException.badRequest("bad-colour", "Use a colour like #0B0B0B");
        if (in.blocks().isEmpty() || !"hero".equals(in.blocks().getFirst().type())) {
            throw ApiException.badRequest("hero-first", "The header always comes first");
        }
        if (in.blocks().size() > MAX_BLOCKS) throw ApiException.badRequest("too-many-blocks", "A site can have up to " + MAX_BLOCKS + " sections");
        Set<String> ids = new HashSet<>();
        Set<String> singles = new HashSet<>();
        List<Block> out = new ArrayList<>();
        for (Block b : in.blocks()) {
            BlockType t = b == null ? null : type(b.type());
            if (t == null) throw ApiException.badRequest("bad-section", "Unknown section " + (b == null ? null : b.type()));
            if (b.id() == null || !ID.matcher(b.id()).matches()) throw ApiException.badRequest("bad-section-id", "Each section needs a short id");
            if (!ids.add(b.id())) throw ApiException.badRequest("duplicate-section-id", "Two sections have the same id");
            if (!t.repeatable() && !singles.add(t.type())) throw ApiException.badRequest("duplicate-section", t.name() + " can appear once");
            out.add(new Block(b.id(), t.type(), "hero".equals(t.type()) || b.enabled(), cleanProps(t, b.props())));
        }
        return new Doc(in.template(), colour, out);
    }

    private static Map<String, Object> cleanProps(BlockType t, Map<String, Object> in) {
        Map<String, Object> out = new LinkedHashMap<>();
        if (in == null) return out;
        for (Field f : t.fields()) {
            Object v = in.get(f.key());
            if (v == null) continue;
            switch (f.kind()) {
                case "text", "longtext" -> {
                    String s = String.valueOf(v).strip();
                    if (s.length() > f.max()) throw ApiException.badRequest("too-long", f.label() + " in " + t.name() + " is over " + f.max() + " characters");
                    if (!s.isEmpty()) out.put(f.key(), s);
                }
                case "image" -> {
                    String s = String.valueOf(v).strip();
                    if (s.isEmpty()) continue;
                    if (s.length() > f.max() || !s.startsWith("https://") && !s.startsWith("http://")) {
                        throw ApiException.badRequest("bad-image", "Choose a photo for " + t.name());
                    }
                    out.put(f.key(), s);
                }
                case "choice" -> {
                    String s = String.valueOf(v);
                    if (!f.options().contains(s)) throw ApiException.badRequest("bad-choice", f.label() + " in " + t.name() + " must be one of " + String.join(", ", f.options()));
                    out.put(f.key(), s);
                }
                case "faq" -> {
                    if (!(v instanceof List<?> list)) throw ApiException.badRequest("bad-faq", "Questions must be a list");
                    if (list.size() > f.max()) throw ApiException.badRequest("too-many-questions", "Up to " + f.max() + " questions");
                    List<Map<String, String>> items = new ArrayList<>();
                    for (Object o : list) {
                        if (!(o instanceof Map<?, ?> m)) throw ApiException.badRequest("bad-faq", "Each question needs a question and an answer");
                        String q = m.get("q") == null ? "" : String.valueOf(m.get("q")).strip();
                        String a = m.get("a") == null ? "" : String.valueOf(m.get("a")).strip();
                        if (q.length() > 160 || a.length() > 1000) throw ApiException.badRequest("too-long", "Keep questions under 160 and answers under 1000 characters");
                        if (!q.isEmpty() || !a.isEmpty()) items.add(new LinkedHashMap<>(Map.of("q", q, "a", a)));
                    }
                    if (!items.isEmpty()) out.put(f.key(), items);
                }
                default -> { }
            }
        }
        return out;
    }

    /** The headline the older endpoints and the share card read. */
    static String headline(Doc d) {
        return d.blocks().stream().filter(b -> "hero".equals(b.type())).findFirst()
            .map(b -> (String) b.props().get("headline")).orElse(null);
    }
}
