import type { Leg } from "./types";

type Point = Pick<Leg, "eta" | "wave_height">;
export interface Window {
  start: number;
  end: number;
}

/** Tempo stimato con Hs almeno alla soglia. Interpolazione lineare fra
 * passaggi, anche fra campioni non equidistanti. Nessuna stima se manca un dato. */
export function exposure(legs: Point[], threshold: number): Window[] | null {
  const windows: Window[] = [];
  if (legs.length < 2) return null;
  for (let i = 1; i < legs.length; i++) {
    const a = legs[i - 1].wave_height,
      b = legs[i].wave_height;
    const t0 = Date.parse(legs[i - 1].eta),
      t1 = Date.parse(legs[i].eta);
    if (a == null || b == null || !(t1 > t0)) return null;
    if (a < threshold && b < threshold) continue;
    const intercept = () => Math.round(t0 + ((t1 - t0) * (threshold - a)) / (b - a));
    const start = a >= threshold ? t0 : intercept();
    const end = b >= threshold ? t1 : intercept();
    if (end <= start) continue;
    const last = windows.at(-1);
    if (last?.end === start) last.end = end;
    else windows.push({ start, end });
  }
  return windows;
}
