import Link from "next/link";
import { BadgeCheck, Star } from "lucide-react";
import type { Schemas } from "@plug/api-client";
import { money } from "@/lib/format";

/** A business in a grid: the photo first, then name and rating on one line, what they do and where, and the starting price. */
export function BusinessCard({ b }: { b: Schemas["SearchServiceCard"] }) {
  const place = b.distanceLabel ?? b.area;
  return (
    <Link href={`/explore/${b.slug}`} className="biz" aria-label={`${b.name}, ${b.tagline ?? ""}`}>
      <div className="biz-photo">
        {b.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={b.coverUrl} alt="" loading="lazy" />
        ) : null}
        {b.availability && <span className="biz-when">{b.availability}</span>}
      </div>
      <div className="biz-top">
        <p className="biz-name">
          <span>{b.name}</span>
          {b.verified && <BadgeCheck size={15} strokeWidth={2} aria-label="Verified" />}
        </p>
        {b.ratingCount ? (
          <span className="biz-rate" aria-label={`Rated ${b.rating?.toFixed(1)} from ${b.ratingCount} reviews`}>
            <Star size={12} strokeWidth={0} fill="currentColor" aria-hidden="true" />
            <span className="num">{b.rating?.toFixed(1)}</span>
            <span className="biz-count num">({b.ratingCount})</span>
          </span>
        ) : (
          <span className="biz-rate biz-new">New</span>
        )}
      </div>
      <p className="biz-what">{[b.tagline, place].filter(Boolean).join(" · ")}</p>
      {b.fromPrice ? <p className="biz-price">From <strong className="num">{money(b.fromPrice, b.currency)}</strong></p> : null}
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
