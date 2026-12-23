"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { unwrap } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { PageTitle } from "@/components/dashboard/Shell";
import { Empty, ErrorState, ListSkeleton } from "@/components/ui";

const STATUSES = ["", "in_review", "live", "suspended", "draft"];

export default function Businesses() {
  return <Suspense fallback={<ListSkeleton />}><List /></Suspense>;
}

function List() {
  const { api } = useAuth();
  const qc = useQueryClient();
  const [status, setStatus] = useState(useSearchParams().get("status") ?? "");
  const [q, setQ] = useState("");
  const list = useQuery({ queryKey: ["admin-businesses", status, q], queryFn: () => unwrap(api.GET("/v1/admin/businesses", { params: { query: { status: status || undefined, q: q || undefined } } })) });
  const act = useMutation({
    mutationFn: ({ id, suspend }: { id: string; suspend: boolean }) => {
      const reason = suspend ? window.prompt("Why is this business being suspended?") : null;
      if (suspend && !reason) return Promise.resolve(null);
      return suspend
        ? unwrap(api.POST("/v1/admin/businesses/{id}/suspend", { params: { path: { id } }, body: { reason: reason! } }))
        : unwrap(api.POST("/v1/admin/businesses/{id}/reinstate", { params: { path: { id } }, body: {} }));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-businesses"] }),
  });
  return (
    <>
      <PageTitle title="Businesses" />
      <div className="row gap-12" style={{ marginBottom: 16, flexWrap: "wrap" }}>
        <div className="chips">{STATUSES.map((s) => <button key={s} className="chip" aria-pressed={status === s} onClick={() => setStatus(s)}>{s ? s.replace("_", " ") : "All"}</button>)}</div>
        <label htmlFor="bq" className="sr-only">Search</label>
        <input id="bq" className="input" style={{ maxWidth: 280, height: 40 }} placeholder="Name or slug" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {list.isLoading && <ListSkeleton />}
      {list.isError && <ErrorState retry={() => list.refetch()} />}
      {list.data?.length === 0 && <div className="card"><Empty title="No businesses match" /></div>}
      {list.data && list.data.length > 0 && (
        <table className="table">
          <thead><tr><th>Business</th><th>Type</th><th>Country</th><th>Plan</th><th>Rating</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {list.data.map((b) => (
              <tr key={b.id}>
                <td><a className="positive" href={`/${b.slug}`} target="_blank" rel="noreferrer"><strong>{b.name}</strong></a><br /><span className="caption faint">/{b.slug}</span></td>
                <td>{b.type}</td>
                <td>{b.country}</td>
                <td>{b.plan}</td>
                <td>{b.reviews ? `${b.rating?.toFixed(1)} (${b.reviews})` : "None"}</td>
                <td><span className={b.status === "live" ? "badge" : b.status === "suspended" ? "badge danger" : "badge neutral"}>{b.status?.replace("_", " ")}</span>{b.verified ? <span className="caption green"> · verified</span> : null}</td>
                <td style={{ textAlign: "right" }}>
                  {b.status === "suspended"
                    ? <button className="btn btn-secondary btn-small" onClick={() => act.mutate({ id: b.id!, suspend: false })}>Reinstate</button>
                    : <button className="btn btn-danger btn-small" onClick={() => act.mutate({ id: b.id!, suspend: true })}>Suspend</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
