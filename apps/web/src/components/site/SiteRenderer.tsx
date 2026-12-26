import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { ArrowUpRight, BadgeCheck, Clock, Instagram, MapPin, Menu, Star } from "lucide-react";
import { linkHref, styleOf, videoEmbed, type Block, type SiteDoc, type SiteStyle, type Schemas } from "@plug/api-client";
export { TEMPLATE_STYLE, linkHref, styleOf, videoEmbed } from "@plug/api-client";
import { duration, money, time } from "@/lib/format";
import { BeforeAfter, Countdown, SiteForm } from "./SiteBlocks";

/**
 * Draws a business's site from its document: the live site at /{slug}, its pages at /{slug}/{page} and the builder's
 * canvas use the same code, so what the owner sees while editing is what goes live. No hooks, so it renders on the
 * server and in the browser. With `edit`, text can be typed over in place and each section can be selected.
 */

export type Profile = Schemas["ProfileServiceProfile"];
export type { Block, SitePage, SiteStyle, SiteDoc } from "@plug/api-client";

/** What the builder hands the renderer: which section is selected, and how a typed-over text is saved. */
export type EditApi = {
  selected: string | null;
  /** Saves text typed over a field. An empty string goes back to the business's own details. */
  setText: (blockId: string, key: string, value: string) => void;
  /** Tools drawn on the selected section. */
  toolbar: (b: Block) => ReactNode;
  /** Shown in place of a section that has nothing to show yet, so it can still be selected. */
  emptyNote: (b: Block) => string;
};

/** The blocks of a page: the home page when slug is empty. Null when there is no such page. */
export function pageBlocks(doc: SiteDoc, page?: string | null): Block[] | null {
  if (!page) return doc.blocks ?? [];
  return doc.pages?.find((x) => x.slug === page)?.blocks ?? null;
}

type Ctx = {
  p: Profile;
  slug: string;
  ref?: string;
  cta: { href: string; label: string } | null;
  tz: string;
  edit?: EditApi;
  /** The page being drawn, so a form knows where it was sent from. */
  page?: string | null;
  /** In the builder or on a preview link: forms show but do not send. */
  draft?: boolean;
};

export function withRef(path: string, ref?: string) {
  if (!ref) return path;
  return `${path}${path.includes("?") ? "&" : "?"}ref=${encodeURIComponent(ref)}`;
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : undefined);

function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** Readable text on a brand colour: white on dark colours, ink on light ones. */
function onColour(hex: string) {
  return luminance(hex) > 0.4 ? "#0B0B0B" : "#FFFFFF";
}

const DARK_PALETTES = new Set(["dark", "night"]);

function siteStyle(doc: SiteDoc): CSSProperties {
  const raw = doc.brandColour && /^#[0-9a-fA-F]{6}$/.test(doc.brandColour) ? doc.brandColour.toUpperCase() : "#0B0B0B";
  // A very dark brand colour disappears on a dark background; buttons turn white there, on the whole site or a section.
  const onDark = luminance(raw) < 0.06 ? "#FFFFFF" : raw;
  const brand = DARK_PALETTES.has(styleOf(doc).palette) ? onDark : raw;
  return { "--brand": brand, "--on-brand": onColour(brand), "--brand-on-dark": onDark, "--on-brand-dark": onColour(onDark) } as CSSProperties;
}

/** Classes and variables for a section's own style: background, spacing and alignment. */
function blockLook(b: Block): { className: string; style?: CSSProperties } {
  const st = b.style ?? {};
  const bg = str(st.background);
  const img = bg === "image" ? str(st.backgroundImage) : undefined;
  const cls = [
    bg && bg !== "default" && (bg !== "image" || img) ? `bs-bg-${bg}` : "",
    str(st.spacing) && st.spacing !== "normal" ? `bs-sp-${st.spacing}` : "",
    st.align === "center" ? "bs-al-center" : "",
  ].filter(Boolean).join(" ");
  return { className: cls, style: img ? ({ "--bs-img": `url("${img.replace(/["\\]/g, "")}")` } as CSSProperties) : undefined };
}

/** Where a button goes: "book" is the main booking or order button, "#id" a section on this page, anything else a link. */
function buttonHref(url: string, ctx: Ctx) {
  if (url === "book") return ctx.cta?.href ?? "#";
  if (url.startsWith("#")) return url;
  return linkHref(url) ?? "#";
}

