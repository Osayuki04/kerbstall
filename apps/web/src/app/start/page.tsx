import Link from "next/link";
import type { Metadata } from "next";
import { MarketingFooter } from "@/components/marketing/MarketingFooter";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import { FeatureTabs } from "@/components/marketing/FeatureTabs";
import { KeyFeatures } from "@/components/marketing/KeyFeatures";
import { PricingPlans } from "@/components/marketing/PricingPlans";
import { SiteShowcase } from "@/components/marketing/SiteShowcase";
import { demoPhoto } from "@/lib/photos";

export const metadata: Metadata = {
  title: "Sell on Kerbstall",
  description: "Bookings, a shop and your own website. On Pro, an agent answers your phone and takes bookings, and another runs your business on WhatsApp. Free to start.",
};

const STARTERS = [
  { name: "Braider", photo: "ivyhair/1.jpg" },
  { name: "Barber", photo: "fadefactory/2.jpg" },
  { name: "Nail tech", photo: "glosstheory/cover.jpg" },
  { name: "Lash tech", photo: "lashedbyzara/cover.jpg" },
  { name: "Tutor", photo: "topmarkstutoring/2.jpg" },
  { name: "Photographer", photo: "framebytobi/1.jpg" },
  { name: "Personal trainer", photo: "liftlab/cover.jpg" },
  { name: "Baker", photo: "sugarrushbakes/cover.jpg" },
];


const QUESTIONS = [
  { q: "How long does it take to set up?", a: "About five minutes to set up, then we check your details. Most businesses are live within a day. You can add services and design your site while you wait." },
  { q: "What do you check?", a: "Your phone and email, an ID check with a selfie (done inside Stripe Identity, so the images never pass through Kerbstall), and a payout account. Food sellers also give their council food registration." },
  { q: "Does Kerbstall take a cut?", a: "There is no Kerbstall fee on payments right now. The payment provider charges its normal card fee. Pro is from £10 a month if you want the extra features." },
  { q: "Can I use it if I am not a student?", a: "Yes. Kerbstall is built around student businesses, but any small local business can join." },
  { q: "Can I bring my existing clients?", a: "Yes. Share your link and they book you directly. Bookings from your own link are yours, and you can message your clients from the app." },
];

const SITES = [
  { slug: "ivyhair", name: "Ivy Hair Studio", trade: "Braids", template: "Signature" },
  { slug: "sharplines", name: "Sharp Lines Barbers", trade: "Barber", template: "After dark" },
  { slug: "mamats", name: "Mama T's Kitchen", trade: "Home cooking", template: "Bold" },
  { slug: "crumbandco", name: "Crumb & Co", trade: "Bakery", template: "Classic" },
];

// Each package shows the receipt a customer would see, on a photo of the kind of business that sells it.
const PACKAGES: {
  photo: string; alt: string; title: string; body: string;
  receipt: { name: string; lines: [string, string][]; total: [string, string]; note?: string; uses?: [number, number] };
}[] = [
  {
    photo: "topmarkstutoring/2.jpg", alt: "A tutor going through work with a student",
    title: "Sell five lessons at once",
    body: "The customer pays once, then books each lesson when it suits them. Kerbstall counts how many are left.",
    receipt: { name: "Maths tutoring, 5 lessons", lines: [["One at a time", "£125"]], total: ["Paid upfront", "£100"], uses: [2, 5], note: "2 of 5 lessons used" },
  },
  {
    photo: "lashedbyzara/cover.jpg", alt: "A close-up of lashes and eye make-up",
    title: "Sell two things together for less",
    body: "Put a service and a follow-up, or a service and a product, at one lower price.",
    receipt: { name: "Lash set and refill", lines: [["Full lash set", "£40"], ["Refill in 2 weeks", "£25"]], total: ["Together", "£55"], note: "You save £10" },
  },
  {
    photo: "ivyhair/2.jpg", alt: "A stylist blow-drying a client's hair",
    title: "Let customers add extras",
    body: "Offer extras when someone books. If an extra takes longer, the time is added to the booking.",
    receipt: { name: "Silk press", lines: [["Silk press", "£45"], ["Added: trim", "+£10"]], total: ["Total", "£55"], note: "Booking now 1 h 45 min" },
  },
  {
    photo: "liftlab/cover.jpg", alt: "A personal training session in a gym",
    title: "Charge regulars every month",
    body: "Regulars pay a monthly fee for a set number of visits. Payments go out on their own. On Pro.",
    receipt: { name: "Personal training", lines: [["4 sessions a month", "£60"]], total: ["Paid monthly", "£60"], note: "Next payment 1 February" },
  },
];

