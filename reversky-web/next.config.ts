import type { NextConfig } from "next";
import { publicOrigin, publicPages } from "./src/lib/public-seo";

const devPreviewHost = process.env.REVERSKY_DEV_PREVIEW_HOST;

const nextConfig: NextConfig = {
  allowedDevOrigins: devPreviewHost ? [devPreviewHost] : undefined,
  // Server Node autonomo in .next/standalone, usato dall'immagine Docker (Dockerfile).
  output: "standalone",
  async headers() {
    const origin = publicOrigin();
    const noIndex = [{ key: "X-Robots-Tag", value: "noindex" }];
    if (!origin) return [{ source: "/:path*", headers: noIndex }];

    return [
      {
        source: "/:section(account|admin|api|battles|catalog|collection|decks|forgot-password|friends|guide|home|inventory|login|notifications|register|reset-password|shop|trades|verify-email)/:path*",
        headers: noIndex,
      },
      ...publicPages.map((source) => ({
        source,
        headers: [{ key: "Link", value: `<${origin}${source}>; rel="canonical"` }],
      })),
    ];
  },
};

export default nextConfig;
