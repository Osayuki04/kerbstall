import { router } from "expo-router";
import { useSession } from "@/stores/session";

/**
 * Opens the screen a notification points at. The API sends `{ type, id }` with every push and feed item
 * (the notification's ref), so one table decides where a tap goes in each mode.
 */
export function openRef(type: unknown, id: unknown): boolean {
  if (typeof type !== "string" || typeof id !== "string") return false;
  const business = useSession.getState().mode === "business";
  if (business) {
    switch (type) {
      case "appointment": router.push({ pathname: "/(business)/appointment/[id]", params: { id } }); return true;
      case "order": router.push({ pathname: "/(business)/order/[id]", params: { id } }); return true;
      case "conversation": router.push({ pathname: "/(business)/conversation/[id]", params: { id } }); return true;
      case "product": router.push({ pathname: "/(business)/product/[id]", params: { id } }); return true;
      case "drop": router.push({ pathname: "/(business)/drops/fulfilment", params: { dropId: id } }); return true;
      case "supply": router.push("/(business)/supplies"); return true;
      case "staff": router.push("/(business)/staff"); return true;
      case "business": router.push("/(business)/assistant"); return true;
      case "review": router.push("/(business)/reviews"); return true;
      default: router.push("/(business)/(tabs)"); return true;
    }
  }
  switch (type) {
    case "appointment": router.push({ pathname: "/(customer)/booking/[id]", params: { id } }); return true;
    case "order": router.push({ pathname: "/(customer)/order/[id]", params: { id } }); return true;
    case "conversation": router.push({ pathname: "/chat/[id]", params: { id } }); return true;
    case "business": router.push({ pathname: "/(customer)/business/[slug]", params: { slug: id } }); return true;
    default: return false;
  }
}
