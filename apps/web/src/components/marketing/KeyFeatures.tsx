import Link from "next/link";
import { demoPhoto } from "@/lib/photos";

/**
 * Everything a business gets, laid out like a services list: each tile is a picture, a title, one line and a link.
 * The three Pro features come first and larger, with the feature shown working on the picture.
 */
const PRO = [
  {
    id: "phone",
    title: "Phone agent",
    line: "Answers your calls, checks your calendar and books customers in.",
    photo: "fadefactory/cover.jpg",
    panel: (
      <>
        <p className="kf-label">Call from 07700 900481</p>
        <p className="kf-say them">Can I get a skin fade on Saturday?</p>
        <p className="kf-say agent">I have 11:00 or 14:30. Which works?</p>
        <p className="kf-say them">14:30, please.</p>
        <p className="kf-row strong"><span>Booked: Sat 14:30</span><span>Deposit sent</span></p>
      </>
    ),
  },
  {
    id: "whatsapp",
    title: "WhatsApp agent",
    line: "Your bookings, stock and calendar in one chat. Ask it anything.",
    photo: "sugarrushbakes/cover.jpg",
    panel: (
      <>
        <p className="kf-label">Kerbstall agent · WhatsApp</p>
        <p className="kf-msg me">What&apos;s booked tomorrow?</p>
        <p className="kf-msg bot">3 collections: 2 red velvet boxes at 11:00 and a cake at 16:00.</p>
        <p className="kf-msg me">How many boxes are left?</p>
        <p className="kf-msg bot">4 left this week.</p>
      </>
    ),
  },
  {
    id: "analytics",
    title: "Analytics",
    line: "Run your business on real data, not vibes.",
    photo: "prepbydami/2.jpg",
    panel: (
      <>
        <p className="kf-label">This week</p>
        <p className="kf-big num">£642 <span>up 18%</span></p>
        <div className="kf-chart" aria-hidden="true">
          {[["M", 40], ["T", 55], ["W", 35], ["T", 70], ["F", 100], ["S", 90], ["S", 30]].map(([d, h], i) => (
            <div key={i}><span style={{ height: `${h}%` }} className={h === 100 ? "top" : undefined} /><small>{d}</small></div>
          ))}
        </div>
        <p className="kf-row"><span>Busiest day</span><span>Friday</span></p>
      </>
    ),
  },
];

const ALL = [
  { title: "Your own website", line: "Ten designs, your words and photos, live today.", photo: "/marketing/site-sharplines.jpg?v=3", local: true, link: ["See the designs", "#websites"] },
  { title: "Bookings and deposits", line: "Customers pick a free time and pay to hold it.", photo: "ivyhair/1.jpg", link: ["Set up free", "/start/setup"] },
  { title: "Paid to your bank", line: "Card and Pay by Bank, straight to your account.", photo: "fadefactory/2.jpg", link: ["Set up free", "/start/setup"] },
  { title: "Shop and food orders", line: "Products with stock, weekly menus and collection times.", photo: "prepbydami/1.jpg", link: ["Set up free", "/start/setup"] },
  { title: "Packages and memberships", line: "Sell sessions in blocks, bundles, extras and monthly plans.", photo: "topmarkstutoring/2.jpg", link: ["See packages", "#packages"] },
  { title: "Clients and messages", line: "Every customer, their visits and every message in one place.", photo: "topmarkstutoring/1.jpg", link: ["Set up free", "/start/setup"] },
  { title: "Verified and reviewed", line: "A Verified badge and reviews only from real bookings.", photo: "theglowroom/1.jpg", link: ["Set up free", "/start/setup"] },
  { title: "Found in search", line: "Students near you find your business on Kerbstall.", photo: "glosstheory/1.jpg", link: ["Set up free", "/start/setup"] },
];

export function KeyFeatures() {
  return (
    <>
      <div className="sv-pro">
        {PRO.map((p) => (
          <Link key={p.id} id={p.id} href="/pricing" className="sv-tile">
            <div className="sv-art big">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={demoPhoto(p.photo)} alt="" loading="lazy" />
              <div className="kf-panel">{p.panel}</div>
            </div>
            <h3 className="sv-title">{p.title} <span className="sv-pro-tag">Pro</span></h3>
            <p className="sv-line">{p.line}</p>
            <span className="sv-link">See Pro</span>
          </Link>
        ))}
      </div>
      <div className="sv-all">
        {ALL.map((t) => (
          <Link key={t.title} href={t.link[1]} className="sv-tile">
            <div className="sv-art">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={t.local ? t.photo : demoPhoto(t.photo)} alt="" loading="lazy" />
            </div>
            <h3 className="sv-title">{t.title}</h3>
            <p className="sv-line">{t.line}</p>
            <span className="sv-link">{t.link[0]}</span>
          </Link>
        ))}
      </div>
    </>
  );
}
