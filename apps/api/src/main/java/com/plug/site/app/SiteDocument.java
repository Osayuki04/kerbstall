package com.plug.site.app;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.plug.shared.error.ApiException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * The site builder's document: a template, a brand colour, a design style, the home page's blocks and any further
 * pages, each with its own blocks. Each block has a type, props the owner edits and an optional style (background,
 * spacing, alignment). Empty props mean "use the business's own details", so a new site is never blank. The photo
 * library holds photos the owner uploaded for the site. Every field after blocks is optional, so documents saved
 * before pages and styles existed still read, and older clients that only edit blocks keep the rest untouched.
 */
public final class SiteDocument {
    private SiteDocument() {}

    public record Block(String id, String type, boolean enabled, Map<String, Object> props, Map<String, Object> style) {
        @JsonCreator
        public Block {}

        public Block(String id, String type, boolean enabled, Map<String, Object> props) { this(id, type, enabled, props, null); }
    }

    /** A page after the home page, served at /{business}/{slug}. */
    public record Page(String id, String slug, String title, boolean inNav, List<Block> blocks) {}

    /** The look across the whole site. Each value is one of the options in STYLE_OPTIONS. */
    public record Style(String font, String palette, String corners, String buttons) {}

    public record Doc(String template, String brandColour, List<Block> blocks, List<Page> pages, Style style, List<String> media) {
        @JsonCreator
        public Doc {}

        public Doc(String template, String brandColour, List<Block> blocks) { this(template, brandColour, blocks, List.of(), null, List.of()); }

        public Doc withBlocks(List<Block> next) { return new Doc(template, brandColour, next, pages, style, media); }

        public Doc withTemplate(String key, Style nextStyle) { return new Doc(key, brandColour, blocks, pages, nextStyle, media); }
    }

    /** One editable field of a block type, so both apps can draw the editor from the API. */
    public record Field(String key, String label, String kind, int max, List<String> options) {}

    public record BlockType(String type, String name, String description, boolean repeatable, List<Field> fields) {}

    /**
     * A starting point. Looks (group "look") set the style and keep your words; starters (group "starter") also bring
     * sections and words written for one kind of student business. theme is the base look stored on the business for
     * older readers, one of studio, editorial, evening and market. content holds starter props by block type.
     */
    public record Template(String key, String name, String description, String heroLayout, List<String> blocks, Style style,
                           String group, String theme, Map<String, Map<String, Object>> content, String family,
                           Map<String, Map<String, String>> styles) {
        public Template(String key, String name, String description, String heroLayout, List<String> blocks, Style style) {
            this(key, name, description, heroLayout, blocks, style, "look", key, Map.of(), null, Map.of());
        }

        public Template(String key, String name, String description, String heroLayout, List<String> blocks, Style style,
                        String group, String theme, Map<String, Map<String, Object>> content) {
            this(key, name, description, heroLayout, blocks, style, group, theme, content, null, Map.of());
        }
    }

    public static final int MAX_BLOCKS = 24;
    /** Pages after the home page: two on the free plan, up to nine on Pro. */
    public static final int FREE_PAGES = 2;
    public static final int MAX_PAGES = 9;
    public static final int MAX_MEDIA = 60;
    /** Paths under /{business} that already mean something, and paths custom domains share with Kerbstall. */
    public static final Set<String> RESERVED_SLUGS = Set.of("book", "drops", "shop", "home", "p", "api", "s", "orders", "bookings",
        "sign-in", "auth", "pay", "admin", "dashboard", "explore", "join");

    public static final Map<String, List<String>> STYLE_OPTIONS = Map.of(
        "font", List.of("clean", "editorial", "classic", "bold", "friendly", "modern"),
        "palette", List.of("light", "cream", "stone", "dark", "night"),
        "corners", List.of("square", "soft", "round"),
        "buttons", List.of("solid", "outline", "soft", "pill", "underline"));

    /** Section style: what each block can set, and the values allowed. backgroundImage is a photo URL. */
    public static final Map<String, List<String>> BLOCK_STYLE_OPTIONS = Map.of(
        "background", List.of("default", "muted", "brand", "dark", "image"),
        "spacing", List.of("compact", "normal", "roomy"),
        "align", List.of("left", "center"));