/** The extra buttons a section can carry, after its main one. */
function MoreButtons({ b, ctx }: { b: Block; ctx: Ctx }) {
  const items = (Array.isArray(b.props?.buttons) ? b.props.buttons : []) as { label?: string; url?: string }[];
  if (!items.length) return null;
  return (
    <>
      {items.map((it, i) => {
        const href = buttonHref(it.url ?? "", ctx);
        const external = /^https?:/i.test(href);
        return (
          <a key={i} href={href} className="s-btn s-btn-2" target={external ? "_blank" : undefined} rel={external ? "noreferrer" : undefined}>{it.label}</a>
        );
      })}
    </>
  );
}

/** Text the owner can type over in the builder; plain text everywhere else. */
function Txt({ ctx, b, k, value, fallback, placeholder, as: Tag = "span", className, multiline = false }: {
  ctx: Ctx; b: Block; k: string; value?: string;
  /** What shows when the owner has not written anything: usually the business's own details. */
  fallback?: string | null;
  /** A hint shown in the builder when there is nothing to show at all. */
  placeholder?: string;
  as?: "span" | "h1" | "h2" | "p" | "strong"; className?: string; multiline?: boolean;
}) {
  const shown = value ?? fallback ?? "";
  if (!ctx.edit || !b.id) return shown ? <Tag className={className}>{shown}</Tag> : null;
  const edit = ctx.edit;
  return (
    <Tag
      key={shown}
      className={`${className ?? ""} e-text`}
      contentEditable
      suppressContentEditableWarning
      spellCheck
      role="textbox"
      aria-multiline={multiline || undefined}
      aria-label={`Edit ${k}`}
      data-placeholder={placeholder ?? fallback ?? "Type here"}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !multiline) { e.preventDefault(); e.currentTarget.blur(); }
        if (e.key === "Escape") { e.currentTarget.innerText = shown; e.currentTarget.blur(); }
      }}
      onPaste={(e) => {
        // Plain text only, so pasted styling cannot sneak in.
        e.preventDefault();
        document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
      }}
      onBlur={(e) => {
        const next = e.currentTarget.innerText.replace(/\u00a0/g, " ").trim();
        if (next === shown.trim()) return;
        // Typing the automatic text back in, or clearing the field, means "use my details".
        edit.setText(b.id!, k, next === (fallback ?? "").trim() ? "" : next);
      }}
    >
      {shown}
    </Tag>
  );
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

const NAV: Record<string, string> = { services: "Services", drops: "Menu", shop: "Shop", gallery: "Gallery", reviews: "Reviews", about: "About", location: "Find us", faq: "Questions", pricing: "Prices", contact: "Contact" };

