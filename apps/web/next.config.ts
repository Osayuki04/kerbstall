import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  // A second dev server from the same folder (for example a test run next to your own) needs its own build folder.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  transpilePackages: ["@plug/api-client", "@plug/design"],
  poweredByHeader: false,
  images: { remotePatterns: [{ protocol: "https", hostname: "**" }, { protocol: "http", hostname: "localhost" }] },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
        ],
      },
    ];
  },
};

export default config;
