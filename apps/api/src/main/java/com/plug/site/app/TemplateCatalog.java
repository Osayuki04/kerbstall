package com.plug.site.app;

import com.plug.site.app.SiteDocument.Style;
import com.plug.site.app.SiteDocument.Template;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Ten templates for each kind of business. A template is one of ten designs (a look, a header, an order of sections
 * and a design for each section) filled with words written for that kind of business. A hair business sees ten hair
 * templates and never a meal-prep one. Services, products, reviews and photos still come from the business itself.
 */
public final class TemplateCatalog {
    private TemplateCatalog() {}

    /** A kind of business: the categories it covers and the words its templates start with. */
    record Family(String key, String name, String kind, Set<String> categories, List<String> headlines, String sub, String button,
                  String servicesTitle, String servicesIntro, String galleryTitle, String reviewsTitle, String aboutTitle, String aboutBody,
                  List<Map<String, String>> faq, String ctaTitle, String ctaBody, String signupTitle, String signupBody,
                  String extra, Map<String, Object> extraProps) {}

    /**
     * A design: its look, its header and the order of its sections. "main" stands for services, or menu and shop for
     * food and products; "extra" for the family's own section (before and after, or a price list). layouts and styles
     * are by section type.
     */
    record Design(String key, String name, String description, Style style, String theme, String hero, List<String> blocks,
                  Map<String, String> layouts, Map<String, Map<String, String>> styles, int headline) {}

    private static Map<String, String> qa(String q, String a) { return Map.of("q", q, "a", a); }

