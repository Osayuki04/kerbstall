"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { unwrap } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { SignedIn } from "@/components/SignedIn";
import { ErrorState, Loading } from "@/components/ui";

/** Where hosted checkouts (Paystack, Flutterwave, Stripe redirects) send people back. Finds what was paid for and opens it. */
export default function PayReturn() {
  return (
    <main className="page on-bg">
      <SignedIn>
        <Suspense fallback={<Loading label="Checking your payment" />}>
          <Find />
        </Suspense>
      </SignedIn>
    </main>
  );
}

function Find() {
  const params = useSearchParams();
  const router = useRouter();
  const { api } = useAuth();
  const [failed, setFailed] = useState(false);
  const id = params.get("payment");

  useEffect(() => {
    if (!id) return setFailed(true);
    unwrap(api.GET("/v1/me/payments"))
      .then((list) => {
        const p = list.find((x) => x.id === id);
        if (!p?.payableId) return setFailed(true);
        router.replace(p.payableType === "appointment" || p.payableType === "booking" ? `/bookings/${p.payableId}` : `/orders/${p.payableId}`);
      })
      .catch(() => setFailed(true));
  }, [api, id, router]);

  return failed ? <ErrorState message="We could not find that payment. Check your texts for the confirmation." /> : <Loading label="Checking your payment" />;
}
