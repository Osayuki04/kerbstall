package com.plug.connect.app;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.plug.business.app.BusinessDirectory;
import com.plug.site.app.SiteDocument;
import com.plug.site.app.SitePreviewService;
import com.plug.site.app.SiteService;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.BiFunction;
import org.springframework.stereotype.Service;

/**
 * The tools an AI app gets for one business's site. Each change is saved to the draft through {@link SiteService},
 * so it is cleaned and checked exactly as the builder's changes are, and nothing goes live until publish.
 */
@Service
public class SiteTools {

    /** A mistake the AI can fix, sent back as a tool error rather than a protocol error. */
    public static class ToolError extends RuntimeException {
        public ToolError(String message) { super(message); }
    }

    record Tool(String name, String title, String description, Map<String, Object> input, boolean readOnly, boolean destructive,
                BiFunction<UUID, JsonNode, Object> run) {}

    static final String HOME = "home";
    private static final String FORMATS = """
        Field kinds: text and longtext are plain strings (respect max). choice is one of options; the "layout" choice is \
        the section's design. image is a photo address from get_site's photos. links is [{label, url}], prices is \
        [{name, price, note}], faq is [{q, a}], buttons is [{label, url}] where url is "book" (the main booking \
        button), "#<section id>" (another section on the same page) or a web address. video is a YouTube, Vimeo or \
        TikTok link. datetime is ISO-8601, like 2027-02-14T19:30:00Z. Leave a field out to use the business's own details.""";

    private final SiteService sites;
    private final SitePreviewService previews;
    private final BusinessDirectory directory;
    private final ObjectMapper mapper;
    private final SecureRandom random = new SecureRandom();
    private final Map<String, Tool> tools = new LinkedHashMap<>();

    public SiteTools(SiteService sites, SitePreviewService previews, BusinessDirectory directory, ObjectMapper mapper) {
        this.sites = sites;
        this.previews = previews;
        this.directory = directory;
        this.mapper = mapper;
        define();
    }

