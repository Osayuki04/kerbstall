"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, Clock, MapPin } from "lucide-react";
import { unwrap } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { money, when } from "@/lib/format";
import { SignedIn } from "@/components/SignedIn";
import { PaymentStep } from "@/components/PaymentStep";
import { ErrorState, Loading } from "@/components/ui";

const LABEL: Record<string, string> = {
  held: "Waiting for payment",
  pending_payment: "Waiting for payment",
  confirmed: "You're booked",
  completed: "Done",
  cancelled: "Cancelled",
  no_show: "Missed",
};

export default function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <main className="page on-bg">
      <SignedIn title="See your booking" intro="Use the number you booked with.">
        <Booking id={id} />
      </SignedIn>
    </main>
  );
}

function Booking({ id }: { id: string }) {
  const { api } = useAuth();
  const [cancelling, setCancelling] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["booking", id],
    queryFn: () => unwrap(api.GET("/v1/bookings/{id}", { params: { path: { id } } })),
    refetchInterval: (query) => (["held", "pending_payment"].includes(query.state.data?.status ?? "") ? 3000 : false),
  });
  if (q.isLoading) return <Loading label="Loading your booking" />;
  if (q.isError || !q.data) return <ErrorState message="We could not load this booking." retry={() => q.refetch()} />;
  const b = q.data;
  const tz = b.business?.timezone ?? "Europe/London";

  async function cancel() {
    if (!window.confirm(b.freeCancelUntil && new Date(b.freeCancelUntil) > new Date() ? "Cancel this booking? Your deposit will be refunded." : "Cancel this booking? The deposit is not refunded this close to the time.")) return;
    setCancelling(true);
    try {
      const r = await unwrap(api.POST("/v1/bookings/{id}/cancel", { params: { path: { id } }, body: {} }));
      setMessage(r.refunded ? `Cancelled. ${money(r.refunded, b.currency)} is on its way back to you.` : "Cancelled.");
      await q.refetch();
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="pad stack gap-16" style={{ paddingTop: 24, paddingBottom: 40 }}>
      <div className="stack gap-8" aria-live="polite">
        <CalendarCheck size={36} strokeWidth={1.75} color={b.status === "confirmed" ? "var(--accent)" : "var(--ink3)"} aria-hidden="true" />
        <h1 className="title" data-testid="booking-status">{LABEL[b.status ?? ""] ?? b.status}</h1>
        <p className="body muted">{b.service?.name} with {b.staff?.name ?? b.business?.name}</p>
      </div>
      <div className="card stack gap-12">
        <p className="row gap-8 body"><Clock size={18} strokeWidth={1.75} aria-hidden="true" />{when(b.start, tz)}</p>
        {b.location && (
          <p className="row gap-8 body"><MapPin size={18} strokeWidth={1.75} aria-hidden="true" />{b.location.mobile ? "They come to you" : b.status === "confirmed" ? b.location.address : b.location.areaLabel}</p>
        )}
        <hr className="divider" />
        <div className="sum"><span>Price</span><span>{money(b.total, b.currency)}</span></div>
        <div className="sum"><span>Paid</span><span>{money(b.amountPaid, b.currency)}</span></div>
        {b.balanceDue ? <div className="sum strong"><span>Pay at appointment</span><span>{money(b.balanceDue, b.currency)}</span></div> : null}
      </div>
      {b.openPayment && ["held", "pending_payment"].includes(b.status ?? "") && (
        <PaymentStep payment={b.openPayment} returnUrl={`/bookings/${b.id}`} />
      )}
      {message && <p className="note" role="status">{message}</p>}
      {b.business?.slug && <Link className="btn btn-secondary btn-block" href={`/${b.business.slug}`}>Back to {b.business.name}</Link>}
      {b.canCancel && <button className="btn btn-danger btn-block" onClick={cancel} disabled={cancelling}>Cancel booking</button>}
    </div>
  );
}
