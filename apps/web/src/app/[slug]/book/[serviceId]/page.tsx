import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { BookingFlow } from "@/components/booking/BookingFlow";
import { UrlBar } from "@/components/site/UrlBar";
import { brandStyle, loadBusiness } from "@/lib/site";

type Params = { slug: string; serviceId: string };

async function load(slug: string, serviceId: string) {
  const d = await loadBusiness(slug);
  const service = d?.profile.services?.flatMap((g) => g.services ?? []).find((s) => s.id === serviceId);
  return d && service ? { ...d, service } : null;
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug, serviceId } = await params;
  const d = await load(slug, serviceId);
  return d ? { title: `Book ${d.service.name} · ${d.profile.name}`, description: d.service.description } : { title: "Not found" };
}

export default async function BookPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<{ ref?: string }> }) {
  const { slug, serviceId } = await params;
  const { ref } = await searchParams;
  const d = await load(slug, serviceId);
  if (!d) notFound();
  const { profile: p, site, service } = d;
  return (
    <main className="page" style={brandStyle(site.brandColour)}>
      <UrlBar path={`/${slug}`} />
      <BookingFlow
        business={{
          id: p.id!,
          name: p.name ?? "",
          slug,
          showPoweredBy: site.showPoweredBy ?? true,
          freeCancelHours: p.policies?.freeCancelHours,
          cashAccepted: p.policies?.cashAccepted,
        }}
        service={service}
        storyRef={ref}
      />
    </main>
  );
}
