import type { MetadataRoute } from "next";
import { publicOrigin, publicPages } from "@/lib/public-seo";

export default function robots(): MetadataRoute.Robots {
  const origin = publicOrigin();
  return {
    rules: {
      userAgent: "*",
      disallow: "/",
      ...(origin && { allow: publicPages.map((path) => `${path}$`) }),
    },
    ...(origin && { sitemap: `${origin}/sitemap.xml` }),
  };
}
