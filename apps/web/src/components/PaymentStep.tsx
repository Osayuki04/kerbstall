"use client";

import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { Lock } from "lucide-react";
import { useState } from "react";
import type { Schemas } from "@plug/api-client";
import { config } from "@/lib/config";
import { money } from "@/lib/format";

type Payment = Schemas["PaymentServicePaymentView"];

let stripePromise: Promise<Stripe | null> | null = null;
const getStripe = () => (stripePromise ??= loadStripe(config.stripeKey));

/**
 * Takes the payment the API created and lets the customer pay it.
 * Paystack and Flutterwave hand back a hosted checkout page; Stripe hands back a client secret for Elements
 * (card, Apple Pay, Google Pay and Pay by Bank). The order or booking only changes once the provider's webhook arrives.
 */
export function PaymentStep({ payment, returnUrl, label }: { payment: Payment; returnUrl: string; label?: string }) {
  const amount = money(payment.amount, payment.currency);
  const text = label ?? `Pay ${amount}`;

  if (payment.checkoutUrl) {
    return (
      <div className="stack gap-8">
        <a className="btn btn-primary btn-block" href={payment.checkoutUrl} data-testid="pay">
          {text}
        </a>
        <Secure />
      </div>
    );
  }

  if (payment.clientSecret?.startsWith("fake_secret_")) {
    return <TestStripe payment={payment} returnUrl={returnUrl} label={text} />;
  }

  if (payment.clientSecret && config.stripeKey) {
    return (
      <Elements
        stripe={getStripe()}
        options={{
          clientSecret: payment.clientSecret,
          appearance: {
            theme: "stripe",
            variables: { colorPrimary: "#4F6D35", colorText: "#1B1D18", fontFamily: "DM Sans, system-ui, sans-serif", borderRadius: "12px" },
          },
        }}
      >
        <StripeForm returnUrl={returnUrl} label={text} />
      </Elements>
    );
  }

  return (
    <p className="note" role="alert">
      Card payments are not set up on this site yet. Please message the business.
    </p>
  );
}

function Secure() {
  return (
    <p className="caption faint row gap-4" style={{ justifyContent: "center" }}>
      <Lock size={13} strokeWidth={1.75} aria-hidden="true" /> Secure payment
    </p>
  );
}

function StripeForm({ returnUrl, label }: { returnUrl: string; label: string }) {
  const stripe = useStripe();
  const elements = useElements();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function pay() {
    if (!stripe || !elements) return;
    setBusy(true);
    setError(null);
    const { error: e } = await stripe.confirmPayment({ elements, confirmParams: { return_url: new URL(returnUrl, window.location.origin).toString() } });
    if (e) setError(e.message ?? "Your payment did not go through");
    setBusy(false);
  }

  return (
    <div className="stack gap-12">
      <PaymentElement options={{ layout: "tabs" }} />
      {error && <p className="field-error" role="alert">{error}</p>}
      <button className="btn btn-primary btn-block" onClick={pay} disabled={!stripe || busy} data-testid="pay">
        {busy ? "Paying" : label}
      </button>
      <Secure />
    </div>
  );
}

/** Local Stripe stand-in: the fake provider issues "fake_secret_<ref>", and this asks the API to send the signed webhook. */
function TestStripe({ payment, returnUrl, label }: { payment: Payment; returnUrl: string; label: string }) {
  const [busy, setBusy] = useState(false);
  const ref = payment.clientSecret!.slice("fake_secret_".length);

  async function complete(outcome: "succeed" | "fail") {
    setBusy(true);
    await fetch(`${config.apiUrl}/v1/dev/payments/stripe/${encodeURIComponent(ref)}/${outcome}`, { method: "POST" });
    window.location.assign(returnUrl);
  }

  return (
    <div className="stack gap-8">
      <div className="card card-tight row gap-12">
        <div className="grow">
          <p className="small">Test card 4242</p>
          <p className="caption faint">Local sandbox. No money moves.</p>
        </div>
        <button className="btn btn-secondary btn-small" onClick={() => complete("fail")} disabled={busy}>
          Decline
        </button>
      </div>
      <button className="btn btn-primary btn-block" onClick={() => complete("succeed")} disabled={busy} data-testid="pay">
        {busy ? "Paying" : label}
      </button>
      <Secure />
    </div>
  );
}
