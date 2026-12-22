"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PhoneSignIn } from "@/components/PhoneSignIn";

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
  return <PhoneSignIn title="Sign in to Plug" intro="Use the mobile number on your account." onDone={() => router.replace(safe)} />;
}