    private static final Pattern ID = Pattern.compile("^[a-z0-9-]{1,40}$");
    private static final Pattern SLUG = Pattern.compile("^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$");
    private static final Pattern COLOUR = Pattern.compile("^#[0-9A-F]{6}$");

    private static Field text(String key, String label, int max) { return new Field(key, label, "text", max, List.of()); }
    private static Field longText(String key, String label, int max) { return new Field(key, label, "longtext", max, List.of()); }
    private static Field image(String key, String label) { return new Field(key, label, "image", 500, List.of()); }
    private static Field choice(String key, String label, String... options) { return new Field(key, label, "choice", 20, List.of(options)); }
    private static Field faq() { return new Field("items", "Questions", "faq", 12, List.of()); }
    private static Field links() { return new Field("items", "Links", "links", 12, List.of()); }
    private static Field prices() { return new Field("items", "Prices", "prices", 20, List.of()); }
    private static Field video() { return new Field("url", "Video link", "video", 300, List.of()); }
    private static Field datetime(String key, String label) { return new Field(key, label, "datetime", 40, List.of()); }
    private static Field button(String label) { return text("buttonLabel", label, 30); }
    private static Field buttons() { return new Field("buttons", "More buttons", "buttons", 6, List.of()); }
    private static Field layout(String... options) { return choice("layout", "Design", options); }

    /** Section designs: each section type that has more than one way to look, and its designs in order. */
    public static final Map<String, List<String>> LAYOUTS = Map.of(
        "hero", List.of("split", "full", "minimal", "centered", "banner"),
        "services", List.of("list", "cards", "menu"),
        "gallery", List.of("grid", "strip", "mosaic"),
        "reviews", List.of("cards", "quote", "list"),
        "about", List.of("side", "centered", "photo"),
        "cta", List.of("band", "card", "split"),
        "faq", List.of("list", "columns"));

    private static Field layoutOf(String type) { return layout(LAYOUTS.get(type).toArray(String[]::new)); }

    /** YouTube, Vimeo and TikTok links the site can play in place. */
    static final Pattern VIDEO = Pattern.compile(
        "^https://(?:(?:www\\.|m\\.)?youtube\\.com/(?:watch\\?v=|shorts/|embed/)[\\w-]{6,20}|youtu\\.be/[\\w-]{6,20}"
            + "|(?:www\\.)?vimeo\\.com/\\d{5,12}|(?:www\\.)?tiktok\\.com/@[\\w.]{1,30}/video/\\d{8,25})(?:[?&#/].*)?$");

    private static final Field TITLE = text("title", "Title", 60);
    private static final Field INTRO = longText("intro", "Intro", 240);

