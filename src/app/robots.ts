import type { MetadataRoute } from "next";
import { getPublicEventConfig } from "@/server/domain/public-config";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const config = await getPublicEventConfig();
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/privacy", "/terms", "/refund-policy"],
        disallow: ["/admin", "/dashboard", "/api", "/verify-email", "/reset-password", "/teams"],
      },
    ],
    sitemap: config.siteUrl ? `${config.siteUrl.replace(/\/$/, "")}/sitemap.xml` : undefined,
  };
}
