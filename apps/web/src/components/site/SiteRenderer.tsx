import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { BadgeCheck, Clock, Instagram, MapPin, Star } from "lucide-react";
import type { Schemas } from "@plug/api-client";
import { duration, money, time } from "@/lib/format";

/**
 * Draws a business's site from its document: the live site at /{slug} and the builder's preview use the same code,
 * so what the owner sees while editing is what goes live. No hooks, so it renders on the server and in the browser.
 */

export type Profile = Schemas["ProfileServiceProfile"];
export type Block = { id?: string; type?: string; enabled?: boolean; props?: Record<string, unknown> };
export type SiteDoc = { template?: string; brandColour?: string; blocks?: Block[] };

type Ctx = {
  p: Profile;
  slug: string;
  ref?: string;
  cta: { href: string; label: string } | null;
  tz: string;
};

export function withRef(path: string, ref?: string) {
  if (!ref) return path;
  return `${path}${path.includes("?") ? "&" : "?"}ref=${encodeURIComponent(ref)}`;
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : undefined);

/** Readable text on a brand colour: white on dark colours, ink on light ones. */
function onColour(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? "#0B0B0B" : "#FFFFFF";
}

function siteStyle(doc: SiteDoc): CSSProperties {
  let brand = doc.brandColour && /^#[0-9a-fA-F]{6}$/.test(doc.brandColour) ? doc.brandColour.toUpperCase() : "#0B0B0B";
  // Black buttons disappear on the dark template; they turn white there.
  if (doc.template === "evening" && brand === "#0B0B0B") brand = "#FFFFFF";
  return { "--brand": brand, "--on-brand": onColour(brand) } as CSSProperties;
}

/** The main action for this business: book, order this week's menu, or shop. */
export function mainAction(p: Profile, slug: string, ref?: string) {
  const food = p.type === "food" || p.type === "products";
  const liveDrop = p.drops?.find((d) => d.takingOrders);
  const all = (p.services ?? []).flatMap((g) => g.services ?? []);
  if (food) {
    if (liveDrop) return { href: withRef(`/${slug}/drops/${liveDrop.id}`, ref), label: "Order now" };
    if (p.products?.length) return { href: withRef(`/${slug}/shop`, ref), label: "Shop now" };
    return null;
  }
  if (!all.length) return null;
  return { href: withRef(all.length === 1 ? `/${slug}/book/${all[0].id}` : `/${slug}#services`, ref), label: "Book now" };
}

const NAV: Record<string, string> = { services: "Services", drops: "Menu", shop: "Shop", gallery: "Gallery", reviews: "Reviews", about: "About", location: "Find us", faq: "Questions" };

export function SiteRenderer({ profile: p, doc, slug, refParam, showPoweredBy, preview = false }: {
  profile: Profile;
  doc: SiteDoc;
  slug: string;
  refParam?: string;
  showPoweredBy?: boolean;
  preview?: boolean;
}) {
  const ctx: Ctx = { p, slug, ref: refParam, cta: mainAction(p, slug, refParam), tz: "Europe/London" };
  const blocks = (doc.blocks ?? []).filter((b) => b.enabled !== false);
  const nav = blocks.filter((b) => b.type && NAV[b.type] && hasContent(b, p)).slice(0, 4);
  return (
    <div className="site" data-template={doc.template ?? "studio"} data-preview={preview || undefined} style={siteStyle(doc)}>
      <header className="s-nav">
        <a href={`#top`} className="s-brand">
          {p.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.logoUrl} alt="" />
          ) : null}
          <span>{p.name}</span>
        </a>
        <nav aria-label="Sections" className="s-links">
          {nav.map((b) => (
            <a key={b.id} href={`#${b.id}`}>{str(b.props?.title) ?? NAV[b.type!]}</a>
          ))}
        </nav>
        {ctx.cta && <Link href={ctx.cta.href} className="s-btn s-btn-small">{ctx.cta.label}</Link>}
      </header>
      <main id="top">
        {blocks.map((b) => (
          <BlockView key={b.id} b={b} ctx={ctx} />
        ))}
      </main>
      <footer className="s-foot">
        <div className="s-wrap s-foot-inner">
          <div className="stack gap-4">
            <strong>{p.name}</strong>
            {p.place && <span>{p.place.mobile ? `Comes to you around ${p.place.area ?? p.place.city}` : [p.place.area, p.place.city].filter(Boolean).join(", ")}</span>}
          </div>
          <div className="row gap-16">
            {p.instagram && (
              <a href={`https://instagram.com/${p.instagram.replace(/^@/, "")}`} target="_blank" rel="noreferrer" className="row gap-4">
                <Instagram size={16} strokeWidth={1.6} aria-hidden="true" /> {p.instagram.startsWith("@") ? p.instagram : `@${p.instagram}`}
              </a>
            )}
            {showPoweredBy !== false && <a href="https://kerbstall.com" target="_blank" rel="noreferrer">Powered by plug</a>}
          </div>
        </div>
      </footer>
      {ctx.cta && (
        <div className="s-sticky">
          <Link href={ctx.cta.href} className="s-btn s-btn-block" data-testid="cta">{ctx.cta.label}</Link>
        </div>
      )}
    </div>
  );
}

