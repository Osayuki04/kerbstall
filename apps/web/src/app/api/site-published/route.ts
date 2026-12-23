import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { createPlugClient } from "@plug/api-client";
import { serverApiUrl } from "@/lib/config";
import { siteTag } from "@/lib/site";

/**
 * Called by the site builder after publishing, so the live site shows the new version at once rather than
 * after the 30-second cache. The caller's own token proves they can manage the business; the slug comes from the API.
 */
export async function POST(req: NextRequest) {
  const auth = req.headers.get("authorization");
  const { businessId } = (await req.json().catch(() => ({}))) as { businessId?: string };
  if (!auth?.startsWith("Bearer ") || !businessId || !/^[0-9a-f-]{36}$/i.test(businessId)) {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  const api = createPlugClient({
    baseUrl: serverApiUrl(),
    getToken: async () => auth.slice("Bearer ".length),
    fetch: ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, { ...init, cache: "no-store" })) as typeof fetch,
  });
  const { data, response } = await api.GET("/v1/business/{businessId}/site", { params: { path: { businessId } } });
  if (!response.ok || !data?.slug) return NextResponse.json({ error: "not allowed" }, { status: response.status === 404 ? 404 : 403 });
  revalidateTag(siteTag(data.slug));
  return NextResponse.json({ ok: true });
}
