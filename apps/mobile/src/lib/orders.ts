import { api, unwrap } from "./api";

export type OrderStep = "preparing" | "ready" | "out-for-delivery" | "complete";

/** Moves an order to its next state (B27, B26). Marking it ready texts the customer (order_ready). */
export function advanceOrder(businessId: string, id: string, to: OrderStep) {
  const params = { path: { businessId, id } };
  switch (to) {
    case "preparing": return unwrap(api.POST("/v1/business/{businessId}/orders/{id}/preparing", { params }));
    case "ready": return unwrap(api.POST("/v1/business/{businessId}/orders/{id}/ready", { params }));
    case "out-for-delivery": return unwrap(api.POST("/v1/business/{businessId}/orders/{id}/out-for-delivery", { params }));
    case "complete": return unwrap(api.POST("/v1/business/{businessId}/orders/{id}/complete", { params }));
  }
}

/** The next step for an order and the button that does it, or null when there is nothing to do. */
export function nextStep(o: { status?: string; type?: string }): { title: string; to: OrderStep } | null {
  switch (o.status) {
    case "paid": return { title: "Start preparing", to: "preparing" };
    case "preparing": return o.type === "delivery" ? { title: "Out for delivery", to: "out-for-delivery" } : { title: "Mark ready", to: "ready" };
    case "ready": return { title: "Collected", to: "complete" };
    case "out_for_delivery": return { title: "Delivered", to: "complete" };
    default: return null;
  }
}
