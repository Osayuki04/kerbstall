"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, unwrap } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { when } from "@/lib/format";
import { PageTitle } from "@/components/dashboard/Shell";
import { Empty, ErrorState, ListSkeleton } from "@/components/ui";

export default function Verifications() {
  const { api } = useAuth();
  const qc = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["admin-verifications"], queryFn: () => unwrap(api.GET("/v1/admin/verifications")) });
  const decide = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: "approved" | "rejected" | "needs_info" }) =>
      unwrap(api.POST("/v1/admin/verifications/{id}/decision", { params: { path: { id } }, body: { decision, notes: notes[id] || undefined } })),
    onSuccess: () => { setError(null); void qc.invalidateQueries({ queryKey: ["admin-verifications"] }); },
    onError: (e) => setError(e instanceof ApiError ? e.message : "Not saved"),
  });
  return (
    <>
      <PageTitle title="Verifications" sub="Documents and checks waiting for a person to look at them" />
      {error && <p className="field-error" role="alert" style={{ marginBottom: 12 }}>{error}</p>}
      {q.isLoading && <ListSkeleton />}
      {q.isError && <ErrorState retry={() => q.refetch()} />}
      {q.data?.length === 0 && <div className="card"><Empty title="Nothing waiting" body="Every check has been reviewed." /></div>}
      <div className="stack gap-16">
        {q.data?.map(({ verification: v, documentUrls }) => (
          <article key={v?.id} className="card stack gap-12">
            <div className="row between">
              <strong className="heading">{v?.type?.replace(/_/g, " ")}</strong>
              <span className="small muted">Sent {when(v?.submittedAt)} · {v?.provider ?? "manual"}</span>
            </div>
            <p className="small muted">Business {v?.businessId}</p>
            {v?.details && Object.keys(v.details).length > 0 && (
              <dl className="stack gap-4" style={{ margin: 0 }}>
                {Object.entries(v.details as Record<string, unknown>).map(([k, val]) => (
                  <div key={k} className="row gap-8 small"><dt className="muted">{k}</dt><dd style={{ margin: 0 }}>{String(val)}</dd></div>
                ))}
              </dl>
            )}
            {documentUrls?.length ? (
              <div className="row gap-8" style={{ flexWrap: "wrap" }}>
                {documentUrls.map((u, i) => <a key={u} className="chip" href={u} target="_blank" rel="noreferrer">Document {i + 1}</a>)}
              </div>
            ) : null}
            <div className="field">
              <label htmlFor={`n-${v?.id}`}>Notes (needed to reject or ask for more)</label>
              <input id={`n-${v?.id}`} className="input" value={notes[v!.id!] ?? ""} onChange={(e) => setNotes({ ...notes, [v!.id!]: e.target.value })} />
            </div>
            <div className="row gap-8">
              <button className="btn btn-primary btn-small" disabled={decide.isPending} onClick={() => decide.mutate({ id: v!.id!, decision: "approved" })}>Approve</button>
              <button className="btn btn-secondary btn-small" disabled={decide.isPending} onClick={() => decide.mutate({ id: v!.id!, decision: "needs_info" })}>Ask for more</button>
              <button className="btn btn-danger btn-small" disabled={decide.isPending} onClick={() => decide.mutate({ id: v!.id!, decision: "rejected" })}>Reject</button>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
