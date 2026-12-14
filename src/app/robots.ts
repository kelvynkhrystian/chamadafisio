import type { MetadataRoute } from "next";
import { getHomeCanonicalUrl } from "@/lib/home-seo";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const url = getHomeCanonicalUrl();
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: url ? new URL("sitemap.xml", url).href : undefined,
  };
}
