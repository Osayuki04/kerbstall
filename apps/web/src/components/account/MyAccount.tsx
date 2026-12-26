"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { unwrap, type Schemas } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { money, when } from "@/lib/format";
import { SignedIn } from "@/components/SignedIn";
import { BusinessCard } from "@/components/explore/BusinessCard";
import { Empty, ListSkeleton } from "@/components/ui";

type Booking = Schemas["BookingViewsBookingView"];
type Order = Schemas["OrderViewsOrderView"];
type Card = Schemas["SearchServiceCard"];
type Purchase = Schemas["PromotionServicePurchaseView"];

const TABS = [
  { key: "bookings", label: "Bookings" },
  { key: "orders", label: "Orders" },
  { key: "saved", label: "Saved" },
  { key: "packages", label: "Packages" },
] as const;
type Tab = (typeof TABS)[number]["key"];

const BOOKING_STATUS: Record<string, string> = {
  held: "Held for you",
  pending_payment: "Waiting for payment",
  confirmed: "Confirmed",
  completed: "Done",
  no_show: "Missed",
  cancelled: "Cancelled",
};
const ORDER_STATUS: Record<string, string> = {
  pending_payment: "Waiting for payment",
  paid: "Paid",
  preparing: "Being made",
  ready: "Ready to collect",
  out_for_delivery: "On its way",
  completed: "Collected",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

/** A customer's own corner of Kerbstall: what they have booked and ordered, who they saved, and packages they bought. */
export function MyAccount() {
  return (
    <SignedIn title="Sign in to see your bookings" intro="Your bookings, orders and saved businesses, all in one place.">
      <Account />
    </SignedIn>
  );
}

function Account() {
  const { me } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const tab = (TABS.find((t) => t.key === params.get("tab"))?.key ?? "bookings") as Tab;
  const first = (me?.name ?? me?.username ?? "").split(" ")[0];

  return (
    <main className="wide me">
      <header className="me-head">
        <h1>{first ? `Hi, ${first}` : "Your Kerbstall"}</h1>
        <p>Everything you have booked, ordered and saved.</p>
      </header>
      <nav className="me-tabs" aria-label="Your account">
        {TABS.map((t) => (
          <button key={t.key} type="button" aria-current={tab === t.key ? "page" : undefined} onClick={() => router.replace(t.key === "bookings" ? "/me" : `/me?tab=${t.key}`, { scroll: false })}>
            {t.label}
          </button>
        ))}
      </nav>
      {tab === "bookings" && <Bookings />}
      {tab === "orders" && <Orders />}
      {tab === "saved" && <Saved />}
      {tab === "packages" && <Packages />}
    </main>
  );
}

function useLoad<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setData(null);
    load()
      .then((d) => live && setData(d))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { data, failed };
}

function Bookings() {
  const { api } = useAuth();
  const [when_, setWhen] = useState<"upcoming" | "past">("upcoming");
  const [picked, setPicked] = useState(false);
  const { data, failed } = useLoad(() => unwrap(api.GET("/v1/bookings", { params: { query: { when: when_ } } })), [when_]);
  // Nothing coming up: open on past bookings instead of an empty list, unless they chose Coming up themselves.
  useEffect(() => {
    if (!picked && when_ === "upcoming" && data && data.length === 0) setWhen("past");
  }, [data, picked, when_]);
  return (
    <section className="me-section">
      <div className="me-switch" role="tablist" aria-label="Which bookings">
        {(["upcoming", "past"] as const).map((w) => (
          <button key={w} type="button" role="tab" aria-selected={when_ === w} onClick={() => { setPicked(true); setWhen(w); }}>
            {w === "upcoming" ? "Coming up" : "Past"}
          </button>
        ))}
      </div>
      {failed ? (
        <Empty title="Couldn’t load your bookings" body="Check your connection and try again." />
      ) : !data ? (
        <ListSkeleton rows={3} />
      ) : data.length ? (
        <ul className="me-list">{data.map((b) => <BookingRow key={b.id} b={b} />)}</ul>
      ) : (
        <Empty
          title={when_ === "upcoming" ? "Nothing booked yet" : "No past bookings"}
          body="Find a barber, braider, tutor or nail tech near you."
          action={<Link className="btn btn-primary btn-small" href="/explore">Explore</Link>}
        />
      )}
    </section>
  );
}

