/** Riconosce le navi di linea di una rotta fra quelle viste via AIS e ne stima l'arrivo.
 * Logica pura, senza rete né database: la si prova con dati veri salvati. */

import type { AisFeature, ShipOnRoute } from "./types";

export interface RouteGeometry {
  origin: string;
  destination: string;
  duration_min: number;
  /** Punti della rotta nell'ordine in cui la nave li percorre. */
  checkpoints: { lat: number; lon: number }[];
}

/** Come le navi scrivono il porto di destinazione: UN/LOCODE o nome. */
const PORT_ALIASES: Record<string, string[]> = {
  genova: ["ITGOA", "GENOVA", "GENOA", "GENUA", "GOA"],
  "porto torres": ["ITPTO", "PORTOTORRES", "PTORRES", "PTOTORRES", "PTO"],
};

/** Minuti dall'ultimo punto della rotta (in rada) all'ormeggio, dalle tracce reali. */
const HARBOR_MIN: Record<string, number> = { genova: 30, "porto torres": 15 };

const MOVING_KN = 3;
const MAX_CROSS_TRACK_NM = 12;
const PORT_RADIUS_NM = 6;
/** Oltre questi minuti senza segnale la posizione mostrata è una stima. */
export const STALE_MIN = 15;

/** Destinazione AIS → forma confrontabile: l'ultima tappa ("FRBON>ITGOA"), solo lettere. */
export function normalizeDestination(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const last = raw.split(">").at(-1) ?? raw;
  const norm = last.toUpperCase().replace(/[^A-Z]/g, "");
  return norm.length >= 3 ? norm : null;
}

export function destinationMatches(dest: string | null, port: string): boolean {
  if (!dest) return false;
  const aliases = PORT_ALIASES[port.toLowerCase()] ?? [port.toUpperCase().replace(/[^A-Z]/g, "")];
  return aliases.some((a) => dest === a || (a.length >= 5 && dest.includes(a)));
}

// Piano locale in miglia nautiche: basta e avanza su poche centinaia di miglia.
function toPlane(lat: number, lon: number, lat0: number): [number, number] {
  return [lon * 60 * Math.cos((lat0 * Math.PI) / 180), lat * 60];
}

export interface Projection {
  /** Miglia dalla partenza lungo la rotta. */
  along: number;
  /** Distanza dalla rotta in miglia. */
  cross: number;
  /** Rotta vera del tratto, in gradi. */
  bearing: number;
}

export function makeRouteLine(checkpoints: { lat: number; lon: number }[]) {
  const lat0 = checkpoints.reduce((s, c) => s + c.lat, 0) / checkpoints.length;
  const pts = checkpoints.map((c) => toPlane(c.lat, c.lon, lat0));
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const total = cum.at(-1) ?? 0;

  function project(lat: number, lon: number): Projection {
    const [px, py] = toPlane(lat, lon, lat0);
    let best: Projection = { along: 0, cross: Infinity, bearing: 0 };
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[i + 1];
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
      const cross = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      if (cross < best.cross) {
        best = { along: cum[i] + t * Math.sqrt(len2), cross, bearing: (Math.atan2(dx, dy) * 180) / Math.PI };
      }
    }
    best.bearing = (best.bearing + 360) % 360;
    return best;
  }

  /** Punto della rotta a `along` miglia dalla partenza. */
  function pointAt(along: number): { lat: number; lon: number } {
    const a = Math.max(0, Math.min(total, along));
    let i = 0;
    while (i < cum.length - 2 && cum[i + 1] < a) i++;
    const f = (a - cum[i]) / (cum[i + 1] - cum[i] || 1);
    const c0 = checkpoints[i];
    const c1 = checkpoints[i + 1];
    return { lat: c0.lat + (c1.lat - c0.lat) * f, lon: c0.lon + (c1.lon - c0.lon) * f };
  }

  return { total, project, pointAt };
}

export function distanceNm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const lat0 = (lat1 + lat2) / 2;
  const [x1, y1] = toPlane(lat1, lon1, lat0);
  const [x2, y2] = toPlane(lat2, lon2, lat0);
  return Math.hypot(x2 - x1, y2 - y1);
}

