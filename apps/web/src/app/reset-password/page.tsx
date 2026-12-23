"use client";

import Link from "next/link";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { passwordProblem } from "@plug/api-client";
import { authSession } from "@/lib/auth";

/** The page the reset email links to. The token stays out of the address bar once read. */
export default function ResetPassword() {
  return (
    <main className="page on-bg">
      <div className="pad stack gap-16" style={{ paddingTop: 56, maxWidth: 440 }}>
        <Suspense>
          <Form />
        </Suspense>
      </div>
    </main>
  );
}

function Form() {
  const params = useSearchParams();
  const [token] = useState(() => params.get("token") ?? "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (token) window.history.replaceState(null, "", "/reset-password");
  }, [token]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const p = passwordProblem(password);
    if (p) return setError(p);
    if (password !== confirm) return setError("The two passwords are different");
    setBusy(true);
    setError(null);
    try {
      await authSession().resetPassword(token, password);
      await authSession().signOut();
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!token)
    return (
      <>
        <h1 className="title">That link is not complete</h1>
        <p className="body muted">Open the link from the email again, or ask for a new one.</p>
        <Link className="btn btn-primary btn-block" href="/forgot-password">Send a new link</Link>
      </>
    );

  if (done)
    return (
      <>
        <h1 className="title">Password changed</h1>
        <p className="body muted" data-testid="reset-done">You are signed out on every device. Sign in with your new password, here or in the Kerbstall app.</p>
        <Link className="btn btn-primary btn-block" href="/sign-in">Sign in</Link>
      </>
    );

  return (
    <form className="stack gap-16" onSubmit={submit} noValidate>
      <h1 className="title">Choose a new password</h1>
      <div className="field">
        <label htmlFor="password">New password</label>
        <input id="password" className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus data-testid="password" />
        <p className="caption faint">At least 8 characters</p>
      </div>
      <div className="field">
        <label htmlFor="confirm">Type it again</label>
        <input id="confirm" className="input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} data-testid="confirm" />
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      {error?.includes("expired") && <Link href="/forgot-password" className="caption link-quiet">Send a new link</Link>}
      <button className="btn btn-primary btn-block" disabled={busy} data-testid="save-password">
        {busy ? "Saving" : "Save new password"}
      </button>
    </form>
  );
}
