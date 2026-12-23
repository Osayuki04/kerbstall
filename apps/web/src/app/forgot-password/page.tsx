"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { authSession } from "@/lib/auth";

/** Asks for the account's email and sends a reset link. Says the same thing whether or not the email has an account. */
export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError("Enter the email on your account");
    setBusy(true);
    setError(null);
    try {
      await authSession().forgotPassword(email);
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page on-bg">
      <div className="pad stack gap-16" style={{ paddingTop: 56, maxWidth: 440 }}>
        {sent ? (
          <>
            <h1 className="title">Check your email</h1>
            <p className="body muted" data-testid="reset-sent">
              If {email.trim()} has a Kerbstall account, we have sent it a link to set a new password. The link works once, for 30 minutes.
            </p>
            <Link className="btn btn-secondary btn-block" href="/sign-in">Back to sign in</Link>
          </>
        ) : (
          <form className="stack gap-16" onSubmit={submit} noValidate>
            <h1 className="title">Reset your password</h1>
            <p className="body muted">Enter the email on your account and we will send you a link.</p>
            <div className="field">
              <label htmlFor="email">Email</label>
              <input id="email" className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus data-testid="email" />
            </div>
            {error && <p className="field-error" role="alert">{error}</p>}
            <button className="btn btn-primary btn-block" disabled={busy} data-testid="send-reset">
              {busy ? "Sending" : "Send reset link"}
            </button>
            <Link href="/sign-in" className="caption link-quiet" style={{ textAlign: "center" }}>Back to sign in</Link>
          </form>
        )}
      </div>
    </main>
  );
}