/** Whether a block has anything to show for this business, so empty sections stay off the live site. */
export function hasContent(b: Block, p: Profile) {
  switch (b.type) {
    case "services": return (p.services ?? []).some((g) => g.services?.length);
    case "drops": return (p.drops ?? []).some((d) => d.takingOrders);
    case "shop": return !!p.products?.length;
    case "gallery": return !!p.photos?.length;
    case "reviews": return !!p.reviews?.reviews?.length;
    case "about": return !!(str(b.props?.body) ?? p.bio);
    case "team": return !!p.team?.length;
    case "location": return !!(p.place || p.hours?.length);
    case "faq": return Array.isArray(b.props?.items) && (b.props.items as unknown[]).length > 0;
    case "text": return !!(str(b.props?.title) || str(b.props?.body));
    default: return true;
  }
}

function Section({ b, title, intro, children, className }: { b: Block; title: string; intro?: string; children: ReactNode; className?: string }) {
  return (
    <section id={b.id} className={`s-section ${className ?? ""}`} aria-labelledby={`${b.id}-h`}>
      <div className="s-wrap">
        <div className="s-head">
          <h2 id={`${b.id}-h`} className="s-h2">{title}</h2>
          {intro && <p className="s-intro">{intro}</p>}
        </div>
        {children}
      </div>
    </section>
  );
}

