import type { MetadataRoute } from "next";
import { fetchServerPartners, getSiteUrl } from "@/lib/public-server";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const now = new Date();
  const partners = await fetchServerPartners();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${siteUrl}/partners`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
  ];

  const partnerRoutes: MetadataRoute.Sitemap = partners.map((partner) => ({
    url: `${siteUrl}/partners/${encodeURIComponent(partner.slug)}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: 0.8,
  }));

  return [...staticRoutes, ...partnerRoutes];
}
