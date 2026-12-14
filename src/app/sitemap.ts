import type { MetadataRoute } from "next";
import { getPublishedHomeSeo } from "@/lib/home-seo";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const seo = await getPublishedHomeSeo();
  return seo ? [{ url: seo.url.href }] : [];
}
