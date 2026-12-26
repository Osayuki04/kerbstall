import Link from "next/link";
import type { Metadata } from "next";
import { CalendarCheck, Check, Globe, MessageCircle, PoundSterling, Search, ShoppingBag, UtensilsCrossed } from "lucide-react";
import { MarketingFooter } from "@/components/marketing/MarketingFooter";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import { BusinessCard, DropCard } from "@/components/explore/BusinessCard";
import { demoPhoto } from "@/lib/photos";
import { publicApi, unwrap } from "@/lib/server-api";

export const revalidate = 60;

export const metadata: Metadata = {
  title: { absolute: "Kerbstall: the student business network" },
  description:
    "Book student barbers, nail techs, tutors and photographers, and order meal prep, cakes and clothing from students near you. Or start your own business with bookings, a shop and a website.",
};

const WALL = [
  { src: "fadefactory/cover.jpg", tag: "Fades from £15", h: 260 },
  { src: "prepbydami/cover.jpg", tag: "Meal prep, Selly Oak", h: 200 },
  { src: "glosstheory/cover.jpg", tag: "BIAB nails", h: 200 },
  { src: "framebytobi/cover.jpg", tag: "Graduation shoots", h: 260 },
];

const CATEGORIES = [
  { key: "hair", label: "Hair", photo: "curlhouse/cover.jpg" },
  { key: "barber", label: "Barbers", photo: "fadefactory/1.jpg" },
  { key: "nails", label: "Nails", photo: "glosstheory/1.jpg" },
  { key: "tutoring", label: "Tutoring", photo: "topmarkstutoring/cover.jpg" },
  { key: "meal_prep", label: "Meal prep", photo: "prepbydami/2.jpg" },
  { key: "clothing", label: "Clothing", photo: "northstitch/cover.jpg" },
];

const FEATURES = [
  { icon: CalendarCheck, title: "Bookings and deposits", body: "Customers pick a time that works for you and pay a deposit, so no-shows cost them, not you." },
  { icon: Globe, title: "Your own website", body: "Start from a design made for your kind of business, change the words and photos, and publish." },
  { icon: ShoppingBag, title: "A shop with stock", body: "Sell what you make with stock that counts down, and stop selling when it runs out." },
  { icon: UtensilsCrossed, title: "Food drops", body: "Post this week's menu, take orders until a cut-off, and hand them over in collection slots." },
  { icon: MessageCircle, title: "Messages in one place", body: "Questions from your page, your site and bookings all land in one inbox." },
  { icon: PoundSterling, title: "Paid to your bank", body: "Card and Pay by Bank go straight to your account. You see every payment and payout." },
];

const QUESTIONS = [
  {
    q: "What is Kerbstall?",
    a: "Kerbstall is the student business network. Students who cut hair, do nails, tutor, take photos, cook or make things use it to take bookings, sell, and run their own website. Everyone else uses it to find them and book or order in a few taps.",
  },
  {
    q: "Do I have to be a student to use it?",
    a: "No. Anyone can book or order. Most businesses on Kerbstall are run by students or recent graduates, but any small local business can set up.",
  },
  {
    q: "How do you check businesses?",
    a: "Every business confirms its phone and email, passes an ID check and adds a payout account before it goes live. Food sellers also give their food hygiene registration.",
  },
  {
    q: "What does it cost?",
    a: "Booking and ordering is free for customers. For businesses, the free plan has everything you need to start; Pro is £12 a month for a custom domain, a team, more locations and memberships.",
  },
  {
    q: "Is my payment safe?",
    a: "Payments are handled by Stripe. Kerbstall never sees or stores your full card number, and deposits and cancellation rules are shown before you pay.",
  },
];

/** University cities with businesses on Kerbstall: the home page shows the best of all of them, not just one area. */
const CITIES: [number, number][] = [[52.4862, -1.8904], [53.4808, -2.2426], [53.8008, -1.5491], [51.5074, -0.1278], [52.9548, -1.1581], [51.4545, -2.5879], [52.4068, -1.5197]];

