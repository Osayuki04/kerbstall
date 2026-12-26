import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Check, Search } from "lucide-react";
import { MarketingFooter } from "@/components/marketing/MarketingFooter";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import { PhotoRail } from "@/components/marketing/PhotoRail";
import { BusinessCard } from "@/components/explore/BusinessCard";
import { demoPhoto } from "@/lib/photos";
import { publicApi, unwrap } from "@/lib/server-api";

export const revalidate = 60;

export const metadata: Metadata = {
  title: { absolute: "Kerbstall: book and buy from student businesses" },
  description:
    "Book student barbers, nail techs, tutors and photographers, and order meal prep, cakes and clothing from student businesses near you. Run a business? Take bookings, sell and get your own website on Kerbstall.",
};

/** Real businesses on Kerbstall, shown in the moving gallery that fills the first screen. */
const RAIL = [
  { photo: "prepbydami/cover.jpg", name: "Prep by Dami", type: "Meal prep" },
  { photo: "fadefactory/cover.jpg", name: "Fade Factory", type: "Barber" },
  { photo: "sugarrushbakes/cover.jpg", name: "Sugar Rush Bakes", type: "Cakes" },
  { photo: "glosstheory/cover.jpg", name: "Gloss Theory", type: "Nails" },
  { photo: "topmarkstutoring/cover.jpg", name: "Top Marks", type: "Tutoring" },
  { photo: "spiceroute/cover.jpg", name: "Spice Route", type: "Home cooking" },
  { photo: "northstitch/cover.jpg", name: "Northstitch", type: "Clothing" },
  { photo: "framebytobi/1.jpg", name: "Frame by Tobi", type: "Photography" },
  { photo: "curlhouse/cover.jpg", name: "Curl House", type: "Hair" },
  { photo: "fixitcampus/cover.jpg", name: "FixIt Campus", type: "Phone repair" },
  { photo: "liftlab/cover.jpg", name: "Lift Lab", type: "Personal training" },
  { photo: "kikigems/cover.jpg", name: "Kiki Gems", type: "Jewellery" },
  { photo: "lashedbyzara/cover.jpg", name: "Lashed by Zara", type: "Lashes" },
  { photo: "wickandwhim/cover.jpg", name: "Wick & Whim", type: "Candles" },
];

const CATEGORIES = [
  { key: "hair", label: "Hair", note: "Braids, silk press, curls", photo: "curlhouse/cover.jpg" },
  { key: "barber", label: "Barbers", note: "Fades and line-ups", photo: "fadefactory/1.jpg" },
  { key: "nails", label: "Nails", note: "BIAB, gel, nail art", photo: "glosstheory/1.jpg" },
  { key: "meal_prep", label: "Meal prep", note: "Weekly menus to collect", photo: "prepbydami/2.jpg" },
  { key: "tutoring", label: "Tutoring", note: "GCSE to degree", photo: "topmarkstutoring/1.jpg" },
  { key: "clothing", label: "Clothing", note: "Made in small runs", photo: "northstitch/1.jpg" },
  { key: "photography", label: "Photography", note: "Graduation and portraits", photo: "framebytobi/2.jpg" },
];

const QUICK = [
  ["", "All"],
  ["hair", "Hair"],
  ["barber", "Barbers"],
  ["nails", "Nails"],
  ["tutoring", "Tutoring"],
  ["meal_prep", "Meal prep"],
  ["cakes", "Cakes"],
  ["clothing", "Clothing"],
];

const BENEFITS = [
  { title: "Get booked while you are in lectures", body: "Customers pick a time you are free and pay a deposit upfront. You get a notification, not a long DM thread.", img: demoPhoto("fadefactory/2.jpg") },
  { title: "Your own website in an afternoon", body: "Pick a design made for your trade, add your photos and prices, and publish at kerbstall.com/yourname.", img: "/marketing/site-ivyhair.jpg" },
  { title: "Sell packages, products and food", body: "Session packs, bundles and add-ons, a shop that tracks stock, or a weekly menu with collection times.", img: demoPhoto("prepbydami/3.jpg") },
];

