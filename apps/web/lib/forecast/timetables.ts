import calendar from "../../data/calendario.json" with { type: "json" };
import { connection } from "./board.ts";

// Orari locali di partenza e arrivo. Tabelle Grimaldi del 21/12/2026.
// I collegamenti alle fonti sono in board.ts e nei metadati del calendario.
const dates: Record<string, Record<string, string[]>> = calendar.corse;
type Week = Record<number, string>;
const winter: Record<string, Week> = {
  "cagliari-palermo": { 6: "17:00-05:00" },
  "palermo-cagliari": { 0: "09:00-21:00" },
  "napoli-cagliari": { 1: "19:00-10:00", 3: "19:00-10:00", 5: "19:00-10:00" },
  "cagliari-napoli": { 2: "19:00-10:00", 4: "19:00-10:00", 0: "23:59-14:30" },
  // Solo collegamenti diretti. Le corse via Arbatax richiedono un'altra geometria.
  "cagliari-civitavecchia": { 5: "20:00-09:00" },
  "civitavecchia-cagliari": { 4: "20:00-09:00" },
};
const nextYear: Record<string, Week> = {
  "cagliari-palermo": { 4: "19:00-05:30" },
  "palermo-cagliari": { 5: "10:00-20:30" },
  "napoli-cagliari": { 1: "19:00-08:00", 3: "19:00-08:00", 6: "19:00-08:00" },
  "cagliari-napoli": { 2: "19:00-08:00", 5: "23:59-13:00", 0: "19:00-08:00" },
  "cagliari-civitavecchia": { 5: "20:00-07:30" },
  "civitavecchia-cagliari": { 4: "20:00-07:30" },
};

export function localTimes(slug: string, iso: string): string[] {
  const line = connection(slug);
  if (!line || line.kind === "ais") return [];
  // Questi sono solo scenari per paragonare il meteo alla stessa ora su più giorni.
  if (line.kind === "example") return ["22:30-06:30"];
  if (line.kind === "seasonal") return ["20:00-08:00"];
  if (dates[slug]) return dates[slug][iso] ?? [];
  if (iso < "2026-09-21" || iso > "2027-12-31") return [];
  if (line.kind === "direct" && iso.startsWith("2027-08")) return [];
  const week = iso.startsWith("2026") ? winter : nextYear;
  const times = week[slug]?.[new Date(iso).getUTCDay()];
  return times ? [times] : [];
}
