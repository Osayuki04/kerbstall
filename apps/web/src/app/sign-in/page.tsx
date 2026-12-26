"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AccountForm } from "@/components/AccountForm";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import { AuthPhoto } from "@/components/marketing/AuthPhoto";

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
        <AuthPhoto />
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
      copy={{
        signIn: ["Welcome back", "Sign in to see your bookings, orders and messages."],
        signUp: ["Create your account", "Book and order from student businesses near you. Running one? You can set it up next."],
      }}
      oauthNext={safe ?? "/explore"}
      onDone={after}
    />
  );
}
