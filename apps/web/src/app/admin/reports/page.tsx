"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, unwrap } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { when } from "@/lib/format";
import { PageTitle } from "@/components/dashboard/Shell";
import { Empty, ErrorState, ListSkeleton } from "@/components/ui";

type Action = "none" | "hide_review" | "suspend_business";

export default function Reports() {
  const { api } = useAuth();
  const qc = useQueryClient();
  const [text, setText] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["admin-reports"], queryFn: () => unwrap(api.GET("/v1/admin/reports")) });
  const resolve = useMutation({
    mutationFn: ({ id, action }: { id: string; action: Action }) => unwrap(api.POST("/v1/admin/reports/{id}/resolve", { params: { path: { id } }, body: { action, resolution: text[id] ?? "" } })),
    onSuccess: () => { setError(null); void qc.invalidateQueries({ queryKey: ["admin-reports"] }); },
    onError: (e) => setError(e instanceof ApiError ? e.message : "Not saved"),
  });
  const open = q.data?.filter((r) => r.status === "open") ?? [];
  return (
    <>
      <PageTitle title="Reports" sub="Things customers flagged" />
      {error && <p className="field-error" role="alert" style={{ marginBottom: 12 }}>{error}</p>}
      {q.isLoading && <ListSkeleton />}
      {q.isError && <ErrorState retry={() => q.refetch()} />}
      {q.data && open.length === 0 && <div className="card"><Empty title="No open reports" /></div>}
      <div className="stack gap-16">
        {open.map((r) => (
          <article key={r.id} className="card stack gap-12">
            <div className="row between"><strong className="heading">{r.targetType} report</strong><span className="small muted">{when(r.createdAt)}{(r.openOnTarget ?? 0) > 1 ? ` · ${r.openOnTarget} open on this` : ""}</span></div>
            <p className="body">{r.reason}</p>
            <p className="caption faint">Target {r.targetId}</p>
            <div className="field">
              <label htmlFor={`r-${r.id}`}>What you decided and why</label>
              <input id={`r-${r.id}`} className="input" value={text[r.id!] ?? ""} onChange={(e) => setText({ ...text, [r.id!]: e.target.value })} />
            </div>
            <div className="row gap-8">
              <button className="btn btn-secondary btn-small" disabled={!text[r.id!] || resolve.isPending} onClick={() => resolve.mutate({ id: r.id!, action: "none" })}>No action</button>
              {r.targetType === "review" && <button className="btn btn-secondary btn-small" disabled={!text[r.id!] || resolve.isPending} onClick={() => resolve.mutate({ id: r.id!, action: "hide_review" })}>Hide review</button>}
              <button className="btn btn-danger btn-small" disabled={!text[r.id!] || resolve.isPending} onClick={() => resolve.mutate({ id: r.id!, action: "suspend_business" })}>Suspend business</button>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
