"use client";

import { useEffect, useState, type FormEvent } from "react";
import { config } from "@/lib/config";

/**
 * The parts of a site that move or send something: the before-and-after slider, the countdown and the two forms.
 * They render on the server too, so the page reads the same before JavaScript loads.
 */

export function BeforeAfter({ before, after, label }: { before: string; after: string; label: string }) {
  const [at, setAt] = useState(50);
  return (
    <div className="s-ba" style={{ ["--at" as string]: `${at}%` }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={after} alt={`${label}: after`} className="s-ba-img" />
      <div className="s-ba-before">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={before} alt={`${label}: before`} className="s-ba-img" />
      </div>
      <span className="s-ba-tag s-ba-tag-before" aria-hidden="true">Before</span>
      <span className="s-ba-tag s-ba-tag-after" aria-hidden="true">After</span>
      <span className="s-ba-handle" aria-hidden="true" />
      <input
        type="range"
        min={0}
        max={100}
        value={at}
        onChange={(e) => setAt(Number(e.target.value))}
        aria-label="Slide to compare before and after"
        className="s-ba-range"
      />
    </div>
  );
}

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

export function Countdown({ until, doneText }: { until: string; doneText: string }) {
  const end = new Date(until).getTime();
  // The server and the first browser render agree on nothing ticking, so hydration matches; then it counts.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = now === null ? null : end - now;
  if (left !== null && left <= 0) return <p className="s-count-done">{doneText}</p>;
  const p = parts(left ?? 0);
  const cells: [number, string][] = [[p.d, "days"], [p.h, "hours"], [p.m, "minutes"], [p.s, "seconds"]];
  const when = new Date(until).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
  return (
    <div className="stack gap-12">
      <div className="s-count" role="timer" aria-label={`Until ${when}`}>
        {cells.map(([n, label]) => (
          <div key={label} className="s-count-cell">
            <strong>{left === null ? "–" : String(n).padStart(2, "0")}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <p className="s-count-when">{when}</p>
    </div>
  );
}

/** The contact form and the email sign-up. In the builder they show but do not send. */
export function SiteForm({ kind, slug, page, button, preview, light }: { kind: "contact" | "signup"; slug: string; page?: string | null; button: string; preview?: boolean; light?: boolean }) {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (preview) return;
    const f = new FormData(e.currentTarget);
    const body = {
      kind,
      name: f.get("name") || null,
      email: f.get("email") || null,
      phone: f.get("phone") || null,
      message: f.get("message") || null,
      page: page || null,
      website: f.get("website") || null,
    };
    setState("sending");
    setError(null);
    try {
      const res = await fetch(`${config.apiUrl}/v1/sites/${encodeURIComponent(slug)}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) return setState("sent");
      const problem = (await res.json().catch(() => null)) as { detail?: string } | null;
      setError(res.status === 429 ? "That's a lot of messages. Try again in a few minutes." : problem?.detail ?? "That didn't send. Try again.");
    } catch {
      setError("That didn't send. Check your connection and try again.");
    }
    setState("idle");
  };

  if (state === "sent") {
    return (
      <p className="s-form-done" role="status">
        {kind === "signup" ? "You're on the list." : "Sent. They'll get back to you soon."}
      </p>
    );
  }
  const id = (k: string) => `${kind}-${k}`;
  return (
    <form className={`s-form s-form-${kind}`} onSubmit={submit} noValidate={preview}>
      {/* People never see this field; bots fill it in. */}
      <div className="s-hp" aria-hidden="true">
        <label htmlFor={id("website")}>Website</label>
        <input id={id("website")} name="website" tabIndex={-1} autoComplete="off" />
      </div>
      {kind === "contact" ? (
        <>
          <div className="s-field">
            <label htmlFor={id("name")}>Name</label>
            <input id={id("name")} name="name" required maxLength={80} autoComplete="name" />
          </div>
          <div className="s-field-row">
            <div className="s-field">
              <label htmlFor={id("email")}>Email</label>
              <input id={id("email")} name="email" type="email" maxLength={254} autoComplete="email" />
            </div>
            <div className="s-field">
              <label htmlFor={id("phone")}>Phone <span className="s-optional">(or)</span></label>
              <input id={id("phone")} name="phone" type="tel" maxLength={32} autoComplete="tel" />
            </div>
          </div>
          <div className="s-field">
            <label htmlFor={id("message")}>Message</label>
            <textarea id={id("message")} name="message" required maxLength={2000} rows={4} />
          </div>
        </>
      ) : (
        <div className="s-field s-field-inline">
          <label htmlFor={id("email")} className="sr-only">Email</label>
          <input id={id("email")} name="email" type="email" required maxLength={254} autoComplete="email" placeholder="you@example.com" />
        </div>
      )}
      {error && <p className="s-form-error" role="alert">{error}</p>}
      <button type="submit" className={light ? "s-btn s-btn-light" : "s-btn"} disabled={state === "sending"}>
        {state === "sending" ? "Sending…" : button}
      </button>
    </form>
  );
}
