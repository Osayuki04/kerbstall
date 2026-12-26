import { demoPhoto } from "@/lib/photos";

/**
 * The Pro features that do work for the owner: a phone agent, a WhatsApp agent and analytics.
 * Each row is a photo with the feature shown working on top of it, text beside, sides alternating.
 */
const ROWS = [
  {
    id: "phone",
    title: "A phone number with an agent that takes bookings",
    body: "Customers call your Kerbstall number. The agent answers, asks what they want and when, checks your calendar and books them in. The booking appears in your dashboard and the customer gets a text to pay the deposit.",
    points: ["Answers when you are busy or asleep", "Knows your services, prices and hours", "Every call written up for you to read"],
    photo: "fadefactory/cover.jpg",
    alt: "A barber cutting a client's hair",
    panel: (
      <div className="kf-call">
        <p className="kf-label">Call from 07700 900481 · 1 min 12 s</p>
        <p className="kf-say them">Hi, can I get a skin fade on Saturday?</p>
        <p className="kf-say agent">I have 11:00 or 14:30 on Saturday. Which works for you?</p>
        <p className="kf-say them">14:30, please.</p>
        <div className="kf-done">
          <p className="kf-done-title">Booking made</p>
          <p className="kf-row"><span>Skin fade</span><span>Sat 14:30</span></p>
          <p className="kf-row"><span>Deposit link sent by text</span><span>£5</span></p>
        </div>
      </div>
    ),
  },
  {
    id: "whatsapp",
    title: "Run your business from WhatsApp",
    body: "Message your Kerbstall agent like you would a friend. Ask what is booked tomorrow, how much stock is left or how the week went, and move or cancel bookings without opening the app.",
    points: ["Your calendar, bookings and stock in one chat", "Move, cancel or add bookings by message", "A summary every morning, if you want one"],
    photo: "sugarrushbakes/cover.jpg",
    alt: "Cupcakes with pink icing",
    panel: (
      <div className="kf-chat">
        <p className="kf-label">Kerbstall agent · WhatsApp</p>
        <p className="kf-msg me">What&apos;s booked tomorrow?</p>
        <p className="kf-msg bot">3 collections: 2 red velvet boxes at 11:00 and a birthday cake at 16:00.</p>
        <p className="kf-msg me">How many red velvet boxes are left?</p>
        <p className="kf-msg bot">4 left this week. Want me to close orders when they sell out?</p>
        <p className="kf-msg me">Yes</p>
      </div>
    ),
  },
  {
    id: "analytics",
    title: "Run your business on real data, not vibes",
    body: "See what you took, which days are busiest, what sells best and which regulars have stopped coming. Every number comes from your real bookings and orders.",
    points: ["Takings by day, week and month", "Best sellers and busiest times", "Regulars who have not been back"],
    photo: "prepbydami/2.jpg",
    alt: "Meal prep boxes laid out on a counter",
    panel: (
      <div className="kf-stats">
        <p className="kf-label">This week</p>
        <p className="kf-big num">£642 <span>up 18% on last week</span></p>
        <div className="kf-chart" aria-hidden="true">
          {[["M", 40], ["T", 55], ["W", 35], ["T", 70], ["F", 100], ["S", 90], ["S", 30]].map(([d, h], i) => (
            <div key={i}><span style={{ height: `${h}%` }} className={h === 100 ? "top" : undefined} /><small>{d}</small></div>
          ))}
        </div>
        <p className="kf-row"><span>Busiest day</span><span>Friday</span></p>
        <p className="kf-row"><span>Best seller</span><span>Chicken and rice bowl</span></p>
        <p className="kf-row"><span>Regulars not back in 6 weeks</span><span>3</span></p>
      </div>
    ),
  },
];

export function KeyFeatures() {
  return (
    <div className="kf">
      {ROWS.map((r) => (
        <article key={r.id} id={r.id} className="kf-item">
          <div className="kf-art">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={demoPhoto(r.photo)} alt={r.alt} loading="lazy" />
            <div className="kf-panel">{r.panel}</div>
          </div>
          <div className="kf-copy">
            <p className="kf-pro">On Pro</p>
            <h3 className="kf-title">{r.title}</h3>
            <p className="kf-body">{r.body}</p>
            <ul className="kf-points">
              {r.points.map((p) => <li key={p}>{p}</li>)}
            </ul>
          </div>
        </article>
      ))}
    </div>
  );
}