    /** The tool list for MCP's tools/list. */
    public List<Map<String, Object>> list() {
        return tools.values().stream().map(t -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("name", t.name());
            m.put("title", t.title());
            m.put("description", t.description());
            m.put("inputSchema", t.input());
            m.put("annotations", Map.of("title", t.title(), "readOnlyHint", t.readOnly(), "destructiveHint", t.destructive(),
                "idempotentHint", t.readOnly(), "openWorldHint", false));
            return m;
        }).toList();
    }

    public boolean has(String name) { return tools.containsKey(name); }

    public Object call(String name, UUID businessId, JsonNode args) {
        Tool t = tools.get(name);
        if (t == null) throw new ToolError("There is no tool called " + name);
        return t.run().apply(businessId, args == null || args.isNull() ? mapper.createObjectNode() : args);
    }

    // ---- the tools ----

    private void define() {
        add("get_site", "Look at the site",
            "Start here. The site's draft: every page and section (with ids, content and design), the brand colour, the "
                + "look, the photos you can use, and whether there are changes not yet live.",
            schema(Map.of(), List.of()), true, false, (b, a) -> site(b));

        add("list_section_types", "See the kinds of section",
            "Every kind of section you can add, with its fields, field kinds, limits and designs (the \"layout\" field), "
                + "and the background, spacing and alignment each section can take. " + FORMATS,
            schema(Map.of(), List.of()), true, false, (b, a) -> sectionTypes());

        add("list_templates", "See the templates",
            "The templates for this kind of business (group \"template\": a whole site with its own sections and words) and "
                + "the style presets (group \"look\": only the look). Also the site-wide style options and the brand colours.",
            schema(Map.of(), List.of()), true, false, (b, a) -> templates(b));

        add("apply_template", "Use a template",
            "Start the draft again from a template: its pages, sections, words and look replace the draft's; photos and "
                + "brand colour stay. Confirm with the owner first if the draft has their own work in it. With "
                + "keep_sections true, only the look changes.",
            schema(Map.of(
                "template", str("The template key from list_templates"),
                "keep_sections", bool("Keep the current pages and sections and only take the template's look. Default false.")),
                List.of("template")),
            false, true, (b, a) -> {
                String key = text(a, "template");
                if (key == null) throw new ToolError("Say which template, by its key from list_templates");
                boolean keep = a.path("keep_sections").asBoolean(false);
                sites.applyTemplate(b, new SiteService.TemplateRequest(key, !keep));
                return done(b, keep ? "The look of " + key + " is on the draft." : "The draft now starts from " + key + ".");
            });

        add("set_brand_colour", "Pick the brand colour",
            "Set the colour used for buttons, highlights and coloured sections. Use one of the brand colour names or hex "
                + "values from list_templates; any other hex colour needs Kerbstall Pro.",
            schema(Map.of("colour", str("A brand colour name, like Forest, or a hex colour like #1F4D3A")), List.of("colour")),
            false, false, (b, a) -> {
                String raw = text(a, "colour");
                if (raw == null) throw new ToolError("Say which colour");
                String hex = SiteService.PALETTE.entrySet().stream().filter(e -> e.getKey().equalsIgnoreCase(raw.strip()))
                    .map(Map.Entry::getValue).findFirst().orElse(raw.strip().toUpperCase(Locale.ROOT));
                SiteDocument.Doc d = draft(b);
                save(b, new SiteDocument.Doc(d.template(), hex, d.blocks(), d.pages(), d.style(), d.media()));
                return done(b, "The brand colour is " + hex + ".");
            });

        add("set_style", "Change the look",
            "Change the site-wide look. Send only what changes. Options are in list_templates under styleOptions.",
            schema(Map.of(
                "font", str("The type, like clean, editorial, classic, bold, friendly or modern"),
                "background", str("The page colours, like light, cream, stone, dark or midnight"),
                "corners", str("square, soft or round"),
                "buttons", str("The button look: solid, outline, soft, pill or underline")), List.of()),
            false, false, (b, a) -> {
                SiteDocument.Doc d = draft(b);
                SiteDocument.Style s = d.style() == null ? new SiteDocument.Style(null, null, null, null) : d.style();
                SiteDocument.Style next = new SiteDocument.Style(or(text(a, "font"), s.font()), or(text(a, "background"), s.palette()),
                    or(text(a, "corners"), s.corners()), or(text(a, "buttons"), s.buttons()));
                checkOption("font", next.font());
                checkOption("palette", next.palette());
                checkOption("corners", next.corners());
                checkOption("buttons", next.buttons());
                save(b, new SiteDocument.Doc(d.template(), d.brandColour(), d.blocks(), d.pages(), next, d.media()));
                return done(b, "The look is updated.");
            });

        add("update_section", "Edit a section",
            "Change a section's content, design or look. props are merged into the section: send only the fields that "
                + "change, and null to clear one (it then uses the business's own details). Set props.layout to change the "
                + "section's design. style takes background, spacing, align and backgroundImage. " + FORMATS,
            schema(Map.of(
                "section_id", str("The section's id from get_site"),
                "props", obj("Fields to change, by key from list_section_types"),
                "style", obj("background (default, muted, brand, dark, image), spacing (compact, normal, roomy), align (left, center), backgroundImage (a photo address, with background image)"),
                "visible", bool("Show or hide the section. The header is always shown.")), List.of("section_id")),
            false, false, (b, a) -> {
                String id = text(a, "section_id");
                SiteDocument.Doc d = draft(b);
                Located at = locate(d, id);
                SiteDocument.Block bl = at.block();
                Map<String, Object> props = merge(bl.props(), a.get("props"));
                Map<String, Object> style = merge(bl.style(), a.get("style"));
                boolean visible = a.has("visible") ? a.get("visible").asBoolean() : bl.enabled();
                SiteDocument.Block next = new SiteDocument.Block(bl.id(), bl.type(), visible, props, style.isEmpty() ? null : style);
                save(b, replace(d, at, next));
                return Map.of("message", "Saved to the draft.", "section", findBlock(draft(b), id));
            });

        add("add_section", "Add a section",
            "Add a section to a page. Some kinds can appear only once on a page (see repeatable in list_section_types). "
                + FORMATS,
            schema(Map.of(
                "type", str("The kind of section, from list_section_types"),
                "page", str("\"home\" (default), or a page id or address from get_site"),
                "position", integer("Where it goes, counting from 1. Leave out to add it at the end. The header stays first on the home page."),
                "props", obj("Its content and design, by field key"),
                "style", obj("Its background, spacing and alignment")), List.of("type")),
            false, false, (b, a) -> {
                String type = text(a, "type");
                if (type == null || SiteDocument.type(type) == null) throw new ToolError("Unknown section type. Use one from list_section_types.");
                SiteDocument.Doc d = draft(b);
                String pageId = pageId(d, or(text(a, "page"), HOME));
                List<SiteDocument.Block> blocks = new ArrayList<>(blocksOf(d, pageId));
                String id = newId(d, type);
                Map<String, Object> style = merge(null, a.get("style"));
                SiteDocument.Block bl = new SiteDocument.Block(id, type, true, merge(null, a.get("props")), style.isEmpty() ? null : style);
                int at = a.has("position") ? Math.max(0, Math.min(blocks.size(), a.get("position").asInt() - 1)) : blocks.size();
                if (HOME.equals(pageId) && at == 0 && !"hero".equals(type)) at = Math.min(1, blocks.size());
                blocks.add(at, bl);
                save(b, withBlocks(d, pageId, blocks));
                return Map.of("message", "Added to the draft.", "section", findBlock(draft(b), id));
            });

        add("remove_section", "Remove a section",
            "Take a section off its page. The home page header can't be removed; hide sections you may want back instead.",
            schema(Map.of("section_id", str("The section's id from get_site")), List.of("section_id")),
            false, true, (b, a) -> {
                SiteDocument.Doc d = draft(b);
                Located at = locate(d, text(a, "section_id"));
                if (HOME.equals(at.pageId()) && "hero".equals(at.block().type())) throw new ToolError("The home page always has a header. Edit it instead.");
                List<SiteDocument.Block> blocks = new ArrayList<>(blocksOf(d, at.pageId()));
                blocks.removeIf(x -> x.id().equals(at.block().id()));
                save(b, withBlocks(d, at.pageId(), blocks));
                return done(b, "Removed from the draft.");
            });

        add("move_section", "Move a section",
            "Move a section to another place on its page. The header stays first on the home page.",
            schema(Map.of(
                "section_id", str("The section's id from get_site"),
                "position", integer("Its new place, counting from 1")), List.of("section_id", "position")),
            false, false, (b, a) -> {
                SiteDocument.Doc d = draft(b);
                Located at = locate(d, text(a, "section_id"));
                List<SiteDocument.Block> blocks = new ArrayList<>(blocksOf(d, at.pageId()));
                blocks.removeIf(x -> x.id().equals(at.block().id()));
                int to = Math.max(0, Math.min(blocks.size(), a.path("position").asInt(1) - 1));
                if (HOME.equals(at.pageId()) && !"hero".equals(at.block().type())) to = Math.max(1, to);
                blocks.add(to, at.block());
                save(b, withBlocks(d, at.pageId(), blocks));
                return done(b, "Moved.");
            });

        add("add_page", "Add a page",
            "Add a page after the home page, like About or Prices, with the kinds of section it starts with.",
            schema(Map.of(
                "title", str("The page's name, under 40 characters"),
                "slug", str("Its address, like about-us. Made from the title when left out."),
                "show_in_menu", bool("List it in the site's menu. Default true."),
                "sections", Map.of("type", "array", "items", Map.of("type", "string"), "description", "Kinds of section to start with, like [\"about\", \"faq\"]")),
                List.of("title")),
            false, false, (b, a) -> {
                String title = text(a, "title");
                if (title == null) throw new ToolError("Give the page a title");
                SiteDocument.Doc d = draft(b);
                String slug = or(text(a, "slug"), title).toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("(^-|-$)", "");
                String id = "page-" + suffix();
                List<SiteDocument.Block> blocks = new ArrayList<>();
                SiteDocument.Doc withPage = addPage(d, new SiteDocument.Page(id, slug, title.strip(), a.path("show_in_menu").asBoolean(true), List.of()));
                for (JsonNode t : a.path("sections")) {
                    if (SiteDocument.type(t.asText()) == null) throw new ToolError("Unknown section type " + t.asText());
                    blocks.add(new SiteDocument.Block(newId(withPage, t.asText(), blocks), t.asText(), true, Map.of(), null));
                }
                save(b, withBlocks(withPage, id, blocks));
                return Map.of("message", "Added the page /" + slug + ".", "page_id", id, "site", site(b));
            });

        add("remove_page", "Remove a page",
            "Remove a page after the home page, with its sections.",
            schema(Map.of("page", str("The page's id or address from get_site")), List.of("page")),
            false, true, (b, a) -> {
                SiteDocument.Doc d = draft(b);
                String id = pageId(d, text(a, "page"));
                if (HOME.equals(id)) throw new ToolError("The home page can't be removed");
                List<SiteDocument.Page> pages = new ArrayList<>(d.pages());
                pages.removeIf(p -> p.id().equals(id));
                save(b, new SiteDocument.Doc(d.template(), d.brandColour(), d.blocks(), pages, d.style(), d.media()));
                return done(b, "Removed the page.");
            });

        add("preview_link", "Get a preview link",
            "A private link to the draft as the real site, for 30 minutes. Give it to the owner to look at before they "
                + "publish. With template, it shows that template with the business's details instead, without changing the draft.",
            schema(Map.of("template", str("Optional: a template key, to preview it before using it")), List.of()),
            true, false, (b, a) -> {
                var p = previews.create(b, text(a, "template"));
                return Map.of("url", p.url(), "expiresAt", p.expiresAt().toString());
            });

        add("publish", "Publish the site",
            "Put the draft live for everyone. Only call this when the owner has said they want it live now.",
            schema(Map.of(), List.of()), false, true, (b, a) -> {
                var v = sites.publish(b);
                return Map.of("message", "The site is live.", "url", v.url());
            });

        add("discard_changes", "Throw away the draft",
            "Throw away every change not yet live, so the draft matches the live site again. Ask the owner first.",
            schema(Map.of(), List.of()), false, true, (b, a) -> {
                sites.discard(b);
                return done(b, "The draft matches the live site again.");
            });
    }

    // ---- views ----

    private Map<String, Object> site(UUID businessId) {
        SiteService.SiteView v = sites.view(businessId);
        var biz = directory.get(businessId);
        SiteDocument.Doc d = v.draft();
        List<Map<String, Object>> pages = new ArrayList<>();
        pages.add(page(HOME, "", "Home", true, d.blocks(), v));
        for (SiteDocument.Page p : d.pages() == null ? List.<SiteDocument.Page>of() : d.pages()) {
            pages.add(page(p.id(), p.slug(), p.title(), p.inNav(), p.blocks(), v));
        }
        List<String> photos = new ArrayList<>();
        for (String u : d.media() == null ? List.<String>of() : d.media()) if (!photos.contains(u)) photos.add(u);
        if (biz.coverUrl() != null && !photos.contains(biz.coverUrl())) photos.add(biz.coverUrl());
        for (String u : biz.photos() == null ? List.<String>of() : biz.photos()) if (!photos.contains(u)) photos.add(u);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("business", Map.of("name", biz.name(), "kind", or(v.familyName(), "General"), "about", or(biz.bio(), "")));
        out.put("url", v.url());
        out.put("live", v.published());
        out.put("unpublishedChanges", v.unpublishedChanges());
        out.put("template", d.template());
        out.put("brandColour", d.brandColour());
        out.put("style", d.style());
        out.put("pages", pages);
        out.put("photos", photos);
        out.put("pageLimit", v.pageLimit());
        out.put("pro", v.pro());
        return out;
    }

    private static Map<String, Object> page(String id, String slug, String title, boolean inNav, List<SiteDocument.Block> blocks, SiteService.SiteView v) {
        Map<String, String> names = new LinkedHashMap<>();
        for (SiteDocument.BlockType t : v.blockTypes()) names.put(t.type(), t.name());
        List<Map<String, Object>> sections = blocks.stream().map(b -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", b.id());
            m.put("type", b.type());
            m.put("name", names.getOrDefault(b.type(), b.type()));
            m.put("visible", b.enabled());
            m.put("props", b.props() == null ? Map.of() : b.props());
            if (b.style() != null && !b.style().isEmpty()) m.put("style", b.style());
            return m;
        }).toList();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", id);
        m.put("title", title);
        m.put("address", "/" + slug);
        m.put("inMenu", inNav);
        m.put("sections", sections);
        return m;
    }

    private static Map<String, Object> sectionTypes() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("types", SiteDocument.BLOCK_TYPES.stream().map(t -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("type", t.type());
            m.put("name", t.name());
            m.put("description", t.description());
            m.put("repeatable", t.repeatable());
            m.put("fields", t.fields());
            return m;
        }).toList());
        out.put("sectionStyle", SiteDocument.BLOCK_STYLE_OPTIONS);
        out.put("formats", FORMATS);
        return out;
    }

    private Map<String, Object> templates(UUID businessId) {
        SiteService.SiteView v = sites.view(businessId);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("kind", or(v.familyName(), "General"));
        out.put("current", v.draft().template());
        out.put("templates", v.templates().stream().map(t -> Map.of("key", t.key(), "name", t.name(), "description", t.description(),
            "group", "look".equals(t.group()) ? "look" : "template")).toList());
        out.put("styleOptions", SiteDocument.STYLE_OPTIONS);
        out.put("brandColours", SiteService.PALETTE);
        return out;
    }

    // ---- document edits ----

    record Located(String pageId, SiteDocument.Block block) {}

    private SiteDocument.Doc draft(UUID businessId) { return sites.view(businessId).draft(); }

    private void save(UUID businessId, SiteDocument.Doc d) { sites.saveDraft(businessId, d); }

    private Map<String, Object> done(UUID businessId, String message) {
        return Map.of("message", message, "site", site(businessId));
    }

    static Located locate(SiteDocument.Doc d, String id) {
        if (id == null) throw new ToolError("Say which section, by its id from get_site");
        for (SiteDocument.Block b : d.blocks()) if (b.id().equals(id)) return new Located(HOME, b);
        for (SiteDocument.Page p : d.pages()) for (SiteDocument.Block b : p.blocks()) if (b.id().equals(id)) return new Located(p.id(), b);
        throw new ToolError("No section has the id " + id + ". Call get_site for the ids.");
    }

    private Map<String, Object> findBlock(SiteDocument.Doc d, String id) {
        SiteDocument.Block b = locate(d, id).block();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", b.id());
        m.put("type", b.type());
        m.put("visible", b.enabled());
        m.put("props", b.props() == null ? Map.of() : b.props());
        if (b.style() != null) m.put("style", b.style());
        return m;
    }

    static String pageId(SiteDocument.Doc d, String ref) {
        if (ref == null || HOME.equalsIgnoreCase(ref) || ref.equals("/") || ref.isBlank()) return HOME;
        String r = ref.strip().replaceFirst("^/", "");
        for (SiteDocument.Page p : d.pages()) if (p.id().equals(r) || p.slug().equals(r)) return p.id();
        throw new ToolError("No page is called " + ref + ". Call get_site for the pages.");
    }

    static List<SiteDocument.Block> blocksOf(SiteDocument.Doc d, String pageId) {
        if (HOME.equals(pageId)) return d.blocks();
        return d.pages().stream().filter(p -> p.id().equals(pageId)).findFirst().map(SiteDocument.Page::blocks).orElse(List.of());
    }

    static SiteDocument.Doc withBlocks(SiteDocument.Doc d, String pageId, List<SiteDocument.Block> blocks) {
        if (HOME.equals(pageId)) return d.withBlocks(blocks);
        List<SiteDocument.Page> pages = d.pages().stream()
            .map(p -> p.id().equals(pageId) ? new SiteDocument.Page(p.id(), p.slug(), p.title(), p.inNav(), blocks) : p).toList();
        return new SiteDocument.Doc(d.template(), d.brandColour(), d.blocks(), pages, d.style(), d.media());
    }

    private static SiteDocument.Doc replace(SiteDocument.Doc d, Located at, SiteDocument.Block next) {
        List<SiteDocument.Block> blocks = blocksOf(d, at.pageId()).stream().map(b -> b.id().equals(next.id()) ? next : b).toList();
        return withBlocks(d, at.pageId(), blocks);
    }

    private static SiteDocument.Doc addPage(SiteDocument.Doc d, SiteDocument.Page p) {
        List<SiteDocument.Page> pages = new ArrayList<>(d.pages() == null ? List.of() : d.pages());
        pages.add(p);
        return new SiteDocument.Doc(d.template(), d.brandColour(), d.blocks(), pages, d.style(), d.media());
    }

    /** Merges sent fields into a section's props or style; null clears a field. */
    private Map<String, Object> merge(Map<String, Object> base, JsonNode changes) {
        Map<String, Object> out = new LinkedHashMap<>(base == null ? Map.of() : base);
        if (changes == null || changes.isNull()) return out;
        if (!changes.isObject()) throw new ToolError("props and style are objects of field keys to values");
        changes.properties().forEach(e -> {
            if (e.getValue().isNull()) out.remove(e.getKey());
            else out.put(e.getKey(), mapper.convertValue(e.getValue(), Object.class));
        });
        return out;
    }

    private String newId(SiteDocument.Doc d, String type) { return newId(d, type, List.of()); }

    private String newId(SiteDocument.Doc d, String type, List<SiteDocument.Block> extra) {
        Set<String> used = new HashSet<>();
        d.blocks().forEach(b -> used.add(b.id()));
        (d.pages() == null ? List.<SiteDocument.Page>of() : d.pages()).forEach(p -> p.blocks().forEach(b -> used.add(b.id())));
        extra.forEach(b -> used.add(b.id()));
        String id;
        do id = type + "-" + suffix(); while (used.contains(id));
        return id;
    }

    private String suffix() {
        String a = "abcdefghijklmnopqrstuvwxyz0123456789";
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < 6; i++) s.append(a.charAt(random.nextInt(a.length())));
        return s.toString();
    }

    private static void checkOption(String key, String value) {
        List<String> opts = SiteDocument.STYLE_OPTIONS.get(key);
        if (value != null && opts != null && !opts.contains(value)) {
            throw new ToolError((key.equals("palette") ? "background" : key) + " must be one of " + String.join(", ", opts));
        }
    }

    // ---- schema helpers ----

    private void add(String name, String title, String description, Map<String, Object> input, boolean readOnly, boolean destructive,
                     BiFunction<UUID, JsonNode, Object> run) {
        tools.put(name, new Tool(name, title, description, input, readOnly, destructive, run));
    }

    private static Map<String, Object> schema(Map<String, Object> props, List<String> required) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("type", "object");
        m.put("properties", props);
        if (!required.isEmpty()) m.put("required", required);
        m.put("additionalProperties", false);
        return m;
    }

    private static Map<String, Object> str(String d) { return Map.of("type", "string", "description", d); }

    private static Map<String, Object> bool(String d) { return Map.of("type", "boolean", "description", d); }

    private static Map<String, Object> integer(String d) { return Map.of("type", "integer", "minimum", 1, "description", d); }

    private static Map<String, Object> obj(String d) { return Map.of("type", "object", "description", d); }

    private static String text(JsonNode a, String key) {
        JsonNode n = a.get(key);
        if (n == null || n.isNull()) return null;
        String s = n.asText().strip();
        return s.isEmpty() ? null : s;
    }

    private static String or(String a, String b) { return a == null ? b : a; }
}