function BookingRow({ b }: { b: Booking }) {
  return (
    <li>
      <Link href={`/bookings/${b.id}`} className="me-row">
        <span className="me-thumb">
          {b.business?.coverUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={b.business.coverUrl} alt="" loading="lazy" />
          )}
        </span>
        <span className="me-row-copy">
          <span className="me-row-title">{b.service?.name}</span>
          <span className="me-row-sub">{b.business?.name} · {when(b.start, b.business?.timezone)}</span>
          {!!b.balanceDue && b.status === "confirmed" && <span className="me-row-sub">{money(b.balanceDue, b.currency)} to pay on the day</span>}
        </span>
        <span className="me-row-end">
          <span className={`me-status s-${b.status}`}>{BOOKING_STATUS[b.status ?? ""] ?? b.status}</span>
          <span className="num">{money(b.total ?? b.price, b.currency)}</span>
        </span>
      </Link>
    </li>
  );
}

function Orders() {
  const { api } = useAuth();
  const { data, failed } = useLoad(() => unwrap(api.GET("/v1/orders")));
  if (failed) return <Empty title="Couldn’t load your orders" body="Check your connection and try again." />;
  if (!data) return <ListSkeleton rows={3} />;
  if (!data.length)
    return (
      <section className="me-section">
        <Empty title="No orders yet" body="Order meal prep, cakes, clothes and more from students near you." action={<Link className="btn btn-primary btn-small" href="/explore">Explore</Link>} />
      </section>
    );
  return (
    <section className="me-section">
      <ul className="me-list">{data.map((o) => <OrderRow key={o.id} o={o} />)}</ul>
    </section>
  );
}

function OrderRow({ o }: { o: Order }) {
  return (
    <li>
      <Link href={`/orders/${o.id}`} className="me-row">
        <span className="me-thumb">
          {o.business?.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={o.business.logoUrl} alt="" loading="lazy" />
          ) : (
            <span className="me-initial">{o.business?.name?.[0]}</span>
          )}
        </span>
        <span className="me-row-copy">
          <span className="me-row-title">{o.business?.name}</span>
          <span className="me-row-sub">{o.summary ?? o.lines?.map((l) => l.name).join(", ")}</span>
          <span className="me-row-sub">{[o.number && `Order ${o.number}`, when(o.createdAt)].filter(Boolean).join(" · ")}</span>
        </span>
        <span className="me-row-end">
          <span className={`me-status s-${o.status}`}>{ORDER_STATUS[o.status ?? ""] ?? o.status}</span>
          <span className="num">{money(o.total, o.currency)}</span>
        </span>
      </Link>
    </li>
  );
}

function Saved() {
  const { api } = useAuth();
  const { data, failed } = useLoad(() => unwrap(api.GET("/v1/me/saved", { params: { query: {} } })));
  if (failed) return <Empty title="Couldn’t load your saved businesses" body="Check your connection and try again." />;
  if (!data) return <ListSkeleton rows={3} />;
  const groups = Object.entries(data as Record<string, Card[]>).filter(([, list]) => list.length);
  if (!groups.length)
    return (
      <section className="me-section">
        <Empty title="Nothing saved yet" body="Tap Save or Follow on a business to keep it here." action={<Link className="btn btn-primary btn-small" href="/explore">Explore</Link>} />
      </section>
    );
  return (
    <>
      {groups.map(([key, list]) => (
        <section key={key} className="me-section">
          <h2>{key === "following" ? "Following" : key === "saved" ? "Saved" : key[0]!.toUpperCase() + key.slice(1)}</h2>
          <div className="xp-grid">{list.map((b) => <BusinessCard key={b.id} b={b} />)}</div>
        </section>
      ))}
    </>
  );
}

function Packages() {
  const { api } = useAuth();
  const { data, failed } = useLoad(() => unwrap(api.GET("/v1/me/packages")));
  if (failed) return <Empty title="Couldn’t load your packages" body="Check your connection and try again." />;
  if (!data) return <ListSkeleton rows={2} />;
  if (!data.length)
    return (
      <section className="me-section">
        <Empty title="No packages yet" body="Session packs save money when you book the same thing often." />
      </section>
    );
  return (
    <section className="me-section">
      <ul className="me-list">
        {data.map((p: Purchase) => (
          <li key={p.id} className="me-row">
            <span className="me-row-copy">
              <span className="me-row-title">{p.pkg?.name}</span>
              <span className="me-row-sub">
                {[p.pkg?.serviceName, p.expiresAt && `Use by ${new Date(p.expiresAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`].filter(Boolean).join(" · ")}
              </span>
            </span>
            <span className="me-row-end">
              <span className="me-big num">{p.sessionsLeft}</span>
              <span className="me-row-sub">{p.sessionsLeft === 1 ? "session left" : "sessions left"}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
