import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { Providers } from "@/components/Providers";
import { config } from "@/lib/config";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap", variable: "--font-geist" });

export const metadata: Metadata = {
  metadataBase: new URL(config.webUrl),
  title: { default: "Plug: book and order from local businesses", template: "%s · Plug" },
  description: "Book braiders, barbers, nail techs and more, and order from home cooks and bakers near you.",
};

export const viewport: Viewport = { themeColor: "#FFFFFF", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={geist.variable}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
