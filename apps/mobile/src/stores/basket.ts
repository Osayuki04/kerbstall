import { create } from "zustand";

export interface BasketLine {
  /** Product, variant and add-ons together: the same dish with different extras is a separate line. */
  key: string;
  productId: string;
  variantId?: string;
  addonIds: string[];
  name: string;
  /** Variant and add-on names, for the basket and receipt ("Large, Extra chicken"). */
  extras?: string;
  /** Price of one, extras included, in minor units. The API recalculates it; this is for display. */
  unitPrice: number;
  qty: number;
  photo?: string;
  max?: number | null;
}

interface Ctx {
  businessId: string;
  businessName: string;
  businessSlug: string;
  currency: string;
  dropId?: string | null;
}

interface Basket {
  businessId: string | null;
  businessName: string;
  businessSlug: string;
  currency: string;
  dropId: string | null;
  lines: BasketLine[];
  add: (ctx: Ctx, line: Omit<BasketLine, "qty" | "key">, qty?: number) => void;
  setQty: (key: string, qty: number) => void;
  clear: () => void;
  /** True when adding from this business or drop would empty the current basket. */
  wouldReplace: (businessId: string, dropId?: string | null) => boolean;
}

export const lineKey = (productId: string, variantId?: string, addonIds: string[] = []) => `${productId}|${variantId ?? ""}|${[...addonIds].sort().join(",")}`;

export const basketCount = (lines: BasketLine[]) => lines.reduce((n, l) => n + l.qty, 0);
export const basketSubtotal = (lines: BasketLine[]) => lines.reduce((n, l) => n + l.qty * l.unitPrice, 0);

/**
 * One basket at a time, for one business and, for food, one drop (C28). Stock across lines of the same product
 * is capped by `max` so people can't add more plates than are left; the API is still the judge at checkout.
 */
export const useBasket = create<Basket>((set, get) => ({
  businessId: null,
  businessName: "",
  businessSlug: "",
  currency: "GBP",
  dropId: null,
  lines: [],
  add: (ctx, line, qty = 1) => {
    const s = get();
    const fresh = s.wouldReplace(ctx.businessId, ctx.dropId);
    const lines = fresh ? [] : [...s.lines];
    const key = lineKey(line.productId, line.variantId, line.addonIds);
    const sameProduct = lines.filter((l) => l.productId === line.productId && l.key !== key).reduce((n, l) => n + l.qty, 0);
    const room = Math.max(0, (line.max ?? 99) - sameProduct);
    const i = lines.findIndex((l) => l.key === key);
    if (i >= 0) lines[i] = { ...lines[i]!, qty: Math.min(room, lines[i]!.qty + qty) };
    else if (room > 0) lines.push({ ...line, key, qty: Math.min(room, qty) });
    set({ businessId: ctx.businessId, businessName: ctx.businessName, businessSlug: ctx.businessSlug, currency: ctx.currency, dropId: ctx.dropId ?? null, lines });
  },
  setQty: (key, qty) =>
    set((s) => {
      const line = s.lines.find((l) => l.key === key);
      if (!line) return s;
      const others = s.lines.filter((l) => l.productId === line.productId && l.key !== key).reduce((n, l) => n + l.qty, 0);
      const capped = Math.max(0, Math.min((line.max ?? 99) - others, qty));
      return { lines: s.lines.map((l) => (l.key === key ? { ...l, qty: capped } : l)).filter((l) => l.qty > 0) };
    }),
  clear: () => set({ lines: [], businessId: null, dropId: null }),
  wouldReplace: (businessId, dropId) => {
    const s = get();
    return s.lines.length > 0 && (s.businessId !== businessId || s.dropId !== (dropId ?? null));
  },
}));
