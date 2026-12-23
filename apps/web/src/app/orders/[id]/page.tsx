"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Clock, MapPin } from "lucide-react";
import { unwrap } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { money, time, when } from "@/lib/format";
import { SignedIn } from "@/components/SignedIn";
import { ErrorState, Loading } from "@/components/ui";

const STEPS = ["paid", "preparing", "ready", "completed"] as const;
const LABEL: Record<string, string> = {
  pending_payment: "Waiting for payment",
  paid: "Order placed",
  preparing: "Being made",
  ready: "Ready to collect",
  out_for_delivery: "On the way",
  completed: "Collected",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

export default function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <main className="page on-bg">
      <SignedIn title="See your order" intro="Use the number you ordered with.">
        <Order id={id} />
      </SignedIn>
    </main>
  );
}

function Order({ id }: { id: string }) {
  const { api } = useAuth();
  const [cancelling, setCancelling] = useState(false);
  const q = useQuery({
    queryKey: ["order", id],
    queryFn: () => unwrap(api.GET("/v1/orders/{id}", { params: { path: { id } } })),
    refetchInterval: (query) => (["pending_payment", "paid", "preparing", "out_for_delivery"].includes(query.state.data?.status ?? "") ? 4000 : false),
  });
  if (q.isLoading) return <Loading label="Loading your order" />;
  if (q.isError || !q.data) return <ErrorState message="We could not load this order." retry={() => q.refetch()} />;
  const o = q.data;
  const tz = "Europe/London";
  const current = STEPS.indexOf(o.status as (typeof STEPS)[number]);

  async function cancel() {
    setCancelling(true);
    await unwrap(api.POST("/v1/orders/{id}/cancel", { params: { path: { id } } })).catch(() => undefined);
    await q.refetch();
    setCancelling(false);
  }

  return (
    <div className="pad stack gap-16" style={{ paddingTop: 24, paddingBottom: 40 }}>
      <div className="stack gap-8" aria-live="polite">
        {o.status === "pending_payment" ? (
          <Clock size={36} strokeWidth={1.75} color="var(--ink3)" aria-hidden="true" />
        ) : (
          <CheckCircle2 size={36} strokeWidth={1.75} color="var(--accent)" aria-hidden="true" />
        )}
        <h1 className="title" data-testid="order-status">{LABEL[o.status ?? ""] ?? o.status}</h1>
        <p className="body muted">
          Order {o.code} from {o.business?.name}
          {o.status === "pending_payment" ? ". This updates by itself once the payment goes through." : "."}
        </p>
      </div>

      {current >= 0 && (
        <ol className="row gap-4" style={{ listStyle: "none", padding: 0, margin: 0 }} aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s} className="grow stack gap-4">
              <span style={{ height: 4, borderRadius: 2, background: i <= current ? "var(--accent)" : "var(--line)" }} />
              <span className="caption" style={{ color: i <= current ? "var(--ink)" : "var(--ink3)" }}>{LABEL[s]}</span>
            </li>
          ))}
        </ol>
      )}

      <div className="card stack gap-12">
        {o.slot?.start && (
          <p className="row gap-8 body">
            <Clock size={18} strokeWidth={1.75} aria-hidden="true" />
            {o.type === "delivery" ? "Delivery" : "Collect"} {when(o.slot.start, tz)}–{time(o.slot.end, tz)}
          </p>
        )}
        {o.collectFrom?.address && o.type !== "delivery" && (
          <p className="row gap-8 body">
            <MapPin size={18} strokeWidth={1.75} aria-hidden="true" />
            {o.status === "ready" || o.status === "completed" ? o.collectFrom.address : o.collectFrom.areaLabel}
          </p>
        )}
        <hr className="divider" />
        {o.lines?.map((l) => (
          <div key={`${l.productId}-${l.name}`} className="sum" style={{ color: "var(--ink)" }}>
            <span>{l.qty} × {l.name}</span>
            <span>{money(l.total, o.currency)}</span>
          </div>
        ))}
        {o.deliveryFee ? <div className="sum"><span>Delivery</span><span>{money(o.deliveryFee, o.currency)}</span></div> : null}
        {o.discount ? <div className="sum"><span>Discount</span><span>-{money(o.discount, o.currency)}</span></div> : null}
        <div className="sum strong"><span>Total</span><span>{money(o.total, o.currency)}</span></div>
      </div>

      {o.business?.slug && (
        <Link className="btn btn-secondary btn-block" href={`/${o.business.slug}`}>
          Back to {o.business.name}
        </Link>
      )}
      {o.cancellable && (
        <button className="btn btn-danger btn-block" onClick={cancel} disabled={cancelling}>
          Cancel order
        </button>
      )}
    </div>
  );
}
