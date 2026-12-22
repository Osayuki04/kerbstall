/** Liveness for the container and the load balancer. Does not call the API, so a slow API never restarts the web tier. */
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
}
