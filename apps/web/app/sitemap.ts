import type { MetadataRoute } from "next";

import { fetchRoutes } from "@/lib/api";
import { SITE_URL } from "@/lib/site";

// seo-rotte SKILL.md §6: la sitemap si costruisce dall'elenco delle rotte attive in
// database, non si mantiene a mano.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const routes = await fetchRoutes();

  return [
    { url: `${SITE_URL}/`, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/rotte`, changeFrequency: "daily", priority: 0.8 },
    ...routes.map((route) => ({
      url: `${SITE_URL}/rotte/${route.slug}`,
      changeFrequency: "hourly" as const,
      priority: 0.9,
    })),
  ];
}