export function SiteRenderer({ profile: p, doc, slug, page = null, refParam, showPoweredBy, preview = false, edit, previewCode: rawPreview, bare = false }: {
  profile: Profile;
  doc: SiteDoc;
  slug: string;
  /** Which page to draw: empty for the home page, otherwise a page's address. */
  page?: string | null;
  refParam?: string;
  showPoweredBy?: boolean;
  preview?: boolean;
  edit?: EditApi;
  /** Set on a preview link: the draft is shown, links between pages keep the code, and forms do not send. */
  previewCode?: string;
  /** Only the sections: no menu, footer or phone button. For pictures of templates and section designs. */
  bare?: boolean;
}) {
  const previewCode = rawPreview && /^[A-Za-z0-9]{24}$/.test(rawPreview) ? rawPreview : undefined;
  const ctx: Ctx = { p, slug, ref: refParam, cta: mainAction(p, slug, refParam), tz: "Europe/London", edit, page, draft: !!edit || !!previewCode };
  const pageHref = (path: string) => { const h = withRef(path, refParam); return previewCode ? `${h}${h.includes("?") ? "&" : "?"}preview=${previewCode}` : h; };
  const look = styleOf(doc);
  const blocks = (pageBlocks(doc, page) ?? []).filter((b) => edit || b.enabled !== false);
  const menuPages = (doc.pages ?? []).filter((x) => x.inNav && x.slug);
  // With pages, the menu goes between pages; without, it jumps to sections on the one page.
  const nav: { key: string; href: string; label: string; page?: string; current?: boolean }[] = menuPages.length
    ? [
        { key: "home", href: pageHref(`/${slug}`), label: "Home", page: "", current: !page },
        ...menuPages.map((x) => ({ key: x.id ?? x.slug!, href: pageHref(`/${slug}/${x.slug}`), label: x.title ?? x.slug!, page: x.slug!, current: page === x.slug })),
      ].slice(0, 6)
    : blocks.filter((b) => b.enabled !== false && b.type && NAV[b.type] && hasContent(b, p)).slice(0, 4)
        .map((b) => ({ key: b.id!, href: `#${b.id}`, label: str(b.props?.title) ?? NAV[b.type!]! }));
  return (
    <div
      className="site"
      data-template={doc.template ?? "studio"}
      data-font={look.font}
      data-palette={look.palette}
      data-corners={look.corners}
      data-buttons={look.buttons}
      data-preview={preview || undefined}
      data-editing={edit ? true : undefined}
      style={siteStyle(doc)}
    >
      {previewCode && <div className="s-preview-bar" role="status">Preview of your changes. Not live yet, and forms do not send.</div>}
      {!bare && <header className="s-nav">
        <a href={menuPages.length ? pageHref(`/${slug}`) : "#top"} className="s-brand" data-page={menuPages.length ? "" : undefined}>
          {p.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.logoUrl} alt="" />
          ) : null}
          <span>{p.name}</span>
        </a>
        <nav aria-label={menuPages.length ? "Pages" : "Sections"} className="s-links">
          {nav.map((n) => (
            <a key={n.key} href={n.href} data-page={n.page} aria-current={n.current ? "page" : undefined}>{n.label}</a>
          ))}
        </nav>
        {ctx.cta && <Link href={ctx.cta.href} className="s-btn s-btn-small">{ctx.cta.label}</Link>}
        {menuPages.length > 0 && (
          // On a phone the links fold into a menu, so every page can still be reached. Works without JavaScript.
          <details className="s-menu">
            <summary aria-label="Menu"><Menu size={22} strokeWidth={1.6} aria-hidden="true" /></summary>
            <nav aria-label="Pages" className="s-menu-panel">
              {nav.map((n) => (
                <a key={n.key} href={n.href} data-page={n.page} aria-current={n.current ? "page" : undefined}>{n.label}</a>
              ))}
            </nav>
          </details>
        )}
      </header>}
      <main id={bare ? undefined : "top"}>
        {/* A page without a header section still needs one main heading, for screen readers and search engines. */}
        {!bare && !blocks.some((b) => b.type === "hero" && b.enabled !== false) && (
          <h1 className="sr-only">{page ? `${doc.pages?.find((x) => x.slug === page)?.title ?? page} · ${p.name}` : p.name}</h1>
        )}
        {blocks.map((b) => {
          const view = <BlockView b={b} ctx={ctx} />;
          if (!edit) return <BlockSlot key={b.id}>{view}</BlockSlot>;
          const empty = !hasContent(b, p);
          return (
            <div
              key={b.id}
              className="e-block"
              data-block={b.id}
              data-selected={edit.selected === b.id || undefined}
              data-hidden={b.enabled === false || undefined}
            >
              {empty ? <div className="e-empty"><span>{edit.emptyNote(b)}</span></div> : view}
              {edit.selected === b.id && <div className="e-tools">{edit.toolbar(b)}</div>}
            </div>
          );
        })}
        {edit && !blocks.length && <div className="e-empty e-empty-page"><span>This page is empty. Add a section from the panel.</span></div>}
      </main>
      {!bare && <footer className="s-foot">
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
            {showPoweredBy !== false && <a href="https://kerbstall.com" target="_blank" rel="noreferrer">Powered by Kerbstall</a>}
          </div>
        </div>
      </footer>}
      {!bare && ctx.cta && (
        <div className="s-sticky">
          <Link href={ctx.cta.href} className="s-btn s-btn-block" data-testid="cta">{ctx.cta.label}</Link>
        </div>
      )}
    </div>
  );
}

function BlockSlot({ children }: { children: ReactNode }) {
  return <>{children}</>;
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
    case "links": case "pricing": return Array.isArray(b.props?.items) && (b.props.items as unknown[]).length > 0;
    case "video": return !!videoEmbed(str(b.props?.url));
    case "beforeafter": return !!(str(b.props?.before) && str(b.props?.after));
    case "countdown": return !!str(b.props?.until);
    default: return true;
  }
}

