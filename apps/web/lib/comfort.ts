/** Palette di stato — SKILLS.md §2, fissa e non tematizzabile. I 5 livelli di comfort
 * (ARCHITECTURE.md §6) si mappano sui 4 colori di stato: i primi due livelli condividono
 * "good" perché entrambi significano "si parte senza pensarci".
 *
 * `warning` e `serious` sono sotto 3:1 di contrasto su fondo chiaro per scelta della
 * palette: la mitigazione è obbligatoria ed è già il comportamento di questo prodotto —
 * il colore non è mai da solo, il grado Douglas e la denominazione italiana sono sempre
 * scritti accanto. */

export type ComfortStatus = "good" | "warning" | "serious" | "critical";

const STATUS_HEX: Record<ComfortStatus, string> = {
  good: "#0ca30c",
  warning: "#fab219",
  serious: "#ec835a",
  critical: "#d03b3b",
};

const LEVEL_TO_STATUS: Record<number, ComfortStatus> = {
  1: "good",
  2: "good",
  3: "warning",
  4: "serious",
  5: "critical",
};

export function comfortStatus(level: number): ComfortStatus {
  return LEVEL_TO_STATUS[level] ?? "warning";
}

export function comfortColor(level: number): string {
  return STATUS_HEX[comfortStatus(level)];
}
