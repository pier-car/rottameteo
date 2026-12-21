import { km } from "./paths.ts";
import type { Checkpoint, SeriesRow } from "./types";

export type Grid = {
  latitude: number;
  longitude: number;
  location_id?: number;
  utc_offset_seconds: number;
  hourly: { time: string[] } & Record<string, (number | string | null)[]>;
};

function value(grid: Grid | undefined, field: string, index: number, max: number) {
  const x = grid?.hourly[field]?.[index];
  return typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= max ? x : null;
}

// ECMWF fornisce altezza, periodo di picco e direzione coerenti fra loro.
// MFWAM è un confronto sull'altezza. Non si sostituisce Tp col periodo medio.
export function combineGrid(cp: Checkpoint, sea: Grid, wind: Grid | undefined, now: number) {
  const distance = (g: Grid) => km(cp, { lat: g.latitude, lon: g.longitude });
  const valid = (g: Grid, limit: number) =>
    g.utc_offset_seconds === 0 &&
    (g.location_id ?? 0) === cp.id - 1 &&
    Number.isFinite(g.latitude) &&
    Number.isFinite(g.longitude) &&
    distance(g) <= limit;
  if (!valid(sea, 12)) throw new Error("Cella marina fuori posizione: " + cp.name);
  if (wind && !valid(wind, 18)) wind = undefined;
  const windByTime = new Map(wind?.hourly.time.map((iso, i) => [iso, i]));
  const rows: SeriesRow[] = [];
  for (const [i, iso] of sea.hourly.time.entries()) {
    const t = Date.parse(iso + "Z");
    if (!Number.isFinite(t) || (i && t <= rows[i - 1].t)) throw new Error("Asse temporale non valido");
    const j = windByTime.get(iso) ?? -1;
    const wave = value(sea, "wave_height_ecmwf_wam", i, 30);
    const other = value(sea, "wave_height_meteofrance_wave", i, 30);
    const both = wave != null && other != null;
    const diff = both ? Math.abs(wave - other) : null;
    const long = t - now > 5 * 86400000;
    const low = !both || (diff != null && diff > 0.3 * Math.max(1, wave)) || long;
    const reason = !both
      ? "Confronto fra modelli incompleto"
      : long
        ? "Previsione oltre cinque giorni"
        : low
          ? "Scarto elevato fra ECMWF e MFWAM"
          : "Due modelli confrontati su un percorso indicativo";
    rows.push({
      t,
      wave_height: wave,
      wave_height_min: both ? Math.min(wave, other) : null,
      wave_height_max: both ? Math.max(wave, other) : null,
      wave_peak_period: value(sea, "wave_peak_period_ecmwf_wam", i, 40),
      wave_direction: value(sea, "wave_direction_ecmwf_wam", i, 360),
      wind_speed: value(wind, "wind_speed_10m", j, 400),
      wind_direction: value(wind, "wind_direction_10m", j, 360),
      wind_gusts: value(wind, "wind_gusts_10m", j, 500),
      swell_height: null,
      sea_temperature: null,
      confidence: low ? "bassa" : "media",
      confidence_reason: reason,
    });
  }
  return { rows, distance: Math.round(distance(sea) * 10) / 10 };
}
