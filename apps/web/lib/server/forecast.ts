/** Previsioni da Postgres per la linea AIS, da Open-Meteo per i percorsi indicativi. */

import { connection, ROUTES, summarizeSailings, type BoardRoute } from "@/lib/forecast/board";
import { evaluateCrossing } from "@/lib/forecast/crossing";
import { routeCompanies, upcomingDepartures } from "@/lib/forecast/schedule";
import type { Checkpoint, RouteForecast, RouteInfo, Sailing, SeriesRow } from "@/lib/forecast/types";

import { referenceRoute } from "@/lib/forecast/paths";
import { getMarineSeries } from "./corridors";
import { db } from "./db";

/** Elenco condiviso per sitemap, generazione statica e API. */
export const PUBLIC_ROUTES = ROUTES.map(r => r.slug);

const DAYS_AHEAD = 7;
const loadSeries = (route: RouteInfo, now: number) => connection(route.slug)?.kind === "ais"
  ? getSeries(route.checkpoints.map(c => c.id)) : getMarineSeries(route.checkpoints,now);

interface RouteRow {
  slug: string;
  display_name: string;
  direction: "forward" | "reverse";
  corridor_id: number;
  origin_name: string;
  dest_name: string;
  distance_nm: number;
  duration_min: number | null;
  opposite_slug: string | null;
  opposite_name: string | null;
}

export async function getRouteInfo(slug: string): Promise<RouteInfo | null> {
  const line = connection(slug);
  if (!line) return null;
  if (line.kind !== "ais") return referenceRoute(line);
  const pool = db();
  const { rows } = await pool.query<RouteRow>(
    `SELECT r.slug, r.display_name, r.direction, r.corridor_id,
            po.name AS origin_name, pd.name AS dest_name,
            c.distance_nm::float8 AS distance_nm,
            (SELECT min(rc.typical_duration_min) FROM route_company rc WHERE rc.route_id = r.id)
              AS duration_min,
            o.slug AS opposite_slug, o.display_name AS opposite_name
     FROM route r
     JOIN port po ON po.id = r.origin_port_id
     JOIN port pd ON pd.id = r.dest_port_id
     JOIN corridor c ON c.id = r.corridor_id
     LEFT JOIN route o ON o.corridor_id = r.corridor_id AND o.direction <> r.direction AND o.active
     WHERE r.slug = $1 AND r.active`,
    [slug],
  );
  const r = rows[0];
  if (!r) return null;

  const cps = await pool.query<{ id: number; seq: number; name: string; lat: number; lon: number; nm: number; snap_km: number | null }>(
    `SELECT id, seq, name, ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lon,
            cumulative_nm::float8 AS nm, CASE WHEN is_approximate THEN snap_km::float8 END AS snap_km
     FROM checkpoint WHERE corridor_id = $1 AND active ORDER BY seq`,
    [r.corridor_id],
  );
  // Il corridoio è salvato una volta sola, da origine a destinazione: la rotta di ritorno
  // lo percorre al contrario, con le distanze misurate dall'altro capo.
  const total = cps.rows.at(-1)?.nm ?? 0;
  if (cps.rows.length < 2 || total <= 0) return null;
  const ordered = r.direction === "reverse" ? [...cps.rows].reverse() : cps.rows;
  const checkpoints: Checkpoint[] = ordered.map((c) => ({
    id: c.id,
    name: c.name,
    lat: c.lat,
    lon: c.lon,
    approx_km: c.snap_km,
    cumulative_nm: Math.round((r.direction === "reverse" ? total - c.nm : c.nm) * 10) / 10,
  }));

  const companies = routeCompanies(slug);
  return {
    slug: r.slug,
    name: r.display_name,
    origin: r.origin_name,
    destination: r.dest_name,
    distance_nm: r.distance_nm,
    duration_min: r.duration_min ?? 660,
    companies,
    opposite_slug: r.opposite_slug,
    opposite_name: r.opposite_name,
    checkpoints,
  };
}

interface SeriesQueryRow {
  checkpoint_id: number;
  valid_time: Date;
  wave_height: number | null;
  wave_height_min: number | null;
  wave_height_max: number | null;
  wave_peak_period: number | null;
  wave_direction: number | null;
  swell_wave_height: number | null;
  wind_speed_10m: number | null;
  wind_gusts_10m: number | null;
  wind_direction_10m: number | null;
  sea_surface_temperature: number | null;
  confidence: "alta" | "media" | "bassa";
  confidence_reason: string;
  computed_at: Date;
}

