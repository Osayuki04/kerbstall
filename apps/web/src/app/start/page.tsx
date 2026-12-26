import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, BadgeCheck, CalendarCheck, Check, Globe, MessageCircle, PoundSterling, ShoppingBag, Smartphone, Users, UtensilsCrossed } from "lucide-react";
import { MarketingFooter } from "@/components/marketing/MarketingFooter";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import { demoPhoto } from "@/lib/photos";

export const metadata: Metadata = {
  title: "Sell on Kerbstall",
  description: "Take bookings and deposits, sell, create packages and get your own website. Kerbstall is built for students who run a business. Free to start.",
};

const STARTERS = [
  { name: "Braider", photo: "ivyhair/1.jpg" },
  { name: "Barber", photo: "fadefactory/2.jpg" },
  { name: "Nail tech", photo: "glosstheory/cover.jpg" },
  { name: "Lash tech", photo: "lashedbyzara/cover.jpg" },
  { name: "Tutor", photo: "topmarkstutoring/2.jpg" },
  { name: "Photographer", photo: "framebytobi/1.jpg" },
  { name: "Personal trainer", photo: "liftlab/cover.jpg" },
  { name: "Baker", photo: "sugarrushbakes/cover.jpg" },
];

const TOOLS = [
  { icon: CalendarCheck, title: "Bookings that run themselves", body: "Set your hours, services and buffers. Customers only see times you can do, and get reminders so they turn up." },
  { icon: PoundSterling, title: "Deposits and payments", body: "Take a deposit or the full price by card or Pay by Bank. Money goes to your own bank account." },
  { icon: Globe, title: "A website that is yours", body: "Pick a starter for your kind of business, edit on the page, add pages and publish. Connect your own domain on Pro." },
  { icon: ShoppingBag, title: "Shop and stock", body: "List products with photos and variants. Stock counts down as people order and stops at zero." },
  { icon: UtensilsCrossed, title: "Food drops", body: "Post a menu with a cut-off and collection slots. The order board shows what to cook and who is collecting." },
  { icon: MessageCircle, title: "One inbox", body: "Messages from your page, contact forms on your site and booking questions in one place." },
  { icon: Users, title: "Your client book", body: "Every customer, their visits, spend and notes. Send them a message when you have a free slot." },
  { icon: Smartphone, title: "Run it from your phone", body: "Today's bookings, the order board and money on the Kerbstall app, and the full dashboard on the web." },
  { icon: BadgeCheck, title: "Trusted from day one", body: "A Verified badge after your ID check, real reviews from real bookings, and a page that looks established." },
];

const QUESTIONS = [
  { q: "How long does it take to set up?", a: "About five minutes to set up, then we check your details. Most businesses are live within a day. You can add services and design your site while you wait." },
  { q: "What do you check?", a: "Your phone and email, an ID check with a selfie (done inside Stripe Identity, so the images never pass through Kerbstall), and a payout account. Food sellers also give their council food registration." },
  { q: "Does Kerbstall take a cut?", a: "There is no Kerbstall fee on payments right now. The payment provider charges its normal card fee. Pro is £12 a month if you want the extra features." },
  { q: "Can I use it if I am not a student?", a: "Yes. Kerbstall is built around student businesses, but any small local business can join." },
  { q: "Can I bring my existing clients?", a: "Yes. Share your link and they book you directly. Bookings from your own link are yours, and you can message your clients from the app." },
];

const PACKAGES = [
  { kind: "Session packs", title: "Sell sessions upfront", body: "Customers buy a block of sessions and book each one when they want it.", example: "5 maths sessions", price: "£100" },
  { kind: "Bundles", title: "Put things together", body: "Combine services and products into one price and show the saving.", example: "Lash set + refill", price: "£55" },
  { kind: "Add-ons", title: "Grow every booking", body: "Offer extras at checkout. Extra time is added to the booking for you.", example: "Extra length", price: "+£10" },
  { kind: "Memberships", title: "Get paid every month", body: "Regulars pay monthly for a set number of visits or a discount. On Pro.", example: "Monthly trim", price: "£20/mo", dark: true },
];

