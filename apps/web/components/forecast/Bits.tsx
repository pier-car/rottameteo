import { comfortColor } from "@/lib/comfort";
import type { Confidence } from "@/lib/forecast/types";
import { CONFIDENCE_COPY } from "@/lib/verdict";

/** Pallino + nome del livello: il colore non è mai da solo. */
export function LevelChip({ level, label, size = "sm" }: { level: number | null; label: string | null; size?: "sm" | "md" }) {
  if (level == null) return <span className="text-xs text-ink-muted">n.d.</span>;
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap ${size === "md" ? "text-sm" : "text-xs"}`}>
      <span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: comfortColor(level) }} />
      {label}
    </span>
  );
}

export function ConfidenceBars({ confidence }: { confidence: Confidence }) {
  const filled = CONFIDENCE_COPY[confidence].bars;
  return (
    <span aria-hidden className="inline-flex items-end gap-0.5">
      {[1, 2, 3].map((n) => (
        <span
          key={n}
          className="inline-block w-1 rounded-sm"
          style={{ height: 4 + n * 3, background: n <= filled ? "var(--ink)" : "var(--border-strong)" }}
        />
      ))}
    </span>
  );
}

/** Freccia nel verso in cui si muove il mare (o il vento): "da NO" punta a sud-est.
 * Il disegno base punta in basso (verso sud), cioè una provenienza da nord: si ruota
 * della direzione di provenienza. */
export function DirArrow({ from, className = "" }: { from: number | null; className?: string }) {
  if (from == null) return null;
  return (
    <svg width="12" height="12" viewBox="-6 -6 12 12" aria-hidden className={`inline-block ${className}`}>
      <g transform={`rotate(${from})`}>
        <path d="M0 -5 L0 4.5 M-3 1.5 L0 4.8 L3 1.5" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  );
}