    private static Map<String, Object> m(Object... kv) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) out.put((String) kv[i], kv[i + 1]);
        return out;
    }

    private static Map<String, String> s(String... kv) {
        Map<String, String> out = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) out.put(kv[i], kv[i + 1]);
        return out;
    }

    private static Map<String, String> price(String name, String price, String note) {
        Map<String, String> out = new LinkedHashMap<>();
        out.put("name", name);
        out.put("price", price);
        if (note != null) out.put("note", note);
        return out;
    }

    private static Map<String, Object> beforeAfter(String caption) { return m("title", "Before and after", "caption", caption); }

    private static Map<String, Object> prices(String title, String intro, List<Map<String, String>> items) {
        return m("title", title, "intro", intro, "items", items);
    }

    static final List<Family> FAMILIES = List.of(
        new Family("hair", "Hair", "service", Set.of("hair", "braids", "locs"),
            List.of("Hair that lasts all term", "Your next style starts here", "Braids, locs and silk presses, done right"),
            "Book a slot that fits round your week. Clear prices, no surprises.", "Book a slot",
            "Styles and prices", "Prices include hair unless it says otherwise.", "Recent work", "What clients say",
            "About me", "I've been doing hair since school and now I do it properly: neat parts, healthy edges and styles that last.",
            List.of(qa("Do I need to wash my hair first?", "Yes please. Come with it washed, dried and detangled."),
                qa("Is hair included?", "For most styles, yes. The booking says if it isn't."),
                qa("How long will it take?", "Most styles take three to six hours. Bring snacks and a charger.")),
            "Ready for your next style?", "Pick a time that suits you and pay a small deposit to hold it.",
            "Get first pick of cancellations", "Last-minute slots go to this list first.",
            "beforeafter", beforeAfter("Medium knotless, waist length")),
        new Family("barber", "Barber", "service", Set.of("barber"),
            List.of("Sharp cuts, on your schedule", "Fresh trims, no waiting about", "Fades, lineups and beard work"),
            "Walk out looking right. Book online in a minute.", "Book a cut",
            "Cuts and prices", "Every cut includes a wash and style.", "Fresh cuts", "What clients say",
            "About the chair", "Clean fades and honest advice. I take my time so you don't have to come back next week.",
            List.of(qa("Do you take walk-ins?", "Booked slots come first. Message me and I'll fit you in if I can."),
                qa("How long does a cut take?", "About 30 to 45 minutes, longer with a beard."),
                qa("Can I bring a photo?", "Please do. It's the fastest way to get exactly what you want.")),
            "Due a fresh cut?", "Grab a slot this week before they go.",
            "Hear about free slots first", "Cancellations and late slots go to this list first.",
            "beforeafter", beforeAfter("Skin fade with a sharp lineup")),
        new Family("nails", "Nails", "service", Set.of("nails"),
            List.of("Nails you'll keep looking at", "Neat sets that last", "Gel, BIAB and nail art"),
            "Clean prep, careful work and sets that last three weeks.", "Book your set",
            "Sets and prices", "Nail art is priced by the design. Send a photo for a quote.", "Latest sets", "What clients say",
            "About me", "I'm fully trained and obsessed with clean cuticles. Every set is done slowly and properly.",
            List.of(qa("How long do they last?", "Two to four weeks, depending on your nails and how you treat them."),
                qa("Do you do removals?", "Yes, and it's free if you're rebooking with me."),
                qa("Can I bring my own design?", "Of course. Send it when you book so I can plan the time.")),
            "Time for a fresh set?", "Book now and send your inspo photos ahead.",
            "Be first to see new designs", "New sets and free slots, straight to your inbox.",
            "beforeafter", beforeAfter("BIAB overlay with chrome tips")),
        new Family("lashes", "Lashes and brows", "service", Set.of("lashes", "brows"),
            List.of("Lashes that look like you, only more", "Wake up done", "Lash sets, lifts and brow lamination"),
            "Classic, hybrid and volume sets, lifts and brows. Fully trained and insured.", "Book now",
            "Treatments and prices", "Infills are for sets under three weeks old.", "Recent sets", "What clients say",
            "About me", "I'm a trained lash and brow artist. I'll suggest what suits your eyes, not just what's trending.",
            List.of(qa("How long do they last?", "Two to three weeks before an infill, with good aftercare."),
                qa("Do you patch test?", "Yes, at least 24 hours before your first appointment."),
                qa("Can I wear mascara?", "Not on extensions. They should look done without it.")),
            "Ready to skip the mascara?", "Book your set and come with clean, make-up free eyes.",
            "Get first pick of cancellations", "Last-minute slots go to this list first.",
            "beforeafter", beforeAfter("Hybrid set, 10 to 12 mm")),
        new Family("beauty", "Make-up and skin", "service", Set.of("makeup", "skincare", "aesthetics"),
            List.of("Skin and glam for every occasion", "Look like yourself, on your best day", "Make-up and skin, done with care"),
            "Make-up for nights out, formals and shoots, and skin treatments that actually help.", "Book now",
            "Treatments and prices", "Travel to you is added at checkout.", "Recent looks", "What clients say",
            "About me", "I work with every skin tone and type. Tell me the look and I'll make it last all night.",
            List.of(qa("Do you travel?", "Yes, around the area. The travel fee shows when you book."),
                qa("Do you do trials?", "Yes for bridal and formals. Book a trial a few weeks before."),
                qa("What should I do before?", "Come with a clean, moisturised face and no make-up.")),
            "Got an event coming up?", "Weekends go fast, so book early.",
            "Hear about free dates first", "Cancellations and offers go to this list first.",
            "beforeafter", beforeAfter("Soft glam for a summer ball")),
        new Family("wellness", "Massage and wellness", "service", Set.of("massage"),
            List.of("Time to switch off", "Massage that actually helps", "Unwind properly"),
            "Sports, deep tissue and relaxing massage from a qualified therapist.", "Book a session",
            "Treatments and prices", "All sessions include a short chat about what you need.", "The space", "What clients say",
            "About me", "I'm a qualified massage therapist. I work with students, athletes and anyone carrying stress in their shoulders.",
            List.of(qa("What should I wear?", "Whatever's comfortable. You'll be covered with towels throughout."),
                qa("Is it OK if I'm injured?", "Tell me when you book. I'll adapt the session or point you elsewhere."),
                qa("How long is a session?", "30, 60 or 90 minutes. Most people start with 60.")),
            "Your shoulders will thank you", "Book a session this week.",
            "Get offers and free slots", "Quiet-time offers go to this list first.",
            null, Map.of()),
        new Family("fitness", "Fitness", "service", Set.of("fitness"),
            List.of("Get stronger, one session at a time", "Training that fits your timetable", "Your coach, in your corner"),
            "One-to-one and small group training, with a plan that fits your week.", "Book a session",
            "Sessions and prices", "Your first session includes a plan and a goal-setting chat.", "In the gym", "What clients say",
            "About me", "I'm a qualified personal trainer. I build plans you can stick to round lectures, shifts and nights out.",
            List.of(qa("Do I need to be fit already?", "No. We start where you are."),
                qa("Where do sessions happen?", "At the gym, in the park or online, whichever suits you."),
                qa("Do you do nutrition?", "Simple, realistic food advice is part of every plan.")),
            "Ready to start?", "Book your first session and we'll set your goals together.",
            "Get free workouts", "A short workout every week, free.",
            "pricing", prices("Packages", "Save when you book a block.", List.of(
                price("Single session", "£25", "60 minutes"), price("Block of 5", "£110", "Use within 6 weeks"),
                price("Block of 10", "£200", "Use within 12 weeks")))),
        new Family("photo", "Photography", "service", Set.of("photography"),
            List.of("Photos you'll actually post", "Portraits, events and graduations", "Moments worth keeping"),
            "Portraits, events, graduations and brand shoots, edited and delivered within a week.", "Book a shoot",
            "Shoots and prices", "Every shoot includes edited photos in an online gallery.", "Recent work", "What clients say",
            "About me", "I shoot people, places and moments. I'll help you relax so the photos look like you.",
            List.of(qa("How many photos do I get?", "Usually 20 to 40 edited photos, depending on the shoot."),
                qa("When will I get them?", "Within seven days, in an online gallery you can download from."),
                qa("Can you travel?", "Yes. Travel outside the city is added to the price.")),
            "Got something to celebrate?", "Book a shoot and I'll send a plan before the day.",
            "Hear about mini-shoot days", "Short, cheap shoot days go to this list first.",
            "pricing", prices("Packages", "Need something else? Ask for a quote.", List.of(
                price("Portrait mini", "£40", "20 minutes, 10 photos"), price("Graduation", "£75", "45 minutes, 25 photos"),
                price("Event", "£150", "Up to 3 hours")))),
        new Family("ink", "Tattoo and piercing", "service", Set.of("tattoo", "piercing"),
            List.of("Ink and piercings, done safely", "Fine line, flash and custom work", "Art you'll wear for life"),
            "Custom tattoos, flash days and piercings in a licensed, spotless studio.", "Book now",
            "Work and prices", "Custom pieces are priced after a consultation.", "Healed work", "What clients say",
            "About me", "Licensed and trained. I take my time, explain everything and care a lot about aftercare.",
            List.of(qa("Do you take deposits?", "Yes. Deposits hold your slot and come off the final price."),
                qa("How old do I need to be?", "18 for tattoos. Bring photo ID."),
                qa("How do I look after it?", "You'll get written aftercare, and you can message me any time.")),
            "Got an idea?", "Book a consultation and bring your references.",
            "Get flash days first", "Flash drops and free slots go to this list first.",
            "beforeafter", beforeAfter("Fine line piece, fresh and healed")),
        new Family("tutor", "Tutoring", "service", Set.of("tutoring"),
            List.of("Get the grade you're aiming for", "Tutoring that makes it click", "Exam prep that actually works"),
            "One-to-one tutoring for GCSE, A level and university modules, online or in person.", "Book a lesson",
            "Lessons and prices", "Your first lesson includes a plan for the weeks before your exam.", "Lessons", "What students say",
            "About me", "I'm a student too, so I know what works. I explain things clearly and set practice that gets results.",
            List.of(qa("Which subjects do you teach?", "The subjects and levels are listed above. Ask if yours isn't there."),
                qa("Online or in person?", "Both. Online lessons use a shared whiteboard."),
                qa("Can parents book?", "Yes. Parents can book and pay for lessons.")),
            "Exams coming up?", "Book a lesson now and we'll make a plan.",
            "Get free revision tips", "One short revision tip a week, free.",
            "pricing", prices("Lesson prices", "Blocks are paid upfront and used whenever suits.", List.of(
                price("Single lesson", "£25", "60 minutes"), price("Block of 5", "£110", null),
                price("Exam crash course", "£80", "Four 45-minute lessons")))),
        new Family("tech", "Tech repair", "service", Set.of("tech"),
            List.of("Fixed today, not next week", "Phone and laptop repairs", "Cracked screen? Sorted."),
            "Screens, batteries, charging ports and slow laptops, fixed fast at fair prices.", "Book a repair",
            "Repairs and prices", "Prices include parts. Most repairs are done the same day.", "Recent repairs", "What customers say",
            "About me", "I've been fixing phones and laptops for years. I tell you what's wrong and what it costs before I start.",
            List.of(qa("How long does a repair take?", "Most screens and batteries take under an hour."),
                qa("Is there a warranty?", "Yes, 90 days on parts and work."),
                qa("What if it can't be fixed?", "You don't pay for the repair.")),
            "Something broken?", "Book a repair slot or send a message for a quote.",
            "Get repair deals", "Offers and tips to make your tech last.",
            "pricing", prices("Common repairs", "Prices vary by model. Ask for an exact quote.", List.of(
                price("Phone screen", "from £45", null), price("Battery", "from £35", null),
                price("Laptop tune-up", "£30", "Clean, updates and a speed boost")))),
        new Family("food", "Food", "food", Set.of("home_cooking", "meal_prep", "catering"),
            List.of("Home cooking, made fresh", "Proper food, ready when you are", "This week's menu is out"),
            "Order this week's menu for collection or delivery. Small batches, made fresh.", "Order now",
            "This week's menu", "Orders close the day before.", "From the kitchen", "What customers say",
            "About the kitchen", "Everything is cooked fresh in small batches with recipes I grew up on. Registered and food-hygiene rated.",
            List.of(qa("When do orders close?", "The day before collection. Each dish shows its cut-off."),
                qa("Do you deliver?", "Locally, yes. You'll see delivery options at checkout."),
                qa("What about allergies?", "Allergens are listed on every dish. Message me if you're not sure.")),
            "Hungry?", "Order before the cut-off to get this week's menu.",
            "Get the menu first", "The new menu, every week, before it sells out.",
            null, Map.of()),
        new Family("bakes", "Cakes and bakes", "food", Set.of("cakes", "baking"),
            List.of("Bakes worth the trip", "Cakes for every celebration", "Fresh from the oven"),
            "Celebration cakes, brownies and weekly bakes, made to order.", "Order now",
            "Cakes and bakes", "Custom cakes need a week's notice.", "Recent bakes", "What customers say",
            "About me", "I bake everything from scratch in small batches. Tell me the occasion and I'll make it special.",
            List.of(qa("How much notice do you need?", "A week for custom cakes, two days for everything else."),
                qa("Do you do vegan or gluten-free?", "Yes, ask when you order."),
                qa("Collection or delivery?", "Both. Choose at checkout.")),
            "Something to celebrate?", "Order now. Weekends book up fast.",
            "Get first pick of bakes", "Weekly bake drops sell out. This list hears first.",
            null, Map.of()),
        new Family("shop", "Handmade and products", "products", Set.of("crafts", "beauty_products", "jewellery"),
            List.of("Made by hand, made to last", "Small batch, big love", "New pieces just dropped"),
            "Handmade pieces in small batches. Once they're gone, they're gone.", "Shop now",
            "Shop", "Free delivery on orders over £30.", "The details", "What customers say",
            "About the maker", "I make everything myself, in small batches, with materials I'd want to use myself.",
            List.of(qa("How long does delivery take?", "Two to four working days in the UK."),
                qa("Can I return something?", "Yes, within 14 days if it's unused."),
                qa("Do you take custom orders?", "Sometimes. Send a message with your idea.")),
            "Found something you love?", "Pieces sell out fast. Grab yours now.",
            "Get new drops first", "New pieces go to this list before anyone else.",
            null, Map.of()),
        new Family("clothing", "Clothing", "products", Set.of("clothing"),
            List.of("New drop, limited run", "Clothes worth wearing out", "Pre-loved and made to stand out"),
            "Limited drops and pre-loved pieces. When they're gone, they're gone.", "Shop the drop",
            "The drop", "UK delivery in two to four days.", "Lookbook", "What customers say",
            "About the brand", "Started in my room, made for people like us. Small runs, good fabric, no fast fashion.",
            List.of(qa("How do sizes run?", "True to size. Each item lists its measurements."),
                qa("Can I return it?", "Yes, within 14 days if it's unworn with tags."),
                qa("When's the next drop?", "Join the list and you'll hear first.")),
            "Don't miss the next drop", "Restocks are rare. Get on the list.",
            "Get drop alerts", "Drops sell out. This list hears first.",
            null, Map.of()),
        new Family("general", "Small business", "service", Set.of(),
            List.of("Welcome in", "Good service, easy booking", "Book in a minute"),
            "See what I offer and book or order online in a minute.", "Book now",
            "Services and prices", "Prices are shown before you book.", "Recent work", "What customers say",
            "About me", "I started this business to do one thing really well. Every customer gets my full attention.",
            List.of(qa("How do I book?", "Choose a service and a time above, then pay securely."),
                qa("Can I change my booking?", "Yes, from the link in your confirmation."),
                qa("How do I get in touch?", "Use the contact details on this page.")),
            "Ready when you are", "Book or order now.",
            "Stay in the loop", "News and offers, now and then.",
            null, Map.of()));

    static final List<Design> DESIGNS = List.of(
        new Design("signature", "Signature", "Your photo beside your name, prices in a clean list",
            new Style("clean", "light", "soft", "solid"), "studio", "split",
            List.of("hero", "main", "extra", "gallery", "reviews", "about", "location"),
            s("services", "list", "gallery", "grid", "reviews", "cards", "about", "side"), Map.of(), 0),
        new Design("editorial", "Editorial", "Big type and lots of space, like a magazine",
            new Style("editorial", "cream", "square", "underline"), "editorial", "minimal",
            List.of("hero", "about", "main", "gallery", "reviews", "faq", "location"),
            s("services", "menu", "gallery", "mosaic", "reviews", "quote", "about", "centered"), Map.of("reviews", s("background", "muted")), 1),
        new Design("after-dark", "After dark", "Moody and dark, your photo filling the screen",
            new Style("clean", "dark", "soft", "solid"), "evening", "full",
            List.of("hero", "main", "gallery", "extra", "reviews", "cta", "location"),
            s("services", "cards", "gallery", "strip", "reviews", "cards", "cta", "band"), Map.of("cta", s("background", "brand")), 2),
        new Design("bold", "Bold", "Loud colour, chunky type and pill buttons",
            new Style("bold", "light", "round", "pill"), "market", "banner",
            List.of("hero", "main", "gallery", "reviews", "extra", "faq", "cta"),
            s("services", "cards", "gallery", "mosaic", "reviews", "quote", "cta", "card"), Map.of("reviews", s("background", "brand")), 0),
        new Design("soft", "Soft", "Warm and gentle, centred and calm",
            new Style("friendly", "stone", "round", "soft"), "studio", "centered",
            List.of("hero", "main", "about", "extra", "reviews", "faq", "signup"),
            s("services", "list", "about", "centered", "reviews", "list", "faq", "list"), Map.of("about", s("align", "center")), 1),
        new Design("classic", "Classic", "Timeless serif type with a warm background",
            new Style("classic", "cream", "soft", "outline"), "editorial", "split",
            List.of("hero", "main", "about", "gallery", "reviews", "faq", "location"),
            s("services", "menu", "gallery", "grid", "reviews", "quote", "about", "photo"), Map.of(), 2),
        new Design("minimal", "Minimal", "Quiet and sharp, nothing extra",
            new Style("modern", "light", "square", "outline"), "studio", "minimal",
            List.of("hero", "main", "gallery", "reviews", "cta", "location"),
            s("services", "list", "gallery", "strip", "reviews", "list", "cta", "card"), Map.of("main", s("spacing", "compact")), 0),
        new Design("midnight", "Midnight", "Deep blue, centred and glowing",
            new Style("modern", "night", "soft", "solid"), "evening", "centered",
            List.of("hero", "main", "extra", "gallery", "reviews", "faq", "signup"),
            s("services", "cards", "gallery", "grid", "reviews", "cards", "faq", "columns"), Map.of(), 1),
        new Design("studio", "Studio", "A photo banner, then everything in neat columns",
            new Style("clean", "stone", "soft", "pill"), "studio", "banner",
            List.of("hero", "main", "about", "gallery", "extra", "faq", "cta"),
            s("services", "menu", "gallery", "mosaic", "about", "side", "faq", "columns", "cta", "split"), Map.of("cta", s("background", "dark")), 2),
        new Design("link-in-bio", "Link in bio", "One tidy page for your socials, made for phones",
            new Style("friendly", "light", "round", "pill"), "market", "centered",
            List.of("hero", "links", "main", "gallery", "reviews", "signup"),
            s("services", "list", "gallery", "strip", "reviews", "list"), Map.of("hero", s("spacing", "compact")), 0));

    /** The family a business's templates come from: its first category with templates, otherwise by what it sells. */
    public static String familyOf(List<String> categories, String type) {
        for (String c : categories == null ? List.<String>of() : categories) {
            for (Family f : FAMILIES) if (f.categories().contains(c)) return f.key();
        }
        return switch (type == null ? "" : type) {
            case "food" -> "food";
            case "products" -> "shop";
            default -> "general";
        };
    }

    public static String familyName(String key) {
        return FAMILIES.stream().filter(f -> f.key().equals(key)).map(Family::name).findFirst().orElse("Small business");
    }

    static final List<Template> ALL = build();

    private static List<Template> build() {
        List<Template> out = new ArrayList<>();
        for (Family f : FAMILIES) for (Design d : DESIGNS) out.add(template(f, d));
        return List.copyOf(out);
    }

    private static Template template(Family f, Design d) {
        List<String> main = switch (f.kind()) {
            case "food" -> List.of("drops", "shop");
            case "products" -> List.of("shop");
            default -> List.of("services");
        };
        List<String> blocks = new ArrayList<>();
        for (String b : d.blocks()) {
            if (b.equals("main")) blocks.addAll(main);
            else if (b.equals("extra")) { if (f.extra() != null && !blocks.contains(f.extra())) blocks.add(f.extra()); }
            else if (!blocks.contains(b)) blocks.add(b);
        }

        Map<String, Map<String, Object>> content = new LinkedHashMap<>();
        String headline = f.headlines().get(d.headline() % f.headlines().size());
        content.put("hero", m("headline", headline, "subheadline", f.sub(), "buttonLabel", f.button()));
        for (String t : main) content.put(t, m("title", f.servicesTitle(), "intro", f.servicesIntro()));
        content.put("gallery", m("title", f.galleryTitle()));
        content.put("reviews", m("title", f.reviewsTitle()));
        content.put("about", m("title", f.aboutTitle(), "body", f.aboutBody()));
        content.put("faq", m("title", "Before you book", "items", f.faq()));
        content.put("cta", m("title", f.ctaTitle(), "body", f.ctaBody(), "buttonLabel", f.button()));
        content.put("signup", m("title", f.signupTitle(), "body", f.signupBody(), "buttonLabel", "Join"));
        // Placeholders to type over: the platforms, ready for the business's own handle.
        content.put("links", m("title", "Find me online", "items", List.of(
            Map.of("label", "Instagram", "url", "https://instagram.com"), Map.of("label", "TikTok", "url", "https://tiktok.com"))));
        if (f.extra() != null) content.put(f.extra(), new LinkedHashMap<>(f.extraProps()));
        // Section designs go in as the layout prop.
        for (var e : d.layouts().entrySet()) {
            List<String> targets = e.getKey().equals("services") ? List.of("services") : List.of(e.getKey());
            for (String t : targets) content.computeIfAbsent(t, k -> new LinkedHashMap<>()).put("layout", e.getValue());
        }

        Map<String, Map<String, String>> styles = new LinkedHashMap<>();
        for (var e : d.styles().entrySet()) {
            if (e.getKey().equals("main")) for (String t : main) styles.put(t, e.getValue());
            else styles.put(e.getKey(), e.getValue());
        }

        return new Template(f.key() + "-" + d.key(), d.name(), d.description(), d.hero(), List.copyOf(blocks), d.style(),
            "template", d.theme(), content, f.key(), styles);
    }
}
