import type { NextConfig } from "next";
import { nonIndexableSections, publicOrigin } from "./src/lib/public-seo";

const devPreviewHost = process.env.REVERSKY_DEV_PREVIEW_HOST;

const nextConfig: NextConfig = {
  allowedDevOrigins: devPreviewHost ? [devPreviewHost] : undefined,
  // Server Node autonomo in .next/standalone, usato dall'immagine Docker (Dockerfile).
  output: "standalone",
  async headers() {
    const origin = publicOrigin();
    const noIndex = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
    if (!origin) return [{ source: "/:path*", headers: noIndex }];

    return [
      {
        source: `/:section(${nonIndexableSections.join("|")})/:path*`,
        headers: noIndex,
      },
    ];
  },
};

export default nextConfig;
