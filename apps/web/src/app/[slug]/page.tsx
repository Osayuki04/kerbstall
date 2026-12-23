import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { BadgeCheck, Clock, MapPin } from "lucide-react";
import { Avatar, PoweredBy, Stars } from "@/components/ui";
import { UrlBar } from "@/components/site/UrlBar";
import { brandStyle, loadBusiness, withRef } from "@/lib/site";
import { duration, money, time } from "@/lib/format";

type Params = { slug: string };
type Search = { ref?: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await loadBusiness(slug);
  if (!data) return { title: "Not found" };
  const { profile, site } = data;
  const description = profile.tagline ?? profile.bio?.slice(0, 160);
  return {
    title: profile.name,
    description,
    alternates: { canonical: site.canonicalUrl },
    openGraph: { title: profile.name, description, images: [`/api/og?slug=${encodeURIComponent(slug)}`] },
    twitter: { card: "summary_large_image" },
  };
}

export default async function BusinessSite({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<Search> }) {
  const { slug } = await params;
  const { ref } = await searchParams;
  const data = await loadBusiness(slug);
  if (!data) notFound();
  const { profile: p, site } = data;
  const tz = "Europe/London";
  const food = p.type === "food" || p.type === "products";
  const liveDrop = p.drops?.find((d) => d.takingOrders);
  const services = p.services ?? [];
  const firstService = services[0]?.services?.[0];
  const cta = food
    ? liveDrop
      ? { href: withRef(`/${slug}/drops/${liveDrop.id}`, ref), label: "Order now" }
      : p.products?.length
        ? { href: withRef(`/${slug}/shop`, ref), label: "Shop now" }
        : null
    : services.length
      ? { href: withRef(services.flatMap((g) => g.services ?? []).length === 1 && firstService ? `/${slug}/book/${firstService.id}` : `/${slug}#services`, ref), label: "Book an appointment" }
      : null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": food ? "FoodEstablishment" : "LocalBusiness",
    name: p.name,
    description: p.tagline,
    url: site.canonicalUrl,
    image: p.coverUrl,
    address: p.place?.mobile ? undefined : { "@type": "PostalAddress", addressLocality: p.place?.area, addressRegion: p.place?.city },
    aggregateRating: p.ratingCount ? { "@type": "AggregateRating", ratingValue: p.rating, reviewCount: p.ratingCount } : undefined,
  };

  return (
    <main className="page" style={brandStyle(site.brandColour)} data-theme={site.theme}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <UrlBar path={`/${slug}`} />
      {p.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="cover" src={p.coverUrl} alt={`${p.name}`} />
      ) : (
        <div className="cover-empty" />
      )}

      <div className="pad stack gap-16" style={{ paddingTop: 16, paddingBottom: 24 }}>
        <div className="row gap-16">
          <Avatar name={p.name} src={p.logoUrl} size={64} />
          <div className="stack gap-4 grow">
            <h1 className="title">{p.name}</h1>
            <div className="row gap-8">
              <Stars rating={p.rating} count={p.ratingCount} />
              {p.verified && (
                <span className="badge">
                  <BadgeCheck size={13} strokeWidth={1.75} aria-hidden="true" style={{ marginRight: 4 }} />
                  Verified
                </span>
              )}
            </div>
          </div>
        </div>

        {(site.headline || p.bio) && <p className="body muted">{site.headline || p.bio}</p>}

        <div className="stack gap-4 small muted">
          {p.place && (
            <span className="row gap-8">
              <MapPin size={15} strokeWidth={1.75} aria-hidden="true" />
              {p.place.mobile ? `Comes to you around ${p.place.area ?? p.place.city}` : [p.place.area, p.place.city].filter(Boolean).join(", ")}
            </span>
          )}
          {p.availability && (
            <span className="row gap-8">
              <Clock size={15} strokeWidth={1.75} aria-hidden="true" />
              {p.availability}
            </span>
          )}
        </div>

        {p.drops?.filter((d) => d.takingOrders).map((d) => (
          <Link key={d.id} href={withRef(`/${slug}/drops/${d.id}`, ref)} className="card row gap-12" style={{ background: "var(--surface)", borderColor: "transparent" }}>
            <div className="grow stack gap-4">
              <span className="badge">Taking orders</span>
              <span className="heading">{d.title}</span>
              <span className="small muted">
                Order by {time(d.orderCutoff, tz)} · {d.items?.reduce((n, i) => n + (i.qtyLeft ?? 0), 0)} left
              </span>
            </div>
            <span className="btn btn-primary btn-small">Order</span>
          </Link>
        ))}

        {services.length > 0 && (
          <section id="services" className="stack gap-8" aria-label="Services">
            {services.map((g) => (
              <div key={g.name} className="stack">
                {services.length > 1 && <h2 className="small muted" style={{ marginTop: 8 }}>{g.name}</h2>}
                <ul className="list" style={{ listStyle: "none", padding: 0, margin: 0 }}>
                  {g.services?.map((s) => (
                    <li key={s.id}>
                      <Link href={withRef(`/${slug}/book/${s.id}`, ref)} className="list-row" aria-label={`${s.name}, ${money(s.price, s.currency)}, ${duration(s.durationMin)}. Book`}>
                        <div className="grow stack gap-4">
                          <span className="heading" style={{ fontWeight: 600, fontSize: 16 }}>{s.name}</span>
                          <span className="caption faint">{duration(s.durationMin)}</span>
                        </div>
                        <span className="heading">
                          {s.priceFrom ? "from " : ""}
                          {money(s.price, s.currency)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}

        {p.products && p.products.length > 0 && (
          <section className="stack gap-8" aria-labelledby="shop">
            <div className="row between">
              <h2 id="shop" className="heading">Shop</h2>
              <Link href={withRef(`/${slug}/shop`, ref)} className="small green">See all</Link>
            </div>
            <ul className="list" style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {p.products.slice(0, 4).map((it) => (
                <li key={it.id}>
                  <Link href={withRef(`/${slug}/shop/${it.id}`, ref)} className="list-row">
                    {it.photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className="thumb" src={it.photo} alt="" style={{ width: 56, height: 56 }} />
                    ) : null}
                    <div className="grow stack gap-4">
                      <span className="body" style={{ fontWeight: 600 }}>{it.name}</span>
                      <span className="caption faint">{it.soldOut ? "Sold out" : it.left != null ? `${it.left} left` : it.description}</span>
                    </div>
                    <span className="heading">{money(it.price, it.currency)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {p.reviews?.reviews && p.reviews.reviews.length > 0 && (
          <section className="stack gap-12" aria-labelledby="reviews">
            <h2 id="reviews" className="heading">Reviews</h2>
            {p.reviews.reviews.slice(0, 3).map((r) => (
              <figure key={r.id} className="card stack gap-8" style={{ margin: 0 }}>
                <div className="row gap-8">
                  <Avatar name={r.author} size={32} />
                  <span className="small grow">{r.author}</span>
                  <span className="small" aria-label={`${r.rating} out of 5`}>{"★".repeat(r.rating ?? 0)}</span>
                </div>
                <blockquote className="body" style={{ margin: 0 }}>{r.body}</blockquote>
                {r.reply && <p className="small muted" style={{ borderLeft: "2px solid var(--line)", paddingLeft: 10 }}>Reply: {r.reply}</p>}
              </figure>
            ))}
          </section>
        )}

        {p.hours && p.hours.length > 0 && (
          <section className="stack gap-8" aria-labelledby="hours">
            <h2 id="hours" className="heading">Opening hours</h2>
            <dl className="stack gap-4" style={{ margin: 0 }}>
              {p.hours.map((h) => (
                <div key={h.day} className="row between small">
                  <dt className="muted">{h.day}</dt>
                  <dd style={{ margin: 0 }}>{h.periods?.length ? h.periods.join(", ") : "Closed"}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {p.policies && (
          <p className="note">
            {p.policies.freeCancelHours
              ? `Free cancellation until ${p.policies.freeCancelHours} hours before.`
              : "Deposits are non-refundable."}
            {p.policies.cashAccepted ? " Cash accepted." : ""}
          </p>
        )}
      </div>

      <div className="spacer" />
      <div className="bottom-bar">
        {cta && (
          <Link href={cta.href} className="btn btn-primary btn-block" data-testid="cta">
            {cta.label}
          </Link>
        )}
        <PoweredBy show={site.showPoweredBy} />
      </div>
    </main>
  );
}
