import Link from "next/link";
import type { Metadata } from "next";
import { MarketingFooter } from "@/components/marketing/MarketingFooter";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import { PricingPlans } from "@/components/marketing/PricingPlans";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Free to start. Kerbstall Pro is from £10 a month for a custom domain, a team, more locations and memberships.",
};

const QUESTIONS = [
  { q: "Is booking free for customers?", a: "Yes. Customers never pay Kerbstall anything to book or order." },
  { q: "Are there any other fees?", a: "There is no Kerbstall fee on payments right now. Stripe charges its standard card processing fee on each payment, shown in your money screen." },
  { q: "Can I cancel Pro?", a: "Any time, from Settings. You keep Pro until the end of the period you paid for. Extra pages stay saved and come back if you upgrade again." },
  { q: "Is there a free trial of Pro?", a: "Yes, 14 days. You will not be charged if you cancel before it ends." },
];

export default function Pricing() {
  return (
    <>
      <MarketingHeader />
      <main className="wide">
        <section className="stack gap-12" style={{ padding: "64px 0 40px", maxWidth: 640 }}>
          <h1 className="mk-h2" style={{ fontSize: "clamp(36px, 5vw, 56px)" }}>Free to start. Pro when you grow.</h1>
          <p className="lede">Pro is £12 a month, or less when you pay every three months or once a year.</p>
        </section>
        <PricingPlans />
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
