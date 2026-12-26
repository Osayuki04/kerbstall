"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { initials } from "@/lib/format";

/** Sign in, or once signed in your initials opening a menu: your bookings, orders, saved, the dashboard if you run a business. */
export function AccountMenu({ signInClass = "btn btn-ghost btn-small" }: { signInClass?: string }) {
  const { signedIn, me, loading, signOut } = useAuth();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  if (loading) return <span className="am-placeholder" aria-hidden="true" />;
  if (!signedIn)
    return (
      <Link href={`/sign-in${path && path !== "/" ? `?next=${encodeURIComponent(path)}` : ""}`} className={signInClass} data-testid="nav-sign-in">
        Sign in
      </Link>
    );

  const owner = me?.roles?.includes("business_owner");
  return (
    <div className="am" ref={box}>
      <button type="button" className="am-btn" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((o) => !o)} aria-label="Your account">
        {me?.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={me.avatarUrl} alt="" />
        ) : (
          <span>{initials(me?.name ?? me?.username)}</span>
        )}
      </button>
      {open && (
        <div className="am-menu" role="menu">
          <div className="am-who">
            <p>{me?.name ?? me?.username}</p>
            {me?.username && <p className="am-sub">@{me.username}</p>}
          </div>
          <Link role="menuitem" href="/me">Bookings</Link>
          <Link role="menuitem" href="/me?tab=orders">Orders</Link>
          <Link role="menuitem" href="/me?tab=saved">Saved and following</Link>
          <Link role="menuitem" href="/me?tab=packages">Packages</Link>
          {owner ? (
            <Link role="menuitem" href="/dashboard" className="am-strong">Business dashboard</Link>
          ) : (
            <Link role="menuitem" href="/start/setup">List your business</Link>
          )}
          <button role="menuitem" type="button" onClick={() => void signOut()}>Sign out</button>
        </div>
      )}
    </div>
  );
}
