"use client";
import Link from "next/link";
import { useState } from "react";
import { type BoardRoute, crossingPath } from "@/lib/forecast/board";
import { fmt1, fmtDay, fmtTime } from "@/lib/format";
import { comfortColor } from "@/lib/comfort";

type Props = { route: BoardRoute; trips: BoardRoute["trips"]; selected?: string };

export default function WeekChart({ route, trips, selected }: Props) {
  const [hours, setHours] = useState(false);
  if (trips.length < 2) return null;
  const values = trips.map((t) => {
    const v = hours ? t.roughHours : t.wave;
    return t.level && v != null ? Math.round(v * 10) / 10 : null;
  });
  const ceiling = Math.max(1, ...values.map((v) => v ?? 0));
  const minimum = Math.min(...values.map((v) => v ?? Infinity));
  const pick = values.indexOf(minimum);
  const best = pick >= 0 && values.some((v) => v != null && v > minimum) ? trips[pick] : null;
  return (
    <section className="week-chart panel" aria-label="Confronto fra orari">
      <div className="week-top">
        <h2>
          {route.origin} → {route.destination}
        </h2>
        <div className="week-toggle">
          <button type="button" aria-pressed={!hours} onClick={() => setHours(false)}>
            Onda max
          </button>
          <button type="button" aria-pressed={hours} onClick={() => setHours(true)}>
            Ore da 1,25 m
          </button>
        </div>
      </div>
      <p className="text-sm text-ink-muted" aria-live="polite">
        {hours
          ? "Tempo stimato con onde significative di almeno 1,25 m."
          : "Altezza significativa massima prevista lungo il percorso."}
        {best && (
          <>
            {" "}
            <strong className="text-ink">
              Minimo {fmtDay(best.departure)} alle {fmtTime(best.departure)}.
            </strong>
          </>
        )}
      </p>
      <div className="week-bars">
        {trips.map((t, i) => {
          const v = values[i];
          return (
            <Link
              key={t.departure}
              href={crossingPath(route.slug, t.departure)}
              prefetch={false}
              aria-label={
                fmtDay(t.departure) +
                " " +
                fmtTime(t.departure) +
                ", " +
                (t.label ?? "Parziale") +
                ", " +
                fmt1(v) +
                (hours ? " ore" : " metri")
              }
              className={selected === t.departure ? "chosen" : ""}
            >
              <span className="bar-well">
                <span
                  className="bar"
                  style={{
                    minHeight: v ? 2 : 0,
                    height: (v == null ? 0 : (72 * v) / ceiling) + "%",
                    backgroundColor: t.level ? comfortColor(t.level) : undefined,
                  }}
                />
                <b>{v == null ? "—" : fmt1(v) + (hours ? " h" : " m")}</b>
              </span>
              <strong>{fmtDay(t.departure)}</strong>
              <span>{fmtTime(t.departure)}</span>
            </Link>
          );
        })}
      </div>
      <p className="text-xs text-ink-muted">
        Seleziona una colonna per aprire la previsione. Il colore indica il comfort stimato.{" "}
        {route.simulation && "Orari di esempio."}
      </p>
    </section>
  );
}
