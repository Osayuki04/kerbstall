import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { OrderFlow, type OrderItem } from "@/components/order/OrderFlow";
import { UrlBar } from "@/components/site/UrlBar";
import { AppBanner } from "@/components/site/AppBanner";
import { brandStyle, loadBusiness } from "@/lib/site";
import { orNull, publicApi } from "@/lib/server-api";
import { time } from "@/lib/format";

type Params = { slug: string; dropId: string };

async function load(slug: string, dropId: string) {
  const data = await loadBusiness(slug);
  if (!data) return null;
  const drop = await orNull(publicApi(10).GET("/v1/drops/{dropId}", { params: { path: { dropId } } }));
  if (!drop || drop.businessId !== data.profile.id) return null;
  return { ...data, drop };
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug, dropId } = await params;
  const d = await load(slug, dropId);
  if (!d) return { title: "Not found" };
  return {
    title: `${d.drop.title} · ${d.profile.name}`,
    description: d.drop.description,
    openGraph: { images: [`/api/og?slug=${encodeURIComponent(slug)}&drop=${dropId}`] },
  };
}

export default async function DropPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<{ ref?: string }> }) {
  const { slug, dropId } = await params;
  const { ref } = await searchParams;
  const d = await load(slug, dropId);
  if (!d) notFound();
  const { profile: p, site, drop } = d;
  const tz = "Europe/London";
  const items: OrderItem[] = (drop.items ?? []).map((i) => ({
    productId: i.productId!,
    name: i.name ?? "",
    description: i.description,
    photo: i.photo,
    price: i.price ?? 0,
    left: i.qtyLeft,
    soldOut: i.soldOut,
  }));
  const where = p.place?.area ?? p.place?.city;
  const collect = drop.collectionStart ? `collect ${time(drop.collectionStart, tz)}–${time(drop.collectionEnd, tz)}${where ? ` in ${where}` : ""}` : "";
  const line = drop.takingOrders
    ? `Order by ${time(drop.orderCutoff, tz)}${collect ? `, ${collect}` : ""}. Pay now so your plate is saved.`
    : "Orders for this menu have closed. Follow to hear about the next one.";

  return (
    <main className="page" style={brandStyle(site.brandColour)}>
      <UrlBar path={`/${slug}`} />
      {drop.coverUrl || p.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="cover" src={drop.coverUrl ?? p.coverUrl} alt="" />
      ) : (
        <div className="cover-empty" />
      )}
      <OrderFlow
        business={{ id: p.id!, name: p.name ?? "", slug, currency: drop.currency ?? p.currency ?? "GBP", showPoweredBy: site.showPoweredBy ?? true }}
        drop={drop}
        items={items}
        storyRef={ref}
        heading={
          <div className="stack gap-8">
            {ref && <p className="badge outline" style={{ alignSelf: "flex-start" }}>You came from {p.name}&apos;s story</p>}
            <h1 className="title">{drop.title}</h1>
            <p className="body muted">{line}</p>
          </div>
        }
      />
      {ref && <AppBanner />}
    </main>
  );
}