    public static final List<BlockType> BLOCK_TYPES = List.of(
        new BlockType("hero", "Header", "Your name, a headline and the main button", false, List.of(
            text("headline", "Headline", 120), longText("subheadline", "Line under the headline", 240), image("imageUrl", "Photo"),
            text("buttonLabel", "Button", 30), buttons(), layoutOf("hero"))),
        new BlockType("services", "Services", "Your services and prices, each with a Book button", false, List.of(TITLE, INTRO, layoutOf("services"))),
        new BlockType("drops", "Menu drops", "This week's menu while it is taking orders", false, List.of(TITLE, INTRO)),
        new BlockType("shop", "Shop", "Products people can buy", false, List.of(TITLE, INTRO)),
        new BlockType("gallery", "Gallery", "Your photos", false, List.of(TITLE, layoutOf("gallery"))),
        new BlockType("reviews", "Reviews", "What clients said", false, List.of(TITLE, layoutOf("reviews"))),
        new BlockType("about", "About", "Your story", false, List.of(TITLE, longText("body", "Text", 2000), image("imageUrl", "Photo"), buttons(), layoutOf("about"))),
        new BlockType("team", "Team", "The people who work with you", false, List.of(TITLE, INTRO)),
        new BlockType("location", "Location and hours", "Where to find you and when you are open", false, List.of(TITLE, INTRO)),
        new BlockType("faq", "Questions", "Answers to what people ask", false, List.of(TITLE, faq(), layoutOf("faq"))),
        new BlockType("text", "Text", "A title and a paragraph", true, List.of(TITLE, longText("body", "Text", 2000), buttons())),
        new BlockType("cta", "Call to action", "A bold band with a button", true, List.of(
            text("title", "Title", 80), longText("body", "Text", 240), text("buttonLabel", "Button", 30), buttons(), layoutOf("cta"))),
        new BlockType("links", "Links", "Buttons to your socials, playlists and anything else, like a link in bio", false, List.of(TITLE, links())),
        new BlockType("pricing", "Price list", "Prices you type yourself, for packages, lessons or extras", true, List.of(TITLE, INTRO, prices())),
        new BlockType("video", "Video", "A YouTube, Vimeo or TikTok video that plays on the page", true, List.of(TITLE, video(), longText("body", "Caption", 240))),
        new BlockType("beforeafter", "Before and after", "Two photos side by side with a slider", true, List.of(
            TITLE, image("before", "Before"), image("after", "After"), text("caption", "Caption", 120))),
        new BlockType("countdown", "Countdown", "Counts down to a drop, a launch or an event", false, List.of(
            text("title", "Title", 80), datetime("until", "Counts down to"), longText("body", "Text", 240), text("doneText", "When it reaches zero", 60))),
        new BlockType("contact", "Contact form", "People send you a message without leaving the page", false, List.of(TITLE, INTRO, button("Button"))),
        new BlockType("signup", "Email sign-up", "Collects emails for drops and news", false, List.of(
            text("title", "Title", 80), longText("body", "Text", 240), button("Button"))));

    public static final List<Template> TEMPLATES = List.of(
        new Template("studio", "Studio", "Clean and light, your photo beside your name", "split",
            List.of("hero", "services", "gallery", "reviews", "about", "team", "location"), new Style("clean", "light", "soft", "solid")),
        new Template("editorial", "Editorial", "Large type and plenty of space, like a magazine", "minimal",
            List.of("hero", "about", "services", "gallery", "reviews", "faq", "location"), new Style("editorial", "cream", "square", "solid")),
        new Template("evening", "Evening", "Dark and moody, for salons, barbers and studios", "full",
            List.of("hero", "services", "gallery", "reviews", "team", "location"), new Style("clean", "dark", "soft", "solid")),
        new Template("market", "Market", "Bold and bright, for food, bakes and shops", "full",
            List.of("hero", "drops", "shop", "gallery", "reviews", "about", "location"), new Style("bold", "light", "round", "solid")));

    /** Every template: the four looks, the older starters (still readable), then ten templates for each kind of business. */
    public static final List<Template> ALL_TEMPLATES = Stream.of(TEMPLATES.stream(), StarterTemplates.ALL.stream(), TemplateCatalog.ALL.stream())
        .flatMap(x -> x).toList();

    public static BlockType type(String type) {
        return BLOCK_TYPES.stream().filter(t -> t.type().equals(type)).findFirst().orElse(null);
    }

    public static Template template(String key) {
        return ALL_TEMPLATES.stream().filter(t -> t.key().equals(key)).findFirst().orElse(null);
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
        if (t == null) throw ApiException.badRequest("bad-template", "Choose one of the templates");
        List<Block> blocks = new ArrayList<>();
        for (String type : starterBlocks(t, businessType)) {
            Map<String, Object> props = new LinkedHashMap<>(t.content().getOrDefault(type, Map.of()));
            if ("hero".equals(type)) props.put("layout", t.heroLayout());
            Map<String, Object> look = t.styles() == null || !t.styles().containsKey(type) ? null : new LinkedHashMap<>(t.styles().get(type));
            blocks.add(new Block(type, type, true, cleanProps(type(type), props), cleanBlockStyle(type(type), look)));
        }
        return new Doc(t.key(), brandColour, blocks, List.of(), t.style(), List.of());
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
        return new Doc(t.key(), brandColour, blocks, List.of(), t.style(), List.of());
    }

