"use client";

import { useState, useTransition } from "react";

import { fetchTraversata, type Traversata } from "@/lib/api";
import { comfortColor } from "@/lib/comfort";

interface DeparturePickerProps {
  slug: string;
  initialDepartureIso: string;
  initialTraversata: Traversata | null;
}

/** Componente client: la previsione di default (sopra) è già nel markup statico
 * per Googlebot — questo serve solo a chi vuole scegliere un altro orario,
 * seo-rotte SKILL.md §5: non nasconde la parte gratuita, la completa. */
export default function DeparturePicker({
  slug,
  initialDepartureIso,
  initialTraversata,
}: DeparturePickerProps) {
  const [departure, setDeparture] = useState(initialDepartureIso.slice(0, 16));
  const [traversata, setTraversata] = useState(initialTraversata);
  const [isPending, startTransition] = useTransition();

  function onChange(value: string) {
    setDeparture(value);
    startTransition(async () => {
      // Lo stesso helper usato dal rendering statico (lib/api.ts): un solo posto
      // che costruisce l'URL di /traversata e gestisce gli errori di rete.
      // L'input <datetime-local> è trattato come UTC, coerente con il resto
      // della pagina (ETA e orari sono tutti mostrati in UTC).
      setTraversata(await fetchTraversata(slug, `${value}:00Z`));
    });
  }

  return (
    <div className="mt-6">
      <label className="block text-sm font-medium text-ink-muted" htmlFor="departure">
        Orario di partenza
      </label>
      <input
        id="departure"
        type="datetime-local"
        value={departure}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 rounded border border-border bg-surface-raised px-3 py-2 tabular"
      />
      {isPending && <p className="mt-2 text-sm text-ink-muted">Calcolo in corso…</p>}
      {!isPending && traversata === null && (
        <p className="mt-2 text-sm text-ink-muted">Nessun dato per questo orario.</p>
      )}
      {!isPending && traversata?.worst_leg && (
        <p className="mt-2 flex items-center gap-2 text-sm">
          <span
            aria-hidden
            className="inline-block h-3 w-3 rounded-full"
            style={{ background: comfortColor(traversata.worst_leg.comfort_level ?? 1) }}
          />
          Tratto peggiore: {traversata.worst_leg.name} — {traversata.worst_leg.comfort_label}
        </p>
      )}
    </div>
  );
}