export default function Start() {
  return (
    <>
      <MarketingHeader />
      <main className="hx">
        <section className="hx-hero" aria-labelledby="hero-title">
          <div className="wide hx-hero-copy">
            <p className="hx-eyebrow">Kerbstall for business</p>
            <h1 id="hero-title" className="hx-display">Run your business on Kerbstall.</h1>
            <p className="hx-lede">
              Take bookings and deposits, sell products and food, create your own packages and get a website with your name on it. Built for students who
              run a business, free to start.
            </p>
            <div className="hx-close-actions">
              <Link href="/start/setup" className="btn btn-primary" data-testid="start-setup">List your business free</Link>
              <Link href="/pricing" className="btn btn-secondary">See pricing</Link>
            </div>
            <ul className="row gap-16" style={{ listStyle: "none", padding: 0, margin: 0, flexWrap: "wrap", justifyContent: "center" }}>
              {["No monthly fee to start", "Live within a day", "Paid straight to your bank"].map((t) => (
                <li key={t} className="row gap-8 small muted"><Check size={16} strokeWidth={2} aria-hidden="true" color="var(--ink)" />{t}</li>
              ))}
            </ul>
          </div>
          <div className="wide" style={{ marginTop: 56 }}>
            <figure className="hx-browser">
              <div className="hx-browser-bar" aria-hidden="true"><span /><span /><span /><p>kerbstall.com/sugarrushbakes</p></div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/marketing/site-sugarrushbakes.jpg" alt="Sugar Rush Bakes' website, made on Kerbstall" fetchPriority="high" />
            </figure>
          </div>
        </section>

        <section className="wide hx-block" aria-labelledby="starters">
          <div className="hx-head">
            <div className="stack gap-12">
              <h2 id="starters" className="hx-h2">Made for every kind of student business</h2>
              <p className="hx-sub">Services people book, food people order and things you make. Pick what you do and Kerbstall sets up the rest.</p>
            </div>
          </div>
          <div className="hx-starters">
            {STARTERS.map((s) => (
              <div key={s.name} className="hx-cat">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={demoPhoto(s.photo)} alt="" loading="lazy" />
                <span className="hx-cat-label"><span className="title">{s.name}</span></span>
              </div>
            ))}
          </div>
        </section>

        <section id="websites" className="wide hx-block" aria-labelledby="websites-title">
          <div className="hx-head">
            <div className="stack gap-12">
              <p className="hx-eyebrow">Websites</p>
              <h2 id="websites-title" className="hx-h2">Your own website, live today.</h2>
              <p className="hx-sub">
                Pick a design made for your kind of business. The sections and words are already written, so you change your photos and prices, click any text to
                edit it, and publish. Bookings, your shop and your reviews are built in.
              </p>
            </div>
            <Link href="/start/setup" className="btn btn-primary">Build your website</Link>
          </div>
          <div className="hx-sites">
            <figure className="hx-browser">
              <div className="hx-browser-bar" aria-hidden="true"><span /><span /><span /><p>kerbstall.com/ivyhair</p></div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/marketing/site-ivyhair.jpg" alt="Ivy Hair Studio's website" loading="lazy" />
            </figure>
            <div className="hx-sites-side">
              <figure className="hx-browser">
                <div className="hx-browser-bar" aria-hidden="true"><span /><span /><span /><p>kerbstall.com/framebytobi</p></div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/marketing/site-framebytobi.jpg" alt="Frame by Tobi's website" loading="lazy" />
              </figure>
              <figure className="hx-browser">
                <div className="hx-browser-bar" aria-hidden="true"><span /><span /><span /><p>kerbstall.com/northstitch</p></div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/marketing/site-northstitch.jpg" alt="Northstitch's website" loading="lazy" />
              </figure>
            </div>
          </div>
          <div className="hx-site-points">
            {[
              ["Designs for your trade", "Starters for hair, nails, barbers, tutors, photographers, food and shops."],
              ["Edit on the page", "Click a heading to change it, swap photos, reorder and add sections."],
              ["Bookings built in", "Customers book, order and pay on your site, not in your DMs."],
              ["Your own domain", "Live at kerbstall.com/yourname, or connect your own domain on Pro."],
            ].map(([t, b]) => (
              <div key={t} className="stack gap-6">
                <p className="heading">{t}</p>
                <p className="small muted">{b}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="packages" className="wide hx-block" aria-labelledby="packages-title">
          <div className="hx-head">
            <div className="stack gap-12">
              <p className="hx-eyebrow">Packages</p>
              <h2 id="packages-title" className="hx-h2">Create your own packages.</h2>
              <p className="hx-sub">Decide how people pay you. Sell sessions in blocks, bundle things together, offer extras and keep regulars on a monthly plan.</p>
            </div>
          </div>
          <div className="hx-packages">
            {PACKAGES.map((p) => (
              <div key={p.kind} className={`hx-package${p.dark ? " dark" : ""}`}>
                <p className="kind">{p.kind}</p>
                <p className="title">{p.title}</p>
                <p className="small muted">{p.body}</p>
                <div className="example">
                  <span className="small">{p.example}</span>
                  <span className="price">{p.price}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="hx-dark" aria-labelledby="tools">
          <div className="wide">
            <p className="hx-eyebrow">Everything else</p>
            <h2 id="tools" className="hx-h2">The whole business, in one app.</h2>
            <ul className="hx-rows hx-rows-grid">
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
          </div>
          <div className="wide hx-facts">
            {[["£0", "to start, no card needed"], ["5 min", "to set up your business"], ["1 day", "for most checks to clear"], ["£12", "a month for Pro, if you want it"]].map(([n, l]) => (
              <div key={l}>
                <p className="hx-fact">{n}</p>
                <p className="small">{l}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="wide hx-block" aria-labelledby="steps">
          <div className="hx-head">
            <h2 id="steps" className="hx-h2">How to get started</h2>
          </div>
          <ol className="hx-steps">
            <li><h3 className="title">Tell us what you sell</h3><p className="body muted">Services, food or products. Add your prices, deposits and where you work.</p></li>
            <li><h3 className="title">Get verified</h3><p className="body muted">Confirm your phone and email, a two-minute ID check and your payout account.</p></li>
            <li><h3 className="title">Go live and share</h3><p className="body muted">Your page and website go live at kerbstall.com/yourname, and students near you find you in search.</p></li>
          </ol>
        </section>

        <section className="wide hx-block hx-faq-wrap" aria-labelledby="faq">
          <h2 id="faq" className="hx-h2">Questions from businesses</h2>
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
            <h2 className="hx-h2">Set up tonight. Take your first booking tomorrow.</h2>
            <div className="hx-close-actions">
              <Link href="/start/setup" className="btn btn-primary">List your business free</Link>
              <Link href="/pricing" className="btn btn-secondary">See pricing</Link>
            </div>
          </div>
        </section>
      </main>
      <MarketingFooter />
    </>
  );
}
