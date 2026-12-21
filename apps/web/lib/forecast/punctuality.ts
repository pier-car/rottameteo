/** Puntualità reale delle traversate passate: partenze e arrivi osservati via AIS confrontati
 * con l'orario abituale. Logica pura: la si prova senza database. */

export interface ObservedSailing {
  mmsi: number;
  ship_name: string | null;
  departed_at: string;
  arrived_at: string;
  duration_min: number;
}

export interface PunctualRow extends ObservedSailing {
  scheduled_departure: string | null;
  scheduled_arrival: string | null;
  /** Minuti dopo (positivi) o prima (negativi) dell'orario. */
  dep_delay_min: number | null;
  arr_delay_min: number | null;
}

export interface PunctualSummary {
  n: number;
  /** Mediana dei minuti di ritardo all'arrivo, sulle traversate con orario. */
  median_arr_delay_min: number | null;
  /** Traversate arrivate entro `ON_TIME_MIN` dall'orario. */
  on_time: number;
  with_schedule: number;
  worst: PunctualRow | null;
}

export const ON_TIME_MIN = 15;
const MATCH_MS = 3 * 3_600_000;

/** Associa ogni traversata alla partenza di linea più vicina (entro 3 ore). */
export function withSchedule(rows: ObservedSailing[], scheduledMs: number[], durationMin: number): PunctualRow[] {
  return rows.map((r) => {
    const dep = Date.parse(r.departed_at);
    let best: number | null = null;
    for (const s of scheduledMs) {
      if (Math.abs(s - dep) <= MATCH_MS && (best == null || Math.abs(s - dep) < Math.abs(best - dep))) best = s;
    }
    const schedArr = best != null ? best + durationMin * 60_000 : null;
    return {
      ...r,
      scheduled_departure: best != null ? new Date(best).toISOString() : null,
      scheduled_arrival: schedArr != null ? new Date(schedArr).toISOString() : null,
      dep_delay_min: best != null ? Math.round((dep - best) / 60_000) : null,
      arr_delay_min: schedArr != null ? Math.round((Date.parse(r.arrived_at) - schedArr) / 60_000) : null,
    };
  });
}

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

export function summarize(rows: PunctualRow[]): PunctualSummary | null {
  if (!rows.length) return null;
  const timed = rows.filter((r) => r.arr_delay_min != null);
  const delays = timed.map((r) => r.arr_delay_min as number);
  const worst = timed.reduce<PunctualRow | null>(
    (w, r) => (w == null || (r.arr_delay_min as number) > (w.arr_delay_min as number) ? r : w),
    null,
  );
  return {
    n: rows.length,
    median_arr_delay_min: median(delays),
    on_time: delays.filter((d) => Math.abs(d) <= ON_TIME_MIN).length,
    with_schedule: timed.length,
    worst: worst && (worst.arr_delay_min as number) > ON_TIME_MIN ? worst : null,
  };
}

/** "in orario", "35 min di ritardo", "1 h 20 min di ritardo", "10 min in anticipo". */
export function delayLabel(min: number | null): string {
  if (min == null) return "—";
  if (Math.abs(min) <= ON_TIME_MIN) return "in orario";
  const a = Math.abs(min);
  const t = a >= 60 ? `${Math.floor(a / 60)} h${a % 60 ? ` ${a % 60} min` : ""}` : `${a} min`;
  return min > 0 ? `${t} di ritardo` : `${t} in anticipo`;
}

/** "MOBY AKI" → "Moby Aki": i nomi AIS sono tutti maiuscoli. */
export function shipName(raw: string | null): string {
  if (!raw) return "Nave di linea";
  return raw
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (w.length <= 2 && /^[ivx]+$/.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

/** Una frase di riepilogo, per la sezione e per le domande frequenti. */
export function punctualSentence(s: PunctualSummary, destination: string): string {
  const k = s.with_schedule;
  if (k === 0) return `Ultimi viaggi osservati: ${s.n}.`;
  const usual =
    s.median_arr_delay_min != null && Math.abs(s.median_arr_delay_min) > ON_TIME_MIN
      ? `, ${k >= 4 ? "di solito" : "in media"} con ${delayLabel(s.median_arr_delay_min)}`
      : "";
  if (k === 1) {
    return s.on_time
      ? `Nell'ultimo viaggio la nave è arrivata a ${destination} in orario.`
      : `Nell'ultimo viaggio la nave è arrivata a ${destination} con ${delayLabel(s.median_arr_delay_min)}.`;
  }
  if (s.on_time === k) return `Negli ultimi ${k} viaggi la nave è sempre arrivata a ${destination} in orario.`;
  if (s.on_time === 0) return `Negli ultimi ${k} viaggi la nave non è mai arrivata a ${destination} in orario${usual}.`;
  const times = s.on_time === 1 ? "una volta" : `${s.on_time} volte`;
  // Con pochi viaggi e risultati misti una "media" direbbe poco: si contano solo i puntuali.
  return `Negli ultimi ${k} viaggi la nave è arrivata a ${destination} in orario ${times} su ${k}${k >= 4 ? usual : ""}.`;
}

/** Errore assoluto della stima di durata, a partire dalla partenza osservata.
 * Non confondere gli scostamenti di orario con gli errori delle onde previste. */
export function durationError(rows: PunctualRow[]) {
  const errors = rows.flatMap(r=>{
    if (!r.scheduled_arrival || !r.scheduled_departure) return [];
    const planned = (Date.parse(r.scheduled_arrival)-Date.parse(r.scheduled_departure))/60000;
    return planned>0 && r.duration_min>0 ? [Math.abs(r.duration_min-planned)] : [];
  });
  return errors.length ? {n:errors.length, mae:Math.round(errors.reduce((a,b)=>a+b,0)/errors.length)} : null;
}
