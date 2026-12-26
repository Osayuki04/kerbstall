package com.plug.site.app;

import com.plug.site.app.SiteDocument.Style;
import com.plug.site.app.SiteDocument.Template;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Starter templates for student businesses: each brings its sections, a look and words written for that kind of
 * business, ready to be typed over. Prices and questions are examples to edit. Reviews, services, products and photos
 * still come from the business itself, so nothing here pretends to be a real customer.
 */
final class StarterTemplates {
    private StarterTemplates() {}

    private static Map<String, Object> m(Object... kv) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) out.put((String) kv[i], kv[i + 1]);
        return out;
    }

    private static Map<String, String> price(String name, String price, String note) {
        Map<String, String> out = new LinkedHashMap<>();
        out.put("name", name);
        out.put("price", price);
        if (note != null) out.put("note", note);
        return out;
    }

    private static Map<String, String> qa(String q, String a) { return new LinkedHashMap<>(Map.of("q", q, "a", a)); }

    private static Template starter(String key, String name, String description, String hero, List<String> blocks, Style style,
                                    String theme, Map<String, Map<String, Object>> content) {
        return new Template(key, name, description, hero, blocks, style, "starter", theme, content);
    }

    static final List<Template> ALL = List.of(
        starter("braids", "Braids", "For braiders and natural hair, booked between lectures", "split",
            List.of("hero", "services", "beforeafter", "gallery", "reviews", "faq", "location"),
            new Style("classic", "cream", "round", "solid"), "editorial", Map.of(
                "hero", m("headline", "Braids that last all term", "subheadline", "Knotless, box braids and twists from my room near campus. Pick a slot that fits round your lectures.", "buttonLabel", "Book a slot"),
                "services", m("title", "Styles and prices", "intro", "Prices include hair unless it says otherwise."),
                "beforeafter", m("title", "Fresh install", "caption", "Medium knotless, waist length"),
                "faq", m("title", "Before you book", "items", List.of(
                    qa("Do I need to wash my hair first?", "Yes please. Come with it washed, dried and detangled."),
                    qa("Is hair included?", "Yes for most styles. I'll say in the booking if it isn't."),
                    qa("How long does it take?", "Most styles take three to six hours. Bring snacks and a charger."))))),

        starter("lashes", "Lashes and brows", "For lash techs and brow artists", "minimal",
            List.of("hero", "services", "beforeafter", "reviews", "faq", "signup"),
            new Style("friendly", "stone", "round", "solid"), "studio", Map.of(
                "hero", m("headline", "Lashes that look like you, only more", "subheadline", "Classic, hybrid and volume sets, lifts and brow lamination. Fully trained and insured.", "buttonLabel", "Book now"),
                "beforeafter", m("title", "Before and after", "caption", "Hybrid set, 10 to 12 mm"),
                "faq", m("title", "Aftercare and questions", "items", List.of(
                    qa("How long do they last?", "Two to three weeks before an infill, with good aftercare."),
                    qa("Can I wear mascara?", "Not on extensions. They should look done without it."),
                    qa("Do you patch test?", "Yes, at least 24 hours before your first appointment."))),
                "signup", m("title", "Get first pick of cancellations", "body", "Last-minute slots go to this list first.", "buttonLabel", "Join"))),

        starter("nails", "Nails", "For nail techs doing gels, BIAB and nail art", "split",
            List.of("hero", "services", "gallery", "pricing", "reviews", "location"),
            new Style("modern", "light", "round", "solid"), "studio", Map.of(
                "hero", m("headline", "Nails you'll keep looking at", "subheadline", "Gel, BIAB and hand-painted art. Send me your inspo and I'll make it happen.", "buttonLabel", "Book nails"),
                "gallery", m("title", "Recent sets"),
                "pricing", m("title", "Extras", "intro", "Add these to any set.", "items", List.of(
                    price("Nail art", "from £5", "Per nail, depends on detail"),
                    price("Chrome or cat eye", "£5", null),
                    price("Gel removal", "£8", "Free when you rebook with me"))))),

        starter("barber", "Barber", "For student barbers cutting on campus", "full",
            List.of("hero", "services", "gallery", "reviews", "location"),
            new Style("bold", "dark", "square", "solid"), "evening", Map.of(
                "hero", m("headline", "Clean cuts. Student prices.", "subheadline", "Fades, tapers and line-ups. Walk in fresh for the weekend.", "buttonLabel", "Book a cut"),
                "services", m("title", "Cuts"),
                "gallery", m("title", "Fresh this week"))),

        starter("tutor", "Tutor", "For tutors teaching GCSE, A level and uni modules", "minimal",
            List.of("hero", "pricing", "about", "reviews", "faq", "contact"),
            new Style("clean", "light", "soft", "solid"), "studio", Map.of(
                "hero", m("headline", "Get the grade, without the stress", "subheadline", "One-to-one tutoring online or on campus, from someone who sat the same exams not long ago.", "buttonLabel", "Book a lesson"),
                "pricing", m("title", "Lessons", "intro", "Your first 20 minutes are free, so we can see if it works.", "items", List.of(
                    price("GCSE, one hour", "£25", "Maths, English or science"),
                    price("A level, one hour", "£30", null),
                    price("Five lessons", "£120", "Use them within two months"))),
                "about", m("title", "About me", "body", "I'm studying at university and have tutored for two years. I explain things simply and set work that actually helps."),
                "faq", m("title", "Questions", "items", List.of(
                    qa("Online or in person?", "Either. Online lessons use a shared whiteboard."),
                    qa("Can parents book?", "Yes. You'll get a short note after every lesson."))),
                "contact", m("title", "Ask me anything", "intro", "Tell me the subject, the level and when your exams are.", "buttonLabel", "Send"))),

        starter("bakes", "Bakes", "For bakers taking orders and doing weekly drops", "full",
            List.of("hero", "countdown", "drops", "shop", "gallery", "reviews", "signup"),
            new Style("friendly", "cream", "round", "solid"), "market", Map.of(
                "hero", m("headline", "Baked this morning. Gone by tonight.", "subheadline", "Cookies, brownies and celebration cakes. Order for collection on campus.", "buttonLabel", "Order now"),
                "countdown", m("title", "Next drop opens in", "body", "Set a reminder. They sell out fast.", "doneText", "Orders are open"),
                "signup", m("title", "Never miss a drop", "body", "One email when orders open. Nothing else.", "buttonLabel", "Tell me"))),

        starter("thrift", "Thrift drop", "For resellers and vintage drops", "full",
            List.of("hero", "countdown", "shop", "gallery", "links", "signup"),
            new Style("modern", "stone", "square", "outline"), "market", Map.of(
                "hero", m("headline", "Hand-picked vintage, one of each", "subheadline", "New pieces every Friday. When it's gone, it's gone.", "buttonLabel", "Shop the drop"),
                "countdown", m("title", "Friday's drop", "doneText", "The drop is live"),
                "links", m("title", "Find me"),
                "signup", m("title", "Early access", "body", "The list sees new pieces an hour before everyone else.", "buttonLabel", "Get early access"))),

        starter("photographer", "Photographer", "For photographers doing grads, portraits and events", "minimal",
            List.of("hero", "gallery", "pricing", "about", "reviews", "contact"),
            new Style("editorial", "night", "square", "solid"), "editorial", Map.of(
                "hero", m("headline", "Photos you'll actually post", "subheadline", "Graduation, portraits, society events and brand shoots.", "buttonLabel", "Book a shoot"),
                "gallery", m("title", "Recent work"),
                "pricing", m("title", "Packages", "items", List.of(
                    price("Mini shoot", "£40", "30 minutes, 15 edited photos"),
                    price("Graduation", "£75", "One hour, 40 edited photos"),
                    price("Event", "from £120", "Socials, launches and parties"))),
                "about", m("title", "Behind the camera", "body", "I shoot on campus and around the city. Natural light, no awkward posing."),
                "contact", m("title", "Planning something?", "intro", "Tell me the date, the place and what you have in mind.", "buttonLabel", "Send"))),

        starter("coach", "Coach", "For personal trainers and fitness coaches", "full",
            List.of("hero", "pricing", "beforeafter", "video", "reviews", "faq", "contact"),
            new Style("bold", "night", "soft", "solid"), "evening", Map.of(
                "hero", m("headline", "Stronger by the end of term", "subheadline", "One-to-one sessions at the campus gym, plans that fit round a student week.", "buttonLabel", "Book a session"),
                "pricing", m("title", "Coaching", "items", List.of(
                    price("Single session", "£20", "One hour in the gym"),
                    price("Four sessions", "£70", null),
                    price("Online plan", "£25 a month", "Training plan and weekly check-ins"))),
                "beforeafter", m("title", "Twelve weeks", "caption", "Shared with permission"),
                "video", m("title", "See a session"),
                "faq", m("title", "Questions", "items", List.of(
                    qa("I've never lifted. Is that OK?", "Yes. Most people I train are beginners."),
                    qa("Do I need a gym membership?", "For gym sessions, yes. Online plans work at home."))),
                "contact", m("title", "Not sure where to start?", "intro", "Tell me what you want to change and I'll suggest a plan.", "buttonLabel", "Send"))),

        starter("makeup", "Makeup artist", "For makeup artists doing balls, formals and shoots", "split",
            List.of("hero", "services", "beforeafter", "gallery", "reviews", "contact"),
            new Style("classic", "dark", "soft", "solid"), "evening", Map.of(
                "hero", m("headline", "Glam for the nights that matter", "subheadline", "Balls, formals, graduations and shoots. I come to you.", "buttonLabel", "Book glam"),
                "beforeafter", m("title", "Soft glam", "caption", "Two hours before the summer ball"),
                "contact", m("title", "Booking a group?", "intro", "Tell me the date, how many of you and where you're getting ready.", "buttonLabel", "Send"))),

        starter("merch", "Brand and merch", "For clothing brands, prints and merch", "full",
            List.of("hero", "shop", "video", "gallery", "links", "signup"),
            new Style("bold", "light", "square", "solid"), "market", Map.of(
                "hero", m("headline", "Made in small runs. Worn everywhere.", "subheadline", "Designed and printed by students. Limited stock each drop.", "buttonLabel", "Shop now"),
                "video", m("title", "The making of"),
                "links", m("title", "Follow the brand"),
                "signup", m("title", "Join the list", "body", "Hear about the next drop first.", "buttonLabel", "Join"))),

        starter("linkinbio", "Link in bio", "One page with your links, made for your bio", "minimal",
            List.of("hero", "links", "video", "signup"),
            new Style("clean", "light", "round", "solid"), "studio", Map.of(
                "hero", m("subheadline", "Everything in one place."),
                "links", m("title", "Links"),
                "signup", m("title", "Stay in touch", "body", "Get updates by email.", "buttonLabel", "Subscribe"))));
}