function BlockView({ b, ctx }: { b: Block; ctx: Ctx }) {
  if (!hasContent(b, ctx.p)) return null;
  const props = b.props ?? {};
  const title = (fallback: string) => str(props.title) ?? fallback;
  const intro = str(props.intro);
  const { p, slug, ref } = ctx;
  switch (b.type) {
    case "hero":
      return <Hero b={b} ctx={ctx} />;
    case "services":
      return (
        <Section b={b} title={title("Services")} intro={intro}>
          <div className="s-services">
            {(p.services ?? []).map((g) => (
              <div key={g.name} className="s-group">
                {(p.services?.length ?? 0) > 1 && <h3 className="s-label">{g.name}</h3>}
                <ul>
                  {g.services?.map((s) => (
                    <li key={s.id}>
                      <Link href={withRef(`/${slug}/book/${s.id}`, ref)} className="s-row" aria-label={`${s.name}, ${money(s.price, s.currency)}, ${duration(s.durationMin)}. Book`}>
                        <span className="s-row-main">
                          <span className="s-row-title">{s.name}</span>
                          <span className="s-row-meta">{duration(s.durationMin)}</span>
                        </span>
                        <span className="s-price">{s.priceFrom ? "from " : ""}{money(s.price, s.currency)}</span>
                        <span className="s-book">Book</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Section>
      );
    case "drops":
      return (
        <Section b={b} title={title("This week's menu")} intro={intro}>
          <div className="s-cards">
            {p.drops?.filter((d) => d.takingOrders).map((d) => (
              <Link key={d.id} href={withRef(`/${slug}/drops/${d.id}`, ref)} className="s-card">
                {d.coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={d.coverUrl} alt="" loading="lazy" />
                ) : <div className="s-ph" />}
                <span className="s-row-title">{d.title}</span>
                <span className="s-row-meta">
                  Order by {time(d.orderCutoff, ctx.tz)} · {d.items?.reduce((n, i) => n + (i.qtyLeft ?? 0), 0)} left
                </span>
              </Link>
            ))}
          </div>
        </Section>
      );
    case "shop":
      return (
        <Section b={b} title={title("Shop")} intro={intro}>
          <div className="s-cards s-cards-4">
            {p.products!.slice(0, 8).map((it) => (
              <Link key={it.id} href={withRef(`/${slug}/shop/${it.id}`, ref)} className="s-card">
                {it.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={it.photo} alt="" loading="lazy" />
                ) : <div className="s-ph" />}
                <span className="s-row-title">{it.name}</span>
                <span className="s-row-meta">{it.soldOut ? "Sold out" : money(it.price, it.currency)}</span>
              </Link>
            ))}
          </div>
          {(p.products?.length ?? 0) > 8 && <Link href={withRef(`/${slug}/shop`, ref)} className="s-more">See everything</Link>}
        </Section>
      );
    case "gallery":
      return (
        <Section b={b} title={title("Gallery")}>
          <div className={props.layout === "strip" ? "s-strip" : "s-gallery"}>
            {p.photos!.slice(0, 9).map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={src + i} src={src} alt={`${p.name}, photo ${i + 1}`} loading="lazy" />
            ))}
          </div>
        </Section>
      );
    case "reviews":
      return (
        <Section b={b} title={title("Reviews")} intro={p.ratingCount ? `${p.rating?.toFixed(1)} from ${p.ratingCount} ${p.ratingCount === 1 ? "review" : "reviews"}` : undefined}>
          <div className="s-reviews">
            {p.reviews!.reviews!.slice(0, 6).map((r) => (
              <figure key={r.id} className="s-review">
                <span className="s-stars" aria-label={`${r.rating} out of 5`}>
                  {Array.from({ length: 5 }, (_, i) => (
                    <Star key={i} size={14} strokeWidth={1.6} fill={i < (r.rating ?? 0) ? "currentColor" : "none"} aria-hidden="true" />
                  ))}
                </span>
                <blockquote>{r.body}</blockquote>
                <figcaption>{r.author}</figcaption>
                {r.reply && <p className="s-reply">{p.name}: {r.reply}</p>}
              </figure>
            ))}
          </div>
        </Section>
      );
    case "about": {
      const img = str(props.imageUrl) ?? p.photos?.[1] ?? p.coverUrl;
      return (
        <section id={b.id} className="s-section" aria-labelledby={`${b.id}-h`}>
          <div className={`s-wrap s-about ${img ? "" : "s-about-text"}`}>
            {img && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={img} alt="" loading="lazy" />
            )}
            <div className="s-about-copy">
              <h2 id={`${b.id}-h`} className="s-h2">{title(`About ${p.name}`)}</h2>
              {(str(props.body) ?? p.bio ?? "").split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)}
            </div>
          </div>
        </section>
      );
    }
    case "team":
      return (
        <Section b={b} title={title("Team")} intro={intro}>
          <ul className="s-team">
            {p.team!.map((name) => (
              <li key={name}>
                <span className="s-initials" aria-hidden="true">{name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("")}</span>
                {name}
              </li>
            ))}
          </ul>
        </Section>
      );
    case "location":
      return (
        <Section b={b} title={title("Find us")} intro={intro}>
          <div className="s-location">
            <div className="stack gap-8">
              {p.place && (
                <p className="row gap-8"><MapPin size={18} strokeWidth={1.6} aria-hidden="true" />
                  {p.place.mobile ? `Comes to you around ${p.place.area ?? p.place.city}` : [p.place.area, p.place.city, p.place.postcode].filter(Boolean).join(", ")}
                </p>
              )}
              {p.availability && <p className="row gap-8"><Clock size={18} strokeWidth={1.6} aria-hidden="true" />{p.availability}</p>}
              {p.policies && (
                <p className="s-row-meta">
                  {p.policies.freeCancelHours ? `Free cancellation until ${p.policies.freeCancelHours} hours before.` : "Deposits are non-refundable."}
                  {p.policies.cashAccepted ? " Cash accepted." : ""}
                </p>
              )}
            </div>
            {p.hours && p.hours.length > 0 && (
              <dl className="s-hours">
                {p.hours.map((h) => (
                  <div key={h.day}>
                    <dt>{h.day}</dt>
                    <dd>{h.periods?.length ? h.periods.join(", ") : "Closed"}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </Section>
      );
    case "faq":
      return (
        <Section b={b} title={title("Questions")}>
          <div className="s-faq">
            {(props.items as { q?: string; a?: string }[]).map((it, i) => (
              <details key={i}>
                <summary>{it.q}</summary>
                <p>{it.a}</p>
              </details>
            ))}
          </div>
        </Section>
      );
    case "text":
      return (
        <section id={b.id} className="s-section">
          <div className="s-wrap s-text">
            {str(props.title) && <h2 className="s-h2">{str(props.title)}</h2>}
            {(str(props.body) ?? "").split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)}
          </div>
        </section>
      );
    case "cta":
      return (
        <section id={b.id} className="s-band">
          <div className="s-wrap s-band-inner">
            <div className="stack gap-8">
              <h2 className="s-h2">{str(props.title) ?? (ctx.cta ? `${ctx.cta.label} with ${p.name}` : p.name)}</h2>
              {str(props.body) && <p>{str(props.body)}</p>}
            </div>
            {ctx.cta && <Link href={ctx.cta.href} className="s-btn s-btn-light">{str(props.buttonLabel) ?? ctx.cta.label}</Link>}
          </div>
        </section>
      );
    default:
      return null;
  }
}

function Hero({ b, ctx }: { b: Block; ctx: Ctx }) {
  const { p } = ctx;
  const props = b.props ?? {};
  const layout = props.layout === "full" || props.layout === "minimal" ? props.layout : "split";
  const img = str(props.imageUrl) ?? p.coverUrl ?? p.photos?.[0];
  const headline = str(props.headline) ?? p.tagline ?? p.name;
  const sub = str(props.subheadline) ?? (str(props.headline) ? p.tagline : undefined) ?? p.bio?.split(/(?<=\.)\s/)[0];
  const label = str(props.buttonLabel) ?? ctx.cta?.label;
  const meta = (
    <div className="s-meta">
      {!!p.ratingCount && (
        <span className="row gap-4"><Star size={14} strokeWidth={1.6} fill="currentColor" aria-hidden="true" /> {p.rating?.toFixed(1)} ({p.ratingCount})</span>
      )}
      {p.verified && <span className="row gap-4"><BadgeCheck size={14} strokeWidth={1.6} aria-hidden="true" /> Verified</span>}
      {p.place && <span className="row gap-4"><MapPin size={14} strokeWidth={1.6} aria-hidden="true" /> {p.place.area ?? p.place.city}</span>}
    </div>
  );
  const copy = (
    <div className="s-hero-copy">
      <p className="s-eyebrow">{p.name}</p>
      <h1 className="s-h1">{headline}</h1>
      {sub && <p className="s-sub">{sub}</p>}
      {meta}
      {ctx.cta && label && <Link href={ctx.cta.href} className="s-btn">{label}</Link>}
    </div>
  );
  return (
    <section id={b.id} className={`s-hero s-hero-${layout} ${img ? "" : "s-hero-noimg"}`}>
      {layout === "full" && img && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="s-hero-bg" src={img} alt="" />
          <div className="s-hero-scrim" />
        </>
      )}
      <div className="s-wrap s-hero-inner">
        {copy}
        {layout === "split" && img && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="s-hero-img" src={img} alt={p.name ?? ""} />
        )}
      </div>
      {layout === "minimal" && img && (
        <div className="s-wrap">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="s-hero-wide" src={img} alt={p.name ?? ""} />
        </div>
      )}
    </section>
  );
}
