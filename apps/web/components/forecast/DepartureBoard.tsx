"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/Icons";
import { comfortColor } from "@/lib/comfort";
import { crossingPath, type BoardRoute } from "@/lib/forecast/board";
import { fmtDayTime, fmtTime, fmt1 } from "@/lib/format";
import { dayLabel, fmtKn } from "@/lib/verdict";
import NextSailingCard from "./NextSailingCard";

const subscribe = (notify: () => void) => {
  const timer = setInterval(notify, 30_000);
  document.addEventListener("visibilitychange", notify);
  return () => { clearInterval(timer); document.removeEventListener("visibilitychange", notify); };
};
const minute = () => Math.floor(Date.now() / 60_000) * 60_000;
const date = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short", timeZone: "Europe/Rome" });

type Props = { routes: BoardRoute[]; generated: number; compare?: boolean };

export default function DepartureBoard({ routes, generated, compare = false }: Props) {
  const now = useSyncExternalStore(subscribe, minute, () => generated);
  const [index, setIndex] = useState(0);
  const [selection, setSelection] = useState("");
  const route = routes[index];
  const future = routes.map(r => r.trips.filter(t => Date.parse(t.departure) > now));
  const options = route.trips.filter(t => Date.parse(t.arrival) > now);
  const trip = options.find(t => t.departure === selection) ?? future[index][0] ?? options[0];
  const dates = routes.flatMap(r => r.updatedAt ? [r.updatedAt] : []).sort();
  const stale = dates[0] && now - Date.parse(dates[0]) > 12 * 3_600_000;

  function changeRoute(i: number) {
    if (trip) setSelection(trip.departure);
    setIndex(i);
  }

  return (
    <div className="wrap">
      {!compare && (
        <section className="finder panel" aria-label="Cerca la tua traversata">
          <label>
            <Icon name="pin" size={23} />
            <span>Partenza</span>
            <select value={index} onChange={e => changeRoute(+e.target.value)}>
              {routes.map((r, i) => <option key={r.slug} value={i}>{r.origin}</option>)}
            </select>
            <Icon name="down" size={16} />
          </label>
          <button type="button" className="swap" aria-label="Inverti partenza e arrivo" onClick={() => changeRoute(1 - index)}>
            <Icon name="swap" size={19} />
          </button>
          <label>
            <Icon name="pin" size={23} />
            <span>Arrivo</span>
            <select value={index} onChange={e => changeRoute(+e.target.value)}>
              {routes.map((r, i) => <option key={r.slug} value={i}>{r.destination}</option>)}
            </select>
            <Icon name="down" size={16} />
          </label>
          <label className="date-field">
            <Icon name="calendar" size={23} />
            <span>Data e ora</span>
            <select value={trip?.departure ?? ""} onChange={e => setSelection(e.target.value)} disabled={!trip}>
              {!trip && <option value="">Date non disponibili</option>}
              {options.map(t => {
                const relative = dayLabel(t.departure, now);
                const label = Date.parse(t.departure) <= now ? "In corso (stima)" : relative === "Oggi" ? "Oggi, " + date.format(new Date(t.departure)) : relative;
                return <option key={t.departure} value={t.departure}>{label} · {fmtTime(t.departure)}</option>;
              })}
            </select>
            <Icon name="down" size={16} />
          </label>
          <Link className="primary" href={crossingPath(route.slug, trip?.departure)}>
            {trip ? "Vedi previsione" : "Apri rotta"} <Icon name="arrow" />
          </Link>
        </section>
      )}

      <div className="board-heading">
        <h2>{compare ? "Partenze a confronto" : "Prossime partenze"}</h2>
        {!compare && <Link className="action" href="/rotte">Confronta i giorni <Icon name="arrow" size={18} /></Link>}
      </div>
      {stale && <p className="mb-4 font-medium text-status-serious" role="status">Aggiornamento in ritardo. Verifica le condizioni sulle fonti ufficiali.</p>}
      <div className="grid gap-5 md:grid-cols-2">
        {routes.map((r, i) => (
          <section className="panel min-w-0 overflow-hidden" key={r.slug}>
            <NextSailingCard route={r} trip={future[i][0]} now={now} />
            {compare && future[i].length > 0 && (
              <div className="days">
                <div className="day-row" aria-hidden="true"><span>Partenza</span><span>Comfort</span><span>Onda</span><span>Vento</span></div>
                {future[i].map(t => (
                  <Link key={t.departure} className="day-row" href={crossingPath(r.slug, t.departure)}>
                    <span>{dayLabel(t.departure, now)}<small>{fmtTime(t.departure)}</small></span>
                    <strong style={{ color: t.level ? comfortColor(t.level) : undefined }}>{t.label ?? "Parziale"}</strong>
                    <span>{fmt1(t.wave)} m</span><span>{fmtKn(t.wind)} kn</span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
      <div className="board-note">
        <span>Orari abituali, ora italiana. <a href="https://www.tirrenia.it/traghetti-sardegna/genova-porto-torres/">Verifica la corsa con Tirrenia</a>.</span>
        {dates[0] && <span><Icon name="clock" size={14} /> Dati del {fmtDayTime(dates[0])}</span>}
      </div>
      {compare && <p className="mt-4 max-w-prose text-sm text-ink-muted">Onda significativa e vento sono i valori più alti previsti nei punti di passaggio. Per le previsioni parziali si considerano solo i punti disponibili. <Link className="action" href="/glossario#comfort">Come si legge il comfort</Link></p>}
    </div>
  );
}
