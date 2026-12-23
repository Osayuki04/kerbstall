"use client";

import { ArrowLeft, Info } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ApiError, unwrap, type Schemas } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { dayLabel, duration, money, time, when } from "@/lib/format";
import { useStoryRef } from "@/lib/useStoryRef";
import { AccountForm } from "@/components/AccountForm";
import { PaymentStep } from "@/components/PaymentStep";
import { Empty, ErrorState, Loading, PoweredBy, Ticket } from "@/components/ui";

interface Props {
  business: { id: string; name: string; slug: string; country?: string; showPoweredBy: boolean; freeCancelHours?: number; cashAccepted?: boolean };
  service: Schemas["ProfileServiceServiceItem"];
  storyRef?: string;
}

type Step = "time" | "signin" | "confirm" | "pay";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function BookingFlow({ business, service, storyRef }: Props) {
  const { api, signedIn } = useAuth();
  const storyLinkId = useStoryRef(storyRef);
  const [step, setStep] = useState<Step>("time");
  const [staffId, setStaffId] = useState<string | undefined>();
  const [date, setDate] = useState<string | undefined>();
  const [slot, setSlot] = useState<Schemas["BookingViewsSlot"] | undefined>();
  const [notes, setNotes] = useState("");
  const [payInPerson, setPayInPerson] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Schemas["BookingViewsBookingResult"] | null>(null);

  const availability = useQuery({
    queryKey: ["availability", service.id, staffId],
    queryFn: () =>
      unwrap(
        api.GET("/v1/businesses/{businessId}/availability", {
          params: { path: { businessId: business.id }, query: { serviceId: service.id!, staffId, from: today(), days: 21 } },
        }),
      ),
  });
  const tz = availability.data?.timezone ?? "Europe/London";
  const days = useMemo(() => availability.data?.days ?? [], [availability.data]);
  const selectedDay = days.find((d) => d.date === date) ?? days.find((d) => d.slots?.length);

  const quote = useQuery({
    queryKey: ["quote", service.id, payInPerson],
    enabled: step === "confirm",
    queryFn: () => unwrap(api.POST("/v1/bookings/quote", { body: { businessId: business.id, serviceId: service.id!, payInPerson } })),
  });

  async function book() {
    if (!slot?.start) return;
    setBusy(true);
    setError(null);
    try {
      const r = await unwrap(
        api.POST("/v1/bookings", {
          body: {
            businessId: business.id,
            serviceId: service.id!,
            staffId: staffId ?? slot.staffIds?.[0],
            start: slot.start,
            notes: notes || undefined,
            payInPerson,
            source: storyRef ? "story_link" : "booking_page",
            storyLinkId,
          },
        }),
      );
      setResult(r);
      if (r.payment) setStep("pay");
      else window.location.assign(`/bookings/${r.booking?.id}`);
    } catch (e) {
      if (e instanceof ApiError && e.code === "slot-taken") {
        setError("Someone just took that time. Pick another.");
        setSlot(undefined);
        setStep("time");
        void availability.refetch();
      } else setError(e instanceof Error ? e.message : "Your booking did not go through");
    } finally {
      setBusy(false);
    }
  }

  if (step === "signin") {
    return (
      <div className="pad stack gap-16" style={{ paddingTop: 16, paddingBottom: 32 }}>
        <button className="icon-btn" onClick={() => setStep("time")} aria-label="Back">
          <ArrowLeft size={20} strokeWidth={1.75} />
        </button>
        <AccountForm askPhone initialMode="sign-up" country={business.country} title="Your details" intro={`Sign in or create a Kerbstall account to book. ${business.name} sees your name and contact details for this booking.`} onDone={() => setStep("confirm")} />
      </div>
    );
  }

  if (step === "pay" && result?.payment && result.booking) {
    return (
      <div className="pad stack gap-16" style={{ paddingTop: 16, paddingBottom: 32 }}>
        <h2 className="title">Pay to confirm</h2>
        <Summary service={service} business={business} start={result.booking.start} tz={tz} />
        <p className="note">We hold this time for 10 minutes while you pay.</p>
        <PaymentStep payment={result.payment} returnUrl={`/bookings/${result.booking.id}`} label={`Pay ${money(result.payment.amount, result.payment.currency)} ${result.payment.purpose === "deposit" ? "deposit" : ""}`.trim()} />
      </div>
    );
  }

  if (step === "confirm" && slot?.start) {
    const q = quote.data;
    return (
      <div className="stack" style={{ minHeight: "100%", background: "var(--bg)", flex: 1 }}>
        <div className="pad stack gap-16" style={{ paddingTop: 16, paddingBottom: 24 }}>
          <div className="row">
            <button className="icon-btn" onClick={() => setStep("time")} aria-label="Back">
              <ArrowLeft size={20} strokeWidth={1.75} />
            </button>
            <h2 className="heading grow" style={{ textAlign: "center", marginRight: 40 }}>Confirm booking</h2>
          </div>
          <Summary service={service} business={business} start={slot.start} tz={tz} />
          {quote.isLoading && <Loading label="Working out the price" />}
          {quote.isError && <ErrorState retry={() => quote.refetch()} />}
          {q && (
            <div className="stack">
              <div className="sum"><span>Service</span><span>{money(q.price, q.currency)}</span></div>
              {q.discount ? <div className="sum"><span>{q.discountLabel ?? "Discount"}</span><span>-{money(q.discount, q.currency)}</span></div> : null}
              <hr className="divider" style={{ margin: "8px 0" }} />
              <div className="sum strong"><span>Pay now{q.deposit && q.dueNow === q.deposit ? " (deposit)" : ""}</span><span>{money(q.dueNow, q.currency)}</span></div>
              {(q.total ?? 0) - (q.dueNow ?? 0) > 0 && <div className="sum"><span>Pay at appointment</span><span>{money((q.total ?? 0) - (q.dueNow ?? 0), q.currency)}</span></div>}
            </div>
          )}
          {business.cashAccepted && (
            <label className="row gap-8 small">
              <input type="checkbox" checked={payInPerson} onChange={(e) => setPayInPerson(e.target.checked)} />
              Pay in person instead
            </label>
          )}
          <div className="field">
            <label htmlFor="notes">Anything {business.name} should know? (optional)</label>
            <textarea id="notes" className="textarea" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <p className="note">
            <Info size={16} strokeWidth={1.6} aria-hidden="true" />
            {business.freeCancelHours
              ? `Free cancellation until ${business.freeCancelHours} hours before. After that the deposit is non-refundable.`
              : "Deposits are non-refundable."}
          </p>
          {error && <p className="field-error" role="alert">{error}</p>}
        </div>
        <div className="spacer" />
        <Ticket label={q?.dueNow ? (q.deposit && q.dueNow === q.deposit ? "Deposit now" : "Total now") : "Nothing to pay now"} total={q ? money(q.dueNow ?? 0, q.currency) : "…"}>
          <button className="btn btn-inverse" onClick={book} disabled={busy || !q} aria-busy={busy} data-testid="book">
            {busy ? "Booking" : q?.dueNow ? "Pay" : "Confirm"}
          </button>
        </Ticket>
      </div>
    );
  }

  const staff = availability.data?.staff ?? [];
  return (
    <>
      <div className="pad stack gap-16" style={{ paddingTop: 16, paddingBottom: 24 }}>
        <div className="stack gap-4">
          {storyRef && <p className="badge outline" style={{ alignSelf: "flex-start", marginBottom: 8 }}>You came from {business.name}&apos;s story</p>}
          <h1 className="display">{service.name}</h1>
          <p className="small muted">
            {duration(service.durationMin)} · {service.priceFrom ? "from " : ""}
            {money(service.price, service.currency)}
            {service.deposit ? ` · ${money(service.deposit, service.currency)} deposit` : ""}
          </p>
          {service.description && <p className="body muted">{service.description}</p>}
        </div>

        {staff.length > 1 && (
          <div className="chips" role="group" aria-label="Who">
            <button className="chip" aria-pressed={!staffId} onClick={() => { setStaffId(undefined); setSlot(undefined); }}>Anyone</button>
            {staff.map((s) => (
              <button key={s.id} className="chip" aria-pressed={staffId === s.id} onClick={() => { setStaffId(s.id); setSlot(undefined); }}>{s.name}</button>
            ))}
          </div>
        )}

        {availability.isLoading && <Loading label="Finding free times" />}
        {availability.isError && <ErrorState retry={() => availability.refetch()} />}
        {availability.data && !days.some((d) => d.slots?.length) && (
          <Empty title="No free times in the next three weeks" body={`Message ${business.name} and they may fit you in.`} />
        )}
        {days.some((d) => d.slots?.length) && (
          <>
            <div className="days" role="group" aria-label="Day">
              {days.map((d) => {
                const l = dayLabel(d.date!, tz);
                const has = (d.slots?.length ?? 0) > 0;
                return (
                  <button key={d.date} className="day" disabled={!has} aria-pressed={selectedDay?.date === d.date} onClick={() => { setDate(d.date); setSlot(undefined); }} aria-label={`${l.weekday} ${l.day} ${l.month}${has ? "" : ", fully booked"}`}>
                    <span className="caption">{l.weekday}</span>
                    <span className="heading">{l.day}</span>
                  </button>
                );
              })}
            </div>
            <div className="slots" role="group" aria-label="Time">
              {selectedDay?.slots?.map((s) => (
                <button key={s.start} className="slot" aria-pressed={slot?.start === s.start} onClick={() => setSlot(s)} data-testid="slot">
                  {time(s.start, tz)}
                </button>
              ))}
            </div>
          </>
        )}
        {error && <p className="field-error" role="alert">{error}</p>}
      </div>
      <div className="spacer" />
      <Ticket label={slot ? when(slot.start, tz) : "Pick a time"} total={`${service.priceFrom ? "from " : ""}${money(service.price, service.currency)}`}>
        <button className="btn btn-inverse" disabled={!slot} onClick={() => setStep(signedIn ? "confirm" : "signin")} data-testid="continue">
          Continue
        </button>
      </Ticket>
      <div style={{ paddingBottom: 16 }}><PoweredBy show={business.showPoweredBy} /></div>
    </>
  );
}

function Summary({ service, business, start, tz }: { service: Schemas["ProfileServiceServiceItem"]; business: { name: string }; start?: string; tz: string }) {
  return (
    <div className="card row gap-12">
      {service.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="thumb" src={service.photo} alt="" style={{ width: 64, height: 64 }} />
      ) : null}
      <div className="stack gap-4 grow">
        <span className="heading">{service.name}</span>
        <span className="small muted">{business.name}</span>
        <span className="small num" style={{ fontWeight: 600 }}>{when(start, tz)}</span>
      </div>
    </div>
  );
}
