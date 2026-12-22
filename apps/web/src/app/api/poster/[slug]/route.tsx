import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import QRCode from "qrcode";
import { brand, COLORS, ogFonts } from "@/lib/og";
import { orNull, publicApi } from "@/lib/server-api";
import { config, webHost } from "@/lib/config";

export const runtime = "nodejs";

/** B29: printable QR poster. sticker is square; a5 and a4 are portrait at about 150 dpi. */
const SIZES = { sticker: [1000, 1000], a5: [1240, 1748], a4: [1654, 2339] } as const;

export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const format = (req.nextUrl.searchParams.get("format") ?? "a5") as keyof typeof SIZES;
  const code = req.nextUrl.searchParams.get("code");
  if (!SIZES[format]) return new Response("Unknown format", { status: 400 });
  if (code && !/^[A-Za-z0-9]{4,12}$/.test(code)) return new Response("Bad code", { status: 400 });

  const p = await orNull(publicApi(300).GET("/v1/businesses/{idOrSlug}", { params: { path: { idOrSlug: slug } } }));
  if (!p) return new Response("Not found", { status: 404 });

  const url = code ? `${config.webUrl}/s/${code}` : `${config.webUrl}/${slug}`;
  const qr = await QRCode.toDataURL(url, { margin: 1, width: 900, errorCorrectionLevel: "M", color: { dark: COLORS.ink, light: COLORS.white } });
  const [w, h] = SIZES[format];
  const food = p.type === "food" || p.type === "products";
  const colour = brand(p.look?.brandColour);
  const unit = w / 1000;
  const square = format === "sticker";

  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", width: "100%", height: "100%", background: COLORS.bg, fontFamily: "DM Sans", padding: 60 * unit, gap: 36 * unit }}>
        {!square && <div style={{ fontSize: 34 * unit, color: colour, fontWeight: 600 }}>{p.name}</div>}
        <div style={{ fontSize: (square ? 54 : 76) * unit, fontWeight: 700, color: COLORS.ink, textAlign: "center", letterSpacing: -2 * unit, lineHeight: 1.05 }}>
          {food ? `Order from ${p.name}` : `Book with ${p.name}`}
        </div>
        <div style={{ display: "flex", background: COLORS.white, borderRadius: 32 * unit, padding: 28 * unit, border: `${4 * unit}px solid ${colour}` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="" width={(square ? 520 : 640) * unit} height={(square ? 520 : 640) * unit} />
        </div>
        <div style={{ fontSize: 36 * unit, color: COLORS.ink2, textAlign: "center" }}>{food ? "Scan to see the menu and order" : "Scan to see prices and book"}</div>
        <div style={{ fontSize: 34 * unit, color: COLORS.ink, fontWeight: 600 }}>
          {`${webHost()}/${slug}`}
        </div>
      </div>
    ),
    {
      width: w,
      height: h,
      fonts: await ogFonts(),
      headers: { "Cache-Control": "public, max-age=300", "Content-Disposition": `inline; filename="${slug}-${format}.png"` },
    },
  );
}
