/** Onde e vento in un punto del Mediterraneo, da Open-Meteo (https://open-meteo.com,
 * licenza CC BY 4.0, uso non commerciale): modello d'onda marino + modello atmosferico. */

import { distanceNm } from "@/lib/ships/match";
import { snap, type MareHour } from "@/lib/mare/scale";

const MARINE = process.env.OPEN_METEO_MARINE_URL ?? "https://marine-api.open-meteo.com/v1/marine";
const FORECAST = process.env.OPEN_METEO_FORECAST_URL ?? "https://api.open-meteo.com/v1/forecast";
const HOURS = 48;

export const BOUNDS = { latMin: 30, latMax: 46.5, lonMin: -6, lonMax: 37 };

export interface MareResponse {
  lat: number;
  lon: number;
  /** Punto in mare del modello effettivamente usato (può distare qualche km). */
  served_lat: number | null;
  served_lon: number | null;
  distance_km: number | null;
  has_waves: boolean;
  hours: MareHour[];
  fetched_at: string;
}

type Hourly = Record<string, (number | string | null)[]>;
interface Payload {
  latitude?: number;
  longitude?: number;
  hourly?: Hourly;
}

async function get(url: string, params: Record<string, string>): Promise<Payload> {
  const res = await fetch(`${url}?${new URLSearchParams(params)}`, {
    next: { revalidate: 1800 },
    signal: AbortSignal.timeout(9_000),
  });
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
  return (await res.json()) as Payload;
}

const num = (a: Hourly | undefined, key: string, i: number): number | null => {
  const v = a?.[key]?.[i];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
};

export async function getMare(latIn: number, lonIn: number, nowMs = Date.now()): Promise<MareResponse> {
  const lat = snap(latIn);
  const lon = snap(lonIn);
  const common = { latitude: String(lat), longitude: String(lon), forecast_days: "3", timezone: "UTC" };
  const [marine, wind] = await Promise.all([
    get(MARINE, {
      ...common,
      hourly: "wave_height,wave_period,wave_direction",
      cell_selection: "sea",
    }).catch(() => null),
    get(FORECAST, {
      ...common,
      hourly: "wind_speed_10m,wind_gusts_10m,wind_direction_10m",
      wind_speed_unit: "kn",
    }).catch(() => null),
  ]);
  if (!marine && !wind) throw new Error("Open-Meteo non risponde");

  // Le due fonti possono avere buchi o assi orari diversi. Mai unire per posizione.
  const windTimes = wind?.hourly?.time ?? [];
  const seaTimes = marine?.hourly?.time ?? [];
  const hourStart = Math.floor(nowMs / 3_600_000) * 3_600_000;
  const hours: MareHour[] = Array.from({ length: HOURS }, (_, n) => {
    const t = new Date(hourStart + n * 3_600_000).toISOString();
    const key = t.slice(0, 16);
    const mi = seaTimes.indexOf(key);
    const wi = windTimes.indexOf(key);
    return {
      t,
      hs: num(marine?.hourly, "wave_height", mi),
      tp: num(marine?.hourly, "wave_period", mi),
      wave_dir: num(marine?.hourly, "wave_direction", mi),
      wind: num(wind?.hourly, "wind_speed_10m", wi),
      gust: num(wind?.hourly, "wind_gusts_10m", wi),
      wind_dir: num(wind?.hourly, "wind_direction_10m", wi),
    };
  });
  if (!hours.some(h => h.hs != null || h.wind != null)) throw new Error("Nessuna previsione disponibile");

  const sLat = marine?.latitude ?? null;
  const sLon = marine?.longitude ?? null;
  return {
    lat,
    lon,
    served_lat: sLat,
    served_lon: sLon,
    distance_km: sLat != null && sLon != null ? Math.round(distanceNm(lat, lon, sLat, sLon) * 1.852) : null,
    has_waves: hours.some((h) => h.hs != null),
    hours,
    fetched_at: new Date(nowMs).toISOString(),
  };
}
