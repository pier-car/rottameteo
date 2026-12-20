/** Dalla rotta e dalle serie orarie all'andamento della traversata, punto per punto.
 * Funzioni pure: le usa il server per le pagine e la route /api/traversata.
 * Come in apps/api/app/crossing.py, le direzioni si
 * interpolano sul cerchio (fra 350° e 10° la media è 0°, non 180°) e l'arrivo ha un
 * verdetto, calcolato con la rotta del tratto che porta in porto. */

import {
  comfortLabel,
  comfortLevel,
  douglasGrade,
  douglasLabel,
  effectiveWaveHeight,
  relativeAngle,
} from "./comfort.ts";
import type { Checkpoint, Confidence, Crossing, Leg, SeriesRow } from "./types";

const KMH_PER_KNOT = 1.852;
/** Oltre un'ora dal primo o dall'ultimo dato non si dice nulla: niente valori inventati. */
const MAX_EDGE_GAP_MS = 60 * 60 * 1000;
const RANK: Record<Confidence, number> = { bassa: 0, media: 1, alta: 2 };

const toRad = (d: number) => (d * Math.PI) / 180;

export function initialBearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const φ1 = toRad(lat1);
  const φ2 = toRad(lat2);
  const Δλ = toRad(lon2 - lon1);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

type Field = Exclude<keyof SeriesRow, "t" | "confidence" | "confidence_reason">;
const DIRECTIONS = new Set<Field>(["wave_direction", "wind_direction"]);

/** Valore della serie all'istante `t` (ms), interpolato fra le due ore che lo racchiudono. */
export function interpolate(rows: SeriesRow[], field: Field, t: number): number | null {
  if (!rows.length) return null;
  if (t < rows[0].t - MAX_EDGE_GAP_MS || t > rows[rows.length - 1].t + MAX_EDGE_GAP_MS) return null;
  let i = 0;
  while (i < rows.length - 1 && rows[i + 1].t <= t) i++;
  const a = rows[i];
  const b = rows[Math.min(i + 1, rows.length - 1)];
  const va = a[field];
  const vb = b[field];
  if (t <= a.t || a === b) return va;
  if (t >= b.t) return vb;
  if (b.t - a.t > MAX_EDGE_GAP_MS || va == null || vb == null) return null;
  const f = (t - a.t) / (b.t - a.t);
  if (DIRECTIONS.has(field)) {
    const d = ((((vb - va) % 360) + 540) % 360) - 180; // differenza più breve sul cerchio
    return (((va + d * f) % 360) + 360) % 360;
  }
  return va + (vb - va) * f;
}

function nearest(rows: SeriesRow[], t: number): SeriesRow | null {
  let best: SeriesRow | null = null;
  for (const r of rows) if (!best || Math.abs(r.t - t) < Math.abs(best.t - t)) best = r;
  return best && Math.abs(best.t - t) <= MAX_EDGE_GAP_MS ? best : null;
}

const round = (v: number | null, digits: number) =>
  v == null ? null : Math.round(v * 10 ** digits) / 10 ** digits;

export function evaluateCrossing(
  checkpoints: Checkpoint[],
  series: Record<number, SeriesRow[]>,
  departureMs: number,
  durationMin: number,
): Crossing {
  const total = checkpoints.at(-1)?.cumulative_nm;
  if (checkpoints.length < 2 || !total || total < 0 || durationMin <= 0) throw new RangeError("Rotta non valida");
  const durationMs = durationMin * 60_000;
  let worst: Leg | null = null;
  let highest = -1;
  let lowest: { c: Confidence; reason: string } | null = null;

  const legs: Leg[] = checkpoints.map((cp, i) => {
    const etaMs = departureMs + durationMs * (cp.cumulative_nm / total);
    // Rotta vera verso il punto successivo; all'arrivo, quella del tratto che entra in porto.
    const from = i < checkpoints.length - 1 ? cp : checkpoints[i - 1];
    const to = i < checkpoints.length - 1 ? checkpoints[i + 1] : cp;
    const heading = initialBearing(from.lat, from.lon, to.lat, to.lon);
    const rows = series[cp.id] ?? [];
    const v = (f: Field) => interpolate(rows, f, etaMs);

    const hs = v("wave_height");
    const tp = v("wave_peak_period");
    const waveDir = v("wave_direction");
    const wind = v("wind_speed");
    const gusts = v("wind_gusts");
    const leg: Leg = {
      name: cp.name,
      lat: cp.lat,
      lon: cp.lon,
      approx_km: cp.approx_km,
      cumulative_nm: cp.cumulative_nm,
      eta: new Date(etaMs).toISOString(),
      heading: Math.round(heading),
      wave_height: round(hs, 2),
      wave_height_min: round(v("wave_height_min"), 2),
      wave_height_max: round(v("wave_height_max"), 2),
      wave_period: round(tp, 1),
      wave_direction: round(waveDir, 0),
      swell_height: round(v("swell_height"), 2),
      wind_kn: wind == null ? null : round(wind / KMH_PER_KNOT, 0),
      gusts_kn: gusts == null ? null : round(gusts / KMH_PER_KNOT, 0),
      wind_direction: round(v("wind_direction"), 0),
      sea_temperature: round(v("sea_temperature"), 1),
      douglas_grade: null,
      douglas_label: null,
      hs_eff: null,
      comfort_level: null,
      comfort_label: null,
      confidence: null,
    };
    if (hs != null) {
      leg.douglas_grade = douglasGrade(Math.max(hs, 0));
      leg.douglas_label = douglasLabel(leg.douglas_grade);
    }
    if (hs != null && tp != null && tp > 0 && waveDir != null) {
      const hsEff = effectiveWaveHeight(Math.max(hs, 0), tp, relativeAngle(waveDir, heading));
      leg.hs_eff = round(hsEff, 2);
      leg.comfort_level = comfortLevel(hsEff);
      leg.comfort_label = comfortLabel(leg.comfort_level);
      if (hsEff > highest) { highest = hsEff; worst = leg; }
    }
    const near = nearest(rows, etaMs);
    if (near) {
      leg.confidence = near.confidence;
      if (!lowest || RANK[near.confidence] < RANK[lowest.c]) {
        lowest = { c: near.confidence, reason: near.confidence_reason };
      }
    }
    return leg;
  });

  const found = lowest as { c: Confidence; reason: string } | null;
  return {
    departure: new Date(departureMs).toISOString(),
    arrival: new Date(departureMs + durationMs).toISOString(),
    duration_min: durationMin,
    legs,
    worst_index: worst ? legs.indexOf(worst) : null,
    complete: legs.every((l) => l.comfort_level != null),
    confidence: found?.c ?? null,
    confidence_reason: found?.reason ?? null,
  };
}
