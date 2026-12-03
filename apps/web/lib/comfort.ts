/** Palette di stato — SKILLS.md §2, fissa e non tematizzabile. Il sito è solo scuro: sono i
 * quattro passi dark della skill dataviz, tutti ≥ 3:1 sulle superfici (verificato con il
 * calcolo WCAG: 3,95–10,4 su #0e1b27; testo 6,7–16,4). I 5 livelli di comfort
 * (ARCHITECTURE.md §6) si mappano sui 4 colori di stato: i primi due livelli condividono
 * "good" perché entrambi significano "si parte senza pensarci".
 *
 * `warning` e `serious` sono sotto 3:1 di contrasto su fondo chiaro per scelta della
 * palette: la mitigazione è obbligatoria ed è già il comportamento di questo prodotto —
 * il colore non è mai da solo, il grado Douglas e la denominazione italiana sono sempre
 * scritti accanto. */

export type ComfortStatus = "good" | "warning" | "serious" | "critical";

const STATUS_HEX: Record<ComfortStatus, string> = {
  good: "#0aac23",
  warning: "#fbb315",
  serious: "#f18a59",
  critical: "#dc3c3d",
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
