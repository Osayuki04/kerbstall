import Link from "next/link";
import { BadgeCheck, MapPin } from "lucide-react";
import type { Schemas } from "@plug/api-client";
import { money } from "@/lib/format";
import { Stars } from "@/components/ui";

export function BusinessCard({ b }: { b: Schemas["SearchServiceCard"] }) {
  return (
    <Link href={`/${b.slug}`} className="stack gap-8" aria-label={`${b.name}, ${b.tagline ?? ""}`}>
      <div className="photo-card">
        {b.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={b.coverUrl} alt="" loading="lazy" />
        ) : (
          <div style={{ aspectRatio: "4 / 3" }} />
        )}
        {b.availability && (
          <span className="badge outline" style={{ position: "absolute", left: 10, top: 10 }}>
            {b.availability}
          </span>
        )}
      </div>
      <div className="row gap-4">
        <p className="heading grow" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {b.name}
        </p>
        {b.verified && <BadgeCheck size={16} strokeWidth={1.75} color="var(--accent)" aria-label="Verified" />}
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        {b.tagline}
      </p>
      <div className="row gap-8 small muted" style={{ flexWrap: "nowrap", whiteSpace: "nowrap", overflow: "hidden" }}>
        <Stars rating={b.rating} count={b.ratingCount} />
        <span aria-hidden="true">·</span>
        <span className="row gap-4" style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>
          <MapPin size={13} strokeWidth={1.75} aria-hidden="true" />
          {b.distanceLabel ?? b.area}
        </span>
        {b.fromPrice ? (
          <>
            <span aria-hidden="true">·</span>
            <span>From {money(b.fromPrice, b.currency)}</span>
          </>
        ) : null}
      </div>
    </Link>
  );
}

export function DropCard({ d }: { d: Schemas["SearchServiceDropCard"] }) {
  return (
    <Link href={`/${d.businessSlug}/drops/${d.dropId}`} className="photo-card" style={{ display: "block" }}>
      {d.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={d.coverUrl} alt="" loading="lazy" />
      ) : (
        <div style={{ aspectRatio: "4 / 3" }} />
      )}
      <div className="scrim" />
      <div className="over stack gap-4">
        <span className="caption">{d.businessName}</span>
        <span className="heading">{d.title}</span>
        <span className="caption">{d.label}</span>
      </div>
    </Link>
  );
}
