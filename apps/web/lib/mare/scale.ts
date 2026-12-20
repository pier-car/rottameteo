/** Scala del vento e finestre di mare calmo: logica pura, senza rete. */

const BEAUFORT: [number, string][] = [
  [1, "calma"],
  [4, "bava di vento"],
  [7, "brezza leggera"],
  [11, "brezza tesa"],
  [17, "vento moderato"],
  [22, "vento teso"],
  [28, "vento fresco"],
  [34, "vento forte"],
  [41, "burrasca"],
  [48, "burrasca forte"],
  [56, "tempesta"],
  [64, "tempesta violenta"],
];

/** Nodi → forza Beaufort (0–12) e nome. */
export function beaufort(kn: number): { force: number; name: string } {
  for (let i = 0; i < BEAUFORT.length; i++) {
    if (kn < BEAUFORT[i][0]) return { force: i, name: BEAUFORT[i][1] };
  }
  return { force: 12, name: "uragano" };
}

export interface MareHour {
  /** Ora UTC (ISO). */
  t: string;
  /** Altezza significativa dell'onda (m), periodo (s), provenienza (gradi). */
  hs: number | null;
  tp: number | null;
  wave_dir: number | null;
  /** Vento a 10 m, raffica (nodi) e provenienza (gradi). */
  wind: number | null;
  gust: number | null;
  wind_dir: number | null;
}

export interface BoatProfile {
  id: string;
  label: string;
  hint: string;
  maxHs: number;
  maxWind: number;
}

/** Limiti indicativi per una uscita tranquilla, non una regola di sicurezza: la decisione
 * è di chi comanda. */
export const BOAT_PROFILES: BoatProfile[] = [
  { id: "piccola", label: "Gommone o barca piccola", hint: "fino a 7 m", maxHs: 0.5, maxWind: 12 },
  { id: "media", label: "Barca a motore o a vela", hint: "7–14 m", maxHs: 1.0, maxWind: 18 },
  { id: "grande", label: "Barca grande", hint: "oltre 14 m", maxHs: 1.5, maxWind: 24 },
];

export interface Window {
  from: string;
  to: string;
  hours: number;
  maxHs: number;
  maxWind: number;
}

/** Ridurre la precisione prima di costruire la URL, anche per la posizione GPS. */
export function snap(v: number): number {
  return Math.round(v * 20) / 20;
}

export function withinLimits(h: MareHour, profile: BoatProfile): boolean | null {
  if (h.hs == null || h.gust == null || h.wind == null) return null;
  return h.hs <= profile.maxHs && Math.max(h.gust, h.wind) <= profile.maxWind;
}

/** La finestra più lunga di ore consecutive con onda e raffiche sotto i limiti. */
export function bestWindow(hours: MareHour[], profile: BoatProfile, minHours = 3): Window | null {
  let best: Window | null = null;
  let start = -1;
  const close = (end: number) => {
    if (start < 0) return;
    const run = hours.slice(start, end);
    if (run.length >= minHours && (!best || run.length > best.hours)) {
      best = {
        from: run[0].t,
        to: run[run.length - 1].t,
        hours: run.length,
        maxHs: Math.max(...run.map((h) => h.hs ?? 0)),
        maxWind: Math.max(...run.map((h) => Math.max(h.gust ?? 0, h.wind ?? 0))),
      };
    }
    start = -1;
  };
  hours.forEach((h, i) => {
    if (i > 0 && Date.parse(h.t) - Date.parse(hours[i - 1].t) !== 3_600_000) close(i);
    if (withinLimits(h, profile)) {
      if (start < 0) start = i;
    } else close(i);
  });
  close(hours.length);
  return best;
}

/** Livello 1–5 per il colore (stessa palette del comfort): Douglas ≤2 buono, 3 attenzione… */
export function seaLevel(hs: number): number {
  if (hs <= 0.5) return 1;
  if (hs <= 1.25) return 3;
  if (hs <= 2.5) return 4;
  return 5;
}
