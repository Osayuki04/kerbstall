"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { unwrap, type Schemas } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import Link from "next/link";
import { ErrorState, Loading } from "@/components/ui";

type Info = Schemas["BusinessDirectoryBusinessInfo"];
interface Membership {
  business: Info;
  staffId: string;
  role: string;
  permissions: string[];
}

const Ctx = createContext<{ business: Info; membership: Membership; all: Membership[]; choose: (id: string) => void } | null>(null);
const KEY = "plug.business";

export function BusinessProvider({ children }: { children: ReactNode }) {
  const { api } = useAuth();
  const mine = useQuery({ queryKey: ["mine"], queryFn: () => unwrap(api.GET("/v1/business/mine")) as unknown as Promise<Membership[]> });
  const [chosen, setChosen] = useState<string | null>(null);
  useEffect(() => setChosen(window.localStorage.getItem(KEY)), []);

  if (mine.isLoading) return <Loading label="Loading your business" />;
  if (mine.isError) return <ErrorState retry={() => mine.refetch()} />;
  const all = mine.data ?? [];
  if (all.length === 0) return <NoBusiness />;
  const membership = all.find((m) => m.business.id === chosen) ?? all[0]!;
  const choose = (id: string) => {
    window.localStorage.setItem(KEY, id);
    setChosen(id);
  };
  return <Ctx.Provider value={{ business: membership.business, membership, all, choose }}>{children}</Ctx.Provider>;
}

/** Signed in, but no business yet: set one up here, or carry on as a customer. */
function NoBusiness() {
  const { me, signOut } = useAuth();
  return (
    <main className="page on-bg">
      <div className="pad stack gap-16" style={{ paddingTop: 72 }}>
        <h1 className="display">Set up your business</h1>
        <p className="body muted">
          {me?.name ? `${me.name.split(" ")[0]}, you` : "You"} do not have a business on Kerbstall yet. Setting one up takes about five
          minutes, and nothing goes public until we have checked it.
        </p>
        <Link href="/start/setup" className="btn btn-primary btn-block" data-testid="start-setup">Set up a business</Link>
        <Link href="/explore" className="btn btn-secondary btn-block">Book and order as a customer</Link>
        <button type="button" className="btn btn-ghost btn-block" onClick={() => void signOut()} data-testid="sign-out">
          Sign out{me?.username ? ` of @${me.username}` : ""}
        </button>
      </div>
    </main>
  );
}

export function useBusiness() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useBusiness needs BusinessProvider");
  return c;
}

export function isFood(b: Info) {
  return b.type === "food" || b.type === "products";
}
