import { create } from "zustand";

export type SellType = "service" | "food" | "products" | "mixed";
export type Setup = "solo" | "team" | "multi_location";

interface Draft {
  type: SellType;
  setup: Setup;
  categories: string[];
  set: (p: Partial<Omit<Draft, "set">>) => void;
}

/** B02 answers, held until B03 creates the business with them. */
export const useOnboarding = create<Draft>((set) => ({
  type: "service",
  setup: "solo",
  categories: [],
  set: (p) => set(p),
}));
