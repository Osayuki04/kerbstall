import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, BadgeCheck, CalendarCheck, Globe, MessageCircle, PoundSterling, ShoppingBag, Smartphone, Users, UtensilsCrossed } from "lucide-react";
import { MarketingFooter } from "@/components/marketing/MarketingFooter";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import { demoPhoto } from "@/lib/photos";

export const metadata: Metadata = {
  title: "Sell on Kerbstall",
  description: "Bookings, deposits, a shop, food drops and your own website for student businesses. Free to start.",
};

const STARTERS = [
  { name: "Braider", photo: "curlhouse/2.jpg" },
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

export default function Start() {
  return (
    <>
      <MarketingHeader />
      <main className="hx">
        <section className="wide">
          <div className="hx-hero">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="hx-hero-img" src={demoPhoto("northstitch/cover.jpg")} alt="" fetchPriority="high" />
            <div className="hx-hero-shade" aria-hidden="true" />
            <div className="hx-hero-copy">
              <p className="hx-eyebrow">For student businesses</p>
              <h1 className="hx-display">
                Your side hustle, <em>set up properly.</em>
              </h1>
              <p className="hx-hero-lede">
                Bookings, deposits, a shop, weekly food drops and a website of your own. Everything you have been doing in DMs, in one place customers trust.
              </p>
              <div className="hx-actions" style={{ marginTop: 0 }}>
                <Link href="/start/setup" className="btn btn-inverse" data-testid="start-setup">Start selling, it is free</Link>
                <Link href="/pricing" className="hx-link-light">See pricing <ArrowRight size={16} strokeWidth={1.8} /></Link>
              </div>
            </div>
            <div className="hx-live" aria-hidden="true">
              <p className="caption faint">Today</p>
              <p className="hx-figure">£186</p>
              <p className="small muted">4 bookings · 3 orders</p>
              <div className="hx-live-foot">
                <span className="small">Next: Box braids, 14:00</span>
                <CalendarCheck size={16} strokeWidth={1.8} />
              </div>
            </div>
          </div>
        </section>

        <section className="wide hx-block" aria-labelledby="steps">
          <div className="hx-head">
            <p className="hx-index">01</p>
            <h2 id="steps" className="hx-h2">From DMs to a real business <em>in three steps</em></h2>
          </div>
          <ol className="hx-steps">
            <li><h3 className="title">Tell us what you sell</h3><p className="body muted">Services, food or products. Add your prices, deposits and where you work.</p></li>
            <li><h3 className="title">Get verified</h3><p className="body muted">Confirm your phone and email, a two-minute ID check and your payout account.</p></li>
            <li><h3 className="title">Go live and share</h3><p className="body muted">Your page and site go live at kerbstall.com/yourname. Students near you find you in search.</p></li>
          </ol>
        </section>

        <section className="wide hx-block" aria-labelledby="starters">
          <div className="hx-head">
            <p className="hx-index">02</p>
            <h2 id="starters" className="hx-h2">A website made for <em>your kind of business</em></h2>
          </div>
          <p className="body muted" style={{ maxWidth: "56ch", marginBottom: 28 }}>
            Start from a design with the sections and words already written, then make it yours. Change anything by clicking on it, then publish.
          </p>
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

        <section className="hx-dark" aria-labelledby="tools">
          <div className="wide">
            <p className="hx-eyebrow">The tools</p>
            <h2 id="tools" className="hx-h2 on-dark">Everything in one place, <em>nothing to stitch together.</em></h2>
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

        <section className="wide hx-block hx-faq-wrap" aria-labelledby="faq">
          <div>
            <p className="hx-index">03</p>
            <h2 id="faq" className="hx-h2">Questions <em>from businesses</em></h2>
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
            <img src={demoPhoto("lashedbyzara/1.jpg")} alt="" loading="lazy" />
            <div className="hx-cta-copy">
              <h2 className="hx-display small">Set up tonight. <em>Take bookings tomorrow.</em></h2>
              <div className="hx-actions">
                <Link href="/start/setup" className="btn btn-inverse">Start selling</Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <MarketingFooter />
    </>
  );
}
