/** Colori di testo su superfici chiare. Le etichette accompagnano sempre il colore. */
export type ComfortStatus = "good" | "warning" | "serious" | "critical";

const STATUS_HEX: Record<ComfortStatus, string> = {
  good: "#00754f",
  warning: "#925901",
  serious: "#b2420b",
  critical: "#b8233f",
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

/** Sulla carta nautica lo sfondo è scuro. */
export function mapColor(level: number) {
  return { good: "#53e9a1", warning: "#ffd063", serious: "#ff9761", critical: "#ff657c" }[comfortStatus(level)];
}