    /** Checks and cleans a document from a client. Unknown props are dropped; text is trimmed; limits are enforced. */
    public static Doc clean(Doc in) { return clean(in, MAX_PAGES); }

    /** As clean(Doc), allowing at most maxPages pages after the home page. */
    public static Doc clean(Doc in, int maxPages) {
        if (in == null || in.blocks() == null) throw ApiException.badRequest("bad-site", "Send the site's blocks");
        Template template = template(in.template());
        if (template == null) throw ApiException.badRequest("bad-template", "Choose one of the templates");
        String colour = in.brandColour() == null ? null : in.brandColour().toUpperCase(Locale.ROOT);
        if (colour == null || !COLOUR.matcher(colour).matches()) throw ApiException.badRequest("bad-colour", "Use a colour like #0B0B0B");
        if (in.blocks().isEmpty() || !"hero".equals(in.blocks().getFirst().type())) {
            throw ApiException.badRequest("hero-first", "The header always comes first");
        }
        // Section ids are anchors on the live site and keys in the editor, so they are unique across every page.
        Set<String> ids = new HashSet<>();
        List<Block> home = cleanBlocks(in.blocks(), ids, "your home page");

        List<Page> pages = new ArrayList<>();
        List<Page> rawPages = in.pages() == null ? List.of() : in.pages();
        if (rawPages.size() > maxPages) {
            throw maxPages < MAX_PAGES
                ? ApiException.forbidden("More than " + maxPages + " extra pages is part of Kerbstall Pro")
                : ApiException.badRequest("too-many-pages", "A site can have up to " + maxPages + " pages after the home page");
        }
        Set<String> pageIds = new HashSet<>();
        Set<String> slugs = new HashSet<>();
        for (Page pg : rawPages) {
            if (pg == null) throw ApiException.badRequest("bad-page", "Each page needs a title and an address");
            if (pg.id() == null || !ID.matcher(pg.id()).matches() || !pageIds.add(pg.id())) throw ApiException.badRequest("bad-page-id", "Each page needs its own short id");
            String title = pg.title() == null ? "" : pg.title().strip();
            if (title.isEmpty() || title.length() > 40) throw ApiException.badRequest("bad-page-title", "Give each page a title under 40 characters");
            String slug = pg.slug() == null ? "" : pg.slug().strip().toLowerCase(Locale.ROOT);
            if (!SLUG.matcher(slug).matches()) throw ApiException.badRequest("bad-page-slug", "Page addresses use letters, numbers and dashes, like about-us");
            if (RESERVED_SLUGS.contains(slug)) throw ApiException.badRequest("reserved-page-slug", "/" + slug + " is already used. Choose another address for " + title);
            if (!slugs.add(slug)) throw ApiException.badRequest("duplicate-page-slug", "Two pages have the address /" + slug);
            if (pg.blocks() == null) throw ApiException.badRequest("bad-page", "Send the blocks for " + title);
            pages.add(new Page(pg.id(), slug, title, pg.inNav(), cleanBlocks(pg.blocks(), ids, title)));
        }

        Style style = cleanStyle(in.style(), template.style());

        List<String> media = new ArrayList<>();
        for (String url : in.media() == null ? List.<String>of() : in.media()) {
            String u = url == null ? "" : url.strip();
            if (u.isEmpty() || media.contains(u)) continue;
            if (!isUrl(u)) throw ApiException.badRequest("bad-image", "A photo in your library is not a web address");
            media.add(u);
        }
        if (media.size() > MAX_MEDIA) throw ApiException.badRequest("too-many-photos", "Keep up to " + MAX_MEDIA + " photos in your site library");

        return new Doc(in.template(), colour, home, pages, style, media);
    }

