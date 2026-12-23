import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { OrderFlow } from "@/components/order/OrderFlow";
import { UrlBar } from "@/components/site/UrlBar";
import { brandStyle, loadBusiness } from "@/lib/site";
import { shopItems } from "@/components/order/shopItems";

type Params = { slug: string; productId: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug, productId } = await params;
  const d = await loadBusiness(slug);
  const product = d?.profile.products?.find((x) => x.id === productId);
  return product ? { title: `${product.name} · ${d!.profile.name}`, description: product.description } : { title: "Not found" };
}

export default async function ProductPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<{ ref?: string }> }) {
  const { slug, productId } = await params;
  const { ref } = await searchParams;
  const d = await loadBusiness(slug);
  const product = d?.profile.products?.find((x) => x.id === productId);
  if (!d || !product) notFound();
  const { profile: p, site } = d;
  return (
    <main className="page" style={brandStyle(site.brandColour)}>
      <UrlBar path={`/${slug}/shop`} />
      {product.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="cover" src={product.photo} alt={product.name} />
      ) : null}
      <OrderFlow
        business={{ id: p.id!, name: p.name ?? "", slug, currency: p.currency ?? "GBP", showPoweredBy: site.showPoweredBy ?? true }}
        items={shopItems(p.products ?? [])}
        preselect={product.soldOut ? undefined : productId}
        storyRef={ref}
        heading={
          <div className="stack gap-8">
            {ref && <p className="badge outline" style={{ alignSelf: "flex-start" }}>You came from {p.name}&apos;s story</p>}
            <h1 className="title">{product.name}</h1>
            {product.description && <p className="body muted">{product.description}</p>}
            {product.allergens?.length ? <p className="small muted">Contains: {product.allergens.join(", ")}</p> : null}
          </div>
        }
      />
    </main>
  );
}
