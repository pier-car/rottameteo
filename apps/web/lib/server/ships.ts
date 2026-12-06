/** Navi in rotta adesso, da Open Waters AIS (https://openwaters.io/ais/): posizioni
 * trasmesse dalle navi stesse e raccolte da ricevitori a terra. Accesso personale gratuito,
 * con l'obbligo di citare le fonti accanto ai dati. */

import { upcomingDepartures } from "@/lib/forecast/schedule";
import type { RouteInfo } from "@/lib/forecast/types";
import { distanceNm, shipsOnRoute } from "@/lib/ships/match";
import type { AisFeature, ShipsResponse } from "@/lib/ships/types";

const BASE = process.env.AIS_BASE_URL ?? "https://ais.openwaters.io";
const TOKEN = process.env.OPENWATERS_AIS_TOKEN;
const MAX_TRACKS = 4;

async function getJson<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = `${BASE}${path}?${new URLSearchParams(params)}`;
  const res = await fetch(url, {
    headers: { Accept: "application/geo+json", ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}) },
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`AIS ${res.status} ${path}`);
  return (await res.json()) as T;
}

interface Collection {
  features: AisFeature[];
  attribution?: Record<string, string>;
}

interface Track {
  geometry: { type: string; coordinates: [number, number][] | [number, number] } | null;
  attribution?: Record<string, string>;
}

/** Rettangolo attorno alla rotta, con margine: lat/lon minimi e massimi. */
function bbox(route: RouteInfo): string {
  const lats = route.checkpoints.map((c) => c.lat);
  const lons = route.checkpoints.map((c) => c.lon);
  const pad = 0.3;
  return [Math.min(...lats) - pad, Math.min(...lons) - pad, Math.max(...lats) + pad, Math.max(...lons) + pad]
    .map((v) => v.toFixed(2))
    .join(",");
}

export async function getShips(route: RouteInfo, nowMs = Date.now()): Promise<ShipsResponse> {
  const fetchedAt = new Date(nowMs).toISOString();
  let area: Collection;
  try {
    // Solo navi passeggeri (codici AIS 60-69); le ferme da poche ore, le in moto da due.
    area = await getJson<Collection>("/v1/vessels", {
      bbox: bbox(route),
      type: "60-69",
      max_age: "6h",
      max_age_moving: "2h",
    });
  } catch (error) {
    console.error("AIS non disponibile", error);
    return { ships: [], attribution: [], fetched_at: fetchedAt, unavailable: true };
  }

  const departures = upcomingDepartures(route.slug, nowMs - (route.duration_min + 6 * 60) * 60_000, 2).map(
    (d) => d.departureMs,
  );
  const ships = shipsOnRoute(route, area.features, nowMs, departures);
  const credits = new Set(Object.values(area.attribution ?? {}));

  // La scia della nave: dalla partenza (al massimo 14 ore fa), un punto ogni 5 minuti.
  const from = new Date(nowMs - 14 * 3_600_000).toISOString();
  await Promise.all(
    ships
      .filter((s) => s.status === "underway")
      .slice(0, MAX_TRACKS)
      .map(async (s) => {
        try {
          const t = await getJson<Track>(`/v1/vessels/${s.mmsi}/track`, { from, interval: "5m" });
          if (t.geometry?.type === "LineString") s.track = t.geometry.coordinates as [number, number][];
          for (const c of Object.values(t.attribution ?? {})) credits.add(c);
        } catch (error) {
          console.error("traccia AIS non disponibile", s.mmsi, error);
        }
      }),
  );

  // La scia comincia dall'ultima volta che la nave era nel porto di partenza.
  const start = route.checkpoints[0];
  for (const s of ships) {
    let last = -1;
    s.track.forEach(([lon, lat], i) => {
      if (distanceNm(lat, lon, start.lat, start.lon) <= 4) last = i;
    });
    if (last > 0) s.track = s.track.slice(last);
  }

  return { ships, attribution: [...credits], fetched_at: fetchedAt };
}