    private static List<Block> cleanBlocks(List<Block> in, Set<String> ids, String where) {
        if (in.size() > MAX_BLOCKS) throw ApiException.badRequest("too-many-blocks", "A page can have up to " + MAX_BLOCKS + " sections");
        Set<String> singles = new HashSet<>();
        List<Block> out = new ArrayList<>();
        for (Block b : in) {
            BlockType t = b == null ? null : type(b.type());
            if (t == null) throw ApiException.badRequest("bad-section", "Unknown section " + (b == null ? null : b.type()));
            if (b.id() == null || !ID.matcher(b.id()).matches()) throw ApiException.badRequest("bad-section-id", "Each section needs a short id");
            if (!ids.add(b.id())) throw ApiException.badRequest("duplicate-section-id", "Two sections have the same id");
            if (!t.repeatable() && !singles.add(t.type())) throw ApiException.badRequest("duplicate-section", t.name() + " can appear once on " + where);
            out.add(new Block(b.id(), t.type(), "hero".equals(t.type()) || b.enabled(), cleanProps(t, b.props()), cleanBlockStyle(t, b.style())));
        }
        return out;
    }

    private static Style cleanStyle(Style in, Style fallback) {
        if (in == null) return fallback;
        return new Style(option("font", in.font(), fallback.font()), option("palette", in.palette(), fallback.palette()),
            option("corners", in.corners(), fallback.corners()), option("buttons", in.buttons(), fallback.buttons()));
    }

    private static String option(String key, String value, String fallback) {
        if (value == null) return fallback;
        if (!STYLE_OPTIONS.get(key).contains(value)) throw ApiException.badRequest("bad-style", "Choose a " + key + " from " + String.join(", ", STYLE_OPTIONS.get(key)));
        return value;
    }

    private static Map<String, Object> cleanBlockStyle(BlockType t, Map<String, Object> in) {
        if (in == null || in.isEmpty()) return null;
        Map<String, Object> out = new LinkedHashMap<>();
        for (var e : BLOCK_STYLE_OPTIONS.entrySet()) {
            Object v = in.get(e.getKey());
            if (v == null) continue;
            if (!e.getValue().contains(String.valueOf(v))) {
                throw ApiException.badRequest("bad-style", "Choose a " + e.getKey() + " for " + t.name() + " from " + String.join(", ", e.getValue()));
            }
            out.put(e.getKey(), String.valueOf(v));
        }
        Object img = in.get("backgroundImage");
        if (img != null && !String.valueOf(img).isBlank()) {
            String u = String.valueOf(img).strip();
            if (!isUrl(u)) throw ApiException.badRequest("bad-image", "Choose a background photo for " + t.name());
            out.put("backgroundImage", u);
        }
        // A photo background needs a photo; without one the section keeps its usual background.
        if ("image".equals(out.get("background")) && !out.containsKey("backgroundImage")) out.remove("background");
        return out.isEmpty() ? null : out;
    }

    private static boolean isUrl(String s) { return s.length() <= 500 && (s.startsWith("https://") || s.startsWith("http://")); }

