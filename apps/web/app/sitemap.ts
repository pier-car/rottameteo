import type { MetadataRoute } from "next";
import { db } from "@/lib/server/db";
import { PUBLIC_ROUTES } from "@/lib/server/forecast";
import { operators, operatorPath } from "@/lib/forecast/presentation";
import { SITE_URL } from "@/lib/site";

export const revalidate = 1800;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const last = new Map<string, Date>();
  try {
    const { rows } = await db().query<{ slug: string; updated: Date | null }>(
      `SELECT r.slug, max(f.computed_at) AS updated FROM route r
       JOIN checkpoint c ON c.corridor_id = r.corridor_id AND c.active
       LEFT JOIN forecast_ensemble f ON f.checkpoint_id = c.id AND f.valid_time >= now()
       WHERE r.active AND r.slug = ANY($1) GROUP BY r.slug`,
      [PUBLIC_ROUTES],
    );
    for (const row of rows) if (row.updated) last.set(row.slug, row.updated);
  } catch {
    // Conserva gli URL pubblici senza inventare la data dell'ultimo aggiornamento.
  }
  return [
    { url: `${SITE_URL}/`, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/rotte`, changeFrequency: "daily", priority: 0.8 },
    ...operators.map(o => ({ url: SITE_URL + operatorPath(o.slug) })),
    ...PUBLIC_ROUTES.map(slug => ({
      url: `${SITE_URL}/rotte/${slug}`, lastModified: last.get(slug), changeFrequency: "hourly" as const, priority: 0.9,
    })),
    { url: `${SITE_URL}/mare`, changeFrequency: "daily", priority: 0.7 },
    { url: `${SITE_URL}/glossario`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/fonti-dati`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/chi-siamo`, changeFrequency: "yearly", priority: 0.3 },
  ];
}
