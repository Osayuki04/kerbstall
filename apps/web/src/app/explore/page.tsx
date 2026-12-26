import Link from "next/link";
import type { Metadata } from "next";
import type { Schemas } from "@plug/api-client";
import { SiteHeader } from "@/components/SiteHeader";
import { BusinessCard } from "@/components/explore/BusinessCard";
import { Empty } from "@/components/ui";
import { publicApi, unwrap } from "@/lib/server-api";
import { CAMPUSES, campusByKey } from "@/lib/campuses";
import "../explore.css";

type Search = { q?: string; category?: string; campus?: string; sort?: string; today?: string; mobile?: string; cursor?: string };
type Card = Schemas["SearchServiceCard"];

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const s = await searchParams;
  const campus = campusByKey(s.campus);
  const what = s.q ?? s.category?.replace(/[-_]/g, " ");
  const where = campus ? ` near ${campus.name}` : "";
  return { title: what ? `${what[0]!.toUpperCase()}${what.slice(1)}${where}` : `Student businesses${where}` };
}

const SORTS = [
  { key: "recommended", label: "Recommended" },
  { key: "distance", label: "Nearest" },
  { key: "rating", label: "Top rated" },
  { key: "price", label: "Lowest price" },
];

function href(s: Search, patch: Partial<Search>) {
  const next = { ...s, ...patch, cursor: patch.cursor };
  const qs = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]);
  return `/explore${qs.size ? `?${qs}` : ""}`;
}

function Row({ title, more, items }: { title: string; more?: string; items: Card[] }) {
  if (!items.length) return null;
  return (
    <section className="xp-section">
      <div className="xp-section-head">
        <h2>{title}</h2>
        {more && <Link href={more}>See all</Link>}
      </div>
      <div className="xp-row">{items.map((b) => <BusinessCard key={b.id} b={b} />)}</div>
    </section>
  );
}

