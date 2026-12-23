"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, tokenFromRedirect } from "@plug/api-client";
import { OAUTH_NEXT } from "@/components/AccountForm";
import { useAuth } from "@/lib/auth";

/** Supabase sends people here after Google or Microsoft sign-in, with the token in the URL fragment. */
export default function AuthCallback() {
  const router = useRouter();
  const { signInWithSupabase } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const result = tokenFromRedirect(window.location.href);
    // The token should not stay in the address bar or the history.
    window.history.replaceState(null, "", window.location.pathname);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    const next = sessionStorage.getItem(OAUTH_NEXT);
    sessionStorage.removeItem(OAUTH_NEXT);
    const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
    signInWithSupabase(result.token)
      .then(() => router.replace(safe))
      .catch((err) =>
        setError(
          err instanceof ApiError && err.code === "email-taken"
            ? "An account already uses this email. Sign in with your password, then try again."
            : (err as Error).message,
        ),
      );
  }, [router, signInWithSupabase]);

  return (
    <main className="page on-bg">
      <div className="pad stack gap-16" style={{ paddingTop: 56 }}>
        {error ? (
          <>
            <h2 className="title">Sign-in did not finish</h2>
            <p className="body muted" role="alert">{error}</p>
            <Link href="/sign-in" className="btn btn-primary">
              Back to sign in
            </Link>
          </>
        ) : (
          <p className="body muted">Signing you in</p>
        )}
      </div>
    </main>
  );
}
