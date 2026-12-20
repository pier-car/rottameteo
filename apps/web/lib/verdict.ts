/** Le frasi che chi viaggia legge: verdetto, momento peggiore, consiglio pratico. */

import type { Confidence, Crossing, Leg, Sailing } from "@/lib/forecast/types";
import { dayKey, compass, fmt0, fmt1, fmtTime } from "./format.ts";

export const TIPS: Record<number, string> = {
  1: "Il modello stima movimenti contenuti lungo la rotta.",
  2: "Qualche movimento leggero, di solito appena percepibile su una nave di linea.",
  3: "Movimenti percepibili nel tratto indicato. Chi soffre il mal di mare sta meglio a centro nave e ai ponti bassi.",
  4: "Rollio e beccheggio marcati nel tratto indicato. Possibili ritardi: controlla gli avvisi della compagnia.",
  5: "Il modello stima movimenti molto marcati. Controlla gli avvisi della compagnia prima di partire.",
};

export const CONFIDENCE_COPY: Record<Confidence, { title: string; bars: number }> = {
  alta: { title: "Previsione solida: i modelli concordano", bars: 3 },
  media: { title: "Previsione abbastanza solida", bars: 2 },
  bassa: { title: "Previsione incerta: ricontrolla più vicino alla partenza", bars: 1 },
};

export function worstLeg(c: Crossing): Leg | null {
  return c.worst_index == null ? null : c.legs[c.worst_index];
}

/** "Il mare più mosso verso le 01:40 a ovest di Calvi: onda di 1,6 m da NO." */
export function worstSentence(c: Crossing): string | null {
  const w = worstLeg(c);
  if (!w || w.wave_height == null) return null;
  const where = w.name.replace(/^Rada /, "porto di ");
  const dir = w.wave_direction != null ? ` da ${compass(w.wave_direction)}` : "";
  const calm = (w.comfort_level ?? 1) <= 1;
  const peak = c.legs.reduce((a, b) => (b.wave_height ?? -1) > (a.wave_height ?? -1) ? b : a, w);
  return calm
    ? `L’onda significativa raggiunge ${fmt1(peak.wave_height)} m verso le ${fmtTime(peak.eta)} (${peak.name}).`
    : `Verso le ${fmtTime(w.eta)}, in zona ${where}, sono previste onde di ${fmt1(w.wave_height)} m${dir}.`;
}

export function maxOf(legs: Leg[], pick: (l: Leg) => number | null): number | null {
  const v = legs.map(pick).filter((x): x is number => x != null);
  return v.length ? Math.max(...v) : null;
}

export function meanOf(legs: Leg[], pick: (l: Leg) => number | null): number | null {
  const v = legs.map(pick).filter((x): x is number => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

export const fmtKn = (v: number | null) => (v == null ? "—" : fmt0(v));

const dayFmt = new Intl.DateTimeFormat("it-IT", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Rome" });


/** "Oggi", "Domani" o "sab 6 dic"; senza `nowMs` (sul server) sempre la data. */
export function dayLabel(iso: string, nowMs: number | null): string {
  if (nowMs != null) {
    const day = dayKey(iso);
    const today = dayKey(new Date(nowMs).toISOString());
    if (day === today) return "Oggi";
    if (Date.parse(day) - Date.parse(today) === 86_400_000) return "Domani";
  }
  return dayFmt.format(new Date(iso));
}

/** Posizione stimata dall'orario: indice del tratto e frazione percorsa all'istante `t`. */
export function positionAt(c: Crossing, t: number): { index: number; fraction: number } | null {
  const etas = c.legs.map((l) => new Date(l.eta).getTime());
  if (t < etas[0] || t > etas[etas.length - 1]) return null;
  for (let i = 0; i < etas.length - 1; i++) {
    if (t <= etas[i + 1]) return { index: i, fraction: (t - etas[i]) / (etas[i + 1] - etas[i] || 1) };
  }
  return { index: etas.length - 1, fraction: 0 };
}

export interface WeekSummary {
  best: Sailing;
  bestLevel: number;
  worstLevel: number;
  /** Partenze con livello 4 o 5 (da evitare / sconsigliata). */
  rough: Sailing[];
}

/** Dalla lista delle partenze: la migliore dei prossimi giorni e quelle da evitare. Null se
 * ci sono meno di tre previsioni complete, o se il mare è lo stesso ogni giorno. */
export function weekSummary(sailings: Sailing[]): WeekSummary | null {
  const scored = sailings
    .map((s) => ({ s, level: worstLeg(s.crossing)?.comfort_level ?? null, ok: s.crossing.complete }))
    .filter((x): x is { s: Sailing; level: number; ok: true } => x.ok && x.level != null);
  if (scored.length < 3) return null;
  const bestLevel = Math.min(...scored.map((x) => x.level));
  const worstLevel = Math.max(...scored.map((x) => x.level));
  if (bestLevel === worstLevel || bestLevel >= 4) return null;
  // A parità di livello, la partenza con l'onda massima più bassa.
  const waveMax = (s: Sailing) => maxOf(s.crossing.legs, (l) => l.wave_height) ?? 99;
  const best = scored.filter((x) => x.level === bestLevel).sort((a, b) => waveMax(a.s) - waveMax(b.s))[0].s;
  return { best, bestLevel, worstLevel, rough: scored.filter((x) => x.level >= 4).map((x) => x.s) };
}
