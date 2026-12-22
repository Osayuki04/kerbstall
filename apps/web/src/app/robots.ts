import type { MetadataRoute } from "next";
import { config } from "@/lib/config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/dashboard", "/admin", "/orders", "/bookings", "/sign-in", "/api/"] }],
    sitemap: `${config.webUrl}/sitemap.xml`,
  };
}
