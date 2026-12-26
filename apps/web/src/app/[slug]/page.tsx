import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SiteRenderer } from "@/components/site/SiteRenderer";
import { loadBusiness, publishedDoc } from "@/lib/site";

type Params = { slug: string };
type Search = { ref?: string; preview?: string };

export async function generateMetadata({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<Search> }): Promise<Metadata> {
  const { slug } = await params;
  const { preview } = await searchParams;
  if (preview) return { title: "Preview", robots: { index: false, follow: false } };
  const data = await loadBusiness(slug);
  if (!data) return { title: "Not found" };
  const { profile, site } = data;
  const description = site.headline ?? profile.tagline ?? profile.bio?.slice(0, 160);
  return {
    title: profile.name,
    description,
    alternates: { canonical: site.canonicalUrl },
    openGraph: { title: profile.name, description, images: [`/api/og?slug=${encodeURIComponent(slug)}`] },
    twitter: { card: "summary_large_image" },
  };
}

/** A business's live site: the document published from the site builder, drawn by SiteRenderer. */
export default async function BusinessSite({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<Search> }) {
  const { slug } = await params;
  const { ref, preview } = await searchParams;
  const data = await loadBusiness(slug, preview);
  if (!data) notFound();
  const { profile: p, site } = data;
  const food = p.type === "food" || p.type === "products";

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": food ? "FoodEstablishment" : "LocalBusiness",
    name: p.name,
    description: p.tagline,
    url: site.canonicalUrl,
    image: p.coverUrl,
    address: p.place?.mobile ? undefined : { "@type": "PostalAddress", addressLocality: p.place?.area, addressRegion: p.place?.city },
    aggregateRating: p.ratingCount ? { "@type": "AggregateRating", ratingValue: p.rating, reviewCount: p.ratingCount } : undefined,
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <SiteRenderer
        profile={p}
        doc={publishedDoc(site)}
        slug={slug}
        refParam={ref}
        showPoweredBy={site.showPoweredBy}
        previewCode={preview}
      />
    </>
  );
}
