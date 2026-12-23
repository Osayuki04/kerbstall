import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { OrderFlow } from "@/components/order/OrderFlow";
import { shopItems } from "@/components/order/shopItems";
import { UrlBar } from "@/components/site/UrlBar";
import { brandStyle, loadBusiness } from "@/lib/site";

type Params = { slug: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const d = await loadBusiness(slug);
  return { title: d ? `Shop · ${d.profile.name}` : "Not found" };
}

export default async function Shop({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<{ ref?: string }> }) {
  const { slug } = await params;
  const { ref } = await searchParams;
  const d = await loadBusiness(slug);
  if (!d) notFound();
  const { profile: p, site } = d;
  return (
    <main className="page" style={brandStyle(site.brandColour)}>
      <UrlBar path={`/${slug}/shop`} />
      <OrderFlow
        business={{ id: p.id!, name: p.name ?? "", slug, currency: p.currency ?? "GBP", showPoweredBy: site.showPoweredBy ?? true }}
        items={shopItems(p.products ?? [])}
        storyRef={ref}
        heading={
          <div className="stack gap-8">
            {ref && <p className="badge outline" style={{ alignSelf: "flex-start" }}>You came from {p.name}&apos;s story</p>}
            <h1 className="title">{p.name}</h1>
            <p className="body muted">{p.tagline}</p>
          </div>
        }
      />
    </main>
  );
}
