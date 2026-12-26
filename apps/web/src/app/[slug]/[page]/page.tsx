import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SiteRenderer, pageBlocks } from "@/components/site/SiteRenderer";
import { loadBusiness, publishedDoc } from "@/lib/site";

type Params = { slug: string; page: string };
type Search = { ref?: string };

/** A page of a business's site after the home page, such as /ivyhair/about. book, shop and drops have their own routes. */
async function load(slug: string, page: string) {
  const data = await loadBusiness(slug);
  if (!data) return null;
  const doc = publishedDoc(data.site);
  const meta = doc.pages?.find((x) => x.slug === page.toLowerCase());
  if (!meta || !pageBlocks(doc, meta.slug)) return null;
  return { ...data, doc, meta };
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug, page } = await params;
  const data = await load(slug, page);
  if (!data) return { title: "Not found" };
  const { profile, site, meta } = data;
  const description = site.headline ?? profile.tagline ?? profile.bio?.slice(0, 160);
  return {
    title: `${meta.title} · ${profile.name}`,
    description,
    alternates: { canonical: `${site.canonicalUrl}/${meta.slug}` },
    openGraph: { title: `${meta.title} · ${profile.name}`, description, images: [`/api/og?slug=${encodeURIComponent(slug)}`] },
    twitter: { card: "summary_large_image" },
  };
}

export default async function BusinessSitePage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<Search> }) {
  const { slug, page } = await params;
  const { ref } = await searchParams;
  const data = await load(slug, page);
  if (!data) notFound();
  return <SiteRenderer profile={data.profile} doc={data.doc} page={data.meta.slug} slug={slug} refParam={ref} showPoweredBy={data.site.showPoweredBy} />;
}
