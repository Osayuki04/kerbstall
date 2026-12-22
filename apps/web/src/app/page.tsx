import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { BusinessCard, DropCard } from "@/components/explore/BusinessCard";
import { publicApi, unwrap } from "@/lib/server-api";

export const revalidate = 60;

export default async function Home() {
  const home = await unwrap(publicApi(60).GET("/v1/public/home", { params: { query: { country: "GB" } } })).catch(() => null);
  return (
    <>
      <SiteHeader />
      <main className="wide stack gap-24" style={{ paddingTop: 40, paddingBottom: 64 }}>
        <section className="stack gap-12" style={{ maxWidth: 640 }}>
          <h1 className="display">Book and order from the best people near you</h1>
          <p className="body muted">Braiders, barbers, nail techs and lash techs. Home cooks and bakers with this week&apos;s menu. Pay a deposit, get reminders, message them in one place.</p>
          <div className="row gap-12" style={{ marginTop: 8 }}>
            <Link href="/explore" className="btn btn-primary">
              Find someone
            </Link>
            <Link href="/dashboard" className="btn btn-secondary">
              I run a business
            </Link>
          </div>
        </section>

        {home?.categories?.length ? (
          <nav className="chips" aria-label="Categories">
            {home.categories.map((c) => (
              <Link key={c.key} className="chip" href={`/explore?category=${c.key}`}>
                {c.label}
              </Link>
            ))}
          </nav>
        ) : null}

        {home?.foodToday?.length ? (
          <section className="stack gap-12" aria-labelledby="food-today">
            <h2 id="food-today" className="title">Food today</h2>
            <div className="cards">{home.foodToday.map((d) => <DropCard key={d.dropId} d={d} />)}</div>
          </section>
        ) : null}

        {home?.topRated?.length ? (
          <section className="stack gap-12" aria-labelledby="top-rated">
            <h2 id="top-rated" className="title">Top rated</h2>
            <div className="cards">{home.topRated.map((b) => <BusinessCard key={b.id} b={b} />)}</div>
          </section>
        ) : null}
      </main>
    </>
  );
}
