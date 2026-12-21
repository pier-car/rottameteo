import { exposure } from "./exposure.ts";
import type { RouteForecast } from "./types";
import { maxOf, worstLeg } from "../verdict.ts";

// Le due direzioni condividono geometria e dati meteo, non necessariamente gli orari.
const lines = [
  [
    "Porto Torres",
    "Genova",
    660,
    "Tirrenia",
    "https://www.tirrenia.it/traghetti-sardegna/genova-porto-torres/",
    "ais",
  ],
  [
    "Olbia",
    "Livorno",
    540,
    "Grimaldi Lines",
    "https://www.grimaldi-lines.com/it/rotte/traghetti-livorno-olbia-livorno/",
    "calendar",
  ],
  [
    "Olbia",
    "Civitavecchia",
    480,
    "Tirrenia",
    "https://www.tirrenia.it/traghetti-sardegna/civitavecchia-olbia/",
    "example",
  ],
  [
    "Cagliari",
    "Napoli",
    900,
    "Grimaldi Lines",
    "https://www.grimaldi-lines.com/it/rotte/traghetti-napoli-cagliari/",
    "calendar",
  ],
  [
    "Cagliari",
    "Palermo",
    720,
    "Grimaldi Lines",
    "https://www.grimaldi-lines.com/it/rotte/traghetti-cagliari-palermo/",
    "calendar",
  ],
  [
    "Cagliari",
    "Civitavecchia",
    780,
    "Grimaldi Lines",
    "https://www.grimaldi-lines.com/it/rotte/traghetti-civitavecchia-cagliari/",
    "direct",
  ],
  [
    "Porto Torres",
    "Barcellona",
    870,
    "Grimaldi Lines",
    "https://www.grimaldi-lines.com/it/rotte/traghetti-porto-torres-barcellona/",
    "calendar",
  ],
  ["Olbia", "Genova", 720, "GNV", "https://www.gnv.it/it/destinazioni-traghetti/sardegna/genova-olbia", "seasonal"],
] as const;

const slugOf = (a: string, b: string) => (a + "-" + b).toLowerCase().replaceAll(" ", "-");
export const ROUTES = lines.flatMap(([a, b, minutes, company, source, kind]) =>
  [false, true].map((reverse) => ({
    origin: reverse ? b : a,
    destination: reverse ? a : b,
    slug: reverse ? slugOf(b, a) : slugOf(a, b),
    opposite: reverse ? slugOf(a, b) : slugOf(b, a),
    corridor: slugOf(a, b),
    reverse,
    minutes,
    company,
    source,
    kind,
    simulation: kind === "example" || kind === "seasonal",
  })),
);
export type Connection = (typeof ROUTES)[number];
export const connection = (slug: string) => ROUTES.find((line) => line.slug === slug);

export function crossingPath(slug: string, departure?: string, duration?: number) {
  const params = new URLSearchParams();
  if (departure) params.set("partenza", departure);
  if (departure && duration != null) params.set("durata", String(duration));
  return `/rotte/${slug}${params.size ? "?" + params : ""}`;
}

// La home non deve spedire al browser tutte le serie meteo e le coordinate.
export function summarizeSailings(forecast: RouteForecast | null) {
  return (forecast?.sailings ?? []).map(({ crossing: c }) => {
    const worst = c.complete ? worstLeg(c) : null;
    const rough = exposure(c.legs, 1.25);
    return {
      roughHours: rough ? rough.reduce((sum, w) => sum + w.end - w.start, 0) / 3_600_000 : null,
      departure: c.departure,
      arrival: c.arrival,
      label: worst?.comfort_label,
      level: worst?.comfort_level,
      wave: maxOf(c.legs, (l) => l.wave_height),
      wind: c.legs.every((l) => l.wind_kn != null) ? maxOf(c.legs, (l) => l.wind_kn) : null,
    };
  });
}

export interface BoardRoute extends Connection {
  updatedAt: string | null;
  trips: ReturnType<typeof summarizeSailings>;
}
