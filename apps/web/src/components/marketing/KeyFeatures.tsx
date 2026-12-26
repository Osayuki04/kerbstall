"use client";

import Link from "next/link";
import { useRef } from "react";
import { ArrowLeft, ArrowRight, CheckCheck, ChevronLeft, Mic, MicOff, Phone, Plus, Volume2, Grid3x3 } from "lucide-react";
import { demoPhoto } from "@/lib/photos";

/**
 * Everything a business gets, as one row of tall cards you swipe through, like a services row.
 * Each card has a title, one line and a button at the top. Below, either a real photo or an iPhone showing the feature:
 * a real Kerbstall page where one exists, and a drawn screen where it does not yet.
 */

/** An iPhone with the screen showing whatever is inside. */
function IPhone({ children, dark = false }: { children: React.ReactNode; dark?: boolean }) {
  return (
    <div className="ip" aria-hidden="true">
      <div className={`ip-screen${dark ? " dark" : ""}`}>
        <div className="ip-status">
          <span>9:41</span>
          <span className="ip-island" />
          <span className="ip-icons"><i /><i /><i /></span>
        </div>
        {children}
      </div>
    </div>
  );
}

const Shot = ({ src }: { src: string }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img className="ip-shot" src={src} alt="" loading="lazy" />
);

/** A call in progress: Kerbstall's agent on the line with a customer, and the booking it just made. */
const CallScreen = (
  <div className="ps-call">
    <p className="ps-call-who">Kerbstall agent</p>
    <p className="ps-call-name">07700 900481</p>
    <p className="ps-call-time num">01:12</p>
    <div className="ps-wave">
      {[30, 60, 45, 80, 100, 70, 40, 85, 55, 30, 65, 90, 50, 35].map((h, i) => <span key={i} style={{ height: `${h}%`, animationDelay: `${i * 70}ms` }} />)}
    </div>
    <div className="ps-call-note">
      <p className="ps-call-note-title">Booking made</p>
      <p>Skin fade · Saturday 14:30</p>
      <p className="faint">Deposit link sent by text</p>
    </div>
    <div className="ps-call-keys">
      <span><MicOff size={18} /></span>
      <span><Grid3x3 size={18} /></span>
      <span><Volume2 size={18} /></span>
      <span className="end"><Phone size={18} /></span>
    </div>
  </div>
);

/** A WhatsApp chat with Kerbstall. */
const WhatsAppScreen = (
  <div className="ps-wa">
    <div className="ps-wa-head">
      <ChevronLeft size={18} />
      <span className="ps-wa-av">K</span>
      <span className="ps-wa-who"><b>Kerbstall</b><small>online</small></span>
    </div>
    <div className="ps-wa-body">
      <p className="ps-wa-day">Today</p>
      <p className="ps-wa-msg out">What&apos;s booked tomorrow?<small>09:12 <CheckCheck size={12} /></small></p>
      <p className="ps-wa-msg in">3 collections: 2 red velvet boxes at 11:00 and a birthday cake at 16:00.<small>09:12</small></p>
      <p className="ps-wa-msg out">How many boxes are left this week?<small>09:13 <CheckCheck size={12} /></small></p>
      <p className="ps-wa-msg in">4 left. Want me to close orders when they sell out?<small>09:13</small></p>
      <p className="ps-wa-msg out">Yes please<small>09:14 <CheckCheck size={12} /></small></p>
    </div>
    <div className="ps-wa-bar">
      <Plus size={18} />
      <span className="ps-wa-field">Message</span>
      <span className="ps-wa-mic"><Mic size={15} /></span>
    </div>
  </div>
);

/** The customer's booking page: a service, a day, a time and the deposit. */
const BookingScreen = (
  <div className="ps-app">
    <p className="ps-app-top"><ChevronLeft size={16} /> Ivy Hair Studio</p>
    <p className="ps-app-title">Knotless braids</p>
    <p className="ps-app-sub">5 hrs · £85</p>
    <div className="ps-days">
      {[["Thu", "12"], ["Fri", "13"], ["Sat", "14"], ["Sun", "15"], ["Mon", "16"]].map(([d, n], i) => (
        <span key={n} className={i === 2 ? "on" : undefined}><small>{d}</small>{n}</span>
      ))}
    </div>
    <div className="ps-times">
      {["10:00", "12:30", "14:30", "16:00"].map((t, i) => <span key={t} className={i === 2 ? "on" : undefined}>{t}</span>)}
    </div>
    <div className="ps-app-row"><span>Deposit to book</span><b>£20</b></div>
    <div className="ps-app-row faint"><span>Pay the rest on the day</span><span>£65</span></div>
    <span className="ps-app-btn">Pay £20 deposit</span>
  </div>
);

