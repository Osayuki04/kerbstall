"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { unwrap } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { money, time } from "@/lib/format";
import { useBusiness } from "@/components/dashboard/BusinessContext";
import { PageTitle } from "@/components/dashboard/Shell";
import { Empty, ErrorState, ListSkeleton } from "@/components/ui";

function monday(d: Date) {
  const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  return x;
}
const iso = (d: Date) => d.toISOString().slice(0, 10);

export default function Calendar() {
  const { api } = useAuth();
  const { business } = useBusiness();
  const qc = useQueryClient();
  const tz = business.timezone ?? "Europe/London";
  const [week, setWeek] = useState(() => monday(new Date()));
  const end = new Date(week);
  end.setUTCDate(end.getUTCDate() + 7);

  const q = useQuery({
    queryKey: ["calendar", business.id, iso(week)],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/calendar", { params: { path: { businessId: business.id! }, query: { from: week.toISOString(), to: end.toISOString() } } })),
  });
  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "complete" | "no-show" }) =>
      action === "complete"
        ? unwrap(api.POST("/v1/business/{businessId}/bookings/{id}/complete", { params: { path: { businessId: business.id!, id } } }))
        : unwrap(api.POST("/v1/business/{businessId}/bookings/{id}/no-show", { params: { path: { businessId: business.id!, id } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["calendar", business.id] }),
  });

  const shift = (n: number) => setWeek((w) => { const x = new Date(w); x.setUTCDate(x.getUTCDate() + n * 7); return x; });
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(week); d.setUTCDate(d.getUTCDate() + i); return iso(d); });

  return (
    <>
      <PageTitle
        title="Calendar"
        sub={`Week of ${week.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}`}
        action={
          <div className="row gap-8">
            <button className="icon-btn" onClick={() => shift(-1)} aria-label="Previous week"><ChevronLeft size={18} strokeWidth={1.75} /></button>
            <button className="btn btn-secondary btn-small" onClick={() => setWeek(monday(new Date()))}>This week</button>
            <button className="icon-btn" onClick={() => shift(1)} aria-label="Next week"><ChevronRight size={18} strokeWidth={1.75} /></button>
          </div>
        }
      />
      {q.isLoading && <ListSkeleton rows={6} />}
      {q.isError && <ErrorState retry={() => q.refetch()} />}
      {q.data && q.data.length === 0 && <div className="card"><Empty title="No bookings this week" /></div>}
      {q.data && q.data.length > 0 && (
        <div className="stack gap-16">
          {days.map((day) => {
            const list = q.data.filter((b) => b.start && new Date(b.start).toLocaleDateString("en-CA", { timeZone: tz }) === day);
            if (!list.length) return null;
            return (
              <section key={day} className="stack gap-8">
                <h2 className="heading">{new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })}</h2>
                <table className="table">
                  <thead><tr><th>Time</th><th>Client</th><th>Service</th><th>Price</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
                  <tbody>
                    {list.map((b) => (
                      <tr key={b.id}>
                        <td>{time(b.start, tz)}–{time(b.end, tz)}</td>
                        <td>{b.customer?.name}</td>
                        <td>{b.service?.name}{b.staff?.name ? <span className="faint"> · {b.staff.name}</span> : null}</td>
                        <td>{money(b.total, b.currency)}{b.balanceDue ? <span className="faint"> ({money(b.balanceDue, b.currency)} due)</span> : null}</td>
                        <td><span className={b.status === "confirmed" ? "badge" : b.status === "no_show" ? "badge danger" : "badge neutral"}>{b.status?.replace("_", " ")}</span></td>
                        <td style={{ textAlign: "right" }}>
                          {b.status === "confirmed" && b.start && new Date(b.start) < new Date() && (
                            <div className="row gap-8" style={{ justifyContent: "flex-end" }}>
                              <button className="btn btn-secondary btn-small" disabled={act.isPending} onClick={() => act.mutate({ id: b.id!, action: "complete" })}>Done</button>
                              <button className="btn btn-danger btn-small" disabled={act.isPending} onClick={() => act.mutate({ id: b.id!, action: "no-show" })}>No-show</button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
