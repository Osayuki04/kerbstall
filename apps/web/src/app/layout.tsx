import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Fraunces, Geist, Instrument_Serif, Nunito, Space_Grotesk } from "next/font/google";
import { Providers } from "@/components/Providers";
import { config } from "@/lib/config";
import "./globals.css";
import "./site.css";
import "./marketing.css";

const geist = Geist({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap", variable: "--font-geist" });
// Only business sites on the Editorial template use the serif.
const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], display: "swap", variable: "--font-serif", preload: false });
// Fonts a business can choose for its site in the builder. Not preloaded: a page only downloads the one it uses.
const classic = Fraunces({ subsets: ["latin"], weight: ["400", "500", "600"], display: "swap", variable: "--font-classic", preload: false });
const bold = Bricolage_Grotesque({ subsets: ["latin"], weight: ["600", "700", "800"], display: "swap", variable: "--font-bold", preload: false });
const friendly = Nunito({ subsets: ["latin"], weight: ["400", "600", "700", "800"], display: "swap", variable: "--font-friendly", preload: false });
const modern = Space_Grotesk({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap", variable: "--font-modern", preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(config.webUrl),
  title: { default: "Kerbstall: book and order from local businesses", template: "%s · Kerbstall" },
  description: "Book braiders, barbers, nail techs and more, and order from home cooks and bakers near you.",
};

export const viewport: Viewport = { themeColor: "#FFFFFF", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${geist.variable} ${serif.variable} ${classic.variable} ${bold.variable} ${friendly.variable} ${modern.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
