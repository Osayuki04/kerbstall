"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { BadgeCheck, Building2, Flag, LayoutDashboard, LogOut, RotateCcw } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { AccountForm } from "@/components/AccountForm";
import { Empty, Loading } from "@/components/ui";

const S = { size: 18, strokeWidth: 1.75, "aria-hidden": true } as const;

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { loading, signedIn, me, signOut } = useAuth();
  const path = usePathname();
  if (loading) return <Loading />;
  if (!signedIn)
    return (
      <main className="page on-bg">
        <div className="pad" style={{ paddingTop: 56 }}>
          <AccountForm allowSignUp={false} title="Kerbstall admin" intro="Sign in with your admin account." onDone={() => undefined} />
        </div>
      </main>
    );
  if (!me?.roles?.includes("admin")) return <main className="page on-bg"><Empty title="This area is for the Kerbstall team" /></main>;
  const nav = [
    { href: "/admin", label: "Overview", icon: <LayoutDashboard {...S} /> },
    { href: "/admin/verifications", label: "Verifications", icon: <BadgeCheck {...S} /> },
    { href: "/admin/businesses", label: "Businesses", icon: <Building2 {...S} /> },
    { href: "/admin/reports", label: "Reports", icon: <Flag {...S} /> },
    { href: "/admin/webhooks", label: "Webhooks", icon: <RotateCcw {...S} /> },
  ];
  return (
    <div className="shell">
      <nav className="side" aria-label="Admin">
        <span className="brand">plug admin</span>
        {nav.map((n) => (
          <Link key={n.href} href={n.href} aria-current={(n.href === "/admin" ? path === n.href : path.startsWith(n.href)) ? "page" : undefined}>{n.icon}{n.label}</Link>
        ))}
        <span className="spacer" />
        <a href="#" onClick={(e) => { e.preventDefault(); void signOut(); }}><LogOut {...S} /> Sign out</a>
      </nav>
      <main className="main">{children}</main>
    </div>
  );
}
