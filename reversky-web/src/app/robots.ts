import type { MetadataRoute } from "next";
import { publicOrigin } from "@/lib/public-seo";

export default function robots(): MetadataRoute.Robots {
  const origin = publicOrigin();
  return {
    rules: {
      userAgent: "*",
      disallow: origin ? "/api/" : "/",
    },
    ...(origin && { sitemap: `${origin}/sitemap.xml` }),
  };
}
