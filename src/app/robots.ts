import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/public-server";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();
  const privatePaths = [
    "/till",
    "/owner",
    "/dashboard",
    "/login",
    "/pay/",
    "/receipt/",
    "/api/",
  ];

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/partners", "/partners/"],
        disallow: privatePaths,
      },
      {
        userAgent: ["GPTBot", "ClaudeBot", "PerplexityBot", "Google-Extended"],
        allow: ["/", "/partners", "/partners/", "/llms.txt"],
        disallow: privatePaths,
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