const QUESTIONS = [
  {
    q: "What is Kerbstall?",
    a: "Kerbstall is where students book and buy from businesses run by other students: hair, nails, lashes, tutoring, photography, meal prep, cakes, clothing and more. Students who run a business use it to take bookings and payments, sell, and run their own website.",
  },
  {
    q: "Do I have to be a student?",
    a: "No. Anyone can book or order. Most businesses on Kerbstall are run by students and recent graduates, and any small local business can join.",
  },
  {
    q: "How do you check businesses?",
    a: "Every business confirms its phone and email, passes an ID check and adds a payout account before it goes live. Food sellers also give their food hygiene registration.",
  },
  {
    q: "What does it cost?",
    a: "Booking and ordering is free. For businesses, the free plan has everything you need to start; Pro is £12 a month for your own domain, a team, more locations and memberships.",
  },
  {
    q: "Is my payment safe?",
    a: "Payments are handled by Stripe. Kerbstall never sees or stores your full card number, and deposits and cancellation rules are shown before you pay.",
  },
];

/** University cities with businesses on Kerbstall: the home page shows the best of all of them, not just one area. */
const CITIES: [number, number][] = [[52.4862, -1.8904], [53.4808, -2.2426], [53.8008, -1.5491], [51.5074, -0.1278], [52.9548, -1.1581], [51.4545, -2.5879], [52.4068, -1.5197]];

async function topRated() {
  const api = publicApi(60);
  const pages = await Promise.all(
    CITIES.map(([lat, lng]) => unwrap(api.GET("/v1/public/search", { params: { query: { lat, lng, radiusKm: 40, country: "GB", sort: "rating", limit: 10 } } })).catch(() => null)),
  );
  const seen = new Set<string>();
  const all = pages.flatMap((r) => r?.results ?? []).filter((b) => b.id && !seen.has(b.id) && seen.add(b.id) && (b.ratingCount ?? 0) > 0);
  return all.sort((x, y) => (y.rating ?? 0) - (x.rating ?? 0) || (y.ratingCount ?? 0) - (x.ratingCount ?? 0));
}

