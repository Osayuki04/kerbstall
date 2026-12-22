"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { unwrap } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { money, when } from "@/lib/format";
import { useBusiness } from "@/components/dashboard/BusinessContext";
import { PageTitle } from "@/components/dashboard/Shell";
import { Empty, ErrorState, ListSkeleton } from "@/components/ui";

export default function Money() {
  const { api } = useAuth();
  const { business } = useBusiness();
  const params = { path: { businessId: business.id! } };
  const s = useQuery({ queryKey: ["money", business.id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/money", { params })) });
  const tx = useInfiniteQuery({
    queryKey: ["tx", business.id],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => unwrap(api.GET("/v1/business/{businessId}/transactions", { params: { ...params, query: { cursor: pageParam, limit: 25 } } })),
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  if (s.isLoading) return <ListSkeleton />;
  if (s.isError || !s.data) return <ErrorState retry={() => s.refetch()} />;
  const m = s.data;
  const items = tx.data?.pages.flatMap((p) => p.items ?? []) ?? [];
  return (
    <>
      <PageTitle title="Money" />
      <div className="stack gap-24">
        <div className="grid-3">
          <div className="card stat"><p className="small muted">Today</p><p className="value">{money(m.today, m.currency)}</p></div>
          <div className="card stat"><p className="small muted">This week</p><p className="value">{money(m.thisWeek, m.currency)}</p><p className="caption faint">Last week {money(m.lastWeek, m.currency)}</p></div>
          <div className="card stat"><p className="small muted">Next payout</p><p className="value">{m.nextPayout ? money(m.nextPayout.amount, m.currency) : "None yet"}</p>{m.nextPayout?.arrivalDate && <p className="caption faint">Arrives {new Date(m.nextPayout.arrivalDate).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</p>}</div>
        </div>
        {m.accounts?.some((a) => !a.payoutsEnabled) && <p className="note">Finish setting up payouts in the Plug app so money can reach your bank.</p>}
        <section className="stack gap-12" aria-labelledby="tx">
          <h2 id="tx" className="title">Payments</h2>
          {tx.isLoading && <ListSkeleton />}
          {tx.isError && <ErrorState retry={() => tx.refetch()} />}
          {tx.data && items.length === 0 && <div className="card"><Empty title="No payments yet" /></div>}
          {items.length > 0 && (
            <table className="table">
              <thead><tr><th>When</th><th>For</th><th>Method</th><th>Status</th><th style={{ textAlign: "right" }}>Amount</th><th style={{ textAlign: "right" }}>Fee</th></tr></thead>
              <tbody>
                {items.map((p) => (
                  <tr key={p.id}>
                    <td>{when(p.createdAt)}</td>
                    <td>{p.purpose?.replace("_", " ")}</td>
                    <td>{p.method?.replace("_", " ") ?? p.provider}</td>
                    <td><span className={p.status === "succeeded" ? "badge" : p.status === "failed" ? "badge danger" : "badge cream"}>{p.status?.replace("_", " ")}</span></td>
                    <td style={{ textAlign: "right" }}>{money(p.amount, p.currency)}</td>
                    <td style={{ textAlign: "right" }} className="faint">{money(p.fee, p.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {tx.hasNextPage && <button className="btn btn-secondary btn-small" style={{ alignSelf: "center" }} onClick={() => tx.fetchNextPage()} disabled={tx.isFetchingNextPage}>Show more</button>}
        </section>
      </div>
    </>
  );
}
