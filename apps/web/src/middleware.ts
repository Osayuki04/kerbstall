import { NextResponse, type NextRequest } from "next/server";

/**
 * Custom domains. A business on Pro can point its own domain at Kerbstall (Cloudflare for SaaS terminates TLS and
 * forwards the original Host). Any host that is not Kerbstall's own is looked up through the API and the request is
 * rewritten to that business's pages: ivyhairstudio.co.uk/book/123 serves /ivyhair/book/123.
 */
const PLUG_HOSTS = new Set(
  (process.env.PLUG_HOSTS ?? "localhost,127.0.0.1,kerbstall.com,www.kerbstall.com").split(",").map((h) => h.trim().toLowerCase()),
);
const API = process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";
const TTL_MS = 60_000;
const cache = new Map<string, { slug: string | null; at: number }>();

/** Paths that work the same on every host and are never rewritten. */
const SHARED = /^\/(_next|api|s|orders|bookings|sign-in|auth|favicon\.ico|robots\.txt|sitemap\.xml)(\/|$)/;

async function slugFor(host: string): Promise<string | null> {
  const hit = cache.get(host);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.slug;
  let slug: string | null = null;
  try {
    const res = await fetch(`${API}/v1/sites/resolve?host=${encodeURIComponent(host)}`, { cache: "no-store" });
    if (res.ok) slug = ((await res.json()) as { slug?: string }).slug ?? null;
  } catch {
    // API unreachable: fall through to a 404 page rather than serving the wrong business.
    return hit?.slug ?? null;
  }
  if (cache.size > 5000) cache.clear();
  cache.set(host, { slug, at: Date.now() });
  return slug;
}

export async function middleware(req: NextRequest) {
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").split(":")[0]!.toLowerCase();
  if (!host || PLUG_HOSTS.has(host) || host.endsWith(".vercel.app")) return NextResponse.next();

  const { pathname } = req.nextUrl;
  if (SHARED.test(pathname)) return NextResponse.next();

  const slug = await slugFor(host);
  if (!slug) return NextResponse.rewrite(new URL("/domain-not-found", req.url));
  if (pathname === `/${slug}` || pathname.startsWith(`/${slug}/`)) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = `/${slug}${pathname === "/" ? "" : pathname}`;
  const res = NextResponse.rewrite(url);
  res.headers.set("x-plug-custom-domain", host);
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
