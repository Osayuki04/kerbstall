"use client";

import { useEffect, useState } from "react";
import { demoPhoto } from "@/lib/photos";

type Feature = { id: string; title: string; body: string; photo: string; panel: React.ReactNode };

const FEATURES: Feature[] = [
  {
    id: "bookings",
    title: "Bookings and deposits",
    body: "Set your hours and services once. Customers only see times you are free, pay a deposit to hold the slot and get a reminder before they come.",
    photo: "ivyhair/2.jpg",
    panel: (
      <>
        <p className="ft-panel-label">Book with Ivy Hair Studio</p>
        <p className="heading">Knotless braids, mid-back</p>
        <p className="small muted">5 hrs · £85</p>
        <div className="ft-slots">
          {["10:00", "12:30", "15:00"].map((t, i) => (
            <span key={t} className={i === 1 ? "on" : undefined}>Sat {t}</span>
          ))}
        </div>
        <div className="ft-row strong"><span>Deposit to book</span><span>£20</span></div>
      </>
    ),
  },
  {
    id: "payments",
    title: "Connect your bank and get paid straight to it",
    body: "Add your bank once. Customers pay by card or Pay by Bank, and the money goes to your own account, not ours.",
    photo: "fadefactory/2.jpg",
    panel: (
      <>
        <p className="ft-panel-label">Payments</p>
        <div className="ft-row"><span>Skin fade · Card</span><span>£15.00</span></div>
        <div className="ft-row"><span>Line-up · Pay by Bank</span><span>£8.00</span></div>
        <div className="ft-row"><span>Beard trim · Card</span><span>£10.00</span></div>
        <div className="ft-row strong"><span>Paid to your bank ••4821</span><span>£33.00</span></div>
      </>
    ),
  },
  {
    id: "analytics",
    title: "Run your business on real data, not vibes",
    body: "See what you took this week, your busiest days, your best sellers and which regulars have not been back.",
    photo: "sugarrushbakes/cover.jpg",
    panel: (
      <>
        <p className="ft-panel-label">This week</p>
        <p className="heading">£642 taken <span className="small muted">up 18% on last week</span></p>
        <div className="ft-chart" aria-hidden="true">
          {[["M", 40], ["T", 55], ["W", 35], ["T", 70], ["F", 100], ["S", 90], ["S", 30]].map(([d, h], i) => (
            <div key={i}><span style={{ height: `${h}%` }} className={h === 100 ? "top" : undefined} /><small>{d}</small></div>
          ))}
        </div>
        <div className="ft-row"><span>Busiest day</span><span>Friday</span></div>
        <div className="ft-row"><span>Best seller</span><span>Red velvet box</span></div>
        <div className="ft-row strong"><span>Regulars not back in 6 weeks</span><span>3</span></div>
      </>
    ),
  },
  {
    id: "orders",
    title: "A shop and food orders",
    body: "List products with stock that counts down, or post a weekly menu with a cut-off and collection times. Orders land on one board.",
    photo: "prepbydami/1.jpg",
    panel: (
      <>
        <p className="ft-panel-label">Order board · Collect 6 to 7pm</p>
        <div className="ft-row"><span>Chicken and rice bowl × 2</span><span className="ft-tag">To cook</span></div>
        <div className="ft-row"><span>Salmon and greens × 1</span><span className="ft-tag">To cook</span></div>
        <div className="ft-row"><span>Protein oats × 3</span><span className="ft-tag done">Ready</span></div>
      </>
    ),
  },
  {
    id: "clients",
    title: "Your clients and messages",
    body: "Every customer with their visits, spend and notes. Questions from your page, your website and bookings arrive in one inbox.",
    photo: "topmarkstutoring/2.jpg",
    panel: (
      <>
        <p className="ft-panel-label">Clients</p>
        <div className="ft-row"><span>Maya J. · 6 sessions</span><span>£180</span></div>
        <div className="ft-row"><span>Kwame A. · 4 sessions</span><span>£120</span></div>
        <div className="ft-row"><span>Ella S. · New</span><span>£30</span></div>
        <div className="ft-msg">“Can we move Thursday to 5pm?”</div>
      </>
    ),
  },
  {
    id: "trust",
    title: "Trusted from day one",
    body: "A Verified badge after your ID check, reviews only from real bookings, and a page that looks established from your first customer.",
    photo: "theglowroom/1.jpg",
    panel: (
      <>
        <p className="ft-panel-label">The Glow Room</p>
        <p className="heading">Verified business</p>
        <p className="small muted">ID checked · Payouts set up</p>
        <div className="ft-row strong"><span>★ 5.0 from 3 reviews</span><span>Borough</span></div>
      </>
    ),
  },
];

/** The business tools as a list on the left; picking one shows it in use on the right. Moves on by itself until someone picks. */
export function FeatureTabs() {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!auto || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setActive((a) => (a + 1) % FEATURES.length), 6000);
    return () => clearInterval(t);
  }, [auto]);
  const f = FEATURES[active];

  return (
    <div className="ft">
      <div className="ft-list" role="tablist" aria-label="Business tools" aria-orientation="vertical">
        {FEATURES.map((x, i) => (
          <button
            key={x.id}
            type="button"
            role="tab"
            id={`ft-tab-${x.id}`}
            aria-selected={i === active}
            aria-controls="ft-stage"
            className="ft-item"
            onClick={() => {
              setActive(i);
              setAuto(false);
            }}
          >
            <span className="ft-title">{x.title}</span>
            <span className="ft-body">{x.body}</span>
            {i === active && auto && <span className="ft-progress" aria-hidden="true" />}
          </button>
        ))}
      </div>
      <div className="ft-stage" id="ft-stage" role="tabpanel" aria-labelledby={`ft-tab-${f.id}`}>
        {FEATURES.map((x, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={x.id} src={demoPhoto(x.photo)} alt="" className={i === active ? "on" : undefined} loading={i ? "lazy" : undefined} />
        ))}
        <div className="ft-panel" key={f.id}>{f.panel}</div>
      </div>
    </div>
  );
}