export function angleDiff(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

const round1 = (x: number) => Math.round(x * 10) / 10;

/** Le navi della rotta, la più avanti per prima. `departuresMs`: partenze di linea vicine. */
export function shipsOnRoute(
  route: RouteGeometry,
  features: AisFeature[],
  nowMs: number,
  departuresMs: number[],
): ShipOnRoute[] {
  if (route.checkpoints.length < 2) return [];
  const line = makeRouteLine(route.checkpoints);
  const avgKn = line.total / (route.duration_min / 60);
  const durMs = route.duration_min * 60_000;
  const harborMs = (HARBOR_MIN[route.destination.toLowerCase()] ?? 20) * 60_000;
  const out: ShipOnRoute[] = [];

  for (const f of features) {
    const p = f.properties;
    if (!f.geometry || (p.kind && p.kind !== "vessel")) continue;
    if (p.type != null && (p.type < 60 || p.type > 69)) continue;
    const [lon, lat] = f.geometry.coordinates;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const dest = normalizeDestination(p.destination);
    const toDest = destinationMatches(dest, route.destination);
    // Una destinazione diversa esclude la nave (crociere, altre linee).
    if (dest && !toDest) continue;

    const proj = line.project(lat, lon);
    const seenMs = Date.parse(p.seen);
    if (!Number.isFinite(seenMs) || seenMs > nowMs + 60_000) continue;
    const ageMin = Math.max(0, (nowMs - seenMs) / 60_000);
    const sog = p.sog ?? null;
    const cog = p.cog ?? null;
    const moving = sog != null && sog >= MOVING_KN;

    let status: ShipOnRoute["status"];
    if (moving) {
      if (proj.cross > MAX_CROSS_TRACK_NM) continue;
      if (proj.along < -2 || proj.along > line.total + 2) continue;
      const aligned = cog == null ? null : angleDiff(cog, proj.bearing) <= (toDest ? 90 : 45);
      if (aligned === false) continue;
      // Senza destinazione dichiarata serve una nave veloce, allineata e vicina alla rotta.
      if (!toDest && (aligned !== true || (sog ?? 0) < 12 || proj.cross > 6)) continue;
      status = "underway";
    } else {
      const start = route.checkpoints[0];
      if (!toDest || distanceNm(lat, lon, start.lat, start.lon) > PORT_RADIUS_NM) continue;
      status = "in_port";
    }

    // Con segnale vecchio la nave si fa avanzare lungo la rotta alla sua velocità.
    const speed = sog != null && sog >= 8 ? sog : avgKn;
    const along =
      status === "underway"
        ? Math.min(line.total, Math.max(0, proj.along) + (ageMin >= STALE_MIN ? (speed * ageMin) / 60 : 0))
        : 0;
    const est = status === "underway" && ageMin >= STALE_MIN ? line.pointAt(along) : { lat, lon };
    const remaining = Math.max(0, line.total - along);
    // Arrivo in banchina: il resto della rotta alla velocità attuale, più la manovra in porto.
    const etaMs = status === "underway" ? nowMs + (remaining / speed) * 3_600_000 + harborMs : null;

    // Corsa di linea: quella che dovrebbe essere più vicina al punto in cui la nave si trova.
    let depMs: number | null = null;
    if (status === "underway") {
      let bestErr = Infinity;
      for (const d of departuresMs) {
        if (d > nowMs || nowMs - d > durMs + 6 * 3_600_000) continue;
        const expected = Math.min(line.total, ((nowMs - d) / durMs) * line.total);
        const err = Math.abs(expected - along);
        if (err < bestErr) {
          bestErr = err;
          depMs = d;
        }
      }
    } else {
      depMs = departuresMs.find((d) => d >= nowMs - 2 * 3_600_000) ?? null;
    }
    const schedArrMs = depMs != null ? depMs + durMs : null;

    out.push({
      mmsi: p.mmsi,
      name: p.name?.trim() || null,
      status,
      lat,
      lon,
      est_lat: est.lat,
      est_lon: est.lon,
      cog,
      sog,
      heading: p.heading ?? null,
      seen: new Date(seenMs).toISOString(),
      age_min: Math.round(ageMin),
      destination: p.destination?.trim() || null,
      progress_nm: round1(along),
      total_nm: round1(line.total),
      remaining_nm: round1(remaining),
      eta: etaMs != null ? new Date(etaMs).toISOString() : null,
      sailing_departure: depMs != null ? new Date(depMs).toISOString() : null,
      scheduled_arrival: schedArrMs != null ? new Date(schedArrMs).toISOString() : null,
      delay_min: etaMs != null && schedArrMs != null ? Math.round((etaMs - schedArrMs) / 60_000) : null,
      track: [],
    });
  }

  return out.sort((a, b) => b.progress_nm - a.progress_nm || (a.status === "underway" ? -1 : 1));
}
