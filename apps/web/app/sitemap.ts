import type { MetadataRoute } from "next";

import { PUBLIC_ROUTES } from "@/lib/server/forecast";
import { SITE_URL } from "@/lib/site";

// seo-rotte SKILL.md §6: la sitemap si costruisce dall'elenco delle rotte pubblicate.
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/rotte`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
    ...PUBLIC_ROUTES.map((slug) => ({
      url: `${SITE_URL}/rotte/${slug}`,
      lastModified: now,
      changeFrequency: "hourly" as const,
      priority: 0.9,
    })),
    { url: `${SITE_URL}/mare`, changeFrequency: "daily" as const, priority: 0.7 },
    { url: `${SITE_URL}/glossario`, changeFrequency: "monthly" as const, priority: 0.6 },
    { url: `${SITE_URL}/fonti-dati`, changeFrequency: "monthly" as const, priority: 0.5 },
    { url: `${SITE_URL}/chi-siamo`, changeFrequency: "yearly" as const, priority: 0.3 },
  ];
}
