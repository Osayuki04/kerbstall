import { AlertCircle, Inbox, Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { initials } from "@/lib/format";

export const ICON = { size: 20, strokeWidth: 1.75 } as const;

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
      <Loader2 {...ICON} className="spin" style={{ animation: "spin 1s linear infinite" }} />
      <p className="small">{label}</p>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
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
      <Inbox size={28} strokeWidth={1.75} aria-hidden="true" />
      <p className="heading" style={{ color: "var(--ink)" }}>
        {title}
      </p>
      {body && <p className="small">{body}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, retry }: { message?: string; retry?: () => void }) {
  return (
    <div className="state" role="alert">
      <AlertCircle size={28} strokeWidth={1.75} aria-hidden="true" />
      <p className="heading" style={{ color: "var(--ink)" }}>
        Something went wrong
      </p>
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
    <a className="powered" href="https://plug.to" target="_blank" rel="noreferrer">
      Powered by plug
    </a>
  );
}

export function Stars({ rating, count }: { rating?: number; count?: number }) {
  if (!count) return <span className="small muted">New</span>;
  return (
    <span className="small" aria-label={`Rated ${rating?.toFixed(1)} from ${count} reviews`}>
      <span aria-hidden="true">★ </span>
      <strong>{rating?.toFixed(1)}</strong> <span className="faint">({count})</span>
    </span>
  );
}
