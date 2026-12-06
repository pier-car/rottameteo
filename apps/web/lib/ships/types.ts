/** Navi di linea viste via AIS su una rotta, come le restituisce /api/navi. */

export type ShipStatus = "underway" | "in_port";

export interface ShipOnRoute {
  mmsi: number;
  /** Nome trasmesso dalla nave via AIS. */
  name: string | null;
  status: ShipStatus;
  /** Ultima posizione ricevuta. */
  lat: number;
  lon: number;
  /** Posizione stimata adesso, lungo la rotta, se l'ultimo segnale è vecchio. */
  est_lat: number;
  est_lon: number;
  cog: number | null;
  sog: number | null;
  heading: number | null;
  /** Ora dell'ultimo segnale (ISO). */
  seen: string;
  /** Minuti dall'ultimo segnale. */
  age_min: number;
  destination: string | null;
  /** Miglia percorse sulla rotta (stima adesso) e totali. */
  progress_nm: number;
  total_nm: number;
  remaining_nm: number;
  /** Arrivo stimato in banchina (ISO), solo per le navi in navigazione. */
  eta: string | null;
  /** Corsa di linea associata: partenza e arrivo da orario (ISO). */
  sailing_departure: string | null;
  scheduled_arrival: string | null;
  /** Minuti di ritardo (positivi) o anticipo (negativi) sull'arrivo da orario. */
  delay_min: number | null;
  /** Rotta percorsa, [lon, lat], dalla più vecchia. */
  track: [number, number][];
}

export interface ShipsResponse {
  ships: ShipOnRoute[];
  /** Crediti delle fonti AIS da mostrare accanto ai dati. */
  attribution: string[];
  fetched_at: string;
  /** true se la fonte AIS non ha risposto. */
  unavailable?: boolean;
}

/** Un elemento del FeatureCollection di Open Waters AIS (solo i campi usati). */
export interface AisFeature {
  geometry: { type: "Point"; coordinates: [number, number] } | null;
  properties: {
    mmsi: number;
    kind?: string;
    name?: string;
    type?: number;
    cog?: number;
    sog?: number;
    heading?: number;
    destination?: string;
    seen: string;
  };
}
