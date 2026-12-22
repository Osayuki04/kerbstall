import type { Schemas } from "./api";

type Profile = Schemas["ProfileServiceProfile"];
type Drop = Schemas["DropServiceDropView"];

/** A thing you can put in the basket, whether it comes from a food drop or a shop's standing products. */
export interface ShopItem {
  productId: string;
  name: string;
  description?: string;
  photo?: string;
  price: number;
  left?: number | null;
  soldOut: boolean;
  allergens: string[];
  dietary: string[];
  variants: Schemas["CatalogServiceVariantView"][];
  addons: Schemas["ProfileServiceAddon"][];
}

/** The drop to show: the one asked for, else the first that is still taking orders, else the first live one. */
export function pickDrop(p: Profile | undefined, dropId?: string): Drop | undefined {
  const drops = p?.drops ?? [];
  return drops.find((d) => d.id === dropId) ?? drops.find((d) => d.takingOrders) ?? drops[0];
}

export function shopItems(p: Profile | undefined, drop?: Drop): ShopItem[] {
  if (!p) return [];
  const addons = (id: string) => ((p.addonsByProduct ?? {}) as unknown as Record<string, Schemas["ProfileServiceAddon"][]>)[id] ?? [];
  if (drop) {
    return (drop.items ?? []).map((i) => ({
      productId: i.productId!,
      name: i.name ?? "",
      description: i.description,
      photo: i.photo,
      price: i.price ?? 0,
      left: i.qtyLeft,
      soldOut: !!i.soldOut || (i.qtyLeft ?? 1) <= 0,
      allergens: i.allergens ?? [],
      dietary: i.dietary ?? [],
      variants: [],
      addons: addons(i.productId!),
    }));
  }
  return (p.products ?? []).map((i) => ({
    productId: i.id!,
    name: i.name ?? "",
    description: i.description,
    photo: i.photo,
    price: i.price ?? 0,
    left: i.left,
    soldOut: !!i.soldOut,
    allergens: i.allergens ?? [],
    dietary: i.dietary ?? [],
    variants: (i.variants ?? []).filter((v) => v.active !== false),
    addons: addons(i.id!),
  }));
}
