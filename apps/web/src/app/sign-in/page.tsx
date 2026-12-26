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
        <div className="auth-photo" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={demoPhoto("lashedbyzara/cover.jpg")} alt="" />
          <div className="scrim" />
          <div className="quote stack gap-8">
            <p className="title" style={{ color: "var(--white)" }}>“My lashes have never looked this good. Booked my infills already.”</p>
            <p className="small" style={{ color: "rgba(255,255,255,0.8)" }}>A customer of Lashed by Zara, Fallowfield</p>
          </div>
        </div>
      </main>
    </>
  );
}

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
