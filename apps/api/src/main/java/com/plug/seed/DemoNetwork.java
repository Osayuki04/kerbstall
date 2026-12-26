package com.plug.seed;

import java.time.LocalTime;
import java.util.List;

/**
 * Student businesses for the demo network, near universities across the UK. All fictional: names, people and
 * reviews are made up for the demo database and never shown as real. Photos are Unsplash images uploaded by
 * infra/demo-photos/upload.py under each slug (cover.jpg, then 1.jpg, 2.jpg and so on).
 */
final class DemoNetwork {
    private DemoNetwork() {}

    /** A service on the menu: minutes, price and deposit in pence. */
    record Service(String name, String description, int minutes, long price, long deposit) {}

    /** Something sold: stock null means made to order; photo is a path in the demo bucket or null. */
    record Product(String name, String description, long price, Integer stock, List<String> allergens, String photo) {}

    record Review(int rating, String body) {}

    record Biz(String phone, String owner, String username, String slug, String name, String type, List<String> categories,
               String bio, String street, String city, String postcode, String area, double lat, double lng,
               LocalTime open, LocalTime close, int firstDay, int lastDay, int gallery,
               List<Service> services, List<Product> products, List<Review> reviews) {}

    /** Customers who leave the reviews: phone, name, username. */
    static final List<String[]> CUSTOMERS = List.of(
        new String[] {"+447700900205", "Jordan Ellis", "jordan"},
        new String[] {"+447700900206", "Hannah Price", "hannah"},
        new String[] {"+447700900207", "Kwame Mensah", "kwame"},
        new String[] {"+447700900208", "Sophie Turner", "sophie"},
        new String[] {"+447700900209", "Ravi Patel", "ravi"},
        new String[] {"+447700900210", "Ella Morgan", "ella"},
        new String[] {"+447700900211", "Daniel Okoro", "daniel"},
        new String[] {"+447700900212", "Grace Liu", "grace"},
        new String[] {"+447700900213", "Tom Fletcher", "tom"},
        new String[] {"+447700900214", "Imani Brown", "imani"});

    private static LocalTime t(int h) { return LocalTime.of(h, 0); }

    private static Service s(String n, String d, int m, long p, long dep) { return new Service(n, d, m, p, dep); }

    private static Product p(String n, String d, long price, Integer stock, String photo, String... allergens) {
        return new Product(n, d, price, stock, List.of(allergens), photo);
    }

    private static Review r(int rating, String body) { return new Review(rating, body); }

