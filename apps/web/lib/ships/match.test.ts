/** Prove di `match.ts` su due tracce AIS vere (Open Waters AIS, 5-6 dicembre 2026) di una
 * traversata Porto Torres → Genova e di una Genova → Porto Torres. Si lanciano con `npm test`. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { destinationMatches, normalizeDestination, shipsOnRoute, type RouteGeometry } from "./match.ts";

const LAT = [40.87, 41.15, 41.6, 42.2, 42.65, 43.15, 43.6, 44.05, 44.36];
const LON = [8.4, 8.44, 8.43, 8.41, 8.48, 8.62, 8.75, 8.89, 8.96];
const FWD = LAT.map((lat, i) => ({ lat, lon: LON[i] }));
const PT_GE: RouteGeometry = { origin: "Porto Torres", destination: "Genova", duration_min: 660, checkpoints: FWD };
const GE_PT: RouteGeometry = {
  origin: "Genova",
  destination: "Porto Torres",
  duration_min: 660,
  checkpoints: [...FWD].reverse(),
};

interface Track {
  geometry: { coordinates: [number, number][] };
  properties: { times: string[]; sog: (number | null)[]; cog: (number | null)[] };
}
const load = (f: string): Track => JSON.parse(readFileSync(new URL(`./fixtures/${f}`, import.meta.url), "utf8"));

test("destinazione: formati usati dalle navi", () => {
  assert.equal(normalizeDestination("FRBON>ITGOA"), "ITGOA");
  assert.equal(normalizeDestination(" IT GOA"), "ITGOA");
  assert.equal(normalizeDestination(""), null);
  assert.ok(destinationMatches("ITGOA", "Genova"));
  assert.ok(destinationMatches("ITPTO", "Porto Torres"));
  assert.ok(!destinationMatches("ESBCN", "Genova"));
});

/** Rieseguita su una traversata vera: in ogni punto la nave va riconosciuta e l'arrivo stimato
 * non deve scostarsi di molto dall'arrivo reale in rada (più la manovra in porto). */
function replay(file: string, route: RouteGeometry, other: RouteGeometry, dest: string) {
  const t = load(file);
  const c = t.geometry.coordinates;
  const { times, sog, cog } = t.properties;
  const end = route.checkpoints.at(-1)!;
  const arrived = c.findIndex(([lon, lat], i) => i > 20 && Math.hypot((lat - end.lat) * 60, (lon - end.lon) * 60 * 0.73) < 3.5);
  assert.ok(arrived > 0, "la traccia arriva in rada");
  // La traccia comincia con la sosta in porto: la traversata parte dall'ultimo punto fermo.
  let left = arrived;
  while (left > 0 && (sog[left] ?? 0) >= 1) left--;
  const stopped = times.findIndex((_, k) => k > arrived && (sog[k] ?? 0) < 1);
  const berthMs = Date.parse(times[stopped]);
  const depMs = Date.parse("2026-12-05T20:30:00+01:00");

  for (const frac of [0.3, 0.5, 0.7, 0.9]) {
    const i = left + Math.floor((arrived - left) * frac);
    const nowMs = Date.parse(times[i]) + 60_000;
    const feature = {
      geometry: { type: "Point" as const, coordinates: c[i] },
      properties: {
        mmsi: 1,
        kind: "vessel",
        name: "TEST",
        type: 69,
        sog: sog[i] ?? undefined,
        cog: cog[i] ?? undefined,
        destination: dest,
        seen: times[i],
      },
    };
    const ship = shipsOnRoute(route, [feature], nowMs, [depMs])[0];
    assert.ok(ship, `riconosciuta al ${frac * 100}%`);
    assert.equal(ship.status, "underway");
    const errMin = Math.abs(Date.parse(ship.eta!) - berthMs) / 60_000;
    assert.ok(errMin <= 40, `arrivo stimato entro 40 min dal reale (scarto ${Math.round(errMin)} min al ${frac * 100}%)`);
    assert.equal(shipsOnRoute(other, [feature], nowMs, [depMs]).length, 0, "non compare sulla rotta opposta");
  }
}

test("traversata Porto Torres → Genova (AIS vero)", () => replay("track247186700.json", PT_GE, GE_PT, "ITGOA"));
test("traversata Genova → Porto Torres (AIS vero)", () => replay("track247132400.json", GE_PT, PT_GE, "ITPTO"));

test("segnale vecchio: la posizione è stimata lungo la rotta", () => {
  const t = load("track247186700.json");
  const c = t.geometry.coordinates;
  const { times, sog, cog } = t.properties;
  const i = 60;
  const feature = {
    geometry: { type: "Point" as const, coordinates: c[i] },
    properties: { mmsi: 1, name: "X", sog: sog[i] ?? undefined, cog: cog[i] ?? undefined, destination: "ITGOA", seen: times[i] },
  };
  const fresh = shipsOnRoute(PT_GE, [feature], Date.parse(times[i]) + 60_000, [])[0];
  const stale = shipsOnRoute(PT_GE, [feature], Date.parse(times[i]) + 40 * 60_000, [])[0];
  assert.ok(stale.age_min >= 40);
  assert.ok(stale.progress_nm > fresh.progress_nm + 5, "dopo 40 minuti la stima è più avanti");
  assert.equal(stale.lat, fresh.lat, "l'ultima posizione ricevuta resta quella vera");
});

test("navi che non c'entrano restano fuori", () => {
  const base = { geometry: { type: "Point" as const, coordinates: [8.6, 43.15] as [number, number] } };
  const mk = (props: object) => ({ ...base, properties: { mmsi: 2, kind: "vessel", seen: "2026-12-05T22:00:00Z", ...props } });
  const now = Date.parse("2026-12-05T22:01:00Z");
  // cargo (tipo 70), nave diretta altrove, nave ferma lontana dal porto
  assert.equal(shipsOnRoute(PT_GE, [mk({ type: 70, sog: 18, cog: 10, destination: "ITGOA" })], now, []).length, 0);
  assert.equal(shipsOnRoute(PT_GE, [mk({ type: 69, sog: 18, cog: 10, destination: "ESBCN" })], now, []).length, 0);
  assert.equal(shipsOnRoute(PT_GE, [mk({ type: 69, sog: 0, destination: "ITGOA" })], now, []).length, 0);
});
