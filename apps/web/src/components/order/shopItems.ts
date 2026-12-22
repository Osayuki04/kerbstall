import type { Schemas } from "@plug/api-client";
import type { OrderItem } from "./OrderFlow";

export function shopItems(products: Schemas["ProfileServiceProductItem"][]): OrderItem[] {
  return products.map((it) => ({
    productId: it.id!,
    name: it.name ?? "",
    description: it.description,
    photo: it.photo,
    price: it.price ?? 0,
    left: it.left,
    soldOut: it.soldOut,
  }));
}

