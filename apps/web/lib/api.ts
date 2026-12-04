import { API_BASE_URL } from "@/lib/site";

export interface RouteSummary {
  slug: string;
  display_name: string;
  direction: "forward" | "reverse";
  origin_name: string;
  dest_name: string;
  distance_nm: number;
}

export interface Checkpoint {
  seq: number;
  name: string;
  cumulative_nm: number;
  is_approximate: boolean;
  lat: number;
  lon: number;
}

export interface RouteCompany {
  name: string;
  typical_duration_min: number;
  season_start: string | null;
  season_end: string | null;
}

export interface RouteDetail extends RouteSummary {
  geometry_source: "manual" | "emodnet" | "ais";
  checkpoints: Checkpoint[];
  companies: RouteCompany[];
  opposite: { slug: string; display_name: string } | null;
}

export type Confidence = "alta" | "media" | "bassa";

export interface CrossingLeg {
  seq: number;
  name: string;
  lat: number;
  lon: number;
  is_approximate: boolean;
  cumulative_nm: number;
  eta: string;
  true_heading_deg: number | null;
  wave_height: number | null;
  wave_height_min: number | null;
  wave_height_max: number | null;
  wave_peak_period: number | null;
  wave_direction: number | null;
  swell_wave_height: number | null;
  wind_speed_kn: number | null;
  wind_gusts_kn: number | null;
  wind_direction: number | null;
  sea_surface_temperature: number | null;
  douglas_grade?: number;
  douglas_label?: string;
  comfort_level?: number;
  comfort_label?: string;
  hs_eff?: number;
  confidence?: Confidence;
  confidence_reason?: string;
}

export interface Traversata {
  route_slug: string;
  display_name: string;
  departure: string;
  arrival: string;
  duration_min: number;
  comfort_index_version: number;
  updated_at: string | null;
  worst_leg: CrossingLeg | null;
  confidence: Confidence | null;
  confidence_reason: string | null;
  complete: boolean;
  legs: CrossingLeg[];
}

export interface PartenzaSlot {
  departure: string;
  comfort_level: number;
  comfort_label: string;
  hs_eff: number;
  worst_name: string;
  confidence: Confidence | null;
}

export interface Partenze {
  route_slug: string;
  display_name: string;
  duration_min: number;
  updated_at: string | null;
  departures: PartenzaSlot[];
}

export interface Sailing {
  company: string;
  ship: string | null;
  departure: string;
  duration_min: number | null;
  source: string | null;
  comfort_level?: number;
  comfort_label?: string;
  hs_eff?: number;
  worst_name?: string;
  confidence?: Confidence | null;
}

export interface Orari {
  route_slug: string;
  updated_at: string | null;
  has_schedule: boolean;
  sailings: Sailing[];
}

export interface SkillScore {
  source_code: string;
  corridor_slug: string | null;
  lead_hours: number;
  period_start: string;
  period_end: string;
  n_samples: number;
  rmse: number | null;
  bias: number | null;
  scatter_index: number | null;
}

/** "ok": dati; "notfound": l'API risponde ma la risorsa non esiste (404 vero);
 * "unavailable": l'API non risponde o dà un errore (sveglia da cold start, deploy,
 * rete). I due casi vanno distinti: un 404 si può mostrare, un'indisponibilità non deve
 * mai finire in una pagina statica messa in cache come se fosse la risposta definitiva. */
export type ApiResult<T> =
  | { status: "ok"; data: T }
  | { status: "notfound" }
  | { status: "unavailable" };

// Il piano gratuito di Render mette l'API in sleep: il primo risveglio può richiedere
// diversi secondi. Meglio aspettare che mostrare "nessun dato".
const TIMEOUT_MS = 25_000;

/** Il frontend non parla mai con CMEMS/Open-Meteo: solo con questa API,
 * che a sua volta legge solo da Postgres (ARCHITECTURE.md §1②). */
export async function apiGet<T>(path: string, revalidateSeconds: number): Promise<ApiResult<T>> {
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      next: { revalidate: Math.min(revalidateSeconds, 300) },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status === 404) return { status: "notfound" };
    if (!res.ok) return { status: "unavailable" };
    return { status: "ok", data: (await res.json()) as T };
  } catch {
    return { status: "unavailable" };
  }
}

export function dataOrNull<T>(result: ApiResult<T>): T | null {
  return result.status === "ok" ? result.data : null;
}

export const fetchRoutes = () => apiGet<RouteSummary[]>("/api/v1/rotte", 3600);

export const fetchRoute = (slug: string) => apiGet<RouteDetail>(`/api/v1/rotte/${slug}`, 3600);

export const fetchTraversata = (slug: string, partenzaIso: string) =>
  apiGet<Traversata>(
    `/api/v1/rotte/${slug}/traversata?partenza=${encodeURIComponent(partenzaIso)}`,
    3600,
  );

export const fetchOrari = (slug: string, giorni = 7) =>
  apiGet<Orari>(`/api/v1/rotte/${slug}/orari?giorni=${giorni}`, 3600);

export const fetchPartenze = (slug: string, giorni = 7) =>
  apiGet<Partenze>(`/api/v1/rotte/${slug}/partenze?giorni=${giorni}`, 3600);

export const fetchAccuratezza = () => apiGet<SkillScore[]>("/api/v1/accuratezza", 3600);

/** Chiamata dal browser (selettore di orario): senza cache di Next, con il solo timeout. */
export async function fetchTraversataClient(
  slug: string,
  partenzaIso: string,
): Promise<Traversata | null> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/rotte/${slug}/traversata?partenza=${encodeURIComponent(partenzaIso)}`,
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    if (!res.ok) return null;
    return (await res.json()) as Traversata;
  } catch {
    return null;
  }
}
