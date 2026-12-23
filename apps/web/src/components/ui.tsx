import { AlertCircle, Inbox, Star } from "lucide-react";
import type { ReactNode } from "react";
import { initials } from "@/lib/format";

export const ICON = { size: 20, strokeWidth: 1.6 } as const;

export function Avatar({ name, src, size = 40 }: { name?: string; src?: string | null; size?: number }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.38) };
  // eslint-disable-next-line @next/next/no-img-element
  if (src) return <img className="avatar" src={src} alt="" style={style} />;
  return (
    <span className="avatar" style={style} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="state" role="status" aria-live="polite">
      <span className="spin" aria-hidden="true" />
      <p className="small">{label}</p>
    </div>
  );
}

export function Skeleton({ h = 16, w = "100%" }: { h?: number; w?: number | string }) {
  return <div className="skeleton" style={{ height: h, width: w }} aria-hidden="true" />;
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="stack gap-16" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="row gap-12">
          <Skeleton h={56} w={56} />
          <div className="stack gap-8 grow">
            <Skeleton h={14} w="60%" />
            <Skeleton h={12} w="35%" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="state">
      <Inbox size={26} strokeWidth={1.6} aria-hidden="true" />
      <p className="heading">{title}</p>
      {body && <p className="small">{body}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, retry }: { message?: string; retry?: () => void }) {
  return (
    <div className="state" role="alert">
      <AlertCircle size={26} strokeWidth={1.6} aria-hidden="true" />
      <p className="heading">Something went wrong</p>
      <p className="small">{message ?? "Please try again in a moment."}</p>
      {retry && (
        <button className="btn btn-secondary btn-small" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function PoweredBy({ show = true }: { show?: boolean }) {
  if (!show) return null;
  return (
    <a className="powered" href="https://kerbstall.com" target="_blank" rel="noreferrer">
      Powered by plug
    </a>
  );
}

export function Stars({ rating, count }: { rating?: number; count?: number }) {
  if (!count) return <span className="small muted">New</span>;
  return (
    <span className="small row gap-4" style={{ display: "inline-flex" }} aria-label={`Rated ${rating?.toFixed(1)} from ${count} reviews`}>
      <Star size={13} strokeWidth={0} fill="currentColor" aria-hidden="true" />
      <strong className="num">{rating?.toFixed(1)}</strong> <span className="faint num">({count})</span>
    </span>
  );
}

/** The black bar at the bottom of a booking or order: what it costs, and the one thing to do next. */
export function Ticket({ label, total, children }: { label: string; total: ReactNode; children: ReactNode }) {
  return (
    <div className="ticket">
      <div className="ticket-inner">
        <div className="ticket-sum">
          <span className="label">{label}</span>
          <span className="total">{total}</span>
        </div>
        {children}
      </div>
    </div>
  );
}