export default async function Explore({ searchParams }: { searchParams: Promise<Search> }) {
  const s = await searchParams;
  const campus = campusByKey(s.campus);
  const near = campus ? { lat: campus.lat, lng: campus.lng, radiusKm: campus.radiusKm } : {};
  const browsing = !s.q && !s.category && !s.today && !s.mobile && !s.sort && !s.cursor;
  const api = publicApi(30);
  const search = (query: Record<string, unknown>) =>
    unwrap(api.GET("/v1/public/search", { params: { query: { country: "GB", ...near, ...query } } }));

  const [categories, everyone, results, today] = await Promise.all([
    unwrap(api.GET("/v1/public/categories")).catch(() => []),
    search({ limit: 60 }),
    browsing
      ? null
      : search({
          q: s.q,
          category: s.category,
          sort: s.sort,
          today: s.today === "1" ? true : undefined,
          mobile: s.mobile === "1" ? true : undefined,
          cursor: s.cursor,
          limit: 24,
        }),
    browsing ? search({ today: true, limit: 12 }) : null,
  ]);

  const all = everyone.results ?? [];
  // Only categories somebody here actually offers, busiest first, each shown with one of its businesses' photos.
  const labels = new Map(categories.map((c) => [c.key!, c.label!]));
  const tally = new Map<string, Card[]>();
  for (const b of all) for (const key of b.categories ?? []) tally.set(key, [...(tally.get(key) ?? []), b]);
  const used = new Set<string>();
  const cats = [...tally.entries()]
    .filter(([key]) => labels.has(key))
    .sort((a, b) => b[1].length - a[1].length)
    .map(([key, list]) => {
      // Each tile gets a photo no other tile is using, so Cakes and Baking don't show the same cupcakes.
      const photo = list.map((b) => b.coverUrl).find((u) => u && !used.has(u)) ?? list[0]?.coverUrl;
      if (photo) used.add(photo);
      return { key, label: labels.get(key)!, photo };
    });

  const topRated = all.filter((b) => (b.ratingCount ?? 0) > 0).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).slice(0, 10);
  const orderIn = all.filter((b) => b.type === "food" || b.type === "products");
  const where = campus ? `near ${campus.name}` : "at universities across the UK";

  return (
    <>
      <SiteHeader q={s.q} />
      <main className="xp">
        <section className="wide xp-top">
          <h1>{s.q ? `“${s.q}”` : campus ? campus.city : "Student businesses"}</h1>
          <p className="xp-sub">
            {s.q ? `Results ${where}.` : `Book, order and shop from students ${where}.`}
          </p>
          <nav className="xp-campus" aria-label="Campus">
            <Link href={href(s, { campus: undefined })} aria-current={!campus ? "page" : undefined}>All campuses</Link>
            {CAMPUSES.map((c) => (
              <Link key={c.key} href={href(s, { campus: c.key })} aria-current={campus?.key === c.key ? "page" : undefined} title={c.name}>
                {c.city}
              </Link>
            ))}
          </nav>
        </section>

        {cats.length > 1 && (
          <nav className="wide xp-cats" aria-label="Categories">
            <Link href={href(s, { category: undefined })} className="xp-cat all" aria-current={!s.category ? "page" : undefined}>
              <span className="xp-cat-photo"><span>All</span></span>
              <span className="xp-cat-label">Everything</span>
            </Link>
            {cats.map((c) => (
              <Link key={c.key} href={href(s, { category: c.key })} className="xp-cat" aria-current={s.category === c.key ? "page" : undefined}>
                <span className="xp-cat-photo">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {c.photo && <img src={c.photo} alt="" loading="lazy" />}
                </span>
                <span className="xp-cat-label">{c.label}</span>
              </Link>
            ))}
          </nav>
        )}

        <div className="wide xp-filters">
          <div className="xp-toggles">
            <Link href={href(s, { today: s.today === "1" ? undefined : "1" })} aria-pressed={s.today === "1"}>Free today</Link>
            <Link href={href(s, { mobile: s.mobile === "1" ? undefined : "1" })} aria-pressed={s.mobile === "1"}>Comes to you</Link>
          </div>
          <div className="xp-sorts" aria-label="Sort">
            {SORTS.filter((o) => o.key !== "distance" || campus).map((o) => (
              <Link key={o.key} href={href(s, { sort: o.key === "recommended" ? undefined : o.key })} aria-current={(s.sort ?? "recommended") === o.key ? "true" : undefined}>
                {o.label}
              </Link>
            ))}
          </div>
        </div>

        {browsing ? (
          <div className="wide">
            <Row title="Free today" more={href(s, { today: "1" })} items={today?.results ?? []} />
            <Row title="Top rated" more={href(s, { sort: "rating" })} items={topRated} />
            <Row title="Food and shops" items={orderIn} />
            <section className="xp-section">
              <div className="xp-section-head">
                <h2>Everyone {campus ? `near ${campus.city}` : "on Kerbstall"}</h2>
              </div>
              {all.length ? (
                <div className="xp-grid">{all.map((b) => <BusinessCard key={b.id} b={b} />)}</div>
              ) : (
                <Empty title={`Nobody near ${campus?.city ?? "here"} yet`} body="Be the first student business on this campus." action={<Link className="btn btn-primary btn-small" href="/start/setup">List your business</Link>} />
              )}
            </section>
          </div>
        ) : (
          <div className="wide xp-section">
            <p className="xp-count" aria-live="polite">{results?.summary}</p>
            {results?.results?.length ? (
              <div className="xp-grid">{results.results.map((b) => <BusinessCard key={b.id} b={b} />)}</div>
            ) : (
              <Empty title="Nobody matches that yet" body="Try another word, another campus, or turn off a filter." action={<Link className="btn btn-secondary btn-small" href={campus ? `/explore?campus=${campus.key}` : "/explore"}>Clear filters</Link>} />
            )}
            {results?.nextCursor && (
              <Link className="btn btn-secondary xp-more" href={href(s, { cursor: results.nextCursor })}>
                Show more
              </Link>
            )}
          </div>
        )}

        <section className="wide">
          <div className="xp-band">
            <div>
              <h2>Run a business at uni?</h2>
              <p>Get your own page here, your own website, bookings and payments. Free to start.</p>
            </div>
            <Link href="/start" className="btn btn-primary">List your business</Link>
          </div>
        </section>
      </main>
    </>
  );
}
