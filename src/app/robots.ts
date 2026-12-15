import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo";
import { ROBOTS_DISALLOW } from "@/lib/robots-rules";
import { generateSitemaps as notesSitemaps } from "./notes/sitemap";

export const revalidate = 3600;

export default async function robots(): Promise<MetadataRoute.Robots> {
  // Public note pages (/notes) are crawlable and have their own sitemap files.
  const notes = await notesSitemaps();
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Includes each topic's Quick 5 (/notes/*/quick5): it starts work on load.
      disallow: [...ROBOTS_DISALLOW],
    },
    sitemap: [`${siteUrl}/sitemap.xml`, ...notes.map((s) => `${siteUrl}/notes/sitemap/${s.id}.xml`)],
  };
}
