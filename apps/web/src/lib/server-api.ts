import "server-only";
import { ApiError, createPlugClient, unwrap } from "@plug/api-client";
import { serverApiUrl } from "./config";

/**
 * Public API client for server components. Public pages are cached for a short time so a busy story link
 * does not hit the API on every view, while stock counts stay close to live.
 */
export function publicApi(revalidate = 30, tags?: string[]) {
  return createPlugClient({
    baseUrl: serverApiUrl(),
    fetch: ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, { ...init, next: { revalidate, tags } } as RequestInit)) as typeof fetch,
  });
}

/** Unwraps a result, turning a 404 into null so pages can call notFound(). */
export async function orNull<T>(p: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T | null> {
  try {
    return await unwrap(p);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export { unwrap };
