"use client";

import type { ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { Loading } from "@/components/ui";
import { BusinessProvider } from "@/components/dashboard/BusinessContext";
import { Shell } from "@/components/dashboard/Shell";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const { loading, signedIn } = useAuth();
  if (loading) return <Loading />;
  if (!signedIn) return <ToSignIn />;
  return (
    <BusinessProvider>
      <Shell>{children}</Shell>
    </BusinessProvider>
  );
}

/** Signed out: the sign-in page, which brings you back here afterwards. */
function ToSignIn() {
  const path = usePathname();
  // A full navigation: the app router does not leave this layout while it is the one rendering.
  useEffect(() => window.location.replace(`/sign-in?next=${encodeURIComponent(path)}`), [path]);
  return <Loading label="Taking you to sign in" />;
}
