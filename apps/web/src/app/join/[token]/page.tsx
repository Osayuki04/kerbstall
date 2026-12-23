"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ApiError, unwrap } from "@plug/api-client";
import { AccountForm } from "@/components/AccountForm";
import { Loading } from "@/components/ui";
import { useAuth } from "@/lib/auth";

const ROLE: Record<string, string> = { owner: "owner", manager: "manager", staff: "team member" };

/** The link in a team invite. Sign in or create an account, then join the business's team. */
export default function Join({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const router = useRouter();
  const { api, signedIn, loading, refresh } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const invite = useQuery({
    queryKey: ["invite", token],
    queryFn: () => unwrap(api.GET("/v1/staff-invites/{token}", { params: { path: { token } } })),
    retry: false,
  });

  useEffect(() => setError(null), [signedIn]);

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      await unwrap(api.POST("/v1/staff-invites/{token}/accept", { params: { path: { token } } }));
      await refresh();
      router.replace("/dashboard");
    } catch (e) {
      if (e instanceof ApiError && e.code === "already-member") router.replace("/dashboard");
      else setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const body = () => {
    if (invite.isLoading || loading) return <Loading />;
    if (invite.isError || !invite.data)
      return (
        <>
          <h1 className="title">This invite link doesn't work</h1>
          <p className="body muted">Check you have the whole link, or ask the business to invite you again.</p>
        </>
      );
    const i = invite.data;
    if (i.status !== "open")
      return (
        <>
          <h1 className="title">{i.status === "used" ? "This invite was already used" : "This invite has expired"}</h1>
          <p className="body muted">Ask {i.businessName} to send you a new one.</p>
          {i.status === "used" && <Link className="btn btn-primary btn-block" href="/dashboard">Go to the dashboard</Link>}
        </>
      );
    return (
      <>
        <div className="stack gap-8">
          <p className="caption muted">Team invite</p>
          <h1 className="title" data-testid="invite-title">Join {i.businessName} on Kerbstall</h1>
          <p className="body muted">
            You're invited as {i.title ? `${i.title}, ` : ""}{ROLE[i.role ?? "staff"] ?? "team member"}. You'll see your bookings and calendar here and in the Kerbstall app.
          </p>
        </div>
        {signedIn ? (
          <>
            {error && <p className="field-error" role="alert">{error}</p>}
            <button className="btn btn-primary btn-block" onClick={accept} disabled={busy} data-testid="accept-invite">
              {busy ? "Joining" : `Join ${i.businessName}`}
            </button>
          </>
        ) : (
          <AccountForm initialMode="sign-up" title="First, your account" onDone={() => void accept()} />
        )}
      </>
    );
  };

  return (
    <main className="page on-bg">
      <div className="pad stack gap-16" style={{ paddingTop: 56, maxWidth: 440 }}>{body()}</div>
    </main>
  );
}
