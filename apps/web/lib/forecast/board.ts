import type { RouteForecast } from "./types";
import { maxOf, worstLeg } from "../verdict.ts";

export const ROUTES = [
  { slug: "porto-torres-genova", origin: "Porto Torres", destination: "Genova" },
  { slug: "genova-porto-torres", origin: "Genova", destination: "Porto Torres" },
];

export function crossingPath(slug: string, departure?: string) {
  return `/rotte/${slug}${departure ? "?partenza=" + encodeURIComponent(departure) : ""}`;
}

// La home non deve spedire al browser tutte le serie meteo e le coordinate.
export function summarizeSailings(forecast: RouteForecast | null) {
  return (forecast?.sailings ?? []).map(({ crossing: c }) => {
    const worst = c.complete ? worstLeg(c) : null;
    return {
      departure: c.departure,
      arrival: c.arrival,
      label: worst?.comfort_label,
      level: worst?.comfort_level,
      wave: maxOf(c.legs, l => l.wave_height),
      wind: maxOf(c.legs, l => l.wind_kn),
    };
  });
}

export interface BoardRoute {
  slug: string;
  origin: string;
  destination: string;
  updatedAt: string | null;
  trips: ReturnType<typeof summarizeSailings>;
}