export default function Start() {
  return (
    <>
      <MarketingHeader />
      <main className="hx">
        <section className="hx-hero" aria-labelledby="hero-title">
          <div className="wide hx-hero-copy">
            <h1 id="hero-title" className="hx-display">Run your business on Kerbstall.</h1>
            <p className="hx-lede">
              Bookings, a shop and a website with your name on it. On Pro, an agent answers your phone and takes bookings, and another runs your
              business with you on WhatsApp. Free to start.
            </p>
            <div className="hx-close-actions">
              <Link href="/start/setup" className="btn btn-primary" data-testid="start-setup">List your business free</Link>
              <Link href="/pricing" className="btn btn-secondary">See pricing</Link>
            </div>
          </div>
          <div className="wide" style={{ marginTop: 56 }}>
            <SiteShowcase joined sites={SITES} />
          </div>
        </section>

        <section id="agents" className="wide hx-block" aria-labelledby="agents-title">
          <div className="hx-head">
            <div className="stack gap-12">
              <h2 id="agents-title" className="hx-h2">Kerbstall answers the phone, so you can get on with the work.</h2>
              <p className="hx-sub">A phone agent that books customers in, a WhatsApp agent that knows your bookings and stock, and numbers that show how the business is really doing.</p>
            </div>
            <Link href="/pricing" className="btn btn-secondary">See Pro</Link>
          </div>
          <KeyFeatures />
        </section>

        <section className="wide hx-block" aria-labelledby="starters">
          <div className="hx-head">
            <div className="stack gap-12">
              <h2 id="starters" className="hx-h2">Made for every kind of student business</h2>
              <p className="hx-sub">Services people book, food people order and things you make. Pick what you do and Kerbstall sets up the rest.</p>
            </div>
          </div>
          <div className="hx-starters">
            {STARTERS.map((s) => (
              <div key={s.name} className="hx-cat">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={demoPhoto(s.photo)} alt="" loading="lazy" />
                <span className="hx-cat-label"><span className="title">{s.name}</span></span>
              </div>
            ))}
          </div>
        </section>

        <section id="websites" className="wide hx-block" aria-labelledby="websites-title">
          <div className="hx-head">
            <div className="stack gap-12">
              <h2 id="websites-title" className="hx-h2">Your own website, live today.</h2>
              <p className="hx-sub">
                Ten designs for every kind of business, with the sections and words already written. Add your photos and prices, click any text to change it,
                and publish. Bookings, your shop and your reviews are built in. Click a site below to look around it.
              </p>
            </div>
            <Link href="/start/setup" className="btn btn-primary">Build your website</Link>
          </div>
          <SiteShowcase sites={SITES} />
          <div className="hx-site-points">
            {[
              ["Designs for your trade", "Starters for hair, nails, barbers, tutors, photographers, food and shops."],
              ["Edit on the page", "Click a heading to change it, swap photos, reorder and add sections."],
              ["Bookings built in", "Customers book, order and pay on your site, not in your DMs."],
              ["Your own domain", "Live at kerbstall.com/yourname, or connect your own domain on Pro."],
            ].map(([t, b]) => (
              <div key={t} className="stack gap-6">
                <p className="heading">{t}</p>
                <p className="small muted">{b}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="packages" className="wide hx-block" aria-labelledby="packages-title">
          <div className="hx-head">
            <div className="stack gap-12">
              <h2 id="packages-title" className="hx-h2">Create your own packages.</h2>
              <p className="hx-sub">Four ways to sell more than one booking at a time. Here is what your customer sees for each.</p>
            </div>
          </div>
          <div className="hx-packages">
            {PACKAGES.map((p) => (
              <article key={p.title} className="hx-package">
                <div className="pk-art">
                  <img src={demoPhoto(p.photo)} alt={p.alt} loading="lazy" />
                  <div className="pk-receipt" aria-label={`Example: ${p.receipt.name}`}>
                    <p className="pk-name">{p.receipt.name}</p>
                    {p.receipt.lines.map(([l, v]) => (
                      <p key={l} className="pk-line"><span>{l}</span><span className="num">{v}</span></p>
                    ))}
                    <p className="pk-total"><span>{p.receipt.total[0]}</span><span className="num">{p.receipt.total[1]}</span></p>
                    {p.receipt.uses && (
                      <div className="pk-uses" aria-hidden="true">
                        {Array.from({ length: p.receipt.uses[1] }, (_, i) => <span key={i} className={i < p.receipt.uses![0] ? "used" : ""} />)}
                      </div>
                    )}
                    {p.receipt.note && <p className="pk-note">{p.receipt.note}</p>}
                  </div>
                </div>
                <h3 className="title">{p.title}</h3>
                <p className="small muted">{p.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="wide hx-block" aria-labelledby="tools">
          <div className="hx-head">
            <h2 id="tools" className="hx-h2">Everything else you need to run it, already included.</h2>
          </div>
          <FeatureTabs />
          <div className="hx-facts light">
            {[["£0", "to start, no card needed"], ["5 min", "to set up your business"], ["1 day", "for most checks to clear"]].map(([n, l]) => (
              <div key={l}>
                <p className="hx-fact">{n}</p>
                <p className="small">{l}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="pricing" className="wide hx-block" aria-labelledby="pricing-title">
          <div className="hx-head">
            <div className="stack gap-12">
              <h2 id="pricing-title" className="hx-h2">Pricing that grows with your business.</h2>
              <p className="hx-sub">Start free. Move to Pro when you want your own domain, a team or more than one location. Pay monthly, every three months or once a year.</p>
            </div>
          </div>
          <PricingPlans />
        </section>

        <section className="wide hx-block" aria-labelledby="join">
          <div className="hx-head">
            <div className="stack gap-12">
              <h2 id="join" className="hx-h2">Get started</h2>
              <p className="hx-sub">Free to join. Pick how you want to use Kerbstall.</p>
            </div>
          </div>
          <div className="hx-join">
            <Link href="/sign-in?mode=sign-up" className="hx-join-card">
              <div className="hx-join-photo">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={demoPhoto("prepbydami/cover.jpg")} alt="A meal prep bowl" loading="lazy" />
              </div>
              <div className="hx-join-copy">
                <h3>Sign up as a customer</h3>
                <p>Book haircuts, nails and tutoring, and order food and products from student businesses near you.</p>
                <span className="btn btn-secondary">Create an account</span>
              </div>
            </Link>
            <Link href="/start/setup" className="hx-join-card dark">
              <div className="hx-join-photo">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={demoPhoto("fadefactory/1.jpg")} alt="A barber at work" loading="lazy" />
              </div>
              <div className="hx-join-copy">
                <h3>List your business</h3>
                <p>Take bookings and orders, get your own website and get paid to your bank. Set up in about five minutes.</p>
                <span className="btn btn-inverse">List your business free</span>
              </div>
            </Link>
          </div>
        </section>

        <section className="wide hx-block hx-faq-wrap" aria-labelledby="faq">
          <h2 id="faq" className="hx-h2">Questions from businesses</h2>
          <div className="mk-faq">
            {QUESTIONS.map((x) => (
              <details key={x.q}>
                <summary>{x.q}</summary>
                <p>{x.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="wide hx-block">
          <div className="hx-close">
            <h2 className="hx-h2">Set up tonight. Take your first booking tomorrow.</h2>
            <div className="hx-close-actions">
              <Link href="/start/setup" className="btn btn-primary">List your business free</Link>
              <Link href="/pricing" className="btn btn-secondary">See pricing</Link>
            </div>
          </div>
        </section>
      </main>
      <MarketingFooter />
    </>
  );
}