/** Analytics for the week. */
const AnalyticsScreen = (
  <div className="ps-app">
    <p className="ps-app-title">Analytics</p>
    <div className="ps-tabs"><span className="on">Week</span><span>Month</span><span>Year</span></div>
    <p className="ps-big num">£642</p>
    <p className="ps-app-sub">Up 18% on last week</p>
    <div className="ps-bars">
      {[["M", 40], ["T", 55], ["W", 35], ["T", 70], ["F", 100], ["S", 90], ["S", 30]].map(([d, h], i) => (
        <div key={i}><span style={{ height: `${h}%` }} className={h === 100 ? "on" : undefined} /><small>{d}</small></div>
      ))}
    </div>
    <div className="ps-app-row"><span>Bookings</span><b>31</b></div>
    <div className="ps-app-row"><span>Busiest day</span><b>Friday</b></div>
    <div className="ps-app-row"><span>Best seller</span><b>Red velvet box</b></div>
    <div className="ps-app-row"><span>New clients</span><b>6</b></div>
  </div>
);

/** Money: what has come in and when it goes to the bank. */
const PayoutScreen = (
  <div className="ps-app">
    <p className="ps-app-title">Money</p>
    <div className="ps-balance">
      <small>Paid to your bank on Tuesday</small>
      <b className="num">£482.50</b>
      <small>Account ending 4821</small>
    </div>
    <p className="ps-app-label">Payments</p>
    <div className="ps-app-row"><span>Skin fade<small>Card</small></span><b className="num">£15.00</b></div>
    <div className="ps-app-row"><span>Line-up<small>Pay by Bank</small></span><b className="num">£8.00</b></div>
    <div className="ps-app-row"><span>Beard trim<small>Card</small></span><b className="num">£10.00</b></div>
    <div className="ps-app-row"><span>Skin fade<small>Card</small></span><b className="num">£15.00</b></div>
  </div>
);

/** Inbox: every client and their messages. */
const InboxScreen = (
  <div className="ps-app">
    <p className="ps-app-title">Inbox</p>
    {[
      ["MJ", "Maya Johnson", "Can we move Thursday to 5pm?", "2m", true],
      ["KA", "Kwame Asante", "Booked: maths, Saturday 10:00", "1h", true],
      ["ES", "Ella Smith", "Thank you, see you next week!", "3h", false],
      ["DO", "Dami O.", "Is the 5-lesson pack still on?", "Yesterday", false],
      ["RB", "Rae Brown", "Paid deposit £10", "Mon", false],
    ].map(([i, n, m, t, unread]) => (
      <div key={n as string} className="ps-inbox">
        <span className="ps-av">{i}</span>
        <span className="ps-inbox-text"><b>{n}</b><small>{m}</small></span>
        <span className="ps-inbox-meta"><small>{t}</small>{unread && <i />}</span>
      </div>
    ))}
  </div>
);

type Card = { title: string; line: string; cta: [string, string]; tone: "dark" | "light" | "photo"; photo?: string; phone?: React.ReactNode; phoneDark?: boolean };

const CARDS: Card[] = [
  { title: "Phone agent", line: "Answers your calls and books customers in.", cta: ["Get a number", "/pricing"], tone: "dark", phone: CallScreen, phoneDark: true },
  { title: "Your own website", line: "Your name, your prices and booking built in.", cta: ["See live sites", "#websites"], tone: "light", phone: <Shot src="/marketing/phone-site.jpg" /> },
  { title: "WhatsApp agent", line: "Ask about bookings, stock and your calendar.", cta: ["Try it", "/pricing"], tone: "photo", photo: "sugarrushbakes/cover.jpg", phone: WhatsAppScreen },
  { title: "Bookings and deposits", line: "Customers pick a time and pay to hold it.", cta: ["Start taking bookings", "/start/setup"], tone: "dark", phone: BookingScreen },
  { title: "Your own shop", line: "Sell clothes, jewellery, cakes or anything you make.", cta: ["Open your shop", "/start/setup"], tone: "photo", photo: "northstitch/cover.jpg" },
  { title: "Analytics", line: "See takings, busiest days and best sellers.", cta: ["See your numbers", "/pricing"], tone: "light", phone: AnalyticsScreen },
  { title: "Paid to your bank", line: "Card or bank transfer, straight to you.", cta: ["Connect your bank", "/start/setup"], tone: "photo", photo: "fadefactory/2.jpg", phone: PayoutScreen },
  { title: "Packages and memberships", line: "Sell session packs and monthly plans.", cta: ["See packages", "#packages"], tone: "photo", photo: "liftlab/cover.jpg" },
  { title: "Clients and messages", line: "Every customer and message in one inbox.", cta: ["Set up free", "/start/setup"], tone: "dark", phone: InboxScreen },
  { title: "Verified and reviewed", line: "A Verified badge and reviews from real customers.", cta: ["Get verified", "/start/setup"], tone: "light", phone: <Shot src="/marketing/phone-verified.jpg" /> },
  { title: "Found in search", line: "Students near you find you when they search.", cta: ["List your business", "/start/setup"], tone: "photo", photo: "topmarkstutoring/cover.jpg", phone: <Shot src="/marketing/phone-search.jpg" /> },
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
          <article key={c.title} className={`sv-card ${c.tone}${c.phone ? " has-phone" : ""}`}>
            {c.photo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="sv-photo" src={demoPhoto(c.photo)} alt="" loading="lazy" />
            )}
            <div className="sv-copy">
              <h3>{c.title}</h3>
              <p>{c.line}</p>
              <Link href={c.cta[1]} className="sv-btn">{c.cta[0]}</Link>
            </div>
            {c.phone && <IPhone dark={c.phoneDark}>{c.phone}</IPhone>}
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

