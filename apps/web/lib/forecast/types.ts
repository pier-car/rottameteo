export type Confidence = "alta" | "media" | "bassa";

export interface Checkpoint {
  id: number;
  name: string;
  lat: number;
  lon: number;
  approx_km?: number | null;
  /** Distanza dall'origine della rotta, nel verso in cui naviga la nave. */
  cumulative_nm: number;
}

/** Una riga oraria dell'ensemble; `t` in millisecondi UTC, vento in km/h come nel database. */
export interface SeriesRow {
  t: number;
  wave_height: number | null;
  wave_height_min: number | null;
  wave_height_max: number | null;
  wave_peak_period: number | null;
  wave_direction: number | null;
  swell_height: number | null;
  wind_speed: number | null;
  wind_gusts: number | null;
  wind_direction: number | null;
  sea_temperature: number | null;
  confidence: Confidence;
  confidence_reason: string;
}

export interface Leg {
  name: string;
  lat: number;
  lon: number;
  approx_km?: number | null;
  cumulative_nm: number;
  eta: string;
  heading: number;
  wave_height: number | null;
  wave_height_min: number | null;
  wave_height_max: number | null;
  wave_period: number | null;
  wave_direction: number | null;
  swell_height: number | null;
  wind_kn: number | null;
  gusts_kn: number | null;
  wind_direction: number | null;
  sea_temperature: number | null;
  douglas_grade: number | null;
  douglas_label: string | null;
  hs_eff: number | null;
  comfort_level: number | null;
  comfort_label: string | null;
  confidence: Confidence | null;
}

export interface Crossing {
  departure: string;
  arrival: string;
  duration_min: number;
  legs: Leg[];
  worst_index: number | null;
  /** Vero solo se la previsione copre tutta la traversata. */
  complete: boolean;
  confidence: Confidence | null;
  confidence_reason: string | null;
}

export interface Sailing {
  /** Compagnie che partono a quest'ora (stessa nave o navi diverse, stesso orario). */
  companies: string[];
  ships: string[];
  crossing: Crossing;
}

export interface RouteInfo {
  slug: string;
  name: string;
  origin: string;
  destination: string;
  distance_nm: number;
  duration_min: number;
  companies: string[];
  opposite_slug: string | null;
  opposite_name: string | null;
  checkpoints: Checkpoint[];
}

export interface RouteForecast {
  generated: number;
  route: RouteInfo;
  sailings: Sailing[];
  /** Ultimo calcolo delle previsioni (ISO), null se non ce ne sono. */
  updated_at: string | null;
  /** Fine dei dati disponibili (ISO): oltre, nessuna previsione. */
  horizon_end: string | null;
}
