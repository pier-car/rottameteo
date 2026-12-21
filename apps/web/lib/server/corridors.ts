import { combineGrid, type Grid } from "@/lib/forecast/marine";
import type { Checkpoint, SeriesRow } from "@/lib/forecast/types";

const SEA = process.env.OPEN_METEO_MARINE_URL ?? "https://marine-api.open-meteo.com/v1/marine";
const WIND = process.env.OPEN_METEO_FORECAST_URL ?? "https://api.open-meteo.com/v1/forecast";

async function read(endpoint: string, params: Record<string, string>) {
  const r = await fetch(endpoint + "?" + new URLSearchParams(params), {
    next: { revalidate: 10800 },
    signal: AbortSignal.timeout(14000),
  });
  if (!r.ok) throw new Error("Open-Meteo " + r.status);
  const payload: Grid[] = await r.json();
  if (!Array.isArray(payload) || !payload.length) throw new Error("Griglia mancante");
  // L'header Date rimane associato alla risposta nella cache di Next.
  const at = Date.parse(r.headers.get("date") ?? "");
  return { payload, at };
}

export async function getMarineSeries(points: Checkpoint[], now: number) {
  // La stessa URL per andata, ritorno, riepilogo, scheda e orario personalizzato.
  const ordered = [...points].sort((a, b) => a.id - b.id);
  const common = {
    latitude: ordered.map((p) => p.lat).join(","),
    longitude: ordered.map((p) => p.lon).join(","),
    timezone: "UTC",
    past_days: "1",
    forecast_days: "9",
  };
  const [sea, wind] = await Promise.all([
    read(SEA, {
      ...common,
      hourly: "wave_height,wave_peak_period,wave_direction",
      models: "ecmwf_wam,meteofrance_wave",
      cell_selection: "sea",
    }),
    read(WIND, {
      ...common,
      hourly: "wind_speed_10m,wind_gusts_10m,wind_direction_10m",
      wind_speed_unit: "kmh",
    }).catch(() => null),
  ]);
  if (sea.payload.length !== points.length) throw new Error("Numero di celle marine inatteso");
  const series: Record<number, SeriesRow[]> = {};
  const ends = [];
  for (const [i, cp] of ordered.entries()) {
    const { rows, distance } = combineGrid(cp, sea.payload[i], wind?.payload[i], now);
    series[cp.id] = rows;
    if (distance >= 5) cp.approx_km = distance;
    const end = rows
      .filter((r) => r.wave_height != null && r.wave_peak_period != null && r.wave_direction != null)
      .at(-1)?.t;
    if (end) ends.push(end);
  }
  const time = Math.min(sea.at, wind?.at ?? sea.at);
  return {
    series,
    updatedAt: Number.isFinite(time) ? new Date(time).toISOString() : null,
    horizonEnd: ends.length === points.length ? new Date(Math.min(...ends)).toISOString() : null,
  };
}
