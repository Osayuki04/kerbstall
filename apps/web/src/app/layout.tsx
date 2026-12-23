import type { Metadata, Viewport } from "next";
import { Geist, Instrument_Serif } from "next/font/google";
import { Providers } from "@/components/Providers";
import { config } from "@/lib/config";
import "./globals.css";
import "./site.css";

const geist = Geist({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap", variable: "--font-geist" });
// Only business sites on the Editorial template use the serif.
const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", display: "swap", variable: "--font-serif", preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(config.webUrl),
  title: { default: "Kerbstall: book and order from local businesses", template: "%s · Kerbstall" },
  description: "Book braiders, barbers, nail techs and more, and order from home cooks and bakers near you.",
};

export const viewport: Viewport = { themeColor: "#FFFFFF", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${geist.variable} ${serif.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
