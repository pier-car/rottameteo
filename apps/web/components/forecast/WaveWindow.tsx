"use client";
import { useState } from "react";
import { exposure } from "@/lib/forecast/exposure";
import { fmtDuration, fmtTime, fmt1 } from "@/lib/format";
import type { Crossing } from "@/lib/forecast/types";

export function WaveWindow({ crossing }: { crossing: Crossing }) {
  const [threshold, setThreshold] = useState(1.25);
  const windows = exposure(crossing.legs, threshold);
  if (!windows) return null;
  const start = Date.parse(crossing.departure);
  const duration = Date.parse(crossing.arrival) - start;
  const total = windows.reduce((m, w) => m + w.end - w.start, 0);
  const mins = Math.round(total / 600000) * 10;
  const peak = [...windows].sort((a, b) => b.end - b.start - (a.end - a.start))[0];
  const clock = (ms: number) => fmtTime(new Date(Math.round(ms / 600000) * 600000).toISOString());
  const worst = crossing.worst_index == null ? null : crossing.legs[crossing.worst_index];
  return (
    <section className="wave-window" aria-label="Durata delle condizioni di mare">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="font-bold">Quanto dura il tratto mosso?</h3>
        <select
          aria-label="Soglia di altezza significativa"
          value={threshold}
          onChange={(e) => setThreshold(+e.target.value)}
        >
          {[0.5, 1, 1.25, 1.5, 2, 2.5, 3].map((h) => (
            <option key={h} value={h}>
              Da {String(h).replace(".", ",")} m
            </option>
          ))}
        </select>
      </div>
      <p aria-live="polite" className="mt-2 text-sm">
        {!peak ? (
          "Sempre sotto la soglia nella stima."
        ) : total === duration ? (
          "Soglia raggiunta per tutta la traversata."
        ) : (
          <>
            <strong>{!mins ? "Meno di 10 min" : "Circa " + fmtDuration(mins)}</strong> in totale
            {peak.end - peak.start >= 600000 && (
              <>
                {" "}
                · {windows.length > 1 ? "tratto più lungo " : ""}dalle {clock(peak.start)} alle {clock(peak.end)}
              </>
            )}
          </>
        )}
      </p>
      <div className="segments" aria-hidden="true">
        {windows.map((w) => (
          <span
            key={w.start}
            style={{
              left: ((w.start - start) / duration) * 100 + "%",
              width: ((w.end - w.start) / duration) * 100 + "%",
            }}
          />
        ))}
      </div>
      <div className="flex justify-between text-xs text-ink-muted">
        <span>{fmtTime(crossing.departure)}</span>
        <span>{fmtTime(crossing.arrival)}</span>
      </div>
      {worst && worst.wave_height_min != null && worst.wave_height_max != null && (
        <p className="mt-3 text-sm">
          Alle {fmtTime(worst.eta)}, nel punto meno confortevole, i modelli stimano
          {fmt1(worst.wave_height_min) === fmt1(worst.wave_height_max)
            ? " circa " + fmt1(worst.wave_height_max) + " m."
            : " da " + fmt1(worst.wave_height_min) + " a " + fmt1(worst.wave_height_max) + " m."}
        </p>
      )}
      <p className="mt-2 text-xs text-ink-muted">
        Stima fra i punti di passaggio, basata sull’altezza significativa delle onde. Il comfort tiene conto anche
        del periodo e della direzione.
      </p>
    </section>
  );
}