function Section({ b, ctx, fallback, intro = true, children, className }: { b: Block; ctx: Ctx; fallback: string; intro?: boolean | string; children: ReactNode; className?: string }) {
  const look = blockLook(b);
  const props = b.props ?? {};
  return (
    <section id={b.id} className={`s-section ${className ?? ""} ${look.className}`} style={look.style} aria-labelledby={`${b.id}-h`}>
      <div className="s-wrap">
        <div className="s-head">
          <span id={`${b.id}-h`} className="s-h2-wrap"><Txt ctx={ctx} b={b} k="title" value={str(props.title)} fallback={fallback} as="h2" className="s-h2" /></span>
          {typeof intro === "string"
            ? <p className="s-intro">{intro}</p>
            : intro && (str(props.intro) || ctx.edit) && <Txt ctx={ctx} b={b} k="intro" value={str(props.intro)} placeholder="Add a line under the title" as="p" className="s-intro" multiline />}
        </div>
        {children}
      </div>
    </section>
  );
}

function BlockView({ b, ctx }: { b: Block; ctx: Ctx }) {
  if (!hasContent(b, ctx.p)) return null;
  const props = b.props ?? {};
  const look = blockLook(b);
  const { p, slug, ref } = ctx;
  switch (b.type) {
    case "hero":
      return <Hero b={b} ctx={ctx} />;
    case "services":
      return (
        <Section b={b} ctx={ctx} fallback="Services">
          {props.layout === "cards" || props.layout === "menu" ? (
            <div className={props.layout === "cards" ? "s-svc-cards" : "s-menu-list"}>
              {(p.services ?? []).flatMap((g) => g.services ?? []).map((sv) => (
                <Link key={sv.id} href={withRef(`/${slug}/book/${sv.id}`, ref)} className={props.layout === "cards" ? "s-svc-card" : "s-menu-item"}
                  aria-label={`${sv.name}, ${money(sv.price, sv.currency)}, ${duration(sv.durationMin)}. Book`}>
                  <span className="s-row-title">{sv.name}</span>
                  {props.layout === "menu" && <span className="s-menu-dots" aria-hidden="true" />}
                  <span className="s-row-meta">{duration(sv.durationMin)}</span>
                  <span className="s-price">{sv.priceFrom ? "from " : ""}{money(sv.price, sv.currency)}</span>
                  {props.layout === "cards" && <span className="s-book">Book</span>}
                </Link>
              ))}
            </div>
          ) : (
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
          )}
        </Section>
      );
    case "drops":
      return (
        <Section b={b} ctx={ctx} fallback="This week's menu">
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
        <Section b={b} ctx={ctx} fallback="Shop">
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
        <Section b={b} ctx={ctx} fallback="Gallery" intro={false}>
          <div className={props.layout === "strip" ? "s-strip" : props.layout === "mosaic" ? "s-mosaic" : "s-gallery"}>
            {p.photos!.slice(0, 9).map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={src + i} src={src} alt={`${p.name}, photo ${i + 1}`} loading="lazy" />
            ))}
          </div>
        </Section>
      );
    case "reviews":
      return (
        <Section b={b} ctx={ctx} fallback="Reviews" intro={p.ratingCount ? `${p.rating?.toFixed(1)} from ${p.ratingCount} ${p.ratingCount === 1 ? "review" : "reviews"}` : false}>
          <div className={props.layout === "quote" ? "s-reviews s-reviews-quote" : props.layout === "list" ? "s-reviews s-reviews-list" : "s-reviews"}>
            {p.reviews!.reviews!.slice(0, props.layout === "quote" ? 3 : 6).map((r) => (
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
      const layout = props.layout === "centered" || props.layout === "photo" ? props.layout : "side";
      const img = layout === "centered" ? undefined : str(props.imageUrl) ?? p.photos?.[1] ?? p.coverUrl;
      return (
        <section id={b.id} className={`s-section ${look.className}`} style={look.style} aria-labelledby={`${b.id}-h`}>
          <div className={`s-wrap s-about s-about-${layout} ${img ? "" : "s-about-text"}`}>
            {img && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={img} alt="" loading="lazy" />
            )}
            <div className="s-about-copy">
              <span id={`${b.id}-h`} className="s-h2-wrap"><Txt ctx={ctx} b={b} k="title" value={str(props.title)} fallback={`About ${p.name}`} as="h2" className="s-h2" /></span>
              {ctx.edit
                ? <Txt ctx={ctx} b={b} k="body" value={str(props.body)} fallback={p.bio} placeholder="Tell people your story" as="p" className="s-body" multiline />
                : (str(props.body) ?? p.bio ?? "").split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)}
              {Array.isArray(props.buttons) && props.buttons.length > 0 && <div className="s-btns"><MoreButtons b={b} ctx={ctx} /></div>}
            </div>
          </div>
        </section>
      );
    }
    case "team":
      return (
        <Section b={b} ctx={ctx} fallback="Team">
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
        <Section b={b} ctx={ctx} fallback="Find us">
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
        <Section b={b} ctx={ctx} fallback="Questions" intro={false}>
          <div className={props.layout === "columns" ? "s-faq s-faq-columns" : "s-faq"}>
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
        <section id={b.id} className={`s-section ${look.className}`} style={look.style}>
          <div className="s-wrap s-text">
            {(str(props.title) || ctx.edit) && <Txt ctx={ctx} b={b} k="title" value={str(props.title)} placeholder="Add a title" as="h2" className="s-h2" />}
            {ctx.edit
              ? <Txt ctx={ctx} b={b} k="body" value={str(props.body)} placeholder="Write something here" as="p" className="s-body" multiline />
              : (str(props.body) ?? "").split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)}
            {Array.isArray(props.buttons) && props.buttons.length > 0 && <div className="s-btns"><MoreButtons b={b} ctx={ctx} /></div>}
          </div>
        </section>
      );
    case "cta": {
      const layout = props.layout === "card" || props.layout === "split" ? props.layout : "band";
      const img = layout === "split" ? p.photos?.[0] ?? p.coverUrl : undefined;
      const inner = (
        <>
          <div className="stack gap-8 s-cta-copy">
            <Txt ctx={ctx} b={b} k="title" value={str(props.title)} fallback={ctx.cta ? `${ctx.cta.label} with ${p.name}` : p.name} as="h2" className="s-h2" />
            {(str(props.body) || ctx.edit) && <Txt ctx={ctx} b={b} k="body" value={str(props.body)} placeholder="Add a line of text" as="p" multiline />}
          </div>
          <div className="s-btns">
            {ctx.cta && <Link href={ctx.cta.href} className="s-btn s-btn-light"><Txt ctx={ctx} b={b} k="buttonLabel" value={str(props.buttonLabel)} fallback={ctx.cta.label} /></Link>}
            <MoreButtons b={b} ctx={ctx} />
          </div>
        </>
      );
      if (layout === "card") {
        return (
          <section id={b.id} className={`s-section s-cta-card-wrap ${look.className}`} style={look.style}>
            <div className="s-wrap"><div className="s-band s-cta-card"><div className="s-band-inner">{inner}</div></div></div>
          </section>
        );
      }
      return (
        <section id={b.id} className={`s-band s-cta-${layout} ${look.className}`} style={look.style}>
          <div className={`s-wrap s-band-inner ${img ? "s-cta-has-img" : ""}`}>
            {img ? <div className="stack gap-20">{inner}</div> : inner}
            {img && (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="s-cta-img" src={img} alt="" loading="lazy" />
            )}
          </div>
        </section>
      );
    }
    case "links":
      return (
        <Section b={b} ctx={ctx} fallback="Links" intro={false}>
          <ul className="s-links-list">
            {(props.items as { label?: string; url?: string }[]).map((it, i) => (
              <li key={i}>
                <a href={linkHref(it.url)} target={/^(mailto|tel):/i.test(it.url ?? "") ? undefined : "_blank"} rel="noreferrer" className="s-link-btn">
                  <span>{it.label}</span>
                  <ArrowUpRight size={18} strokeWidth={1.6} aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </Section>
      );
    case "pricing":
      return (
        <Section b={b} ctx={ctx} fallback="Prices">
          <ul className="s-prices">
            {(props.items as { name?: string; price?: string; note?: string }[]).map((it, i) => (
              <li key={i} className="s-price">
                <div className="stack gap-2">
                  <strong>{it.name}</strong>
                  {it.note && <span className="s-price-note">{it.note}</span>}
                </div>
                <span className="s-price-amount">{it.price}</span>
              </li>
            ))}
          </ul>
        </Section>
      );
    case "video": {
      const v = videoEmbed(str(props.url))!;
      return (
        <Section b={b} ctx={ctx} fallback="Watch" intro={false}>
          <div className={`s-video ${v.tall ? "s-video-tall" : ""}`}>
            <iframe src={v.src} title={str(props.title) ?? `Video from ${p.name}`} loading="lazy"
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          </div>
          {(str(props.body) || ctx.edit) && <Txt ctx={ctx} b={b} k="body" value={str(props.body)} placeholder="Add a caption" as="p" className="s-caption" multiline />}
        </Section>
      );
    }
    case "beforeafter":
      return (
        <Section b={b} ctx={ctx} fallback="Before and after" intro={false}>
          <BeforeAfter before={str(props.before)!} after={str(props.after)!} label={str(props.caption) ?? str(props.title) ?? "Before and after"} />
          {(str(props.caption) || ctx.edit) && <Txt ctx={ctx} b={b} k="caption" value={str(props.caption)} placeholder="Add a caption" as="p" className="s-caption" />}
        </Section>
      );
    case "countdown":
      return (
        <section id={b.id} className={`s-band s-countdown ${look.className}`} style={look.style} aria-labelledby={`${b.id}-h`}>
          <div className="s-wrap s-count-inner">
            <span id={`${b.id}-h`} className="s-h2-wrap"><Txt ctx={ctx} b={b} k="title" value={str(props.title)} fallback="Coming soon" as="h2" className="s-h2" /></span>
            {(str(props.body) || ctx.edit) && <Txt ctx={ctx} b={b} k="body" value={str(props.body)} placeholder="Add a line of text" as="p" multiline />}
            <Countdown until={str(props.until)!} doneText={str(props.doneText) ?? "It's here"} />
          </div>
        </section>
      );
    case "contact":
      return (
        <Section b={b} ctx={ctx} fallback={`Message ${p.name}`}>
          <SiteForm kind="contact" slug={slug} page={ctx.page} button={str(props.buttonLabel) ?? "Send"} preview={!!ctx.draft} />
        </Section>
      );
    case "signup":
      return (
        <section id={b.id} className={`s-band s-signup ${look.className}`} style={look.style} aria-labelledby={`${b.id}-h`}>
          <div className="s-wrap s-signup-inner">
            <div className="stack gap-8">
              <span id={`${b.id}-h`} className="s-h2-wrap"><Txt ctx={ctx} b={b} k="title" value={str(props.title)} fallback="Stay in the loop" as="h2" className="s-h2" /></span>
              {(str(props.body) || ctx.edit) && <Txt ctx={ctx} b={b} k="body" value={str(props.body)} placeholder="Say what people will get" as="p" multiline />}
            </div>
            <SiteForm kind="signup" slug={slug} page={ctx.page} button={str(props.buttonLabel) ?? "Sign up"} preview={!!ctx.draft} light />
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
  const layout = (["full", "minimal", "centered", "banner"] as const).find((l) => l === props.layout) ?? "split";
  const img = str(props.imageUrl) ?? p.coverUrl ?? p.photos?.[0];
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
      <Txt ctx={ctx} b={b} k="headline" value={str(props.headline)} fallback={p.tagline ?? p.name} as="h1" className="s-h1" />
      {(sub || ctx.edit) && <Txt ctx={ctx} b={b} k="subheadline" value={str(props.subheadline)} fallback={sub} placeholder="Add a line under the headline" as="p" className="s-sub" multiline />}
      {meta}
      <div className="s-btns">
        {ctx.cta && label && <Link href={ctx.cta.href} className="s-btn"><Txt ctx={ctx} b={b} k="buttonLabel" value={str(props.buttonLabel)} fallback={ctx.cta.label} /></Link>}
        <MoreButtons b={b} ctx={ctx} />
      </div>
    </div>
  );
  const look = blockLook(b);
  return (
    <section id={b.id} className={`s-hero s-hero-${layout} ${img ? "" : "s-hero-noimg"} ${look.className}`} style={look.style}>
      {layout === "full" && img && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="s-hero-bg" src={img} alt="" />
          <div className="s-hero-scrim" />
        </>
      )}
      {layout === "banner" && img && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="s-banner-img" src={img} alt={p.name ?? ""} />
      )}
      <div className="s-wrap s-hero-inner">
        {layout === "centered" && img && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="s-hero-avatar" src={img} alt={p.name ?? ""} />
        )}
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
