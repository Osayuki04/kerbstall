import Link from "next/link";
import type { Metadata } from "next";
import { MarketingFooter } from "@/components/marketing/MarketingFooter";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import { demoPhoto } from "@/lib/photos";

export const metadata: Metadata = {
  title: "About",
  description: "Kerbstall is where students book and buy from student businesses, and where students who cut hair, cook, tutor and make things run a real business.",
};

const CITIES = ["Birmingham", "Manchester", "Leeds", "London", "Nottingham", "Bristol", "Coventry"];

export default function About() {
  return (
    <>
      <MarketingHeader />
      <main className="wide">
        <section className="mk-hero" style={{ alignItems: "start" }}>
          <div className="stack gap-16">
            <p className="kicker">About Kerbstall</p>
            <h1>Every campus is full of businesses. Most of them live in DMs.</h1>
          </div>
          <div className="stack gap-16" style={{ paddingTop: 8 }}>
            <p className="lede">
              The best braider in your halls, the second-year who does everyone&apos;s fades, the friend whose meal prep feeds half the flat. They
              are running real businesses, with bookings in a notes app, payments by bank transfer and a portfolio on their camera roll.
            </p>
            <p className="lede">
              Kerbstall gives them the tools a proper business has: bookings and deposits, a shop, food drops, a website of their own and a place
              where customers can find and trust them. For everyone else, it is the easiest way to find good people nearby and book them in a few
              taps.
            </p>
          </div>
        </section>

        <div className="mk-tile" style={{ aspectRatio: "21 / 8", marginTop: 48 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={demoPhoto("topmarkstutoring/cover.jpg")} alt="Students working together around a laptop in a café" />
        </div>

        <section className="mk-section">
          <div className="figures">
            <div className="stat"><p className="small muted">Kerbstall fee on payments</p><p className="value num">0%</p></div>
            <div className="stat"><p className="small muted">To set up a business</p><p className="value num">5 min</p></div>
            <div className="stat"><p className="small muted">Checked before going live</p><p className="value num">Every one</p></div>
            <div className="stat"><p className="small muted">Cities, and growing</p><p className="value num">{CITIES.length}</p></div>
          </div>
        </section>

        <section className="mk-section mk-split" aria-label="What we believe">
          <div className="stack gap-12">
            <h2 className="mk-h2" style={{ fontSize: 30 }}>Trust comes first</h2>
            <p className="body muted">
              Every business confirms who they are with an ID check before it goes live, and food sellers give their council registration. Reviews
              only come from real bookings and orders. Prices, deposits and cancellation rules are shown before anyone pays.
            </p>
          </div>
          <div className="stack gap-12">
            <h2 className="mk-h2" style={{ fontSize: 30 }}>The work does the talking</h2>
            <p className="body muted">
              Kerbstall is black and white on purpose. The colour comes from the hair, the nails, the food and the photos, because that is what
              people are choosing. A first-year&apos;s page should look as established as a high-street salon.
            </p>
          </div>
        </section>

        <section className="mk-section">
          <div className="mk-section-head"><h2 className="mk-h2">Where we are</h2></div>
          <div className="row wrap gap-8">
            {CITIES.map((c) => <Link key={c} href={`/explore?q=${encodeURIComponent(c)}`} className="chip">{c}</Link>)}
          </div>
          <p className="body muted" style={{ marginTop: 16 }}>
            We start in the UK, then Nigeria and Ghana. Questions, partnerships or press: <a className="accent" href="mailto:admin@kerbstall.com">admin@kerbstall.com</a>.
          </p>
        </section>

        <section className="mk-section">
          <div className="mk-band">
            <div className="stack gap-12">
              <h2 className="mk-h2">Join the network</h2>
              <p className="lede">Book someone great this week, or start the business you keep talking about.</p>
            </div>
            <div className="actions">
              <Link href="/explore" className="btn btn-inverse">Find someone</Link>
              <Link href="/start/setup" className="btn btn-ghost" style={{ color: "var(--on-inverse)" }}>Start selling</Link>
            </div>
          </div>
        </section>
      </main>
      <MarketingFooter />
    </>
  );
}
