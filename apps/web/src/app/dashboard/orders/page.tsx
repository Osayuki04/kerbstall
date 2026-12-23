"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { unwrap, type Schemas } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { money, time } from "@/lib/format";
import { useBusiness } from "@/components/dashboard/BusinessContext";
import { PageTitle } from "@/components/dashboard/Shell";
import { Empty, ErrorState, ListSkeleton } from "@/components/ui";

type Order = Schemas["OrderViewsOrderView"];
type Next = "preparing" | "ready" | "complete";

export default function Orders() {
  const { api } = useAuth();
  const { business } = useBusiness();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["board", business.id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/orders/board", { params: { path: { businessId: business.id! } } })), refetchInterval: 10_000 });
  const move = useMutation({
    mutationFn: ({ id, to }: { id: string; to: Next }) => {
      const params = { path: { businessId: business.id!, id } };
      if (to === "preparing") return unwrap(api.POST("/v1/business/{businessId}/orders/{id}/preparing", { params }));
      if (to === "ready") return unwrap(api.POST("/v1/business/{businessId}/orders/{id}/ready", { params }));
      return unwrap(api.POST("/v1/business/{businessId}/orders/{id}/complete", { params }));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["board", business.id] }),
  });

  if (q.isLoading) return <ListSkeleton rows={6} />;
  if (q.isError || !q.data) return <ErrorState retry={() => q.refetch()} />;
  const b = q.data;
  const cols: { title: string; list?: Order[]; next?: Next; label?: string }[] = [
    { title: "New", list: b.newOrders, next: "preparing", label: "Start" },
    { title: "Preparing", list: b.preparing, next: "ready", label: "Mark ready" },
    { title: "Ready", list: b.ready, next: "complete", label: "Collected" },
    { title: "Out for delivery", list: b.outForDelivery, next: "complete", label: "Delivered" },
  ];
  return (
    <>
      <PageTitle title="Orders" sub={b.drop ? `${b.drop.title} · order by ${time(b.drop.orderCutoff)}` : "Shop orders"} />
      {cols.every((c) => !c.list?.length) ? (
        <div className="card"><Empty title="No orders yet" body="They appear here the moment someone pays." /></div>
      ) : (
        <div className="board">
          {cols.map((c) => (
            <section key={c.title} className="board-col" aria-label={c.title}>
              <h2 className="heading row between">{c.title}<span className="badge neutral">{c.list?.length ?? 0}</span></h2>
              {c.list?.map((o) => (
                <article key={o.id} className="card card-tight stack gap-8">
                  <div className="row between"><strong>{o.code}</strong><span className="small muted">{o.slot?.start ? time(o.slot.start) : ""}</span></div>
                  <span className="body">{o.customer?.name}</span>
                  <span className="small muted">{o.summary}</span>
                  <div className="row between"><span className="small">{money(o.total, o.currency)}</span>
                    {c.next && (
                      <button className="btn btn-primary btn-small" disabled={move.isPending} onClick={() => move.mutate({ id: o.id!, to: c.next! })}>{c.label}</button>
                    )}
                  </div>
                </article>
              ))}
            </section>
          ))}
        </div>
      )}
    </>
  );
}
