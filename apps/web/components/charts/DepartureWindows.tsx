"use client";

import { useEffect, useRef, useState } from "react";

import type { PartenzaSlot } from "@/lib/api";
import { comfortColor } from "@/lib/comfort";
import { dayKey, fmt1, fmtDay, fmtDayTime } from "@/lib/format";

import { useWidth } from "./useWidth";

interface DepartureWindowsProps {
  slots: PartenzaSlot[];
  selectedIso: string;
  onSelect: (iso: string) => void;
}

const HEIGHT = 210;
const M = { top: 14, right: 12, bottom: 30, left: 40 };
// Confini fra i livelli di comfort (m di Hs equivalente) — apps/api/app/comfort.py.
const LIMITS = [0.5, 1.25, 2, 3];

/** Una barra per partenza candidata (ogni 3 ore): altezza = onda equivalente del tratto
 * peggiore, colore = livello di comfort. Il nome del livello non è solo nel colore: sta
 * nella legenda, nella tooltip e nella tabella sotto. */
export default function DepartureWindows({ slots, selectedIso, onSelect }: DepartureWindowsProps) {
  const { ref, width } = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const frame = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (frame.current != null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  if (slots.length === 0) {
    return (
      <p className="rounded border border-border bg-surface-raised p-4 text-sm text-ink-muted">
        Le partenze dei prossimi giorni non sono ancora disponibili.
      </p>
    );
  }

  const plotW = width - M.left - M.right;
  const plotH = HEIGHT - M.top - M.bottom;
  const yMax = Math.max(3.4, ...slots.map((s) => s.hs_eff)) * 1.05;
  const y = (v: number) => M.top + plotH - (v / yMax) * plotH;
  const step = plotW / slots.length;
  const barW = Math.max(3, step - 2);
  const xAt = (i: number) => M.left + i * step;

  const dayStarts: { i: number; iso: string }[] = [];
  slots.forEach((s, i) => {
    if (i === 0 || dayKey(s.departure) !== dayKey(slots[i - 1].departure)) {
      dayStarts.push({ i, iso: s.departure });
    }
  });
  const compact = plotW / dayStarts.length < 56;
  // Un'etichetta di giorno si scrive solo se fino al giorno dopo c'è spazio per leggerla:
  // il primo giorno può avere una o due barre soltanto.
  const labelWidth = compact ? 18 : 46;
  const hovered = hover != null ? slots[hover] : null;

  return (
    <div>
      <div ref={ref} className="relative" style={{ height: HEIGHT }}>
        <svg
          role="img"
          aria-label={`Verdetto per ogni partenza dei prossimi giorni, una ogni 3 ore. Tabella completa sotto.`}
          width={width}
          height={HEIGHT}
          className="touch-pan-y"
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const px = e.clientX - rect.left;
            if (frame.current != null) cancelAnimationFrame(frame.current);
            frame.current = requestAnimationFrame(() => {
              const i = Math.floor((px - M.left) / step);
              setHover(i >= 0 && i < slots.length ? i : null);
            });
          }}
          onPointerLeave={() => setHover(null)}
          onClick={() => hover != null && onSelect(slots[hover].departure)}
        >
          {LIMITS.map((limit) => (
            <g key={limit}>
              <line
                x1={M.left}
                x2={width - M.right}
                y1={y(limit)}
                y2={y(limit)}
                stroke="var(--border)"
                strokeWidth="1"
              />
              <text
                x={M.left - 8}
                y={y(limit)}
                textAnchor="end"
                dominantBaseline="middle"
                fontSize="11"
                fill="var(--ink-muted)"
                className="tabular"
              >
                {limit.toLocaleString("it-IT")}
              </text>
            </g>
          ))}
          <text x={M.left - 8} y={M.top - 4} textAnchor="end" fontSize="11" fill="var(--ink-muted)">
            m
          </text>

          {dayStarts.map(({ i, iso }, k) => (
            <g key={iso}>
              {i > 0 && (
                <line
                  x1={xAt(i) - 1}
                  x2={xAt(i) - 1}
                  y1={M.top}
                  y2={M.top + plotH}
                  stroke="var(--border)"
                  strokeWidth="1"
                />
              )}
              {((dayStarts[k + 1]?.i ?? slots.length) - i) * step >= labelWidth && (
                <text x={xAt(i) + 2} y={HEIGHT - 10} fontSize="11" fill="var(--ink-muted)">
                  {compact ? fmtDay(iso).replace(/^\S+\s/, "") : fmtDay(iso)}
                </text>
              )}
            </g>
          ))}

          {slots.map((slot, i) => {
            const selected = slot.departure === selectedIso;
            const top = y(slot.hs_eff);
            return (
              <rect
                key={slot.departure}
                x={xAt(i) + 1}
                y={top}
                width={barW}
                height={Math.max(2, M.top + plotH - top)}
                rx={2}
                fill={comfortColor(slot.comfort_level)}
                opacity={hover == null || hover === i || selected ? 1 : 0.55}
                stroke={selected ? "var(--ink)" : "none"}
                strokeWidth={selected ? 2 : 0}
              />
            );
          })}
        </svg>

        {hovered && hover != null && (
          <div
            role="status"
            className="pointer-events-none absolute z-10 min-w-44 rounded border border-border bg-surface px-3 py-2 text-xs shadow-lg"
            style={{
              top: 4,
              left: xAt(hover) > width / 2 ? undefined : xAt(hover) + 14,
              right: xAt(hover) > width / 2 ? width - xAt(hover) + 6 : undefined,
            }}
          >
            <p className="font-medium">Partenza {fmtDayTime(hovered.departure)}</p>
            <p className="mt-1">{hovered.comfort_label}</p>
            <p className="tabular text-ink-muted">onda equivalente {fmt1(hovered.hs_eff)} m</p>
            <p className="text-ink-muted">tratto peggiore: {hovered.worst_name}</p>
            {hovered.confidence && (
              <p className="text-ink-muted">confidenza {hovered.confidence}</p>
            )}
            <p className="mt-1 text-ink-muted">Clic per vedere il dettaglio.</p>
          </div>
        )}
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-ink-muted hover:text-ink">
          Mostra le partenze in tabella
        </summary>
        <div className="mt-2 max-h-72 overflow-auto rounded border border-border">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-surface-raised text-xs uppercase tracking-wide text-ink-muted">
              <tr>
                <th className="px-3 py-2 font-medium">Partenza</th>
                <th className="px-3 py-2 font-medium">Mare</th>
                <th className="px-3 py-2 font-medium">Onda eq.</th>
                <th className="px-3 py-2 font-medium">Confidenza</th>
              </tr>
            </thead>
            <tbody>
              {slots.map((slot) => (
                <tr key={slot.departure} className="border-t border-border">
                  <td className="px-3 py-1.5">
                    <button
                      type="button"
                      className="underline-offset-2 hover:underline"
                      onClick={() => onSelect(slot.departure)}
                    >
                      {fmtDayTime(slot.departure)}
                    </button>
                  </td>
                  <td className="px-3 py-1.5">
                    <span
                      aria-hidden
                      className="mr-2 inline-block h-2.5 w-2.5 rounded-full"
                      style={{ background: comfortColor(slot.comfort_level) }}
                    />
                    {slot.comfort_label}
                  </td>
                  <td className="tabular px-3 py-1.5">{fmt1(slot.hs_eff)} m</td>
                  <td className="px-3 py-1.5">{slot.confidence ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
