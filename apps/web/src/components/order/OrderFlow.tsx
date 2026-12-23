"use client";

import { ArrowLeft, Minus, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ApiError, unwrap, type Schemas } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { money, time } from "@/lib/format";
import { locatePostcode } from "@/lib/geo";
import { useStoryRef } from "@/lib/useStoryRef";
import { AccountForm } from "@/components/AccountForm";
import { PaymentStep } from "@/components/PaymentStep";
import { PoweredBy } from "@/components/ui";

export interface OrderItem {
  productId: string;
  name: string;
  description?: string;
  photo?: string;
  price: number;
  left?: number | null;
  soldOut?: boolean;
}

interface Props {
  business: { id: string; name: string; slug: string; currency: string; showPoweredBy: boolean; country?: string };
  drop?: Schemas["DropServiceDropView"];
  items: OrderItem[];
  storyRef?: string;
  /** Item to put in the basket on arrival, for product links. */
  preselect?: string;
  heading: React.ReactNode;
}

type Step = "menu" | "details" | "signin" | "pay";

export function OrderFlow({ business, drop, items, storyRef, preselect, heading }: Props) {
  const router = useRouter();
  const { api, signedIn } = useAuth();
  const storyLinkId = useStoryRef(storyRef);
  const tz = "Europe/London";
  const [step, setStep] = useState<Step>("menu");
  const [cart, setCart] = useState<Record<string, number>>(preselect ? { [preselect]: 1 } : {});
  const openSlots = drop?.slots?.filter((s) => !s.full) ?? [];
  const [slotId, setSlotId] = useState<string | undefined>(openSlots[0]?.id);
  const [type, setType] = useState<"collection" | "delivery">("collection");
  const [address, setAddress] = useState({ line1: "", postcode: "" });
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Schemas["OrderServiceOrderResult"] | null>(null);
  const [following, setFollowing] = useState(false);
  const [afterSignIn, setAfterSignIn] = useState<"order" | "follow">("order");

  const lines = useMemo(() => Object.entries(cart).filter(([, q]) => q > 0), [cart]);
  const count = lines.reduce((n, [, q]) => n + q, 0);
  const subtotal = lines.reduce((sum, [id, q]) => sum + (items.find((i) => i.productId === id)?.price ?? 0) * q, 0);
  const deliveryFee = type === "delivery" ? (drop?.deliveryFee ?? 0) : 0;
  const closed = drop ? !drop.takingOrders : false;

  function change(id: string, delta: number) {
    const item = items.find((i) => i.productId === id);
    setCart((c) => {
      const next = Math.max(0, (c[id] ?? 0) + delta);
      const cap = item?.left ?? 99;
      return { ...c, [id]: Math.min(next, cap) };
    });
  }

  async function follow() {
    if (!signedIn) {
      setAfterSignIn("follow");
      return setStep("signin");
    }
    await unwrap(api.PUT("/v1/me/following/{businessId}", { params: { path: { businessId: business.id } } }));
    setFollowing(true);
  }

  async function place() {
    setBusy(true);
    setError(null);
    try {
      let addr: Record<string, unknown> | undefined;
      if (type === "delivery") {
        const where = await locatePostcode(address.postcode);
        if (!where) throw new Error("We could not find that postcode");
        addr = { line1: address.line1, postcode: where.postcode, lat: where.lat, lng: where.lng };
      }
      const r = await unwrap(
        api.POST("/v1/orders", {
          body: {
            businessId: business.id,
            dropId: drop?.id,
            slotId: type === "collection" ? slotId : undefined,
            type,
            // The API takes a free-form address map; the generated type cannot express that.
            address: addr as never,
            notes: notes || undefined,
            lines: lines.map(([productId, qty]) => ({ productId, qty })),
            source: storyRef ? "story_link" : "booking_page",
            storyLinkId,
          },
        }),
      );
      setResult(r);
      if (r.payment) setStep("pay");
      else router.push(`/orders/${r.order?.id}`);
    } catch (e) {
      setError(e instanceof ApiError || e instanceof Error ? e.message : "Your order did not go through");
      if (e instanceof ApiError && e.status === 401) setStep("signin");
    } finally {
      setBusy(false);
    }
  }

  if (step === "signin") {
    return (
      <div className="pad stack gap-16" style={{ paddingTop: 16, paddingBottom: 32 }}>
        <button className="icon-btn" onClick={() => setStep(afterSignIn === "follow" ? "menu" : "details")} aria-label="Back">
          <ArrowLeft size={20} strokeWidth={1.75} />
        </button>
        <AccountForm
          askPhone
          initialMode="sign-up"
          title="Your details"
          country={business.country}
          intro={afterSignIn === "follow" ? `Sign in or create a Kerbstall account to follow ${business.name} and hear when the next menu drops.` : `Sign in or create a Kerbstall account to order. ${business.name} sees your name and contact details for this order.`}
          onDone={() => {
            if (afterSignIn === "follow") {
              setStep("menu");
              void follow();
            } else {
              setStep("details");
              void place();
            }
          }}
        />
      </div>
    );
  }

  if (step === "pay" && result?.payment && result.order) {
    return (
      <div className="pad stack gap-16" style={{ paddingTop: 16, paddingBottom: 32 }}>
        <h2 className="title">Pay for your order</h2>
        <div className="card stack gap-4">
          <p className="heading">{result.order.summary}</p>
          <p className="small muted">
            {business.name}
            {result.order.slot?.start ? ` · ${time(result.order.slot.start, tz)}–${time(result.order.slot.end, tz)}` : ""}
          </p>
        </div>
        <p className="note">Your plates are held for 15 minutes while you pay.</p>
        <PaymentStep payment={result.payment} returnUrl={`/orders/${result.order.id}`} />
      </div>
    );
  }

  if (step === "details") {
    return (
      <div className="pad stack gap-16" style={{ paddingTop: 16, paddingBottom: 32 }}>
        <div className="row gap-12">
          <button className="icon-btn" onClick={() => setStep("menu")} aria-label="Back to menu">
            <ArrowLeft size={20} strokeWidth={1.75} />
          </button>
          <h2 className="heading grow" style={{ textAlign: "center", marginRight: 52 }}>Your order</h2>
        </div>
        <ul className="card list" style={{ listStyle: "none", margin: 0, paddingTop: 0, paddingBottom: 0 }}>
          {lines.map(([id, q]) => {
            const it = items.find((i) => i.productId === id)!;
            return (
              <li key={id} className="list-row">
                <span className="grow body">{q} × {it.name}</span>
                <span className="body">{money(it.price * q, business.currency)}</span>
              </li>
            );
          })}
        </ul>

        {drop?.deliveryEnabled && (
          <fieldset className="stack gap-8" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="small muted" style={{ marginBottom: 8 }}>How do you want it?</legend>
            <div className="row gap-8">
              <button type="button" className="chip" aria-pressed={type === "collection"} onClick={() => setType("collection")}>Collect</button>
              <button type="button" className="chip" aria-pressed={type === "delivery"} onClick={() => setType("delivery")}>
                Delivery {drop.deliveryFee ? `· ${money(drop.deliveryFee, business.currency)}` : ""}
              </button>
            </div>
          </fieldset>
        )}

        {type === "collection" && openSlots.length > 0 && (
          <fieldset className="stack gap-8" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="small muted" style={{ marginBottom: 8 }}>Collection time</legend>
            <div className="slots">
              {openSlots.map((s) => (
                <button key={s.id} type="button" className="slot" aria-pressed={slotId === s.id} onClick={() => setSlotId(s.id)}>
                  {time(s.start, tz)}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {type === "delivery" && (
          <div className="stack gap-12">
            <div className="field">
              <label htmlFor="line1">Address</label>
              <input id="line1" className="input" autoComplete="address-line1" value={address.line1} onChange={(e) => setAddress({ ...address, line1: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="postcode">Postcode</label>
              <input id="postcode" className="input" autoComplete="postal-code" value={address.postcode} onChange={(e) => setAddress({ ...address, postcode: e.target.value })} />
            </div>
          </div>
        )}

        <div className="field">
          <label htmlFor="notes">Note for {business.name} (optional)</label>
          <textarea id="notes" className="textarea" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Allergies, extra pepper, gate code" />
        </div>

        <div className="stack">
          <div className="sum"><span>Subtotal</span><span>{money(subtotal, business.currency)}</span></div>
          {deliveryFee > 0 && <div className="sum"><span>Delivery</span><span>{money(deliveryFee, business.currency)}</span></div>}
          <hr className="divider" style={{ margin: "6px 0" }} />
          <div className="sum strong"><span>Total</span><span>{money(subtotal + deliveryFee, business.currency)}</span></div>
        </div>

        {error && <p className="field-error" role="alert">{error}</p>}
        <button
          className="btn btn-primary btn-block"
          disabled={busy || count === 0 || (type === "delivery" && (!address.line1 || !address.postcode))}
          data-testid="checkout"
          onClick={() => {
            if (!signedIn) {
              setAfterSignIn("order");
              setStep("signin");
            } else void place();
          }}
        >
          {busy ? "Placing order" : `Continue to pay ${money(subtotal + deliveryFee, business.currency)}`}
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="pad stack gap-16" style={{ paddingTop: 16 }}>
        {heading}
        {items.length === 0 ? (
          <p className="body muted">Nothing on the menu right now. Follow to hear about the next one.</p>
        ) : (
          <ul className="list" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {items.map((it) => {
              const q = cart[it.productId] ?? 0;
              const out = it.soldOut || it.left === 0;
              return (
                <li key={it.productId} className="list-row" style={{ alignItems: "center" }}>
                  {it.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="thumb" src={it.photo} alt="" />
                  ) : (
                    <div className="thumb" />
                  )}
                  <div className="grow stack gap-4">
                    <span className="heading">{it.name}</span>
                    {it.description && <span className="small muted">{it.description}</span>}
                    <span className="row gap-8">
                      <strong>{money(it.price, business.currency)}</strong>
                      <span className={out ? "small faint" : "small green"}>{out ? "Sold out" : it.left != null ? `${it.left} left` : ""}</span>
                    </span>
                  </div>
                  {q > 0 ? (
                    <div className="stepper">
                      <button className="icon-btn" onClick={() => change(it.productId, -1)} aria-label={`One less ${it.name}`}>
                        <Minus size={18} strokeWidth={1.75} />
                      </button>
                      <span aria-live="polite">{q}</span>
                      <button className="icon-btn" onClick={() => change(it.productId, 1)} aria-label={`One more ${it.name}`} disabled={it.left != null && q >= it.left}>
                        <Plus size={18} strokeWidth={1.75} />
                      </button>
                    </div>
                  ) : (
                    <button className="icon-btn" onClick={() => change(it.productId, 1)} disabled={out || closed} aria-label={`Add ${it.name}`} data-testid="add">
                      <Plus size={20} strokeWidth={1.75} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <div className="row gap-12" style={{ paddingBottom: 24 }}>
          <button className="btn btn-secondary grow" onClick={follow} disabled={following}>
            {following ? "Following" : "Follow"}
          </button>
          <button className="btn btn-primary grow" disabled={count === 0 || closed} onClick={() => setStep("details")} data-testid="order-now">
            {closed ? "Orders closed" : count ? `Order now · ${money(subtotal, business.currency)}` : "Order now"}
          </button>
        </div>
      </div>
      <div className="spacer" />
      <div className="bottom-bar" style={{ paddingTop: 10 }}>
        <PoweredBy show={business.showPoweredBy} />
      </div>
    </>
  );
}