export async function getSeries(checkpointIds: number[]) {
  const { rows } = await db().query<SeriesQueryRow>(
    `SELECT checkpoint_id, valid_time,
            wave_height::float8 AS wave_height, wave_height_min::float8 AS wave_height_min,
            wave_height_max::float8 AS wave_height_max,
            wave_peak_period::float8 AS wave_peak_period, wave_direction::float8 AS wave_direction,
            swell_wave_height::float8 AS swell_wave_height,
            wind_speed_10m::float8 AS wind_speed_10m, wind_gusts_10m::float8 AS wind_gusts_10m,
            wind_direction_10m::float8 AS wind_direction_10m,
            sea_surface_temperature::float8 AS sea_surface_temperature,
            confidence, confidence_reason, computed_at
     FROM forecast_ensemble
     WHERE checkpoint_id = ANY($1) AND valid_time >= now() - interval '14 hours'
     ORDER BY checkpoint_id, valid_time`,
    [checkpointIds],
  );
  const series: Record<number, SeriesRow[]> = {};
  let updated = 0;
  let horizon = 0;
  for (const r of rows) {
    (series[r.checkpoint_id] ??= []).push({
      t: r.valid_time.getTime(),
      wave_height: r.wave_height,
      wave_height_min: r.wave_height_min,
      wave_height_max: r.wave_height_max,
      wave_peak_period: r.wave_peak_period,
      wave_direction: r.wave_direction,
      swell_height: r.swell_wave_height,
      wind_speed: r.wind_speed_10m,
      wind_gusts: r.wind_gusts_10m,
      wind_direction: r.wind_direction_10m,
      sea_temperature: r.sea_surface_temperature,
      confidence: r.confidence,
      confidence_reason: r.confidence_reason,
    });
    updated = Math.max(updated, r.computed_at.getTime());
    horizon = Math.max(horizon, r.valid_time.getTime());
  }
  return {
    series,
    updatedAt: updated ? new Date(updated).toISOString() : null,
    horizonEnd: horizon ? new Date(horizon).toISOString() : null,
  };
}

/** Rotta, corse dei prossimi giorni con la traversata calcolata, freschezza dei dati.
 * Include la corsa eventualmente in navigazione adesso: chi è a bordo vuole vederla. */
export async function getRouteForecast(slug: string, nowMs = Date.now()): Promise<RouteForecast | null> {
  const route = await getRouteInfo(slug);
  if (!route) return null;
  const { series, updatedAt, horizonEnd } = await loadSeries(route,nowMs);
  const from = nowMs - 24 * 3_600_000;
  const departures = upcomingDepartures(slug, from, DAYS_AHEAD + 1)
    .filter(d => d.departureMs <= nowMs + DAYS_AHEAD * 86_400_000 &&
      d.departureMs + (d.durationMin ?? route.duration_min) * 60_000 > nowMs);
  route.duration_min = departures.find(d=>d.departureMs > nowMs)?.durationMin ?? route.duration_min;
  const sailings: Sailing[] = departures.map((d) => ({
    companies: d.companies,
    ships: d.ships,
    crossing: evaluateCrossing(route.checkpoints, series, d.departureMs, d.durationMin ?? route.duration_min),
  }));
  return { generated: nowMs, route, sailings, updated_at: updatedAt, horizon_end: horizonEnd };
}

/** Traversata per un orario qualsiasi (nave in ritardo, corsa non in orario). */
export async function getCrossingAt(slug: string, departureMs: number, duration?: number) {
  const route = await getRouteInfo(slug);
  if (!route) return null;
  const { series } = await loadSeries(route, Date.now());
  const slot = upcomingDepartures(slug, departureMs,1).find(d=>d.departureMs===departureMs);
  return evaluateCrossing(route.checkpoints, series, departureMs, duration ?? slot?.durationMin ?? route.duration_min);
}

/** Un errore su una delle due direzioni non deve nascondere l'altra. */
export async function getBoard(onlyObserved = false, company?: string) {
  const generated = Date.now();
  const routes = await Promise.all(ROUTES.filter(r => (!onlyObserved || r.kind === "ais") && (!company || r.company === company)).map(async (route): Promise<BoardRoute> => {
    const forecast = await getRouteForecast(route.slug, generated).catch(() => null);
    return { ...route, trips: summarizeSailings(forecast), updatedAt: forecast?.updated_at ?? null };
  }));
  return { routes, generated };
}
