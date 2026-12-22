"use client";

import type { ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import { PhoneSignIn } from "./PhoneSignIn";
import { Loading } from "./ui";

/** Shows children once signed in; otherwise the phone sign-in, in place. */
export function SignedIn({ children, title, intro }: { children: ReactNode; title?: string; intro?: string }) {
  const { loading, signedIn } = useAuth();
  if (loading) return <Loading />;
  if (!signedIn)
    return (
      <div className="pad" style={{ paddingTop: 40, paddingBottom: 40 }}>
        <PhoneSignIn title={title ?? "Sign in"} intro={intro ?? "Use the number you ordered or booked with."} onDone={() => undefined} />
      </div>
    );
  return <>{children}</>;
}
