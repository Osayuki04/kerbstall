import "server-only";
import { cache } from "react";
import type { Schemas } from "@plug/api-client";
import type { Block, SiteDoc } from "@/components/site/SiteRenderer";
import { orNull, publicApi } from "./server-api";

/** Profile and site settings for a slug, fetched once per request and shared by metadata and the page. */
export const loadBusiness = cache(async (slug: string, preview?: string) => {
  // Tagged so publishing in the builder can refresh the live site at once (app/api/site-published).
  const api = publicApi(30, [siteTag(slug)]);
  const draft = preview && /^[A-Za-z0-9]{24}$/.test(preview) ? preview : null;
  const [profile, site] = await Promise.all([
    orNull(api.GET("/v1/businesses/{idOrSlug}", { params: { path: { idOrSlug: slug } } })),
    // A preview link shows the owner's unpublished draft, never cached.
    draft
      ? orNull(publicApi(0).GET("/v1/sites/{slug}/preview/{code}", { params: { path: { slug, code: draft } } }))
      : orNull(api.GET("/v1/sites/{slug}", { params: { path: { slug } } })),
  ]);
  if (!profile || !site) return null;
  return { profile, site };
});

export const siteTag = (slug: string) => `site:${slug.toLowerCase()}`;

/** Keeps the story-link ref on every link inside a business's pages so the sale is credited to the link. */
export { withRef } from "@/components/site/SiteRenderer";

export function brandStyle(colour?: string): React.CSSProperties {
  return colour && /^#[0-9a-fA-F]{6}$/.test(colour) ? ({ "--brand": colour } as React.CSSProperties) : {};
}

/** The published document for the renderer. Sites from before the builder only have a list of section names. */
export function publishedDoc(site: Schemas["SiteServicePublicSite"]): SiteDoc {
  const s = site as Schemas["SiteServicePublicSite"] & Pick<SiteDoc, "pages" | "style">;
  const blocks: Block[] = s.blocks?.length
    ? (s.blocks as Block[])
    : (s.sections ?? ["hero"]).map((t) => ({ id: t, type: t, enabled: true, props: t === "hero" && s.headline ? { headline: s.headline } : {} }));
  return { template: s.theme, brandColour: s.brandColour, blocks, pages: s.pages ?? [], style: s.style ?? null };
}
