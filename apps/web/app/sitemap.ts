import type { MetadataRoute } from "next";

import { dataOrNull, fetchRoutes } from "@/lib/api";
import { SITE_URL } from "@/lib/site";

// seo-rotte SKILL.md §6: la sitemap si costruisce dall'elenco delle rotte attive in
// database, non si mantiene a mano.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const routes = dataOrNull(await fetchRoutes()) ?? [];
  const now = new Date();

  return [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/rotte`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
    ...routes.map((route) => ({
      url: `${SITE_URL}/rotte/${route.slug}`,
      lastModified: now,
      changeFrequency: "hourly" as const,
      priority: 0.9,
    })),
    { url: `${SITE_URL}/glossario`, changeFrequency: "monthly" as const, priority: 0.6 },
    { url: `${SITE_URL}/fonti-dati`, changeFrequency: "monthly" as const, priority: 0.5 },
    { url: `${SITE_URL}/chi-siamo`, changeFrequency: "yearly" as const, priority: 0.3 },
  ];
}
