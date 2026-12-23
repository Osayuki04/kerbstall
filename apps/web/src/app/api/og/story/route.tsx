import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { brand, COLORS, ogFonts } from "@/lib/og";
import { orNull, publicApi } from "@/lib/server-api";
import { serverApiUrl, webHost } from "@/lib/config";
import { money, time } from "@/lib/format";

export const runtime = "nodejs";

/**
 * B28: the 1080x1920 story image a business posts to Snapchat, Instagram, WhatsApp or TikTok.
 * Full-bleed photo with a dark scrim, the business name, the line for the chosen template and the short link.
 */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code") ?? "";
  if (!/^[A-Za-z0-9]{4,12}$/.test(code)) return new Response("Not found", { status: 404 });
  const res = await fetch(`${serverApiUrl()}/v1/s/${code}?preview=true`, { next: { revalidate: 60 } });
  if (!res.ok) return new Response("Not found", { status: 404 });
  const link = (await res.json()) as { slug: string; businessName: string; target: string; targetId?: string; template?: string };

  const api = publicApi(60);
  const p = await orNull(api.GET("/v1/businesses/{idOrSlug}", { params: { path: { idOrSlug: link.slug } } }));
  const drop = link.target === "drop" && link.targetId ? await orNull(api.GET("/v1/drops/{dropId}", { params: { path: { dropId: link.targetId } } })) : null;
  const colour = brand(p?.look?.brandColour);

  let title = p?.name ?? link.businessName;
  let line = p?.tagline ?? "";
  let image = p?.coverUrl;
  if (drop) {
    const left = drop.items?.reduce((n, i) => n + (i.qtyLeft ?? 0), 0) ?? 0;
    const cutoff = time(drop.orderCutoff);
    const item = drop.items?.find((i) => !i.soldOut) ?? drop.items?.[0];
    image = drop.coverUrl ?? image;
    if (link.template === "item" && item) {
      title = item.name ?? title;
      line = `${money(item.price, drop.currency)} · ${item.soldOut ? "sold out" : `${item.qtyLeft} left`} · order by ${cutoff}`;
      image = item.photo ?? image;
    } else if (link.template === "sold_out_soon") {
      title = left > 0 && left <= 5 ? "Almost gone" : (drop.title ?? title);
      line = `${left === 0 ? "Sold out" : `Only ${left} left`} · order by ${cutoff}`;
    } else {
      title = drop.title ?? title;
      line = `${left} plates left · order by ${cutoff}`;
    }
  }

  return new ImageResponse(
    (
      <div style={{ display: "flex", position: "relative", width: "100%", height: "100%", background: COLORS.inverse, fontFamily: "Geist" }}>
        {image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" width={1080} height={1920} style={{ position: "absolute", inset: 0, objectFit: "cover" }} />
        )}
        <div style={{ position: "absolute", inset: 0, display: "flex", background: "linear-gradient(180deg, rgba(31,42,24,0) 35%, rgba(31,42,24,0.88) 100%)" }} />
        <div style={{ position: "absolute", left: 80, right: 80, bottom: 160, display: "flex", flexDirection: "column", gap: 24, color: COLORS.white }}>
          <div style={{ fontSize: 40, fontWeight: 600, opacity: 0.9 }}>{p?.name ?? link.businessName}</div>
          <div style={{ fontSize: 104, lineHeight: 1.02, fontWeight: 700, letterSpacing: -3 }}>{title}</div>
          <div style={{ fontSize: 44, lineHeight: 1.3 }}>{line}</div>
          <div style={{ display: "flex", marginTop: 24, background: COLORS.white, color: colour, borderRadius: 28, padding: "26px 40px", fontSize: 44, fontWeight: 700, alignSelf: "flex-start" }}>
            {`${webHost()}/s/${code}`}
          </div>
        </div>
      </div>
    ),
    { width: 1080, height: 1920, fonts: await ogFonts(), headers: { "Cache-Control": "public, max-age=60, s-maxage=60" } },
  );
}
