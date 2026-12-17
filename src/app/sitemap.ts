import type { MetadataRoute } from "next";
import { getPublicEventConfig } from "@/server/domain/public-config";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const config = await getPublicEventConfig();
  const base = (config.siteUrl || "http://localhost:3000").replace(/\/$/, "");
  const now = new Date();

  return [
    { url: `${base}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/privacy`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
    { url: `${base}/terms`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
    { url: `${base}/refund-policy`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
    { url: `${base}/login`, lastModified: now, changeFrequency: "monthly", priority: 0.4 },
    { url: `${base}/signup`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
  ];
}
