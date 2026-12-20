import { geoMercator } from "d3-geo";

import { BASEMAP } from "./basemap";

const projection = geoMercator().scale(BASEMAP.scale).translate(BASEMAP.translate);

/** lon/lat → coordinate della carta (stessa proiezione della costa in basemap.ts). */
export function project(lon: number, lat: number): [number, number] {
  const p = projection([lon, lat]) ?? [0, 0];
  return [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10];
}

/** Nomi geografici fissi sulla carta, per orientarsi. */
export const PLACE_LABELS: { name: string; lon: number; lat: number; kind: "land" | "sea" }[] = [
  { name: "Sardegna", lon: 9.05, lat: 40.69, kind: "land" },
  { name: "Corsica", lon: 9.08, lat: 42.18, kind: "land" },
  { name: "Liguria", lon: 9.87, lat: 44.50, kind: "land" },
  { name: "Mar Ligure", lon: 7.72, lat: 43.60, kind: "sea" },
  { name: "Mar di Sardegna", lon: 7.75, lat: 41.45, kind: "sea" },
  { name: "Tirreno", lon: 10.1, lat: 41.9, kind: "sea" },
];
