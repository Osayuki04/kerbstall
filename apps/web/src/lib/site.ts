import "server-only";
import { cache } from "react";
import { orNull, publicApi } from "./server-api";

/** Profile and site settings for a slug, fetched once per request and shared by metadata and the page. */
export const loadBusiness = cache(async (slug: string) => {
  const api = publicApi(30);
  const [profile, site] = await Promise.all([
    orNull(api.GET("/v1/businesses/{idOrSlug}", { params: { path: { idOrSlug: slug } } })),
    orNull(api.GET("/v1/sites/{slug}", { params: { path: { slug } } })),
  ]);
  if (!profile || !site) return null;
  return { profile, site };
});

/** Keeps the story-link ref on every link inside a business's pages so the sale is credited to the link. */
export function withRef(path: string, ref?: string) {
  if (!ref) return path;
  return `${path}${path.includes("?") ? "&" : "?"}ref=${encodeURIComponent(ref)}`;
}

export function brandStyle(colour?: string): React.CSSProperties {
  return colour && /^#[0-9a-fA-F]{6}$/.test(colour) ? ({ "--brand": colour } as React.CSSProperties) : {};
}
