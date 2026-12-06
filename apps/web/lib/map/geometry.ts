import type { MapGeometry } from "@/components/SeaMap";
import type { Checkpoint } from "@/lib/forecast/types";

import { BASEMAP } from "./basemap";
import { PLACE_LABELS, project } from "./project";

/** Tutto ciò che serve alla carta, calcolato sul server: il browser riceve solo numeri. */
export function mapGeometry(checkpoints: Checkpoint[]): MapGeometry {
  const grid: MapGeometry["grid"] = [];
  for (let lat = 41; lat <= 44; lat++) {
    const [x1, y] = project(6.5, lat);
    const [x2] = project(11, lat);
    grid.push({ x1, y1: y, x2, y2: y, label: `${lat}°N`, axis: "lat" });
  }
  for (let lon = 7; lon <= 10; lon++) {
    const [x, y1] = project(lon, 45);
    const [, y2] = project(lon, 40);
    grid.push({ x1: x, y1, x2: x, y2, label: `${lon}°E`, axis: "lon" });
  }
  return {
    width: BASEMAP.width,
    projection: { scale: BASEMAP.scale, translate: BASEMAP.translate },
    height: BASEMAP.height,
    land: BASEMAP.land,
    points: checkpoints.map((c) => project(c.lon, c.lat)),
    labels: PLACE_LABELS.map((l) => {
      const [x, y] = project(l.lon, l.lat);
      return { name: l.name, x, y, kind: l.kind };
    }),
    grid,
  };
}
