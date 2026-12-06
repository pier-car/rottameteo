/** Orari di linea da data/orari.json: solo dati inseriti a mano, mai inventati. */

import orari from "@/data/orari.json";

interface Corsa {
  rotta: string;
  compagnia: string;
  nave: string | null;
  giorni: number[]; // 0 = lunedì … 6 = domenica
  partenza: string; // HH:MM ora italiana
  durata_min: number | null;
  valido_dal: string | null;
  valido_al: string | null;
}

export interface ScheduledDeparture {
  departureMs: number;
  durationMin: number | null;
  companies: string[];
  ships: string[];
}

const CORSE = (orari as { corse: Corsa[] }).corse;

const romeParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Rome",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function parts(ms: number) {
  const o: Record<string, number> = {};
  for (const p of romeParts.formatToParts(new Date(ms))) if (p.type !== "literal") o[p.type] = +p.value;
  return o as Record<"year" | "month" | "day" | "hour" | "minute", number>;
}

/** Ora italiana di un giorno (anno, mese, giorno) → istante UTC, ora legale compresa. */
export function romeToUtcMs(y: number, mo: number, d: number, h: number, mi: number): number {
  const asUtc = Date.UTC(y, mo - 1, d, h, mi);
  let guess = asUtc;
  for (let i = 0; i < 2; i++) {
    const p = parts(guess);
    const offset = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - guess;
    guess = asUtc - offset;
  }
  return guess;
}

export function routeCompanies(slug: string): string[] {
  const names = CORSE.filter((c) => c.rotta === slug).flatMap((c) => c.compagnia.split(" / "));
  return [...new Set(names)];
}

/** Partenze di linea fra `fromMs` e `fromMs + days`, raggruppate per orario. */
export function upcomingDepartures(slug: string, fromMs: number, days: number): ScheduledDeparture[] {
  const byTime = new Map<number, ScheduledDeparture>();
  const start = parts(fromMs);
  for (let offset = -1; offset <= days; offset++) {
    const dayMs = Date.UTC(start.year, start.month - 1, start.day + offset, 12);
    const day = new Date(dayMs);
    const weekday = (day.getUTCDay() + 6) % 7;
    const iso = day.toISOString().slice(0, 10);
    for (const c of CORSE) {
      if (c.rotta !== slug || !c.giorni.includes(weekday)) continue;
      if ((c.valido_dal && iso < c.valido_dal) || (c.valido_al && iso > c.valido_al)) continue;
      const [h, mi] = c.partenza.split(":").map(Number);
      const ms = romeToUtcMs(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), h, mi);
      if (ms < fromMs || ms > fromMs + days * 86_400_000) continue;
      const entry = byTime.get(ms) ?? { departureMs: ms, durationMin: c.durata_min, companies: [], ships: [] };
      for (const name of c.compagnia.split(" / ")) {
        if (!entry.companies.includes(name)) entry.companies.push(name);
      }
      if (c.nave && !entry.ships.includes(c.nave)) entry.ships.push(c.nave);
      byTime.set(ms, entry);
    }
  }
  return [...byTime.values()].sort((a, b) => a.departureMs - b.departureMs);
}
