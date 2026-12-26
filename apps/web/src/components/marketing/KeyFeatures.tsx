"use client";

import Link from "next/link";
import { useRef } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { demoPhoto } from "@/lib/photos";

/**
 * Everything a business gets, as one row of tall cards you swipe through.
 * Each card has a title, one line and a button at the top. Photo cards are shaded from the top so the words read;
 * the plain cards show the feature itself rising from the bottom.
 */
type Card = {
  title: string;
  line: string;
  cta: [string, string];
  tone: "photo" | "dark" | "light";
  photo?: string;
  ui?: React.ReactNode;
};

const CARDS: Card[] = [
  {
    title: "Phone agent",
    line: "Answers your calls and books customers in.",
    cta: ["Get a number", "/pricing"],
    tone: "dark",
    ui: (
      <>
        <p className="kf-label">Call from 07700 900481</p>
        <p className="kf-say them">Can I get a skin fade on Saturday?</p>
        <p className="kf-say agent">I have 11:00 or 14:30. Which works?</p>
        <p className="kf-say them">14:30, please.</p>
        <p className="kf-row strong"><span>Booked: Sat 14:30</span><span>Deposit sent</span></p>
      </>
    ),
  },
  { title: "Your own website", line: "Ten designs, live today.", cta: ["See the designs", "#websites"], tone: "photo", photo: "ivyhair/2.jpg" },
  {
    title: "WhatsApp agent",
    line: "Your bookings, stock and calendar in one chat.",
    cta: ["Try it", "/pricing"],
    tone: "light",
    ui: (
      <>
        <p className="kf-label">Kerbstall agent · WhatsApp</p>
        <p className="kf-msg me">What&apos;s booked tomorrow?</p>
        <p className="kf-msg bot">3 collections: 2 red velvet boxes at 11:00 and a cake at 16:00.</p>
        <p className="kf-msg me">How many boxes are left?</p>
        <p className="kf-msg bot">4 left this week.</p>
      </>
    ),
  },
  { title: "Bookings and deposits", line: "Customers pick a time and pay to hold it.", cta: ["Start taking bookings", "/start/setup"], tone: "photo", photo: "fadefactory/cover.jpg" },
  {
    title: "Analytics",
    line: "Run your business on real data, not vibes.",
    cta: ["See your numbers", "/pricing"],
    tone: "dark",
    ui: (
      <>
        <p className="kf-label">This week</p>
        <p className="kf-big num">£642 <span>up 18%</span></p>
        <div className="kf-chart" aria-hidden="true">
          {[["M", 40], ["T", 55], ["W", 35], ["T", 70], ["F", 100], ["S", 90], ["S", 30]].map(([d, h], i) => (
            <div key={i}><span style={{ height: `${h}%` }} className={h === 100 ? "top" : undefined} /><small>{d}</small></div>
          ))}
        </div>
        <p className="kf-row"><span>Busiest day</span><span>Friday</span></p>
        <p className="kf-row"><span>Best seller</span><span>Red velvet box</span></p>
      </>
    ),
  },
  { title: "Paid to your bank", line: "Card and Pay by Bank, straight to your account.", cta: ["Connect your bank", "/start/setup"], tone: "photo", photo: "fadefactory/2.jpg" },
  { title: "Shop and food orders", line: "Products, weekly menus and collection times.", cta: ["Open your shop", "/start/setup"], tone: "photo", photo: "prepbydami/1.jpg" },
  { title: "Packages and memberships", line: "Sessions in blocks, bundles and monthly plans.", cta: ["See packages", "#packages"], tone: "photo", photo: "liftlab/cover.jpg" },
  { title: "Clients and messages", line: "Every customer and every message in one place.", cta: ["Set up free", "/start/setup"], tone: "photo", photo: "topmarkstutoring/cover.jpg" },
  { title: "Verified and reviewed", line: "A Verified badge and reviews from real bookings.", cta: ["Get verified", "/start/setup"], tone: "photo", photo: "theglowroom/1.jpg" },
  { title: "Found in search", line: "Students near you find you on Kerbstall.", cta: ["List your business", "/start/setup"], tone: "photo", photo: "glosstheory/cover.jpg" },
];

export function KeyFeatures() {
  const row = useRef<HTMLDivElement>(null);
  // Moves the row by one card, for people using a mouse.
  const step = (dir: 1 | -1) => {
    const r = row.current;
    const card = r?.querySelector<HTMLElement>(".sv-card");
    if (r && card) r.scrollBy({ left: dir * (card.offsetWidth + 16), behavior: "smooth" });
  };

  return (
    <>
      <div className="sv" ref={row}>
        {CARDS.map((c) => (
          <article key={c.title} className={`sv-card ${c.tone}`}>
            {c.photo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="sv-photo" src={demoPhoto(c.photo)} alt="" loading="lazy" />
            )}
            <div className="sv-copy">
              <h3>{c.title}</h3>
              <p>{c.line}</p>
              <Link href={c.cta[1]} className="sv-btn">{c.cta[0]}</Link>
            </div>
            {c.ui && <div className="sv-ui">{c.ui}</div>}
          </article>
        ))}
      </div>
      <div className="sc-nav">
        <button type="button" className="icon-btn" onClick={() => step(-1)} aria-label="Previous"><ArrowLeft size={18} strokeWidth={1.8} /></button>
        <button type="button" className="icon-btn" onClick={() => step(1)} aria-label="Next"><ArrowRight size={18} strokeWidth={1.8} /></button>
      </div>
    </>
  );
}
