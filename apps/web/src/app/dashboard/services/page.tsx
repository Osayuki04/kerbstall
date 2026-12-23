"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { unwrap } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { duration, money } from "@/lib/format";
import { isFood, useBusiness } from "@/components/dashboard/BusinessContext";
import { PageTitle } from "@/components/dashboard/Shell";
import { Empty, ErrorState, ListSkeleton } from "@/components/ui";

export default function Services() {
  const { business } = useBusiness();
  return isFood(business) ? <Products /> : <ServiceList />;
}

function ServiceList() {
  const { api } = useAuth();
  const { business } = useBusiness();
  const qc = useQueryClient();
  const params = { path: { businessId: business.id! } };
  const q = useQuery({ queryKey: ["services", business.id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/services", { params })) });
  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => unwrap(api.PATCH("/v1/business/{businessId}/services/{serviceId}", { params: { path: { businessId: business.id!, serviceId: id } }, body: { active } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["services", business.id] }),
  });
  return (
    <>
      <PageTitle title="Services" sub="Add and edit services in the Kerbstall app. Turn them on or off here." />
      {q.isLoading && <ListSkeleton />}
      {q.isError && <ErrorState retry={() => q.refetch()} />}
      {q.data?.length === 0 && <div className="card"><Empty title="No services yet" /></div>}
      {q.data && q.data.length > 0 && (
        <table className="table">
          <thead><tr><th>Service</th><th>Length</th><th>Price</th><th>Deposit</th><th>Showing</th></tr></thead>
          <tbody>
            {q.data.map((s) => (
              <tr key={s.id}>
                <td><strong>{s.name}</strong><br /><span className="caption faint">{s.category}</span></td>
                <td>{duration(s.durationMin)}</td>
                <td>{s.priceFrom ? "from " : ""}{money(s.price, s.currency)}</td>
                <td>{s.deposit ? money(s.deposit, s.currency) : "None"}</td>
                <td>
                  <label className="row gap-8 small">
                    <input type="checkbox" checked={!!s.active} onChange={(e) => toggle.mutate({ id: s.id!, active: e.target.checked })} disabled={toggle.isPending} />
                    {s.active ? "On" : "Off"}
                  </label>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function Products() {
  const { api } = useAuth();
  const { business } = useBusiness();
  const q = useQuery({ queryKey: ["products", business.id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/products", { params: { path: { businessId: business.id! } } })) });
  return (
    <>
      <PageTitle title="Menu" sub="Dishes and products you sell. Stock and menus live in the Kerbstall app." />
      {q.isLoading && <ListSkeleton />}
      {q.isError && <ErrorState retry={() => q.refetch()} />}
      {q.data?.length === 0 && <div className="card"><Empty title="Nothing on the menu yet" /></div>}
      {q.data && q.data.length > 0 && (
        <table className="table">
          <thead><tr><th>Item</th><th>Price</th><th>Cost</th><th>Margin</th></tr></thead>
          <tbody>
            {q.data.map((p) => (
              <tr key={p.id}>
                <td><strong>{p.name}</strong>{p.allergens?.length ? <><br /><span className="caption faint">Contains {p.allergens.join(", ")}</span></> : null}</td>
                <td>{money(p.price, p.currency)}</td>
                <td>{p.cost != null ? money(p.cost, p.currency) : "Not set"}</td>
                <td>{p.marginPercent != null ? `${p.marginPercent}%` : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
