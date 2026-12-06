/** Scala Douglas e indice di comfort v1 — stessa definizione di apps/api/app/comfort.py
 * (ARCHITECTURE.md §6). Le soglie dei livelli sono state confermate dall'utente: non
 * cambiarle senza una nuova conferma, sono il verdetto che chi viaggia legge. */

export const COMFORT_INDEX_VERSION = 1;

const DOUGLAS: [number | null, number, string][] = [
  [0.0, 0, "Calmo"],
  [0.1, 1, "Quasi calmo"],
  [0.5, 2, "Poco mosso"],
  [1.25, 3, "Mosso"],
  [2.5, 4, "Molto mosso"],
  [4.0, 5, "Agitato"],
  [6.0, 6, "Molto agitato"],
  [9.0, 7, "Grosso"],
  [14.0, 8, "Molto grosso"],
  [null, 9, "Tempestoso"],
];

const LEVELS: [number | null, number, string][] = [
  [0.5, 1, "Tranquilla"],
  [1.25, 2, "Buona"],
  [2.0, 3, "Movimentata"],
  [3.0, 4, "Impegnativa"],
  [null, 5, "Da evitare"],
];

export function douglasGrade(hs: number): number {
  for (const [upper, grade] of DOUGLAS) if (upper == null || hs <= upper) return grade;
  return 9;
}

export function douglasLabel(grade: number): string {
  return DOUGLAS.find(([, g]) => g === grade)?.[2] ?? "";
}

/** θ = angolo fra provenienza dell'onda e rotta vera, 0–180°. Al traverso (60–120°) la
 * nave rolla: è la condizione peggiore. Di prua beccheggia, in poppa è la più mite. */
export function angleFactor(theta: number): number {
  if (theta < 30) return 0.75;
  if (theta <= 60) return 0.85;
  if (theta <= 120) return 1.0;
  if (theta <= 150) return 0.85;
  return 0.7;
}

/** Onde corte e ripide si sentono di più: clamp(0.85 + 12·Hs/(1.56·Tp²), 0.85, 1.25). */
export function steepnessFactor(hs: number, tp: number): number {
  const steepness = hs / (1.56 * tp * tp);
  return Math.min(Math.max(0.85 + 12 * steepness, 0.85), 1.25);
}

export function relativeAngle(waveFrom: number, heading: number): number {
  const diff = Math.abs((((waveFrom % 360) + 360) % 360) - (((heading % 360) + 360) % 360));
  return Math.min(diff, 360 - diff);
}

export function effectiveWaveHeight(hs: number, tp: number, theta: number): number {
  return hs * angleFactor(theta) * steepnessFactor(hs, tp);
}

export function comfortLevel(hsEff: number): number {
  for (const [upper, level] of LEVELS) if (upper == null || hsEff <= upper) return level;
  return 5;
}

export function comfortLabel(level: number): string {
  return LEVELS.find(([, l]) => l === level)?.[2] ?? "";
}
