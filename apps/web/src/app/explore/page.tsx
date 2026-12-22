import Link from "next/link";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { BusinessCard } from "@/components/explore/BusinessCard";
import { Empty } from "@/components/ui";
import { publicApi, unwrap } from "@/lib/server-api";

type Search = { q?: string; category?: string; type?: string; sort?: string; today?: string; mobile?: string; cursor?: string; lat?: string; lng?: string };

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const s = await searchParams;
  const what = s.q ?? s.category?.replace(/-/g, " ");
  return { title: what ? `${what[0]!.toUpperCase()}${what.slice(1)} near you` : "Explore local businesses" };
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

export default async function Explore({ searchParams }: { searchParams: Promise<Search> }) {
  const s = await searchParams;
  const api = publicApi(30);
  const [categories, results] = await Promise.all([
    unwrap(api.GET("/v1/public/categories")).catch(() => []),
    unwrap(
      api.GET("/v1/public/search", {
        params: {
          query: {
            q: s.q,
            category: s.category,
            type: s.type,
            sort: s.sort,
            today: s.today === "1" ? true : undefined,
            mobile: s.mobile === "1" ? true : undefined,
            lat: s.lat ? Number(s.lat) : undefined,
            lng: s.lng ? Number(s.lng) : undefined,
            country: "GB",
            cursor: s.cursor,
            limit: 24,
          },
        },
      }),
    ),
  ]);

  return (
    <>
      <SiteHeader q={s.q} />
      <main className="wide stack gap-16" style={{ paddingTop: 24, paddingBottom: 64 }}>
        <nav className="chips" aria-label="Categories">
          <Link className="chip" aria-pressed={!s.category} href={href(s, { category: undefined })}>
            All
          </Link>
          {categories.map((c) => (
            <Link key={c.key} className="chip" aria-pressed={s.category === c.key} href={href(s, { category: c.key })}>
              {c.label}
            </Link>
          ))}
        </nav>
        <div className="row gap-8" style={{ flexWrap: "wrap" }}>
          <Link className="chip" aria-pressed={s.today === "1"} href={href(s, { today: s.today === "1" ? undefined : "1" })}>
            Available today
          </Link>
          <Link className="chip" aria-pressed={s.mobile === "1"} href={href(s, { mobile: s.mobile === "1" ? undefined : "1" })}>
            Comes to you
          </Link>
          <span className="spacer" />
          {SORTS.map((o) => (
            <Link key={o.key} className="chip" aria-pressed={(s.sort ?? "recommended") === o.key} href={href(s, { sort: o.key })}>
              {o.label}
            </Link>
          ))}
        </div>
        <p className="small muted" aria-live="polite">
          {results.summary}
        </p>
        {results.results?.length ? (
          <div className="cards">{results.results.map((b) => <BusinessCard key={b.id} b={b} />)}</div>
        ) : (
          <Empty title="Nobody matches that yet" body="Try another word, or turn off a filter." action={<Link className="btn btn-secondary btn-small" href="/explore">Clear filters</Link>} />
        )}
        {results.nextCursor && (
          <Link className="btn btn-secondary" style={{ alignSelf: "center" }} href={href(s, { cursor: results.nextCursor })}>
            Show more
          </Link>
        )}
      </main>
    </>
  );
}
