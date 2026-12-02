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
}

export interface CrossingLeg {
  seq: number;
  name: string;
  cumulative_nm: number;
  eta: string;
  true_heading_deg: number | null;
  wave_height: number | null;
  wave_peak_period: number | null;
  wave_direction: number | null;
  comfort_level?: number;
  comfort_label?: string;
  hs_eff?: number;
}

export interface Traversata {
  route_slug: string;
  display_name: string;
  departure: string;
  duration_min: number;
  comfort_index_version: number;
  worst_leg: CrossingLeg | null;
  legs: CrossingLeg[];
}

/** Il frontend non parla mai con CMEMS/Open-Meteo: solo con questa API,
 * che a sua volta legge solo da Postgres (ARCHITECTURE.md §1②). */
async function apiFetch<T>(path: string, revalidateSeconds: number): Promise<T | null> {
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      next: { revalidate: revalidateSeconds },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    // L'API non è ancora raggiungibile (es. in sviluppo senza backend attivo):
    // degrada mostrando "nessuna rotta" invece di far fallire la build.
    return null;
  }
}

export async function fetchRoutes(): Promise<RouteSummary[]> {
  return (await apiFetch<RouteSummary[]>("/api/v1/rotte", 3600)) ?? [];
}

export async function fetchRoute(slug: string): Promise<RouteDetail | null> {
  return apiFetch<RouteDetail>(`/api/v1/rotte/${slug}`, 3600);
}

export async function fetchTraversata(slug: string, partenzaIso: string): Promise<Traversata | null> {
  return apiFetch<Traversata>(
    `/api/v1/rotte/${slug}/traversata?partenza=${encodeURIComponent(partenzaIso)}`,
    3600,
  );
}
