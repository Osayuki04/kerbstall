import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { brand, COLORS, ogFonts } from "@/lib/og";
import { orNull, publicApi } from "@/lib/server-api";
import { money, time } from "@/lib/format";

export const runtime = "nodejs";

/** Link preview for a business page or a menu: 1200x630, photo on the left half, plain words on the right. */
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get("slug") ?? "";
  const dropId = req.nextUrl.searchParams.get("drop");
  const api = publicApi(300);
  const p = slug ? await orNull(api.GET("/v1/businesses/{idOrSlug}", { params: { path: { idOrSlug: slug } } })) : null;
  const drop = dropId ? await orNull(api.GET("/v1/drops/{dropId}", { params: { path: { dropId } } })) : null;
  const colour = brand(p?.look?.brandColour);

  const title = drop?.title ?? p?.name ?? "Kerbstall";
  const line = drop
    ? `Order by ${time(drop.orderCutoff)} · ${drop.items?.reduce((n, i) => n + (i.qtyLeft ?? 0), 0)} left`
    : p?.tagline ?? "Book and order from local businesses";
  const from = p?.services?.flatMap((g) => g.services ?? []).reduce<number | null>((m, s) => (m == null || (s.price ?? 0) < m ? (s.price ?? 0) : m), null);
  const image = drop?.coverUrl ?? p?.coverUrl;

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: COLORS.bg, fontFamily: "Geist" }}>
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" width={600} height={630} style={{ objectFit: "cover" }} />
        ) : (
          <div style={{ width: 600, height: 630, background: COLORS.surface }} />
        )}
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", padding: 56, width: 600, gap: 18 }}>
          {drop && p && <div style={{ fontSize: 26, color: colour, fontWeight: 600 }}>{p.name}</div>}
          <div style={{ fontSize: 60, lineHeight: 1.05, fontWeight: 700, color: COLORS.ink, letterSpacing: -1.5 }}>{title}</div>
          <div style={{ fontSize: 28, color: COLORS.ink2, lineHeight: 1.3 }}>{line}</div>
          {!drop && p?.ratingCount ? (
            <div style={{ fontSize: 26, color: COLORS.ink }}>
              {`Rated ${p.rating?.toFixed(1)} from ${p.ratingCount} reviews${from ? ` · from ${money(from, p.currency)}` : ""}`}
            </div>
          ) : null}
          <div style={{ display: "flex", marginTop: 20, fontSize: 24, color: COLORS.white, background: colour, borderRadius: 14, padding: "14px 24px", alignSelf: "flex-start", fontWeight: 600 }}>
            {drop ? "Order now" : p?.type === "food" || p?.type === "products" ? "See the menu" : "Book now"}
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts: await ogFonts(), headers: { "Cache-Control": "public, max-age=300, s-maxage=300" } },
  );
}
