"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { AccountMenu } from "@/components/AccountMenu";

const NAV = [
  { href: "/explore", label: "Explore" },
  { href: "/pricing", label: "Pricing" },
  { href: "/about", label: "About" },
];

/** The header on every public page: the wordmark, the main pages, and sign in or the way back to your account. */
export function MarketingHeader() {
  const { signedIn, me, loading, signOut } = useAuth();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const sellerSide = path.startsWith("/start") || path === "/pricing";

  const account = loading ? null : signedIn ? (
    <AccountMenu />
  ) : (
    <>
      <Link href="/sign-in" className="btn btn-ghost btn-small" data-testid="nav-sign-in">
        Sign in
      </Link>
      <Link href="/start/setup" className="btn btn-primary btn-small" data-testid="nav-start">
        List your business
      </Link>
    </>
  );
  // The phone menu lists the account pages in full rather than opening a second menu inside it.
  const sheetAccount = loading ? null : signedIn ? (
    <>
      <Link href="/me" className="mk-sheet-link">Bookings</Link>
      <Link href="/me?tab=orders" className="mk-sheet-link">Orders</Link>
      <Link href="/me?tab=saved" className="mk-sheet-link">Saved and following</Link>
      {me?.roles?.includes("business_owner") && <Link href="/dashboard" className="mk-sheet-link">Business dashboard</Link>}
      <button type="button" className="btn btn-secondary" onClick={() => void signOut()}>Sign out</button>
    </>
  ) : (
    account
  );

  return (
    <header className="mk-header">
      <div className="wide mk-header-inner">
        <Link href="/" className="logo" aria-label="Kerbstall home">
          kerbstall
        </Link>
        <nav className="mk-switch" aria-label="Who Kerbstall is for">
          <Link href="/" aria-current={!sellerSide ? "true" : undefined}>For customers</Link>
          <Link href="/start" aria-current={sellerSide ? "true" : undefined}>For businesses</Link>
        </nav>
        <nav className="mk-nav" aria-label="Main">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={path === n.href ? "page" : undefined}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="mk-account">{account}</div>
        <button type="button" className="icon-btn mk-menu-btn" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? <X size={18} strokeWidth={1.6} /> : <Menu size={18} strokeWidth={1.6} />}
        </button>
      </div>
      {open && (
        <div className="mk-sheet">
          <nav className="stack" aria-label="Main">
            <Link href="/start" className="mk-sheet-link">For businesses</Link>
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="mk-sheet-link">
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="stack gap-8">{sheetAccount}</div>
        </div>
      )}
    </header>
  );
}
