import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";

/** Geist for generated images (OFL, vendored in assets/fonts). satori reads .woff, not .woff2. */
let fonts: Promise<{ name: string; data: ArrayBuffer; weight: 400 | 600 | 700; style: "normal" }[]> | null = null;

export function ogFonts() {
  fonts ??= Promise.all(
    ([400, 600, 700] as const).map(async (weight) => {
      const file = path.join(process.cwd(), "assets", "fonts", `geist-latin-${weight}-normal.woff`);
      const buf = await readFile(file);
      return { name: "Geist", data: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, weight, style: "normal" as const };
    }),
  ).catch((e) => {
    fonts = null; // try again next time rather than drawing every image without text
    throw e;
  });
  return fonts;
}

export const COLORS = { bg: "#FFFFFF", ink: "#0B0B0B", ink2: "#4F4F4D", accent: "#0B0B0B", inverse: "#0B0B0B", white: "#FFFFFF", surface: "#F4F4F3" };

export function brand(colour?: string): string {
  return colour && /^#[0-9a-fA-F]{6}$/.test(colour) ? colour : COLORS.accent;
}
