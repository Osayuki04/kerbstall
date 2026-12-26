import Link from "next/link";
import { Search } from "lucide-react";
import { AccountMenu } from "./AccountMenu";

export function SiteHeader({ q }: { q?: string }) {
  return (
    <header className="topbar">
      <div className="wide row gap-16" style={{ width: "100%" }}>
        <Link href="/" className="logo" aria-label="Kerbstall home">
          kerbstall
        </Link>
        <form action="/explore" className="row grow" role="search" style={{ maxWidth: 520 }}>
          <label htmlFor="site-q" className="sr-only">
            Search
          </label>
          <div className="row gap-8" style={{ width: "100%", height: 42, border: "1px solid var(--line)", borderRadius: 12, padding: "0 12px", background: "var(--bg)" }}>
            <Search size={18} strokeWidth={1.75} aria-hidden="true" color="var(--ink3)" />
            <input id="site-q" name="q" defaultValue={q} placeholder="Braids, barbers, jollof, cakes" style={{ border: 0, background: "transparent", font: "inherit", width: "100%", outline: "none" }} />
          </div>
        </form>
        <nav className="row gap-16 small" aria-label="Main" style={{ marginLeft: "auto", alignItems: "center" }}>
          <Link href="/start">For businesses</Link>
          <AccountMenu signInClass="" />
        </nav>
      </div>
    </header>
  );
}
