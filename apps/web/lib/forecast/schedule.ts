/** Orari abituali, calendari per data e scenari di confronto in ora italiana. */

import orari from "../../data/orari.json" with { type: "json" };
import { localTimes } from "./timetables.ts";
import { connection } from "./board.ts";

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
    for (const slot of localTimes(slug, iso)) {
      const [dep, arr] = slot.split("-");
      const [h,m] = dep.split(":").map(Number);
      const [ah,am] = arr.split(":").map(Number);
      const ms = romeToUtcMs(day.getUTCFullYear(),day.getUTCMonth()+1,day.getUTCDate(),h,m);
      if (ms < fromMs || ms > fromMs + days * 86_400_000) continue;
      const arrivalDay = new Date(dayMs + (arr < dep ? 86_400_000 : 0));
      const end = romeToUtcMs(arrivalDay.getUTCFullYear(),arrivalDay.getUTCMonth()+1,arrivalDay.getUTCDate(),ah,am);
      const line = connection(slug)!;
      byTime.set(ms, { departureMs: ms, durationMin: (end-ms)/60_000,
        companies: line.simulation ? [] : [line.company], ships: [] });
    }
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

export interface HabitualDeparture {
  time: string; // HH:MM ora italiana
  arrival: string; // HH:MM, partenza + durata
  companies: string[];
  daily: boolean;
}

/** Gli orari abituali della rotta, uno per ora di partenza, per le descrizioni in pagina. */
export function habitualDepartures(slug: string): HabitualDeparture[] {
  const byTime = new Map<string, { companies: Set<string>; days: Set<number>; durata: number | null }>();
  for (const c of CORSE.filter((x) => x.rotta === slug)) {
    const e = byTime.get(c.partenza) ?? { companies: new Set<string>(), days: new Set<number>(), durata: c.durata_min };
    for (const name of c.compagnia.split(" / ")) e.companies.add(name);
    for (const d of c.giorni) e.days.add(d);
    byTime.set(c.partenza, e);
  }
  return [...byTime]
    .map(([time, e]) => {
      const [h, m] = time.split(":").map(Number);
      const end = (h * 60 + m + (e.durata ?? 0)) % 1440;
      const arrival = `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
      return { time, arrival, companies: [...e.companies], daily: e.days.size === 7 };
    })
    .sort((a, b) => a.time.localeCompare(b.time));
}
