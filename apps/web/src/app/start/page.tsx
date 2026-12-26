import Link from "next/link";
import type { Metadata } from "next";
import { BadgeCheck, CalendarCheck, Check, Globe, MessageCircle, PoundSterling, ShoppingBag, Smartphone, Users, UtensilsCrossed } from "lucide-react";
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
      <main>
        <section className="wide mk-hero">
          <div>
            <p className="kicker">For student businesses</p>
            <h1 style={{ marginTop: 14 }}>Your side hustle, set up properly.</h1>
            <p className="lede">
              Bookings, deposits, a shop, weekly food drops and a website of your own. Everything you have been doing in DMs and notes apps, in one
              place customers trust.
            </p>
            <div className="mk-hero-actions" style={{ marginTop: 28 }}>
              <Link href="/start/setup" className="btn btn-primary" data-testid="start-setup">Start selling, it is free</Link>
              <Link href="/pricing" className="btn btn-secondary">See pricing</Link>
            </div>
            <ul className="stack gap-8" style={{ listStyle: "none", padding: 0, margin: "24px 0 0" }}>
              {["No monthly fee to start", "Live within a day", "Paid straight to your bank"].map((t) => (
                <li key={t} className="row gap-8 small muted"><Check size={16} strokeWidth={2} aria-hidden="true" color="var(--ink)" />{t}</li>
              ))}
            </ul>
          </div>
          <div className="mk-hero-wall" aria-hidden="true">
            <div className="col">
              <div className="mk-tile" style={{ height: 240 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={demoPhoto("lashedbyzara/1.jpg")} alt="" />
                <span className="tag">Lashed by Zara · Fallowfield</span>
              </div>
              <div className="mk-tile" style={{ height: 200 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={demoPhoto("northstitch/1.jpg")} alt="" />
                <span className="tag">Northstitch · 9 hoodies left</span>
              </div>
            </div>
            <div className="col">
              <div className="mk-tile" style={{ height: 200 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={demoPhoto("sugarrushbakes/2.jpg")} alt="" />
                <span className="tag">Sugar Rush Bakes · Nottingham</span>
              </div>
              <div className="mk-tile" style={{ height: 240 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={demoPhoto("fixitcampus/cover.jpg")} alt="" />
                <span className="tag">FixIt Campus · same-day screens</span>
              </div>
            </div>
          </div>
        </section>

        <section className="wide mk-section" aria-labelledby="steps">
          <div className="mk-section-head">
            <h2 id="steps" className="mk-h2">From DMs to a real business in three steps</h2>
          </div>
          <ol className="mk-steps">
            <li><h3 className="heading">Tell us what you sell</h3><p className="body muted">Services, food or products. Add your prices, deposits and where you work.</p></li>
            <li><h3 className="heading">Get verified</h3><p className="body muted">Confirm your phone and email, a two-minute ID check and your payout account.</p></li>
            <li><h3 className="heading">Go live and share</h3><p className="body muted">Your page and site go live at kerbstall.com/yourname. Students near you find you in search.</p></li>
          </ol>
        </section>

        <section className="wide mk-section" aria-labelledby="starters">
          <div className="mk-section-head">
            <div className="stack gap-8">
              <h2 id="starters" className="mk-h2">A website made for your kind of business</h2>
              <p className="lede">Start from a design with the sections and words already written, then make it yours. Change anything by clicking on it.</p>
            </div>
          </div>
          <div className="mk-cats four">
            {STARTERS.map((s) => (
              <div key={s.name} className="mk-cat">
                <div className="mk-tile" style={{ aspectRatio: "4 / 3" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={demoPhoto(s.photo)} alt="" loading="lazy" />
                </div>
                <span className="heading">{s.name}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="wide mk-section" aria-labelledby="tools">
          <div className="mk-section-head">
            <h2 id="tools" className="mk-h2">Everything in one place</h2>
          </div>
          <div className="mk-features">
            {TOOLS.map((f) => (
              <div key={f.title} className="mk-feature">
                <f.icon size={22} strokeWidth={1.6} aria-hidden="true" />
                <h3 className="heading">{f.title}</h3>
                <p className="body muted">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="wide mk-section" aria-labelledby="faq">
          <div className="mk-section-head"><h2 id="faq" className="mk-h2">Questions from businesses</h2></div>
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
              <h2 className="mk-h2">Set up tonight. Take bookings tomorrow.</h2>
              <p className="lede">It takes five minutes and costs nothing to start.</p>
            </div>
            <div className="actions">
              <Link href="/start/setup" className="btn btn-inverse">Start selling</Link>
            </div>
          </div>
        </section>
      </main>
      <MarketingFooter />
    </>
  );
}
