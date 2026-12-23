import Link from "next/link";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/SiteHeader";

/** Plain reading layout for the terms and privacy pages. */
export function Legal({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <main className="page on-bg">
      <SiteHeader />
      <article style={{ padding: "8px 20px 48px", lineHeight: 1.6, color: "var(--ink)" }}>
        <h1 style={{ fontSize: 28, fontWeight: 600, margin: "8px 0 4px" }}>{title}</h1>
        <p style={{ color: "var(--ink2)", fontSize: 14, marginBottom: 24 }}>Last updated {updated}</p>
        {children}
        <p style={{ marginTop: 32, fontSize: 14, color: "var(--ink2)" }}>
          Questions? Email <a href="mailto:admin@kerbstall.com">admin@kerbstall.com</a>. See also <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy</Link>.
        </p>
      </article>
    </main>
  );
}

export function H({ children }: { children: ReactNode }) {
  return <h2 style={{ fontSize: 18, fontWeight: 600, margin: "28px 0 8px" }}>{children}</h2>;
}
