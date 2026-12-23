"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AccountForm } from "@/components/AccountForm";

export default function SignIn() {
  return (
    <main className="page on-bg">
      <div className="pad" style={{ paddingTop: 56 }}>
        <Suspense>
          <Form />
        </Suspense>
      </div>
    </main>
  );
}

function Form() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
  const mode = useSearchParams().get("mode") === "sign-up" ? "sign-up" : "sign-in";
  return <AccountForm initialMode={mode} oauthNext={safe} onDone={() => router.replace(safe)} />;
}
