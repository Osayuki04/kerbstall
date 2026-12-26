import Link from "next/link";
import type { Metadata } from "next";
import { Check } from "lucide-react";
import { MarketingFooter } from "@/components/marketing/MarketingFooter";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Free to start. Kerbstall Pro is £12 a month for a custom domain, a team, more locations and memberships.",
};

const FREE = [
  "Booking page and deposits",
  "Shop, stock and food drops",
  "Your own website with up to three pages",
  "Messages, client book and reminders",
  "Listed in Kerbstall search",
  "Card and Pay by Bank, paid to your bank",
];
const PRO = [
  "Everything in Free",
  "Your own domain, like yourname.co.uk",
  "Remove “Powered by Kerbstall”",
  "Up to ten pages and custom site colours",
  "Team members with their own calendars",
  "More than one location",
  "Memberships and packages",
  "Weekly assistant summary of your business",
];
const QUESTIONS = [
  { q: "Is booking free for customers?", a: "Yes. Customers never pay Kerbstall anything to book or order." },
  { q: "Are there any other fees?", a: "There is no Kerbstall fee on payments right now. Stripe charges its standard card processing fee on each payment, shown in your money screen." },
  { q: "Can I cancel Pro?", a: "Any time, from Settings. You keep Pro until the end of the month you paid for. Extra pages stay saved and come back if you upgrade again." },
  { q: "Is there a free trial of Pro?", a: "Yes, 14 days. You will not be charged if you cancel before it ends." },
];

export default function Pricing() {
  return (
    <>
      <MarketingHeader />
      <main className="wide">
        <section className="stack gap-12" style={{ padding: "64px 0 40px", maxWidth: 640 }}>
          <p className="kicker">Pricing</p>
          <h1 className="mk-h2" style={{ fontSize: "clamp(36px, 5vw, 56px)" }}>Free to start. £12 a month when you grow.</h1>
          <p className="lede">No setup fee, no contract. Customers book for free.</p>
        </section>
        <div className="mk-plans">
          <div className="mk-plan">
            <div className="stack gap-8">
              <h2 className="title">Free</h2>
              <p className="price num">£0</p>
              <p className="small muted">For getting started and going solo.</p>
            </div>
            <ul>{FREE.map((f) => <li key={f}><Check size={18} strokeWidth={2} aria-hidden="true" />{f}</li>)}</ul>
            <Link href="/start/setup" className="btn btn-secondary" style={{ marginTop: "auto" }}>Start for free</Link>
          </div>
          <div className="mk-plan pro">
            <div className="stack gap-8">
              <div className="row between"><h2 className="title">Pro</h2><span className="badge">14 days free</span></div>
              <p className="price num">£12<span className="body muted" style={{ fontWeight: 400, letterSpacing: 0 }}> a month</span></p>
              <p className="small muted">For businesses with a team, a brand and regulars.</p>
            </div>
            <ul>{PRO.map((f) => <li key={f}><Check size={18} strokeWidth={2} aria-hidden="true" />{f}</li>)}</ul>
            <Link href="/start/setup" className="btn btn-primary" style={{ marginTop: "auto" }}>Start, then try Pro</Link>
          </div>
        </div>
        <section className="mk-section" aria-labelledby="faq">
          <div className="mk-section-head"><h2 id="faq" className="mk-h2">Pricing questions</h2></div>
          <div className="mk-faq">
            {QUESTIONS.map((x) => (
              <details key={x.q}>
                <summary>{x.q}</summary>
                <p>{x.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <MarketingFooter />
    </>
  );
}
