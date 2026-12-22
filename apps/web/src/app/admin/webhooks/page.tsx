"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, unwrap } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { when } from "@/lib/format";
import { PageTitle } from "@/components/dashboard/Shell";
import { Empty, ErrorState, ListSkeleton } from "@/components/ui";

const OUTCOME: Record<string, string> = { processed: "Processed", already_processed: "Already processed", failed: "Failed again" };

export default function Webhooks() {
  const { api } = useAuth();
  const qc = useQueryClient();
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["admin-webhooks"], queryFn: () => unwrap(api.GET("/v1/admin/webhooks")) });
  const replay = useMutation({
    mutationFn: (id: string | null) =>
      unwrap(id ? api.POST("/v1/admin/webhooks/{id}/replay", { params: { path: { id } } }) : api.POST("/v1/admin/webhooks/replay")),
    onSuccess: (results) => {
      setError(null);
      const counts = results.reduce<Record<string, number>>((m, r) => ({ ...m, [r.outcome!]: (m[r.outcome!] ?? 0) + 1 }), {});
      setNote(results.length === 0 ? "Nothing to replay" : Object.entries(counts).map(([k, n]) => `${OUTCOME[k] ?? k}: ${n}`).join(" · "));
      void qc.invalidateQueries({ queryKey: ["admin-webhooks"] });
    },
    onError: (e) => setError(e instanceof ApiError ? e.message : "Replay failed"),
  });
  const rows = q.data ?? [];
  return (
    <>
      <PageTitle title="Webhooks" sub="Provider events that arrived but were not applied. Replaying is safe to repeat." />
      {error && <p className="field-error" role="alert" style={{ marginBottom: 12 }}>{error}</p>}
      {note && <p className="small muted" role="status" style={{ marginBottom: 12 }}>{note}</p>}
      {q.isLoading && <ListSkeleton />}
      {q.isError && <ErrorState retry={() => q.refetch()} />}
      {q.data && rows.length === 0 && <div className="card"><Empty title="Every webhook has been applied" /></div>}
      {rows.length > 0 && (
        <div className="stack gap-16">
          <div className="row">
            <button className="btn btn-primary btn-small" disabled={replay.isPending} onClick={() => replay.mutate(null)}>Replay all {rows.length}</button>
          </div>
          {rows.map((w) => (
            <article key={w.id} className="card stack gap-8">
              <div className="row between">
                <strong className="heading">{w.provider} · {w.type}</strong>
                <span className="small muted">{when(w.receivedAt)} · tried {w.attempts}</span>
              </div>
              <p className="caption faint">{w.eventId}</p>
              {w.error && <p className="field-error">{w.error}</p>}
              <div className="row">
                <button className="btn btn-secondary btn-small" disabled={replay.isPending} onClick={() => replay.mutate(w.id!)}>Replay</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
