import paths from "../../data/percorsi.json" with { type: "json" };
import type { Connection } from "./board.ts";
import type { Checkpoint, RouteInfo } from "./types";

export function km(a: Pick<Checkpoint, "lat" | "lon">, b: Pick<Checkpoint, "lat" | "lon">) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// ID locali al corridoio. Stessi ID per i due sensi, distanze ricalcolate dalla partenza.
export function referenceRoute(line: Connection): RouteInfo {
  const path = paths[line.corridor as keyof typeof paths];
  const points = path.map(([name, lat, lon], i) => ({
    id: i + 1,
    name: String(name),
    lat: Number(lat),
    lon: Number(lon),
    cumulative_nm: 0,
  }));
  if (line.reverse) points.reverse();
  let total = 0;
  points.forEach((cp, i) => {
    if (i) total += km(points[i - 1], cp) / 1.852;
    cp.cumulative_nm = Math.round(total * 10) / 10;
  });
  return {
    slug: line.slug,
    name: line.origin + " → " + line.destination,
    origin: line.origin,
    destination: line.destination,
    distance_nm: Math.round(total),
    duration_min: line.minutes,
    companies: line.simulation ? [] : [line.company],
    opposite_slug: line.opposite,
    opposite_name: line.destination + " → " + line.origin,
    checkpoints: points,
  };
}
