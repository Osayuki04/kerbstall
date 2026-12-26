import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, ArrowUpRight, BadgeCheck, CalendarCheck, Globe, MessageCircle, PoundSterling, Search, ShoppingBag, Star, UtensilsCrossed } from "lucide-react";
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

const CATEGORIES = [
  { key: "hair", label: "Hair", note: "Braids, silk press, curls", photo: "curlhouse/cover.jpg" },
  { key: "barber", label: "Barbers", note: "Fades from £15", photo: "fadefactory/1.jpg" },
  { key: "nails", label: "Nails", note: "BIAB, gel, nail art", photo: "glosstheory/1.jpg" },
  { key: "meal_prep", label: "Meal prep", note: "Weekly menus", photo: "prepbydami/2.jpg" },
  { key: "tutoring", label: "Tutoring", note: "GCSE to degree", photo: "topmarkstutoring/cover.jpg" },
  { key: "clothing", label: "Clothing", note: "Made in small runs", photo: "northstitch/cover.jpg" },
  { key: "photography", label: "Photography", note: "Graduation and portraits", photo: "framebytobi/2.jpg" },
];

const TICKER = ["Skin fades", "Knotless braids", "BIAB", "Lash lifts", "Maths tutoring", "Graduation shoots", "Meal prep", "Celebration cakes", "Screen repairs", "Personal training", "Hand-poured candles", "Silver rings"];

const TOOLS = [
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
  const foodToday = drops.flatMap((d) => d ?? []).filter((d) => d.dropId && d.coverUrl && !seenDrops.has(d.dropId) && seenDrops.add(d.dropId));
  return { topRated, foodToday };
}