async function showcase() {
  const api = publicApi(60);
  const [cards, drops] = await Promise.all([
    Promise.all(CITIES.map(([lat, lng]) => unwrap(api.GET("/v1/public/search", { params: { query: { lat, lng, radiusKm: 40, country: "GB", sort: "rating", limit: 10 } } })).catch(() => null))),
    Promise.all(CITIES.map(([lat, lng]) => unwrap(api.GET("/v1/public/food", { params: { query: { lat, lng, country: "GB" } } })).catch(() => null))),
  ]);
  const seen = new Set<string>();
  const topRated = cards.flatMap((r) => r?.results ?? []).filter((b) => b.id && !seen.has(b.id) && seen.add(b.id) && (b.ratingCount ?? 0) > 0);
  topRated.sort((x, y) => (y.rating ?? 0) - (x.rating ?? 0) || (y.ratingCount ?? 0) - (x.ratingCount ?? 0));
  const seenDrops = new Set<string>();
  const foodToday = drops.flatMap((d) => d ?? []).filter((d) => d.dropId && !seenDrops.has(d.dropId) && seenDrops.add(d.dropId));
  return { topRated, foodToday };
}

export default async function Home() {
  const home = await showcase().catch(() => null);
  return (
    <>
      <MarketingHeader />
      <main>
        <section className="wide mk-hero">
          <div>
            <p className="kicker">The student business network</p>
            <h1 style={{ marginTop: 14 }}>Book the people building something near you.</h1>
            <p className="lede">
              Student barbers, nail techs, tutors and photographers. Meal prep, cakes and clothing made by people on your campus. Find them, book
              them, pay them, all in one place.
            </p>
            <form action="/explore" role="search" className="search mk-hero-search">
              <Search size={18} strokeWidth={1.6} aria-hidden="true" color="var(--ink3)" style={{ marginLeft: 16 }} />
              <label htmlFor="hero-q" className="sr-only">Search Kerbstall</label>
              <input id="hero-q" name="q" placeholder="Try fades, BIAB, maths tutor, meal prep" style={{ paddingLeft: 10 }} />
              <button className="btn btn-primary btn-small" style={{ marginRight: 5 }}>Search</button>
            </form>
            <div className="mk-hero-actions">
              <Link href="/explore" className="btn btn-secondary">Browse everything</Link>
              <Link href="/start" className="btn btn-ghost">I run a business</Link>
            </div>
          </div>
          <div className="mk-hero-wall" aria-hidden="true">
            {[WALL.slice(0, 2), WALL.slice(2)].map((col, i) => (
              <div key={i} className="col">
                {col.map((w) => (
                  <div key={w.src} className="mk-tile" style={{ height: w.h }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={demoPhoto(w.src)} alt="" />
                    <span className="tag">{w.tag}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </section>

        <section className="wide mk-section" aria-labelledby="ways-in">
          <h2 id="ways-in" className="sr-only">Two ways to use Kerbstall</h2>
          <div className="mk-split">
            <div className="mk-door">
              <p className="kicker">For customers</p>
              <h3 className="mk-h2" style={{ fontSize: 30 }}>Find it, book it, done.</h3>
              <ul>
                {["See real work, prices and reviews before you book", "Pay a deposit or the full price by card", "Reminders before your appointment", "Order food and products for collection"].map((t) => (
                  <li key={t}><Check size={18} strokeWidth={2} aria-hidden="true" />{t}</li>
                ))}
              </ul>
              <div className="actions">
                <Link href="/explore" className="btn btn-primary">Find someone</Link>
                <Link href="/sign-in?mode=sign-up" className="btn btn-secondary">Create an account</Link>
              </div>
            </div>
            <div className="mk-door dark">
              <p className="kicker" style={{ color: "var(--on-inverse)" }}>For student businesses</p>
              <h3 className="mk-h2" style={{ fontSize: 30 }}>Run it like a real business.</h3>
              <ul>
                {["Bookings, deposits and a calendar that fills itself", "Your own website, ready in minutes", "A shop, stock and weekly food drops", "Free to start. Get found by students near you"].map((t) => (
                  <li key={t}><Check size={18} strokeWidth={2} aria-hidden="true" />{t}</li>
                ))}
              </ul>
              <div className="actions">
                <Link href="/start/setup" className="btn btn-inverse">Start selling</Link>
                <Link href="/start" className="btn btn-ghost" style={{ color: "var(--on-inverse)" }}>How it works</Link>
              </div>
            </div>
          </div>
        </section>

        <section className="wide mk-section" aria-labelledby="browse">
          <div className="mk-section-head">
            <h2 id="browse" className="mk-h2">What students are selling</h2>
            <Link href="/explore" className="link-quiet small">See everything</Link>
          </div>
          <div className="mk-cats">
            {CATEGORIES.map((c) => (
              <Link key={c.key} href={`/explore?category=${c.key}`} className="mk-cat">
                <div className="mk-tile">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={demoPhoto(c.photo)} alt="" loading="lazy" />
                </div>
                <span className="heading">{c.label}</span>
              </Link>
            ))}
          </div>
        </section>

        {home?.topRated?.length ? (
          <section className="wide mk-section" aria-labelledby="top-rated">
            <div className="mk-section-head">
              <div className="stack gap-8">
                <h2 id="top-rated" className="mk-h2">Top rated right now</h2>
                <p className="lede">Booked and reviewed by students. Every one is checked before it goes live.</p>
              </div>
              <Link href="/explore" className="link-quiet small">Explore</Link>
            </div>
            <div className="cards">{home.topRated.slice(0, 8).map((b) => <BusinessCard key={b.id} b={b} />)}</div>
          </section>
        ) : null}

        {home?.foodToday?.length ? (
          <section className="wide mk-section" aria-labelledby="food-today">
            <div className="mk-section-head">
              <h2 id="food-today" className="mk-h2">Menus taking orders</h2>
              <Link href="/explore?category=home_cooking" className="link-quiet small">All food</Link>
            </div>
            <div className="cards">{home.foodToday.map((d) => <DropCard key={d.dropId} d={d} />)}</div>
          </section>
        ) : null}

        <section className="wide mk-section" aria-labelledby="how">
          <div className="mk-section-head">
            <div className="stack gap-8">
              <h2 id="how" className="mk-h2">Start your business this week</h2>
              <p className="lede">No website to build from scratch, no card machine, no spreadsheet of bookings.</p>
            </div>
          </div>
          <ol className="mk-steps">
            <li><h3 className="heading">Set up in five minutes</h3><p className="body muted">Tell us what you sell, add your prices and where you work.</p></li>
            <li><h3 className="heading">Get checked</h3><p className="body muted">Confirm your details and pass a quick ID check. Most businesses are live within a day.</p></li>
            <li><h3 className="heading">Share your link</h3><p className="body muted">Put kerbstall.com/yourname in your bio. Customers book and pay without messaging back and forth.</p></li>
          </ol>
        </section>

        <section className="wide mk-section" aria-labelledby="everything">
          <div className="mk-section-head">
            <h2 id="everything" className="mk-h2">Everything a small business needs</h2>
            <Link href="/start" className="link-quiet small">More for businesses</Link>
          </div>
          <div className="mk-features">
            {FEATURES.map((f) => (
              <div key={f.title} className="mk-feature">
                <f.icon size={22} strokeWidth={1.6} aria-hidden="true" />
                <h3 className="heading">{f.title}</h3>
                <p className="body muted">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="wide mk-section" aria-labelledby="faq">
          <div className="mk-section-head">
            <h2 id="faq" className="mk-h2">Questions</h2>
          </div>
          <div className="mk-faq">
            {QUESTIONS.map((x) => (
              <details key={x.q}>
                <summary>{x.q}</summary>
                <p>{x.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="wide mk-section">
          <div className="mk-band">
            <div className="stack gap-12">
              <h2 className="mk-h2">Got a side hustle? Make it official.</h2>
              <p className="lede">Free to start. Your first booking could be tonight.</p>
            </div>
            <div className="actions">
              <Link href="/start/setup" className="btn btn-inverse">Start selling</Link>
              <Link href="/pricing" className="btn btn-ghost" style={{ color: "var(--on-inverse)" }}>See pricing</Link>
            </div>
          </div>
        </section>
      </main>
      <MarketingFooter />
    </>
  );
}
