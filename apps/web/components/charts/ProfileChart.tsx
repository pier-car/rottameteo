"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

/** Il grafico ha bisogno solo di posizione, orario e nome di ogni punto. */
export interface ChartLeg {
  name: string;
  cumulative_nm: number;
  eta: string;
}
import { fmtTime } from "@/lib/format";

import { niceTicks, useWidth } from "./useWidth";

export interface ChartSeries {
  label: string;
  values: (number | null)[];
  /** "primary": linea piena nel colore d'accento; "secondary": tratteggiata, neutra. */
  tone?: "primary" | "secondary";
}

interface ProfileChartProps {
  title: string;
  unit: string;
  legs: ChartLeg[];
  series: ChartSeries[];
  /** Fascia min–max fra modelli (solo per la serie primaria). */
  band?: { min: (number | null)[]; max: (number | null)[] };
  decimals?: number;
  /** Se true l'asse parte da zero (onde, vento); false per la temperatura. */
  zeroBased?: boolean;
}

const HEIGHT = 220;
const M = { top: 14, right: 14, bottom: 32, left: 42 };

function fmt(v: number, decimals: number) {
  return v.toLocaleString("it-IT", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** Segmenti contigui di indici con valore presente: la linea si interrompe sui buchi
 * invece di inventare un tratto che i dati non hanno. */
function runs(values: (number | null)[]): number[][] {
  const out: number[][] = [];
  let current: number[] = [];
  values.forEach((v, i) => {
    if (v == null) {
      if (current.length) out.push(current);
      current = [];
    } else current.push(i);
  });
  if (current.length) out.push(current);
  return out;
}

export default function ProfileChart({
  title,
  unit,
  legs,
  series,
  band,
  decimals = 1,
  zeroBased = true,
}: ProfileChartProps) {
  const { ref, width } = useWidth();
  const gradientId = useId();
  const [hover, setHover] = useState<number | null>(null);
  const frame = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (frame.current != null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  const all: number[] = [];
  series.forEach((s) => s.values.forEach((v) => v != null && all.push(v)));
  band?.min.forEach((v) => v != null && all.push(v));
  band?.max.forEach((v) => v != null && all.push(v));
  const hasData = all.length > 0 && legs.length > 1;

  const plotW = width - M.left - M.right;
  const plotH = HEIGHT - M.top - M.bottom;
  const totalNm = legs.length ? legs[legs.length - 1].cumulative_nm || 1 : 1;
  const x = (leg: ChartLeg) => M.left + (leg.cumulative_nm / totalNm) * plotW;

  let yMin = Math.min(...all);
  let yMax = Math.max(...all);
  if (zeroBased) yMin = 0;
  const span = yMax - yMin || 1;
  yMax += span * 0.12;
  if (!zeroBased) yMin -= span * 0.12;
  const y = (v: number) => M.top + plotH - ((v - yMin) / (yMax - yMin)) * plotH;
  const ticks = hasData ? niceTicks(yMin, yMax, 4) : [];

  const onMove = useCallback(
    (clientX: number, rect: DOMRect) => {
      if (frame.current != null) cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(() => {
        const px = clientX - rect.left;
        let best = 0;
        let bestDist = Infinity;
        legs.forEach((leg, i) => {
          const d = Math.abs(x(leg) - px);
          if (d < bestDist) {
            best = i;
            bestDist = d;
          }
        });
        setHover(best);
      });
    },
    // x() depende solo da width/legs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [legs, width],
  );

  const tickEvery = plotW / Math.max(legs.length - 1, 1) < 52 ? 2 : 1;
  const hovered = hover != null ? legs[hover] : null;
  const summary = hasData
    ? `${title}: da ${fmt(Math.min(...all), decimals)} a ${fmt(Math.max(...all), decimals)} ${unit} lungo la rotta.`
    : `${title}: dati non disponibili.`;

  return (
    <figure className="panel min-w-0 p-4">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="font-medium">{title}</span>
        {series.length > 1 && (
          <span className="flex gap-4 text-xs text-ink-muted">
            {series.map((s) => (
              <span key={s.label} className="inline-flex items-center gap-1.5">
                <svg width="18" height="6" aria-hidden>
                  <line
                    x1="0"
                    y1="3"
                    x2="18"
                    y2="3"
                    stroke={s.tone === "secondary" ? "var(--ink-muted)" : "var(--accent)"}
                    strokeWidth="2"
                    strokeDasharray={s.tone === "secondary" ? "4 3" : undefined}
                  />
                </svg>
                {s.label}
              </span>
            ))}
          </span>
        )}
      </figcaption>

      <div ref={ref} className="relative mt-2 min-w-0" style={{ height: HEIGHT }}>
        {!hasData ? (
          <p className="flex h-full items-center justify-center text-sm text-ink-muted">
            Dati non disponibili per questa partenza.
          </p>
        ) : (
          <>
            <svg
              role="img"
              aria-label={summary}
              width={width}
              height={HEIGHT}
              tabIndex={0}
              className="touch-pan-y outline-offset-2"
              onPointerMove={(e) => onMove(e.clientX, e.currentTarget.getBoundingClientRect())}
              onPointerLeave={() => setHover(null)}
              onBlur={() => setHover(null)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") setHover((h) => Math.min((h ?? -1) + 1, legs.length - 1));
                if (e.key === "ArrowLeft") setHover((h) => Math.max((h ?? legs.length) - 1, 0));
                if (e.key === "Escape") setHover(null);
              }}
            >
              {ticks.map((t) => (
                <g key={t}>
                  <line
                    x1={M.left}
                    x2={width - M.right}
                    y1={y(t)}
                    y2={y(t)}
                    stroke="var(--border)"
                    strokeWidth="1"
                  />
                  <text
                    x={M.left - 8}
                    y={y(t)}
                    textAnchor="end"
                    dominantBaseline="middle"
                    fontSize="11"
                    fill="var(--ink-muted)"
                    className="tabular"
                  >
                    {fmt(t, t % 1 === 0 ? 0 : decimals)}
                  </text>
                </g>
              ))}
              <text x={M.left - 8} y={M.top - 4} textAnchor="end" fontSize="11" fill="var(--ink-muted)">
                {unit}
              </text>

              {legs.map((leg, i) =>
                i === legs.length - 1 ||
                (i % tickEvery === 0 && legs.length - 1 - i >= tickEvery) ? (
                  <text
                    key={leg.name}
                    x={x(leg)}
                    y={HEIGHT - 10}
                    textAnchor={i === 0 ? "start" : i === legs.length - 1 ? "end" : "middle"}
                    fontSize="11"
                    fill="var(--ink-muted)"
                    className="tabular"
                  >
                    {fmtTime(leg.eta)}
                  </text>
                ) : null,
              )}

              {band &&
                runs(band.min.map((v, i) => (v != null && band.max[i] != null ? v : null))).map(
                  (run) =>
                    run.length > 1 && (
                      <path
                        key={run[0]}
                        d={
                          run.map((i, k) => `${k ? "L" : "M"}${x(legs[i])},${y(band.max[i]!)}`).join("") +
                          [...run]
                            .reverse()
                            .map((i) => `L${x(legs[i])},${y(band.min[i]!)}`)
                            .join("") +
                          "Z"
                        }
                        fill="var(--accent)"
                        opacity="0.16"
                      />
                    ),
                )}

              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="var(--accent)" stopOpacity="0.28" />
                  <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
                </linearGradient>
              </defs>
              {!band &&
                series.length === 1 &&
                runs(series[0].values).map(
                  (run) =>
                    run.length > 1 && (
                      <path
                        key={`area-${run[0]}`}
                        d={`${run.map((i, k) => `${k ? "L" : "M"}${x(legs[i])},${y(series[0].values[i]!)}`).join("")}L${x(legs[run[run.length - 1]])},${M.top + plotH}L${x(legs[run[0]])},${M.top + plotH}Z`}
                        fill={`url(#${gradientId})`}
                      />
                    ),
                )}

              {series.map((s) =>
                runs(s.values).map((run) => (
                  <path
                    key={`${s.label}-${run[0]}`}
                    d={run.map((i, k) => `${k ? "L" : "M"}${x(legs[i])},${y(s.values[i]!)}`).join("")}
                    fill="none"
                    stroke={s.tone === "secondary" ? "var(--ink-muted)" : "var(--accent)"}
                    strokeWidth="2"
                    strokeDasharray={s.tone === "secondary" ? "5 4" : undefined}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )),
              )}

              {series.map((s) =>
                s.values.map((v, i) =>
                  v == null ? null : (
                    <circle
                      key={`${s.label}-${i}`}
                      cx={x(legs[i])}
                      cy={y(v)}
                      r={hover === i ? 5 : 3.5}
                      fill={s.tone === "secondary" ? "var(--surface-raised)" : "var(--accent)"}
                      stroke={s.tone === "secondary" ? "var(--ink-muted)" : "var(--surface-raised)"}
                      strokeWidth="2"
                    />
                  ),
                ),
              )}

              {hovered && (
                <line
                  x1={x(hovered)}
                  x2={x(hovered)}
                  y1={M.top}
                  y2={M.top + plotH}
                  stroke="var(--ink-muted)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
              )}
            </svg>

            {hovered && (
              <div
                role="status"
                className="pointer-events-none absolute z-10 min-w-40 rounded-lg border border-border-strong bg-surface-high px-3 py-2 text-xs shadow-xl"
                style={{
                  top: 8,
                  left: x(hovered) > width / 2 ? undefined : x(hovered) + 12,
                  right: x(hovered) > width / 2 ? width - x(hovered) + 12 : undefined,
                }}
              >
                <p className="font-medium">{hovered.name}</p>
                <p className="text-ink-muted">passaggio {fmtTime(hovered.eta)}</p>
                {series.map((s) => (
                  <p key={s.label} className="tabular mt-1">
                    {s.label}:{" "}
                    {s.values[hover!] == null ? "—" : `${fmt(s.values[hover!]!, decimals)} ${unit}`}
                  </p>
                ))}
                {band && band.min[hover!] != null && band.max[hover!] != null && (
                  <p className="tabular text-ink-muted">
                    fra modelli: {fmt(band.min[hover!]!, decimals)}–{fmt(band.max[hover!]!, decimals)}{" "}
                    {unit}
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>
      <p className="mt-1 text-xs text-ink-muted">Ascisse: orario di passaggio della nave (ora italiana).</p>
    </figure>
  );
}
