"use client";

import { useEffect, useState } from "react";
import { demoPhoto } from "@/lib/photos";

const PHOTOS = [
  { src: "prepbydami/cover.jpg", label: "Meal prep from Prep by Dami" },
  { src: "fadefactory/cover.jpg", label: "Fades at Fade Factory" },
  { src: "sugarrushbakes/cover.jpg", label: "Cakes from Sugar Rush Bakes" },
  { src: "northstitch/cover.jpg", label: "Tees and hoodies from Northstitch" },
  { src: "topmarkstutoring/cover.jpg", label: "Tutoring with Top Marks" },
  { src: "glosstheory/cover.jpg", label: "Nails at Gloss Theory" },
];

/** One big photo beside the sign-in form, fading through the kinds of business on Kerbstall. */
export function AuthPhoto() {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % PHOTOS.length), 5000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="auth-photo" aria-hidden="true">
      {PHOTOS.map((p, n) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={p.src} src={demoPhoto(p.src)} alt="" className={n === i ? "on" : undefined} loading={n ? "lazy" : undefined} />
      ))}
      <div className="scrim" />
      <div className="quote stack gap-8">
        <p className="title" style={{ color: "var(--white)" }}>Food, hair, nails, tutoring, photos, clothing and more, from students near you.</p>
        <p className="small" style={{ color: "rgba(255,255,255,0.82)" }}>{PHOTOS[i].label}</p>
      </div>
    </div>
  );
}
