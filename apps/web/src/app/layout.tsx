import type { Metadata, Viewport } from "next";
import { DM_Sans } from "next/font/google";
import { Providers } from "@/components/Providers";
import { config } from "@/lib/config";
import "./globals.css";

const dmSans = DM_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap", variable: "--dm-sans" });

export const metadata: Metadata = {
  metadataBase: new URL(config.webUrl),
  title: { default: "Plug: book and order from local businesses", template: "%s · Plug" },
  description: "Book braiders, barbers, nail techs and more, and order from home cooks and bakers near you.",
};

export const viewport: Viewport = { themeColor: "#F7F5EF", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={dmSans.variable}>
      <body style={{ fontFamily: "var(--dm-sans), var(--font)" }}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
