"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Banknote, CalendarDays, Globe, Inbox, LayoutList, LogOut, Package, Scissors, Sun, Users } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { isFood, useBusiness } from "./BusinessContext";

const S = { size: 18, strokeWidth: 1.75, "aria-hidden": true } as const;

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { business, all, choose } = useBusiness();
  const { signOut } = useAuth();
  const food = isFood(business);
  const nav = [
    { href: "/dashboard", label: "Today", icon: <Sun {...S} /> },
    food
      ? { href: "/dashboard/orders", label: "Orders", icon: <Package {...S} /> }
      : { href: "/dashboard/calendar", label: "Calendar", icon: <CalendarDays {...S} /> },
    { href: "/dashboard/inbox", label: "Inbox", icon: <Inbox {...S} /> },
    { href: "/dashboard/clients", label: "Clients", icon: <Users {...S} /> },
    { href: "/dashboard/services", label: food ? "Menu" : "Services", icon: food ? <LayoutList {...S} /> : <Scissors {...S} /> },
    { href: "/dashboard/site", label: "Site", icon: <Globe {...S} /> },
    { href: "/dashboard/money", label: "Money", icon: <Banknote {...S} /> },
  ];
  return (
    <div className="shell">
      <nav className="side" aria-label="Dashboard">
        <span className="brand">plug</span>
        {all.length > 1 ? (
          <select className="select" style={{ height: 40, marginBottom: 12, background: "rgba(255,255,255,0.08)", color: "white", border: 0 }} value={business.id} onChange={(e) => choose(e.target.value)} aria-label="Business">
            {all.map((m) => <option key={m.business.id} value={m.business.id}>{m.business.name}</option>)}
          </select>
        ) : (
          <span className="small" style={{ padding: "0 12px 12px", color: "#c7ccbc" }}>{business.name}</span>
        )}
        {nav.map((n) => (
          <Link key={n.href} href={n.href} aria-current={(n.href === "/dashboard" ? path === n.href : path.startsWith(n.href)) ? "page" : undefined}>
            {n.icon}
            {n.label}
          </Link>
        ))}
        <span className="spacer" />
        <a href="#" onClick={(e) => { e.preventDefault(); void signOut(); }}>
          <LogOut {...S} /> Sign out
        </a>
      </nav>
      <main className="main">{children}</main>
    </div>
  );
}

export function PageTitle({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="row between gap-16" style={{ marginBottom: 24, flexWrap: "wrap" }}>
      <div className="stack gap-4">
        <h1 className="display">{title}</h1>
        {sub && <p className="body muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