    /** Fills in what documents saved before pages and styles do not have, so every reader sees the same shape. */
    public static Doc normalise(Doc d) {
        Template t = template(d.template()) == null ? TEMPLATES.getFirst() : template(d.template());
        return new Doc(d.template(), d.brandColour(), d.blocks(), d.pages() == null ? List.of() : d.pages(),
            d.style() == null ? t.style() : d.style(), d.media() == null ? List.of() : d.media());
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
                    if (s.length() > f.max() || !isUrl(s)) {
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
                case "links" -> {
                    List<Map<String, String>> items = list(v, f, "links", (m) -> {
                        String label = str(m.get("label")), url = linkUrl(str(m.get("url")));
                        if (label.length() > 60) throw ApiException.badRequest("too-long", "Keep link names under 60 characters");
                        // Half-typed links (autosave runs while typing) are left out until they are complete.
                        if (url.isEmpty()) return null;
                        return new LinkedHashMap<>(Map.of("label", label.isEmpty() ? url : label, "url", url));
                    });
                    if (!items.isEmpty()) out.put(f.key(), items);
                }
                case "prices" -> {
                    List<Map<String, String>> items = list(v, f, "prices", (m) -> {
                        String name = str(m.get("name")), price = str(m.get("price")), note = str(m.get("note"));
                        if (name.length() > 60 || price.length() > 20 || note.length() > 160) {
                            throw ApiException.badRequest("too-long", "Keep names under 60, prices under 20 and notes under 160 characters");
                        }
                        if (name.isEmpty() && price.isEmpty() && note.isEmpty()) return null;
                        Map<String, String> item = new LinkedHashMap<>();
                        item.put("name", name);
                        item.put("price", price);
                        if (!note.isEmpty()) item.put("note", note);
                        return item;
                    });
                    if (!items.isEmpty()) out.put(f.key(), items);
                }
                case "buttons" -> {
                    List<Map<String, String>> items = list(v, f, "buttons", (m) -> {
                        String label = str(m.get("label")), url = buttonUrl(str(m.get("url")));
                        if (label.length() > 30) throw ApiException.badRequest("too-long", "Keep button words under 30 characters");
                        if (label.isEmpty() || url.isEmpty()) return null;
                        return new LinkedHashMap<>(Map.of("label", label, "url", url));
                    });
                    if (!items.isEmpty()) out.put(f.key(), items);
                }
                case "video" -> {
                    String s = String.valueOf(v).strip();
                    if (s.isEmpty()) continue;
                    if (s.length() > f.max() || !VIDEO.matcher(s).matches()) {
                        throw ApiException.badRequest("bad-video", "Paste a YouTube, Vimeo or TikTok video link");
                    }
                    out.put(f.key(), s);
                }
                case "datetime" -> {
                    String s = String.valueOf(v).strip();
                    if (s.isEmpty()) continue;
                    try {
                        out.put(f.key(), Instant.parse(s).toString());
                    } catch (DateTimeParseException e) {
                        throw ApiException.badRequest("bad-date", "Choose a date and time for " + t.name());
                    }
                }
                default -> { }
            }
        }
        return out;
    }

    private static String str(Object o) { return o == null ? "" : String.valueOf(o).strip(); }

    /**
     * A link button's address: web addresses, email and phone links. "instagram.com/me" gains https://. Anything else
     * with a scheme (javascript:, data:) is refused; an address that is not complete yet comes back empty.
     */
    static String linkUrl(String s) {
        if (s.isEmpty() || s.length() > 300) return s.isEmpty() ? s : bad();
        String lower = s.toLowerCase(Locale.ROOT);
        if (lower.startsWith("mailto:") || lower.startsWith("tel:")) return s;
        if (lower.matches("^[a-z][a-z0-9+.-]*:(?!\\d).*") && !lower.startsWith("https://") && !lower.startsWith("http://")) return bad();
        if (!lower.startsWith("https://") && !lower.startsWith("http://")) s = "https://" + s;
        String rest = s.substring(s.indexOf("://") + 3);
        String host = rest.split("[/?#]", 2)[0];
        if (s.contains(" ") || !host.contains(".") || host.endsWith(".")) return "";
        return s;
    }

    /** Where a button goes: "book" (the main booking or order button), "#section-id" on the same page, or a link. */
    static String buttonUrl(String s) {
        if ("book".equals(s)) return s;
        if (s.startsWith("#")) return ID.matcher(s.substring(1)).matches() ? s : "";
        return linkUrl(s);
    }

    private static String bad() { throw ApiException.badRequest("bad-link", "Check the web address of each link"); }

    private static List<Map<String, String>> list(Object v, Field f, String what,
                                                  java.util.function.Function<Map<?, ?>, Map<String, String>> each) {
        if (!(v instanceof List<?> raw)) throw ApiException.badRequest("bad-" + what, f.label() + " must be a list");
        if (raw.size() > f.max()) throw ApiException.badRequest("too-many-" + what, "Up to " + f.max() + " " + f.label().toLowerCase(Locale.ROOT));
        List<Map<String, String>> items = new ArrayList<>();
        for (Object o : raw) {
            if (!(o instanceof Map<?, ?> m)) throw ApiException.badRequest("bad-" + what, "Each of the " + f.label().toLowerCase(Locale.ROOT) + " needs its details");
            Map<String, String> item = each.apply(m);
            if (item != null) items.add(item);
        }
        return items;
    }

    /** The headline the older endpoints and the share card read. */
    static String headline(Doc d) {
        return d.blocks().stream().filter(b -> "hero".equals(b.type())).findFirst()
            .map(b -> (String) b.props().get("headline")).orElse(null);
    }
}
