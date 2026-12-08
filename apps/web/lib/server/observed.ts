/** Traversate reali degli ultimi giorni (tabella observed_sailing, scritta da
 * apps/api/scripts/observe_sailings.py dopo ogni refresh). */

import { upcomingDepartures } from "@/lib/forecast/schedule";
import { type PunctualRow, withSchedule } from "@/lib/forecast/punctuality";

import { db } from "./db";

const DAYS = 10;

export async function getPunctuality(slug: string, durationMin: number): Promise<PunctualRow[]> {
  try {
    const { rows } = await db().query<{
      mmsi: number;
      ship_name: string | null;
      departed_at: Date;
      arrived_at: Date;
      duration_min: number;
    }>(
      `SELECT mmsi, ship_name, departed_at, arrived_at, duration_min
       FROM observed_sailing
       WHERE route_slug = $1 AND departed_at > now() - make_interval(days => $2)
       ORDER BY departed_at DESC`,
      [slug, DAYS],
    );
    if (!rows.length) return [];
    const observed = rows.map((r) => ({
      ...r,
      departed_at: r.departed_at.toISOString(),
      arrived_at: r.arrived_at.toISOString(),
    }));
    const oldest = Math.min(...observed.map((r) => Date.parse(r.departed_at)));
    const scheduled = upcomingDepartures(slug, oldest - 6 * 3_600_000, DAYS + 2).map((d) => d.departureMs);
    return withSchedule(observed, scheduled, durationMin);
  } catch (error) {
    // Tabella non ancora creata o database lento: la pagina resta senza questa sezione.
    console.error("traversate osservate non disponibili", error);
    return [];
  }
}
