"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { unwrap, type Schemas } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { Empty, ErrorState, Loading } from "@/components/ui";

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
  if (all.length === 0)
    return (
      <Empty
        title="You do not have a business on Kerbstall yet"
        body="Set one up in the Kerbstall app: it takes about five minutes. Then come back here to run it from a bigger screen."
        action={<a className="btn btn-primary" href="https://kerbstall.com/app">Get the app</a>}
      />
    );
  const membership = all.find((m) => m.business.id === chosen) ?? all[0]!;
  const choose = (id: string) => {
    window.localStorage.setItem(KEY, id);
    setChosen(id);
  };
  return <Ctx.Provider value={{ business: membership.business, membership, all, choose }}>{children}</Ctx.Provider>;
}

export function useBusiness() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useBusiness needs BusinessProvider");
  return c;
}

export function isFood(b: Info) {
  return b.type === "food" || b.type === "products";
}
