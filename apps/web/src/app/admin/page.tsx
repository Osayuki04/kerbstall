"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { unwrap } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { PageTitle } from "@/components/dashboard/Shell";
import { ErrorState, ListSkeleton } from "@/components/ui";

export default function AdminOverview() {
  const { api } = useAuth();
  const q = useQuery({ queryKey: ["admin-overview"], queryFn: () => unwrap(api.GET("/v1/admin/overview")) });
  if (q.isLoading) return <ListSkeleton />;
  if (q.isError || !q.data) return <ErrorState retry={() => q.refetch()} />;
  const o = q.data;
  const tiles = [
    { label: "Verifications waiting", value: o.verificationsWaiting, href: "/admin/verifications" },
    { label: "Open reports", value: o.reportsOpen, href: "/admin/reports" },
    { label: "In review", value: o.businessesInReview, href: "/admin/businesses?status=in_review" },
    { label: "Live", value: o.businessesLive, href: "/admin/businesses?status=live" },
    { label: "Suspended", value: o.businessesSuspended, href: "/admin/businesses?status=suspended" },
  ];
  return (
    <>
      <PageTitle title="Overview" />
      <div className="grid-3">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="card stat"><p className="small muted">{t.label}</p><p className="value">{t.value ?? 0}</p></Link>
        ))}
      </div>
    </>
  );
}
