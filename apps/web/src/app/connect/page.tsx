"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ApiError, unwrap } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { Loading } from "@/components/ui";

/**
 * Where Claude, ChatGPT or another AI app sends the owner to connect Kerbstall. They sign in, pick one business,
 * and approve; the app can then design that business's site and nothing else.
 */
export default function ConnectPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Connect />
    </Suspense>
  );
}

function Connect() {
  const params = useSearchParams();
  const request = params.get("request") ?? "";
  const { api, loading, signedIn } = useAuth();

  useEffect(() => {
    if (!loading && !signedIn) window.location.replace(`/sign-in?next=${encodeURIComponent(`/connect?request=${request}`)}`);
  }, [loading, signedIn, request]);

  const q = useQuery({
    queryKey: ["connect", request],
    enabled: signedIn && !!request,
    retry: false,
    queryFn: () => unwrap(api.GET("/v1/connect/requests/{requestId}", { params: { path: { requestId: request } } })),
  });
  const [businessId, setBusinessId] = useState<string>("");
  const go = (url?: string) => url && window.location.assign(url);
  const approve = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/connect/requests/{requestId}/approve", { params: { path: { requestId: request } }, body: { businessId } })),
    onSuccess: (r) => go(r.redirect),
  });
  const deny = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/connect/requests/{requestId}/deny", { params: { path: { requestId: request } } })),
    onSuccess: (r) => go(r.redirect),
  });

  const businesses = q.data?.businesses ?? [];
  useEffect(() => {
    if (!businessId && businesses.length) setBusinessId(businesses[0]!.id!);
  }, [businesses, businessId]);

  if (loading || !signedIn || q.isLoading) return <Loading label="Checking the request" />;
  const failed = approve.error ?? deny.error;
  const busy = approve.isPending || deny.isPending || approve.isSuccess || deny.isSuccess;

  return (
    <main className="page on-bg">
      <div className="pad stack gap-16" style={{ paddingTop: 56, maxWidth: 480 }}>
        {!request || q.isError || !q.data ? (
          <>
            <h1 className="title">This link has expired</h1>
            <p className="body muted">
              {q.error instanceof ApiError ? q.error.message : "Start connecting again from Claude or ChatGPT."}
            </p>
          </>
        ) : businesses.length === 0 ? (
          <>
            <h1 className="title">No site to connect</h1>
            <p className="body muted">You need a Kerbstall business, or permission to edit one, before an AI app can design its site.</p>
            <button className="btn btn-secondary" onClick={() => deny.mutate()} disabled={busy}>Go back</button>
          </>
        ) : (
          <>
            <h1 className="title">Let {q.data.clientName} design your site?</h1>
            <p className="body muted">
              It will be able to look at your site, choose templates and colours, and change, add and remove sections and pages.
              Changes go to your draft; it asks before publishing.
            </p>
            <ul className="body stack gap-6" style={{ paddingLeft: 20, margin: 0 }}>
              <li>It can't see bookings, money, clients or messages.</li>
              <li>You can disconnect it any time in Site, then Settings.</li>
            </ul>
            {businesses.length > 1 ? (
              <div className="field">
                <label htmlFor="business">Which site</label>
                <select id="business" className="select" value={businessId} onChange={(e) => setBusinessId(e.target.value)} data-testid="connect-business">
                  {businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
            ) : (
              <p className="body"><strong>Site:</strong> {businesses[0]!.name}</p>
            )}
            <p className="caption faint">You&apos;ll go back to {q.data.redirectHost}.</p>
            {failed && <p className="field-error" role="alert">{failed instanceof ApiError ? failed.message : "That did not work. Try again."}</p>}
            <div className="row gap-8">
              <button className="btn btn-primary" onClick={() => approve.mutate()} disabled={busy || !businessId} data-testid="connect-approve">
                {approve.isPending || approve.isSuccess ? "Connecting" : "Allow"}
              </button>
              <button className="btn btn-secondary" onClick={() => deny.mutate()} disabled={busy} data-testid="connect-deny">Cancel</button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