    static final List<Biz> ALL = List.of(
        new Biz("+447700900301", "Chloe Adebayo", "chloe.nails", "glosstheory", "Gloss Theory", "service", List.of("nails"),
            "Gel and BIAB nails by a second-year at the University of Birmingham. Gel, BIAB and hand-painted art from a home studio in Selly Oak.",
            "18 Tiverton Road", "Birmingham", "B29 6BP", "Selly Oak", 52.4423, -1.9365, t(10), t(19), 1, 6, 1,
            List.of(s("BIAB overlay", "Builder gel on your natural nails for strength and shine. Includes cuticle care.", 75, 2800, 1000),
                s("Gel polish, hands", "Soak-off gel in any colour, lasts two to three weeks.", 45, 1800, 500),
                s("Nail art, full set", "Hand-painted designs on all ten nails. Send inspo when you book.", 90, 3500, 1000),
                s("Removal", "Gentle soak-off with a strengthening treatment.", 20, 800, 0)),
            List.of(),
            List.of(r(5, "So precise with the art. My nails lasted a full month."), r(5, "Lovely and chatty, and the studio is spotless."),
                r(4, "Gorgeous result, started ten minutes late."), r(5, "Best BIAB in Selly Oak, no question."))),

        new Biz("+447700900302", "Zara Hussain", "zara.lash", "lashedbyzara", "Lashed by Zara", "service", List.of("lashes", "brows", "makeup"),
            "Lash extensions, lifts and brows near the University of Manchester. Student prices on weekdays before 3pm.",
            "7 Ladybarn Lane", "Manchester", "M14 6NQ", "Fallowfield", 53.4447, -2.2183, t(9), t(18), 1, 6, 3,
            List.of(s("Classic lash set", "One extension per natural lash for a soft, natural look.", 105, 4000, 1000),
                s("Hybrid lash set", "A mix of classic and volume for texture.", 120, 4800, 1000),
                s("Lash lift and tint", "Curls and darkens your own lashes for six to eight weeks.", 60, 3000, 500),
                s("Brow lamination", "Brushed-up, fuller-looking brows with shape and tint.", 45, 2800, 500),
                s("Event makeup", "Full glam for formals, grad and nights out.", 60, 4500, 1000)),
            List.of(),
            List.of(r(5, "My lashes have never looked this good. Booked my infills already."), r(5, "Did my makeup for the summer ball, held up all night."),
                r(5, "Calm, careful and fast. Zara is the best."))),

        new Biz("+447700900303", "Ben Carter", "ben.tutor", "topmarkstutoring", "Top Marks Tutoring", "service", List.of("tutoring"),
            "Maths and physics tutoring from Leeds students who got A* at A level. GCSE and A level, online or at Leeds Central Library.",
            "Calverley Street", "Leeds", "LS1 3AB", "City Centre", 53.8014, -1.5491, t(15), t(21), 1, 7, 3,
            List.of(s("GCSE maths, one hour", "One-to-one on whatever topic you are stuck on, with past-paper practice.", 60, 2500, 0),
                s("A level maths, one hour", "Pure, mechanics and stats. Worked solutions sent after each session.", 60, 3000, 0),
                s("A level physics, one hour", "Exam technique and the topics that come up every year.", 60, 3000, 0),
                s("Exam crash course, three hours", "A focused block before your exam with a full mock paper.", 180, 7500, 2000)),
            List.of(),
            List.of(r(5, "My son went from a 5 to a 7 in one term."), r(5, "Explains things in a way that finally clicked."),
                r(5, "Really patient and always prepared."), r(4, "Great sessions, would like more homework set."))),

        new Biz("+447700900304", "Tobi Bello", "tobi.frames", "framebytobi", "Frame by Tobi", "service", List.of("photography"),
            "Portraits, graduation shoots and small events around the University of Nottingham. Edited photos within five days.",
            "Lenton Boulevard", "Nottingham", "NG7 2BY", "Lenton", 52.9466, -1.1708, t(9), t(20), 1, 7, 4,
            List.of(s("Portrait session, 45 minutes", "One location, two outfits, 15 edited photos.", 45, 6000, 2000),
                s("Graduation shoot", "On campus on your day or the week before. 25 edited photos.", 60, 8500, 2500),
                s("Event, two hours", "Birthdays, launches and society events. 60 or more edited photos.", 120, 15000, 5000)),
            List.of(),
            List.of(r(5, "The grad photos are unreal. My mum cried."), r(5, "Made me feel so relaxed in front of the camera."),
                r(5, "Shot our society ball, every photo was usable."))),

        new Biz("+447700900305", "Marcus Reid", "marcus.pt", "liftlab", "Lift Lab PT", "service", List.of("fitness"),
            "Personal training from a sports science student at the University of Bristol. Strength, fat loss and first-time gym confidence.",
            "Queens Road", "Bristol", "BS8 1QU", "Clifton", 51.4584, -2.6050, t(7), t(21), 1, 6, 4,
            List.of(s("First session and plan", "Goals, a movement check and a four-week plan you can follow alone.", 60, 2500, 0),
                s("One-to-one session", "Coached strength session at the gym.", 60, 3000, 0),
                s("Pair session", "Train with a friend and split the cost.", 60, 4000, 0),
                s("Four-session block", "Four sessions to use within six weeks.", 60, 10000, 2500)),
            List.of(),
            List.of(r(5, "Finally learned to squat properly. Up 20kg in two months."), r(5, "Plans that actually fit round lectures."),
                r(4, "Really knows his stuff. Gym gets busy at 6pm."))),

        new Biz("+447700900306", "Ella Wright", "ella.stitch", "northstitch", "Northstitch", "products", List.of("clothing"),
            "Screen-printed tees and hoodies, designed and printed in small runs by a Manchester Met fashion student.",
            "Oxford Road", "Manchester", "M15 6BH", "Oxford Road", 53.4703, -2.2393, t(10), t(18), 1, 5, 4,
            List.of(),
            List.of(p("Northstitch heavyweight tee", "300gsm cotton, boxy fit, printed by hand.", 2800, 18, "northstitch/2.jpg"),
                p("Logo hoodie", "Brushed fleece, oversized. Limited run of 30.", 4800, 9, "northstitch/1.jpg"),
                p("Printed tote", "Heavy canvas tote with the campus print.", 1500, 25, null),
                p("Custom society tees (10)", "Your design on ten tees. Two weeks to make.", 22000, null, "northstitch/3.jpg")),
            List.of(r(5, "Hoodie is so thick. Already ordered another."), r(5, "Did our society tees, everyone loved them."),
                r(4, "Great quality, took a week to arrive."))),

        new Biz("+447700900307", "Kiki Mensah", "kiki.gems", "kikigems", "Kiki Gems", "products", List.of("jewellery"),
            "Gold-plated and freshwater pearl jewellery, made by hand by a Queen Mary student in Mile End.",
            "Mile End Road", "London", "E1 4NS", "Mile End", 51.5225, -0.0408, t(11), t(19), 1, 6, 3,
            List.of(),
            List.of(p("Pearl drop necklace", "Freshwater pearl on an 18k gold-plated chain.", 2600, 12, "kikigems/1.jpg"),
                p("Chain bracelet", "Dainty stacking bracelet, adjustable.", 1600, 20, "kikigems/cover.jpg"),
                p("Statement earrings", "Hand-set stones, lightweight.", 2200, 6, "kikigems/2.jpg"),
                p("Initial pendant", "Your initial, made to order in five days.", 2400, null, "kikigems/3.jpg")),
            List.of(r(5, "Wore my necklace every day for months and it has not tarnished."), r(5, "Beautiful packaging, perfect gift."),
                r(5, "Kiki made a custom pendant for my sister. Stunning."))),

        new Biz("+447700900308", "Amy Collins", "amy.wick", "wickandwhim", "Wick & Whim", "products", List.of("crafts"),
            "Soy wax candles poured in small batches by a Leeds student. Scents named after study spots around the city.",
            "Hyde Park Road", "Leeds", "LS6 1AH", "Hyde Park", 53.8106, -1.5652, t(10), t(18), 1, 6, 2,
            List.of(),
            List.of(p("Library candle", "Old books, cedar and vanilla. 40 hour burn.", 1800, 15, "wickandwhim/cover.jpg"),
                p("Exam season candle", "Lavender and chamomile to calm you down.", 1800, 11, "wickandwhim/1.jpg"),
                p("Room spray", "Matching scents in a 100ml spray.", 1200, 20, "wickandwhim/2.jpg"),
                p("Gift box (3 minis)", "Three 20 hour candles in a gift box.", 2400, 7, null)),
            List.of(r(5, "The Library candle smells exactly like it says."), r(5, "Bought the gift box for my flatmates, they loved it."))),

        new Biz("+447700900309", "Dami Ogunleye", "dami.prep", "prepbydami", "Prep by Dami", "food", List.of("meal_prep", "home_cooking"),
            "High-protein meal prep cooked by a nutrition student in Selly Oak. Five meals for the week, collect on Sundays.",
            "Bristol Road", "Birmingham", "B29 6BD", "Selly Oak", 52.4430, -1.9320, t(11), t(19), 1, 7, 4,
            List.of(),
            List.of(p("Chicken and rice bowl", "Grilled chicken, spiced rice, greens. 42g protein.", 650, null, "prepbydami/cover.jpg", "sesame"),
                p("Salmon poke bowl", "Salmon, edamame, pickled veg and sushi rice.", 850, null, "prepbydami/1.jpg", "fish", "soya", "sesame"),
                p("Veggie power bowl", "Roast veg, chickpeas, quinoa and tahini.", 600, null, "prepbydami/2.jpg", "sesame"),
                p("Five meal bundle", "Any five bowls for the week.", 3000, null, "prepbydami/4.jpg")),
            List.of(r(5, "Saves me so much time during deadlines."), r(5, "Portions are huge and actually taste good."),
                r(4, "Love the salmon bowl, would like more veggie options."))),

        new Biz("+447700900310", "Ruby Shaw", "ruby.bakes", "sugarrushbakes", "Sugar Rush Bakes", "food", List.of("cakes", "baking"),
            "Celebration cakes, cupcakes and brownies from a Nottingham Trent student who bakes between lectures.",
            "Shakespeare Street", "Nottingham", "NG1 4FQ", "City Centre", 52.9583, -1.1530, t(10), t(18), 2, 7, 3,
            List.of(),
            List.of(p("Box of six cupcakes", "Vanilla, chocolate or red velvet with buttercream.", 1500, 10, "sugarrushbakes/cover.jpg", "gluten", "milk", "eggs"),
                p("Birthday cake (6 inch)", "Two layers, your colours and message. Order four days ahead.", 3500, null, "sugarrushbakes/3.jpg", "gluten", "milk", "eggs"),
                p("Brownie box (9)", "Gooey chocolate brownies.", 1600, 8, null, "gluten", "milk", "eggs"),
                p("Cupcake jars (4)", "Strawberry cheesecake jars.", 1400, 6, "sugarrushbakes/1.jpg", "gluten", "milk")),
            List.of(r(5, "Made my 21st cake and it was perfect."), r(5, "The red velvet cupcakes are dangerous."),
                r(5, "Delivered right on time for the party."))),

        new Biz("+447700900311", "Sam Okafor", "sam.fixit", "fixitcampus", "FixIt Campus", "service", List.of("tech"),
            "Phone screens, batteries and laptop repairs near the University of Warwick. Most phone screens done the same day.",
            "Gibbet Hill Road", "Coventry", "CV4 7AL", "Canley", 52.3793, -1.5615, t(10), t(19), 1, 6, 3,
            List.of(s("iPhone screen replacement", "Quality screen, fitted while you wait. Six month guarantee.", 60, 6500, 1500),
                s("Phone battery replacement", "New battery, health back to 100%.", 45, 4000, 1000),
                s("Laptop health check and clean", "Dust out, thermal paste and a speed tune-up.", 90, 3500, 0),
                s("Data recovery", "Get files back from a dead drive. Price confirmed before work starts.", 120, 5000, 1500)),
            List.of(),
            List.of(r(5, "Screen done in 40 minutes, looks brand new."), r(5, "Saved my dissertation from a dead laptop. Legend."),
                r(4, "Good price, had to wait an extra day for the part."))),

        new Biz("+447700900312", "Ama Darko", "ama.glow", "theglowroom", "The Glow Room", "service", List.of("skincare"),
            "Facials and skin consultations near King's College London by a qualified skin therapist studying part-time.",
            "Borough High Street", "London", "SE1 1JX", "Borough", 51.5016, -0.0915, t(10), t(19), 2, 7, 2,
            List.of(s("Signature facial", "Cleanse, exfoliation, extractions and a mask for your skin type.", 60, 4500, 1500),
                s("Express glow facial", "A 30 minute refresh before a night out.", 30, 2500, 500),
                s("Skin consultation", "Look at your skin and routine, with a written plan.", 30, 1500, 0)),
            List.of(),
            List.of(r(5, "My skin has never felt this clear."), r(5, "Ama really listens and the plan worked."),
                r(5, "So relaxing, I nearly fell asleep."))),

        new Biz("+447700900313", "Jade Morris", "jade.curls", "curlhouse", "Curl House", "service", List.of("hair"),
            "Curly cuts, silk presses and wash-and-gos in Headingley. Run by a Leeds Beckett student and qualified stylist.",
            "Otley Road", "Leeds", "LS6 3AA", "Headingley", 53.8207, -1.5767, t(9), t(18), 2, 7, 2,
            List.of(s("Curly cut", "Dry cut curl by curl, finished with styling.", 75, 4500, 1000),
                s("Silk press", "Wash, treatment and a smooth silk press.", 120, 6000, 1500),
                s("Wash and go", "Wash, deep condition and defined curls.", 60, 3500, 1000)),
            List.of(),
            List.of(r(5, "First person who knows how to cut my curls."), r(4, "Silk press was gorgeous, a bit of a wait."),
                r(5, "My curls have never been this defined."))),

        new Biz("+447700900314", "Andre Silva", "andre.fades", "fadefactory", "Fade Factory", "service", List.of("barber"),
            "Student barber in Fallowfield. Fades, tapers and beard work. Walk in Saturdays when the chair is free.",
            "Wilmslow Road", "Manchester", "M14 6AJ", "Fallowfield", 53.4429, -2.2190, t(10), t(20), 1, 6, 2,
            List.of(s("Skin fade", "Fade to the skin, styled on top.", 40, 1500, 0),
                s("Taper and trim", "Low taper with a scissor trim.", 30, 1200, 0),
                s("Beard shape and line-up", "Clean edges and a hot towel.", 20, 800, 0)),
            List.of(),
            List.of(r(5, "Cleanest fade for the price. Booked every two weeks."), r(5, "Always on time and the cut lasts."),
                r(5, "Sound guy, great chat."))),

        new Biz("+447700900315", "Priya Nair", "priya.spice", "spiceroute", "Spice Route Kitchen", "food", List.of("home_cooking"),
            "Home-style South Indian and Sri Lankan cooking from a UCL student and her mum. Friday drops for collection in Camden.",
            "Camden Road", "London", "NW1 9LP", "Camden", 51.5450, -0.1350, t(12), t(20), 3, 7, 2,
            List.of(),
            List.of(p("Chicken curry and rice", "Slow-cooked Sri Lankan chicken curry with basmati.", 900, null, "spiceroute/cover.jpg", "mustard"),
                p("Masala dosa", "Crispy dosa with potato masala, sambar and chutney.", 800, null, "spiceroute/1.jpg", "mustard"),
                p("Vegetable kottu", "Chopped roti stir-fried with veg and spices.", 750, null, "spiceroute/2.jpg", "gluten", "eggs")),
            List.of(r(5, "Tastes exactly like home cooking should."), r(5, "The dosa was massive and so crispy."))),

        new Biz("+447700900316", "Lily Evans", "lily.yarn", "loopandlily", "Loop & Lily", "products", List.of("crafts"),
            "Crochet bags, beanies and plushies made by a Bristol student. Custom colours on request.",
            "Gloucester Road", "Bristol", "BS7 8AE", "Gloucester Road", 51.4752, -2.5910, t(10), t(18), 1, 6, 1,
            List.of(),
            List.of(p("Crochet tote bag", "Chunky cotton tote, lined.", 3200, 5, "loopandlily/cover.jpg"),
                p("Beanie", "Soft merino blend, choose your colour.", 2000, 8, null),
                p("Mini plushie", "Small crochet animal, made to order in a week.", 1500, null, "loopandlily/1.jpg")),
            List.of(r(5, "My tote gets compliments every single day."), r(5, "Lily matched the exact colour I asked for."))));
}
