"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { unwrap } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { useBusiness } from "@/components/dashboard/BusinessContext";
import { PageTitle } from "@/components/dashboard/Shell";
import { Avatar, Empty, ErrorState, ListSkeleton } from "@/components/ui";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "regulars", label: "Regulars" },
  { key: "new", label: "New" },
  { key: "lapsed", label: "Not seen lately" },
];

export default function Clients() {
  const { api } = useAuth();
  const { business } = useBusiness();
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const list = useQuery({
    queryKey: ["clients", business.id, filter, q],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/clients", { params: { path: { businessId: business.id! }, query: { filter, q: q || undefined } } })),
  });
  const counts = (list.data?.counts ?? {}) as Record<string, number>;
  return (
    <>
      <PageTitle title="Clients" sub={list.data ? `${list.data.total} people have booked or ordered` : undefined} />
      <div className="row gap-12" style={{ marginBottom: 16, flexWrap: "wrap" }}>
        <div className="chips">
          {FILTERS.map((f) => (
            <button key={f.key} className="chip" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
              {f.label}{counts[f.key] != null ? ` · ${counts[f.key]}` : ""}
            </button>
          ))}
        </div>
        <label htmlFor="client-q" className="sr-only">Search clients</label>
        <input id="client-q" className="input" style={{ maxWidth: 280, height: 40 }} placeholder="Search by name or number" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="grid-2" style={{ gridTemplateColumns: "1fr minmax(280px, 380px)", alignItems: "start" }}>
        <div className="card list" style={{ padding: "0 16px" }}>
          {list.isLoading && <div style={{ padding: "16px 0" }}><ListSkeleton /></div>}
          {list.isError && <ErrorState retry={() => list.refetch()} />}
          {list.data?.clients?.length === 0 && <Empty title="No clients match" />}
          {list.data?.clients?.map((c) => (
            <button key={c.id} onClick={() => setOpen(c.id!)} className="list-row" style={{ width: "100%", background: "none", border: 0, textAlign: "left", cursor: "pointer" }}>
              <Avatar name={c.name} size={40} />
              <div className="grow stack">
                <span className="body" style={{ fontWeight: 600 }}>{c.name}</span>
                <span className="small muted">{c.subtitle}</span>
              </div>
              <div className="row gap-4">{c.tags?.slice(0, 2).map((t) => <span key={t} className="badge neutral">{t}</span>)}</div>
              <span className="small">{c.spendLabel}</span>
            </button>
          ))}
        </div>
        {open && <ClientCard id={open} />}
      </div>
    </>
  );
}

function ClientCard({ id }: { id: string }) {
  const { api } = useAuth();
  const { business } = useBusiness();
  const q = useQuery({ queryKey: ["client", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/clients/{clientId}", { params: { path: { businessId: business.id!, clientId: id } } })) });
  if (q.isLoading) return <div className="card"><ListSkeleton rows={2} /></div>;
  if (q.isError || !q.data) return <ErrorState retry={() => q.refetch()} />;
  const c = q.data;
  return (
    <aside className="card stack gap-12" aria-label={c.name}>
      <div className="row gap-12"><Avatar name={c.name} size={48} /><div className="stack"><h2 className="heading">{c.name}</h2><span className="small muted">Client since {c.since}</span></div></div>
      <div className="row gap-4" style={{ flexWrap: "wrap" }}>{c.tags?.map((t) => <span key={t} className="badge">{t}</span>)}</div>
      <div className="grid-3" style={{ gap: 8 }}>
        <div><p className="caption faint">Visits</p><p className="heading">{c.visits}</p></div>
        <div><p className="caption faint">Spent</p><p className="heading">{c.spendLabel}</p></div>
        <div><p className="caption faint">No-shows</p><p className="heading">{c.noShows}</p></div>
      </div>
      {c.phone && <p className="small"><a className="positive" href={`tel:${c.phone}`}>{c.phone}</a></p>}
      {c.notes && <p className="note">{c.notes}</p>}
      <h3 className="small muted">History</h3>
      <ul className="list" style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {c.history?.map((h) => (
          <li key={h.id} className="list-row" style={{ padding: "8px 0" }}>
            <div className="grow stack"><span className="small">{h.title}</span><span className="caption faint">{h.when}</span></div>
            <span className="small">{h.amountLabel}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}
