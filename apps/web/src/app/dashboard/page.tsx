"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { unwrap } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { money, time } from "@/lib/format";
import { isFood, useBusiness } from "@/components/dashboard/BusinessContext";
import { PageTitle } from "@/components/dashboard/Shell";
import { Avatar, Empty, ErrorState, ListSkeleton } from "@/components/ui";

export default function Today() {
  const { business } = useBusiness();
  const food = isFood(business);
  const greeting = new Date().getHours() < 12 ? "Good morning" : new Date().getHours() < 18 ? "Good afternoon" : "Good evening";
  return (
    <>
      <PageTitle title={greeting} sub={new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} />
      <div className="stack gap-24">
        {food ? <FoodToday /> : <ServiceToday />}
        <WeeklySummary />
      </div>
    </>
  );
}

function ServiceToday() {
  const { api } = useAuth();
  const { business } = useBusiness();
  const tz = business.timezone ?? "Europe/London";
  const q = useQuery({ queryKey: ["today", business.id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/today", { params: { path: { businessId: business.id! } } })), refetchInterval: 60_000 });
  if (q.isLoading) return <ListSkeleton />;
  if (q.isError || !q.data) return <ErrorState retry={() => q.refetch()} />;
  const d = q.data;
  return (
    <>
      <div className="figures">
        <div className="stat"><p className="small muted">Bookings today</p><p className="value">{d.bookings}</p></div>
        <div className="stat"><p className="small muted">Worth</p><p className="value">{money(d.value, d.currency)}</p></div>
        <div className="stat"><p className="small muted">Waiting for payment</p><p className="value">{d.awaitingPayment}</p></div>
      </div>
      <section className="stack gap-12" aria-labelledby="schedule">
        <h2 id="schedule" className="title">Schedule</h2>
        {!d.schedule?.length ? (
          <div className="panel"><Empty title="Nothing booked today" body="Share your booking link to fill the gaps." action={<Link className="btn btn-secondary btn-small" href="/dashboard/site">Share your link</Link>} /></div>
        ) : (
          <div className="list" style={{ borderTop: "1px solid var(--line)", borderBottom: "1px solid var(--line)" }}>
            {d.schedule.map((b) => (
              <div key={b.id} className="list-row">
                <span className="heading num" style={{ width: 72 }}>{time(b.start, tz)}</span>
                <Avatar name={b.customer?.name} size={36} />
                <div className="grow stack">
                  <span className="body" style={{ fontWeight: 600 }}>{b.customer?.name}</span>
                  <span className="small muted">{b.service?.name}{b.staff?.name ? ` · ${b.staff.name}` : ""}</span>
                </div>
                <span className={b.status === "confirmed" ? "badge" : "badge neutral"}>{b.status === "confirmed" ? "Confirmed" : b.status === "completed" ? "Done" : b.status?.replace("_", " ")}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function FoodToday() {
  const { api } = useAuth();
  const { business } = useBusiness();
  const q = useQuery({ queryKey: ["board", business.id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/orders/board", { params: { path: { businessId: business.id! } } })), refetchInterval: 15_000 });
  if (q.isLoading) return <ListSkeleton />;
  if (q.isError || !q.data) return <ErrorState retry={() => q.refetch()} />;
  const b = q.data;
  if (!b.drop) return <div className="panel"><Empty title="No menu is live" body="Post this week's menu from the Kerbstall app and share it to your story." /></div>;
  return (
    <>
      <div className="figures">
        <div className="stat"><p className="small muted">{b.drop.title}</p><p className="value">{b.drop.summary?.orders ?? 0} orders</p></div>
        <div className="stat"><p className="small muted">Plates sold</p><p className="value">{b.drop.summary?.platesSold ?? 0}</p></div>
        <div className="stat"><p className="small muted">Takings</p><p className="value">{money(b.drop.summary?.takings, b.drop.currency)}</p></div>
      </div>
      <div className="stack gap-8">
        <h2 className="title">Left to sell</h2>
        {b.itemsLeft?.map((i) => (
          <div key={i.productId} className="row between body"><span>{i.name}</span><span className={i.soldOut ? "badge danger" : "badge"}>{i.soldOut ? "Sold out" : `${i.qtyLeft} left`}</span></div>
        ))}
      </div>
      <Link className="btn btn-primary" href="/dashboard/orders" style={{ alignSelf: "flex-start" }}>Open the order board</Link>
    </>
  );
}

function WeeklySummary() {
  const { api } = useAuth();
  const { business } = useBusiness();
  const q = useQuery({ queryKey: ["summary", business.id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/assistant/summary", { params: { path: { businessId: business.id! } } })), retry: false });
  if (!q.data?.headline) return null;
  return (
    <section className="panel stack gap-8" aria-labelledby="week">
      <h2 id="week" className="title row gap-8"><Sparkles size={18} strokeWidth={1.6} aria-hidden="true" /> {q.data.headline}</h2>
      <p className="body muted" style={{ whiteSpace: "pre-line" }}>{q.data.body}</p>
    </section>
  );
}
