import type { MetadataRoute } from "next";
import { publicOrigin, publicPages, publicPageUrl } from "@/lib/public-seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = publicOrigin();
  return origin ? publicPages.map((path) => ({ url: publicPageUrl(path, origin) })) : [];
}
