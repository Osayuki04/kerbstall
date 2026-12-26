"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AccountForm } from "@/components/AccountForm";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import { demoPhoto } from "@/lib/photos";

export default function SignIn() {
  return (
    <>
      <MarketingHeader />
      <main className="auth-split">
        <div className="auth-form">
          <Suspense>
            <Form />
          </Suspense>
        </div>
        <div className="auth-side" aria-hidden="true">
          <div className="auth-mosaic">
            {AUTH_PHOTOS.map((p) => (
              <figure key={p.src}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={demoPhoto(p.src)} alt="" />
                <figcaption>{p.label}</figcaption>
              </figure>
            ))}
          </div>
          <p className="auth-side-line">Food, hair, nails, tutoring, photos, clothing and more, from students near you.</p>
        </div>
      </main>
    </>
  );
}

const AUTH_PHOTOS = [
  { src: "prepbydami/cover.jpg", label: "Meal prep" },
  { src: "fadefactory/cover.jpg", label: "Barbers" },
  { src: "sugarrushbakes/cover.jpg", label: "Cakes" },
  { src: "northstitch/cover.jpg", label: "Clothing" },
  { src: "topmarkstutoring/cover.jpg", label: "Tutoring" },
  { src: "glosstheory/cover.jpg", label: "Nails" },
];

function Form() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next");
  const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
  const mode = params.get("mode") === "sign-up" ? "sign-up" : "sign-in";
  // With no page to go back to, businesses go to their dashboard and customers to explore.
  const after = (me?: { defaultMode?: string } | null) => router.replace(safe ?? (me?.defaultMode === "business" ? "/dashboard" : "/explore"));
  return (
    <AccountForm
      initialMode={mode}
      title={mode === "sign-up" ? "Join Kerbstall" : "Welcome back"}
      intro={mode === "sign-up" ? "Book and order from student businesses near you. Selling? Create your account, then set up your business." : undefined}
      oauthNext={safe ?? "/explore"}
      onDone={after}
    />
  );
}