export default async function Home() {
  const home = await showcase().catch(() => null);
  const top = home?.topRated ?? [];
  return (
    <>
      <MarketingHeader />
      <main className="hx">
        {/* Hero: one full-bleed photograph, the promise, and search */}
        <section className="wide">
          <div className="hx-hero">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="hx-hero-img" src={demoPhoto("fadefactory/cover.jpg")} alt="" fetchPriority="high" />
            <div className="hx-hero-shade" aria-hidden="true" />
            <div className="hx-hero-copy">
              <p className="hx-eyebrow">The student business network</p>
              <h1 className="hx-display">
                Book the people building <em>something</em> near you.
              </h1>
              <form action="/explore" role="search" className="hx-search">
                <Search size={18} strokeWidth={1.6} aria-hidden="true" />
                <label htmlFor="hero-q" className="sr-only">Search Kerbstall</label>
                <input id="hero-q" name="q" placeholder="Fades, BIAB, maths tutor, meal prep" />
                <button className="btn btn-primary btn-small">Search</button>
              </form>
            </div>
            <div className="hx-live" aria-hidden="true">
              <div className="hx-live-row">
                <span className="hx-dot" />
                <span className="caption">Booked just now</span>
              </div>
              <p className="heading">Skin fade with Andre</p>
              <p className="small muted">Fade Factory · Today, 16:30</p>
              <div className="hx-live-foot">
                <span className="small">£5 deposit paid</span>
                <BadgeCheck size={16} strokeWidth={1.8} />
              </div>
            </div>
          </div>
        </section>

        {/* Two ways in, given equal weight */}
        <section className="wide hx-block" aria-labelledby="ways-in">
          <div className="hx-head">
            <p className="hx-index">01</p>
            <h2 id="ways-in" className="hx-h2">One network. <em>Two ways in.</em></h2>
          </div>
          <div className="hx-roles">
            <Link href="/explore" className="hx-role">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={demoPhoto("glosstheory/cover.jpg")} alt="" loading="lazy" />
              <div className="hx-role-body">
                <p className="hx-eyebrow">For customers</p>
                <p className="hx-role-word">Book.</p>
                <ul>
                  <li>See real work, prices and reviews first</li>
                  <li>Pay a deposit by card, get reminders</li>
                  <li>Order food and products to collect</li>
                </ul>
                <span className="hx-role-cta">Find someone <ArrowRight size={18} strokeWidth={1.8} /></span>
              </div>
            </Link>
            <Link href="/start" className="hx-role">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={demoPhoto("prepbydami/cover.jpg")} alt="" loading="lazy" />
              <div className="hx-role-body">
                <p className="hx-eyebrow">For student businesses</p>
                <p className="hx-role-word">Sell.</p>
                <ul>
                  <li>Bookings, deposits and a calendar</li>
                  <li>A shop, food drops and your own website</li>
                  <li>Free to start, live within a day</li>
                </ul>
                <span className="hx-role-cta">Start selling <ArrowRight size={18} strokeWidth={1.8} /></span>
              </div>
            </Link>
          </div>
        </section>

        {/* What people sell, as a moving line of type */}
        <section className="hx-ticker" aria-label="Things you can book and buy">
          <div className="hx-ticker-track">
            {[0, 1].map((n) => (
              <p key={n} aria-hidden={n === 1 ? true : undefined}>
                {TICKER.map((t, i) => (
                  <span key={t} className={i % 2 ? "serif" : undefined}>{t}</span>
                ))}
              </p>
            ))}
          </div>
        </section>

        {/* Categories as an editorial grid */}
        <section className="wide hx-block" aria-labelledby="browse">
          <div className="hx-head">
            <p className="hx-index">02</p>
            <h2 id="browse" className="hx-h2">What students <em>are selling</em></h2>
            <Link href="/explore" className="hx-more">See everything <ArrowUpRight size={16} strokeWidth={1.8} /></Link>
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

        {top.length ? (
          <section className="wide hx-block" aria-labelledby="top-rated">
            <div className="hx-head">
              <p className="hx-index">03</p>
              <h2 id="top-rated" className="hx-h2">Top rated <em>right now</em></h2>
              <Link href="/explore" className="hx-more">Explore <ArrowUpRight size={16} strokeWidth={1.8} /></Link>
            </div>
            <div className="cards">{top.slice(0, 8).map((b) => <BusinessCard key={b.id} b={b} />)}</div>
          </section>
        ) : null}

        {home?.foodToday?.length ? (
          <section className="wide hx-block" aria-labelledby="food-today">
            <div className="hx-head">
              <p className="hx-index">04</p>
              <h2 id="food-today" className="hx-h2">Menus <em>taking orders</em></h2>
              <Link href="/explore?category=home_cooking" className="hx-more">All food <ArrowUpRight size={16} strokeWidth={1.8} /></Link>
            </div>
            <div className="cards">{home.foodToday.map((d) => <DropCard key={d.dropId} d={d} />)}</div>
          </section>
        ) : null}

        {/* For businesses: the dark chapter */}
        <section className="hx-dark" aria-labelledby="for-business">
          <div className="wide hx-dark-grid">
            <div>
              <p className="hx-eyebrow">For student businesses</p>
              <h2 id="for-business" className="hx-h2 on-dark">
                Your side hustle, <em>run like a real business.</em>
              </h2>
              <ul className="hx-rows">
                {TOOLS.map((t) => (
                  <li key={t.title}>
                    <t.icon size={20} strokeWidth={1.5} aria-hidden="true" />
                    <div>
                      <p className="heading">{t.title}</p>
                      <p className="small">{t.body}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="hx-actions">
                <Link href="/start/setup" className="btn btn-inverse">Start selling, free</Link>
                <Link href="/start" className="hx-link-light">How it works <ArrowRight size={16} strokeWidth={1.8} /></Link>
              </div>
            </div>
            <div className="hx-stage" aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={demoPhoto("sugarrushbakes/cover.jpg")} alt="" loading="lazy" />
              <div className="hx-float a">
                <p className="caption faint">This week</p>
                <p className="hx-figure">£842</p>
                <p className="small muted">31 orders · 6 bookings</p>
              </div>
              <div className="hx-float b">
                <div className="hx-live-row"><span className="hx-dot" /><span className="caption">New order</span></div>
                <p className="heading">Biscoff cake, 8 inch</p>
                <p className="small muted">Collect Sat, 12:00</p>
              </div>
              <div className="hx-float c">
                <Star size={14} fill="currentColor" strokeWidth={0} />
                <span className="small">5.0 · “Best cake I have ever had”</span>
              </div>
            </div>
          </div>
          <div className="wide hx-facts">
            {[["£0", "to start, no card needed"], ["5 min", "to set up your business"], ["1 day", "for most checks to clear"], ["0%", "Kerbstall fee on payments"]].map(([n, l]) => (
              <div key={l}>
                <p className="hx-fact">{n}</p>
                <p className="small">{l}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="wide hx-block" aria-labelledby="how">
          <div className="hx-head">
            <p className="hx-index">05</p>
            <h2 id="how" className="hx-h2">Start <em>this week</em></h2>
          </div>
          <ol className="hx-steps">
            <li><h3 className="title">Set up in five minutes</h3><p className="body muted">Tell us what you sell, add your prices and where you work.</p></li>
            <li><h3 className="title">Get checked</h3><p className="body muted">Confirm your details and pass a quick ID check. Most businesses are live within a day.</p></li>
            <li><h3 className="title">Share your link</h3><p className="body muted">Put kerbstall.com/yourname in your bio. Customers book and pay without the back and forth.</p></li>
          </ol>
        </section>

        <section className="wide hx-block hx-faq-wrap" aria-labelledby="faq">
          <div>
            <p className="hx-index">06</p>
            <h2 id="faq" className="hx-h2">Questions, <em>answered</em></h2>
            <p className="body muted" style={{ marginTop: 16 }}>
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
          <div className="hx-cta">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={demoPhoto("framebytobi/cover.jpg")} alt="" loading="lazy" />
            <div className="hx-cta-copy">
              <h2 className="hx-display small">Got a side hustle? <em>Make it official.</em></h2>
              <div className="hx-actions">
                <Link href="/start/setup" className="btn btn-inverse">Start selling</Link>
                <Link href="/explore" className="hx-link-light">Or find someone <ArrowRight size={16} strokeWidth={1.8} /></Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <MarketingFooter />
    </>
  );
}