export default async function Home() {
  const top = await topRated().catch(() => []);
  return (
    <>
      <MarketingHeader />
      <main className="hx">
        <section className="hx-hero" aria-labelledby="hero-title">
          <div className="wide hx-hero-copy">
            <h1 id="hero-title" className="hx-display">Book and buy from student businesses near you.</h1>
            <p className="hx-lede">Food, haircuts, nails, tutoring, photos, cakes and clothing, booked and paid for in one place.</p>
            <form action="/explore" role="search" className="hx-search">
              <Search size={18} strokeWidth={1.6} aria-hidden="true" />
              <label htmlFor="hero-q" className="sr-only">Search Kerbstall</label>
              <input id="hero-q" name="q" placeholder="Search fades, BIAB, maths tutor, meal prep" />
              <button className="btn btn-primary btn-small">Search</button>
            </form>
          </div>
          <PhotoRail items={RAIL} />
        </section>

        {top.length ? (
          <section className="wide hx-block" aria-labelledby="top-rated">
            <div className="hx-head">
              <div className="stack gap-12">
                <h2 id="top-rated" className="hx-h2">Top rated student businesses on Kerbstall</h2>
                <p className="hx-sub">Ranked by reviews from students who booked or ordered. Every business passes an ID check before it goes live.</p>
              </div>
              <Link href="/explore" className="btn btn-secondary">See all businesses</Link>
            </div>
            <nav className="hx-chips" aria-label="Browse by category">
              {QUICK.map(([key, label]) => (
                <Link key={label} href={key ? `/explore?category=${key}` : "/explore"} className="hx-chip">{label}</Link>
              ))}
            </nav>
            <div className="cards">{top.slice(0, 8).map((b) => <BusinessCard key={b.id} b={b} />)}</div>
          </section>
        ) : null}

        <section className="wide hx-block" aria-labelledby="ways-in">
          <div className="hx-head">
            <div className="stack gap-12">
              <h2 id="ways-in" className="hx-h2">Book from student businesses, or run your own.</h2>
            </div>
          </div>
          <div className="hx-roles">
            <Link href="/explore" className="hx-role">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={demoPhoto("glosstheory/cover.jpg")} alt="" loading="lazy" />
              <div className="hx-role-body">
                <p className="hx-role-for">For customers</p>
                <p className="hx-role-word">Book.</p>
                <ul>
                  <li>See their work, prices and reviews first</li>
                  <li>Book a time and pay a deposit by card</li>
                  <li>Order food and products to collect</li>
                </ul>
                <span className="hx-role-cta">Find a business <ArrowRight size={18} strokeWidth={1.8} /></span>
              </div>
            </Link>
            <Link href="/start" className="hx-role">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={demoPhoto("prepbydami/cover.jpg")} alt="" loading="lazy" />
              <div className="hx-role-body">
                <p className="hx-role-for">For business owners</p>
                <p className="hx-role-word">Sell.</p>
                <ul>
                  <li>Take bookings, deposits and orders</li>
                  <li>Get your own website and packages</li>
                  <li>Free to start, live within a day</li>
                </ul>
                <span className="hx-role-cta">List your business <ArrowRight size={18} strokeWidth={1.8} /></span>
              </div>
            </Link>
          </div>
        </section>

        <section className="wide hx-block" aria-labelledby="browse">
          <div className="hx-head">
            <div className="stack gap-12">
              <h2 id="browse" className="hx-h2">Every kind of business, in one place</h2>
              <p className="hx-sub">Services you book, food you order and things people make. If students pay for it, you will find it here.</p>
            </div>
            <Link href="/explore" className="btn btn-secondary">Browse categories</Link>
          </div>
          <div className="hx-bento">
            {CATEGORIES.map((c) => (
              <Link key={c.key} href={`/explore?category=${c.key}`} className="hx-cat">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={demoPhoto(c.photo)} alt="" loading="lazy" />
                <span className="hx-cat-label">
                  <span className="title">{c.label}</span>
                  <span className="small">{c.note}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section className="wide hx-block" aria-labelledby="for-business">
          <div className="hx-head">
            <div className="stack gap-12">
              <h2 id="for-business" className="hx-h2">Run a business? Kerbstall does the admin.</h2>
              <p className="hx-sub">Stop taking bookings in DMs and chasing people for money. Here is what you get when you list your business.</p>
            </div>
            <Link href="/start" className="btn btn-secondary">How it works for businesses</Link>
          </div>
          <div className="hx-benefits">
            {BENEFITS.map((b) => (
              <article key={b.title} className="hx-benefit">
                <div className="hx-benefit-img">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={b.img} alt="" loading="lazy" />
                </div>
                <h3 className="title">{b.title}</h3>
                <p className="body muted">{b.body}</p>
              </article>
            ))}
          </div>
          <div className="hx-proof">
            <ul>
              {["Free to start", "Live within a day", "Paid straight to your bank", "No Kerbstall fee on payments"].map((t) => (
                <li key={t}><Check size={18} strokeWidth={2} aria-hidden="true" />{t}</li>
              ))}
            </ul>
            <Link href="/start/setup" className="btn btn-primary">List your business free</Link>
          </div>
        </section>

        <section className="wide hx-block hx-faq-wrap" aria-labelledby="faq">
          <div className="stack gap-12">
            <h2 id="faq" className="hx-h2">Questions</h2>
            <p className="body muted">
              Anything else? <a className="accent" href="mailto:admin@kerbstall.com">admin@kerbstall.com</a>
            </p>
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

        <section className="wide hx-block">
          <div className="hx-close">
            <h2 className="hx-h2">Find a student business, or start taking bookings for yours.</h2>
            <div className="hx-close-actions">
              <Link href="/explore" className="btn btn-primary">Find a business</Link>
              <Link href="/start/setup" className="btn btn-secondary">List your business</Link>
            </div>
          </div>
        </section>
      </main>
      <MarketingFooter />
    </>
  );
}
