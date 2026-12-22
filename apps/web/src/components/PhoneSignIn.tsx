"use client";

import { useState, type FormEvent } from "react";
import { sendCode, useAuth, verifyCode } from "@/lib/auth";
import { config } from "@/lib/config";
import { toE164 } from "@/lib/format";
import { unwrap } from "@plug/api-client";

/**
 * Phone number, then a six-digit code. Used by guest checkout, the dashboard and admin.
 * When `askName` is set and the account has no name yet, a last step asks for one so the business knows who is coming.
 */
export function PhoneSignIn({
  title = "Your phone number",
  intro = "We will text you a code. Your number is shared with the business for this booking only.",
  askName = false,
  country = "GB",
  onDone,
}: {
  title?: string;
  intro?: string;
  askName?: boolean;
  country?: string;
  onDone: () => void;
}) {
  const { api, refresh } = useAuth();
  const [step, setStep] = useState<"phone" | "code" | "name">("phone");
  const [phone, setPhone] = useState("");
  const [e164, setE164] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submitPhone(e: FormEvent) {
    e.preventDefault();
    const n = toE164(phone, country);
    if (!n) return setError("Enter a mobile number, like 07700 900123");
    setBusy(true);
    setError(null);
    try {
      await sendCode(n);
      setE164(n);
      setStep("code");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submitCode(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) return setError("The code is 6 digits");
    setBusy(true);
    setError(null);
    try {
      await verifyCode(e164, code);
      const me = await refresh();
      if (askName && me && !me.name) setStep("name");
      else onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submitName(e: FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) return setError("Add the name the business should use");
    setBusy(true);
    setError(null);
    try {
      await unwrap(api.PATCH("/v1/me", { body: { name: name.trim() } }));
      await refresh();
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (step === "name") {
    return (
      <form className="stack gap-16" onSubmit={submitName} noValidate>
        <h2 className="title">What is your name?</h2>
        <div className="field">
          <label htmlFor="name">Full name</label>
          <input id="name" className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        {error && <p className="field-error" role="alert">{error}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>
          Continue
        </button>
      </form>
    );
  }

  if (step === "code") {
    return (
      <form className="stack gap-16" onSubmit={submitCode} noValidate>
        <h2 className="title">Enter the code</h2>
        <p className="body muted">
          We sent a 6-digit code to {e164}.{" "}
          <button type="button" className="green" style={{ background: "none", border: 0, padding: 0, cursor: "pointer", fontWeight: 600 }} onClick={() => setStep("phone")}>
            Change number
          </button>
        </p>
        <div className="field">
          <label htmlFor="otp">Code</label>
          <input
            id="otp"
            className="input otp"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            autoFocus
            data-testid="otp"
          />
        </div>
        {config.authMode === "dev" && <p className="caption faint">Local mode: the code is 000000.</p>}
        {error && <p className="field-error" role="alert">{error}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? "Checking" : "Continue"}
        </button>
      </form>
    );
  }

  return (
    <form className="stack gap-16" onSubmit={submitPhone} noValidate>
      <h2 className="title">{title}</h2>
      <p className="body muted">{intro}</p>
      <div className="field">
        <label htmlFor="phone">Mobile number</label>
        <input
          id="phone"
          className="input"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="07700 900123"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          aria-invalid={!!error}
          data-testid="phone"
        />
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      <button className="btn btn-primary btn-block" disabled={busy}>
        {busy ? "Sending" : "Text me a code"}
      </button>
    </form>
  );
}
