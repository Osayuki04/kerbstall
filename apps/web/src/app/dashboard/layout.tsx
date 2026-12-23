"use client";

import type { ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import { AccountForm } from "@/components/AccountForm";
import { Loading } from "@/components/ui";
import { BusinessProvider } from "@/components/dashboard/BusinessContext";
import { Shell } from "@/components/dashboard/Shell";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const { loading, signedIn } = useAuth();
  if (loading) return <Loading />;
  if (!signedIn)
    return (
      <main className="page on-bg">
        <div className="pad" style={{ paddingTop: 56 }}>
          <AccountForm title="Sign in to your business" intro="Use the username and password from the Kerbstall app." onDone={() => undefined} />
        </div>
      </main>
    );
  return (
    <BusinessProvider>
      <Shell>{children}</Shell>
    </BusinessProvider>
  );
}
