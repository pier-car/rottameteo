import type { Confidence } from "@/lib/api";
import { comfortColor } from "@/lib/comfort";

/** Etichette e confini dei 5 livelli — apps/api/app/comfort.py. Il colore non è mai
 * l'unica informazione: il nome del livello è sempre scritto accanto. */
export const COMFORT_LEVELS = [
  { level: 1, label: "Tranquilla", range: "fino a 0,5 m" },
  { level: 2, label: "Buona", range: "0,5 – 1,25 m" },
  { level: 3, label: "Movimentata", range: "1,25 – 2 m" },
  { level: 4, label: "Impegnativa", range: "2 – 3 m" },
  { level: 5, label: "Da evitare", range: "oltre 3 m" },
];

export function ComfortLegend() {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm" aria-label="Legenda dei livelli di comfort">
      {COMFORT_LEVELS.map((c) => (
        <li key={c.level} className="inline-flex items-center gap-2">
          <span
            aria-hidden
            className="inline-block h-3 w-3 rounded-full"
            style={{ background: comfortColor(c.level) }}
          />
          <span>{c.label}</span>
          <span className="tabular text-xs text-ink-muted">{c.range}</span>
        </li>
      ))}
    </ul>
  );
}

const CONFIDENCE_COPY: Record<Confidence, string> = {
  alta: "Confidenza alta",
  media: "Confidenza media",
  bassa: "Confidenza bassa",
};

/** Tre barrette piene/vuote + testo: leggibile anche senza vedere i colori. */
export function ConfidenceBadge({ confidence }: { confidence: Confidence }) {
  const filled = confidence === "alta" ? 3 : confidence === "media" ? 2 : 1;
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-border-strong bg-surface/60 px-3 py-1 text-sm">
      <span aria-hidden className="inline-flex items-end gap-0.5">
        {[1, 2, 3].map((n) => (
          <span
            key={n}
            className="inline-block w-1 rounded-sm"
            style={{
              height: 4 + n * 3,
              background: n <= filled ? "var(--ink)" : "var(--border)",
            }}
          />
        ))}
      </span>
      {CONFIDENCE_COPY[confidence]}
    </span>
  );
}
