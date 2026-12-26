"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";

type Period = "monthly" | "quarterly" | "yearly";

// Pro costs less a month the longer you pay for at once.
const PERIODS: { key: Period; label: string; save?: string; perMonth: number; billed: string }[] = [
  { key: "monthly", label: "Monthly", perMonth: 12, billed: "Billed every month" },
  { key: "quarterly", label: "Quarterly", save: "Save 8%", perMonth: 11, billed: "£33 billed every 3 months" },
  { key: "yearly", label: "Yearly", save: "Save 17%", perMonth: 10, billed: "£120 billed once a year" },
];

const PLANS = [
  {
    name: "Free",
    for: "For getting started and working on your own.",
    lead: "What you get",
    features: [
      "Booking page with deposits",
      "Shop, stock and food drops",
      "A website with up to three pages",
      "Messages, client book and reminders",
      "Listed in Kerbstall search",
      "Card and Pay by Bank, paid to your bank",
    ],
    cta: { label: "Start for free", href: "/start/setup" },
  },
  {
    name: "Pro",
    for: "For businesses with a team, a brand and regulars.",
    lead: "Everything in Free, plus",
    features: [
      "Your own domain, like yourname.co.uk",
      "No “Powered by Kerbstall” on your site",
      "Up to ten pages and your own colours",
      "Team members with their own calendars",
      "More than one location",
      "Packages and memberships",
      "A phone number with an agent that takes bookings",
      "A WhatsApp agent for your bookings, stock and calendar",
      "Analytics: takings, best sellers and busiest days",
    ],
    cta: { label: "Try Pro free for 14 days", href: "/start/setup" },
  },
  {
    name: "Enterprise",
    for: "For groups running many businesses or branches.",
    lead: "Everything in Pro, plus",
    features: [
      "Many businesses under one account",
      "One bill for every branch, paid by invoice",
      "Reports across all your businesses",
      "Help moving your bookings and clients over",
      "A named person to call when you need help",
    ],
    cta: { label: "Talk to us", href: "mailto:admin@kerbstall.com?subject=Kerbstall%20Enterprise" },
  },
];

export function PricingPlans() {
  const [period, setPeriod] = useState<Period>("yearly");
  const tabs = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const p = PERIODS.find((x) => x.key === period)!;

  useLayoutEffect(() => {
    const place = () => {
      const on = tabs.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
      if (on && line.current) {
        line.current.style.width = `${on.offsetWidth}px`;
        line.current.style.transform = `translateX(${on.offsetLeft}px)`;
      }
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [period]);

  return (
    <div className="pp">
      <div className="ut pp-periods" role="tablist" aria-label="How often you pay for Pro" ref={tabs}>
        {PERIODS.map((x) => (
          <button key={x.key} role="tab" type="button" className="ut-tab" aria-selected={period === x.key} onClick={() => setPeriod(x.key)}>
            {x.label}
            {x.save && <span className="pp-save">{x.save}</span>}
          </button>
        ))}
        <span className="ut-line" ref={line} aria-hidden="true" />
      </div>

      <div className="pp-plans">
        {PLANS.map((plan) => {
          const pro = plan.name === "Pro";
          const enterprise = plan.name === "Enterprise";
          return (
            <article key={plan.name} className={`pp-plan${pro ? " pro" : ""}`} aria-label={`${plan.name} plan`}>
              <header className="pp-top">
                <div className="pp-name">
                  <h3>{plan.name}</h3>
                  {pro && <span className="pp-note">Most businesses pick this</span>}
                </div>
                <p className="pp-for">{plan.for}</p>
                <p className="pp-price num">
                  {enterprise ? "Custom" : pro ? `£${p.perMonth}` : "£0"}
                  {!enterprise && <span>a month</span>}
                </p>
                <p className="pp-billed">{enterprise ? "Priced on how many businesses you run" : pro ? p.billed : "Free for as long as you like"}</p>
                <Link href={plan.cta.href} className={`btn ${pro ? "btn-inverse" : enterprise ? "btn-secondary" : "btn-primary"}`}>{plan.cta.label}</Link>
              </header>
              <p className="pp-lead">{plan.lead}</p>
              <ul className="pp-list">
                {plan.features.map((f) => <li key={f}>{f}</li>)}
              </ul>
            </article>
          );
        })}
      </div>
      <p className="pp-foot small">No setup fee and no contract. Customers never pay Kerbstall to book or order.</p>
    </div>
  );
}
