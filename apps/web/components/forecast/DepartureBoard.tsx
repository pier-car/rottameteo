"use client";

import Link from "next/link";
import Reels from "@/components/Reels";
import { useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/Icons";
import { comfortColor } from "@/lib/comfort";
import { crossingPath, type BoardRoute } from "@/lib/forecast/board";
import { fmtDayTime, fmtTime, fmt1 } from "@/lib/format";
import { dayLabel, fmtKn } from "@/lib/verdict";
import { useMinute } from "./useMinute";
import { operators, operatorPath } from "@/lib/forecast/presentation";
import WeekChart from "./WeekChart";
import NextSailingCard from "./NextSailingCard";

const date = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short", timeZone: "Europe/Rome" });

type Props = { routes: BoardRoute[]; generated: number; compare?: boolean };

function listen(cb: () => void) {
  window.addEventListener("popstate", cb);
  window.addEventListener("route-choice", cb);
  return () => {
    window.removeEventListener("popstate", cb);
    window.removeEventListener("route-choice", cb);
  };
}
const routeChoice = () => new URLSearchParams(location.search).get("rotta");
function favourite() {
  try {
    return localStorage.getItem("preferita");
  } catch {
    return null;
  }
}

export default function DepartureBoard({ routes, generated, compare = false }: Props) {
  const now = useMinute(generated);
  const explicit = useSyncExternalStore(listen, routeChoice, () => null);
  const preferred = useSyncExternalStore(listen, favourite, () => null);
  const [warning, setWarning] = useState(false);
  const index = Math.max(
    0,
    routes.findIndex((r) => r.slug === (explicit || preferred)),
  );
  const [selection, setSelection] = useState("");
  const route = routes[index];
  const pair = routes.filter((r) => r.corridor === route.corridor);
  const origins = Array.from(new Set(routes.map((r) => r.origin)));
  const future = routes.map((r) => r.trips.filter((t) => Date.parse(t.departure) > now));
  const options = route.trips.filter((t) => Date.parse(t.arrival) > now);
  const trip = options.find((t) => t.departure === selection) ?? future[index][0] ?? options[0];
  const dates = pair.flatMap((r) => (r.updatedAt ? [r.updatedAt] : [])).sort();
  const stale = dates[0] && now - Date.parse(dates[0]) > 12 * 3_600_000;

  function changeRoute(i: number) {
    if (trip) setSelection(trip.departure);
    const url = new URL(location.href);
    url.searchParams.set("rotta", routes[i].slug);
    window.history.replaceState(null, "", url);
    window.dispatchEvent(new Event("route-choice"));
  }
  function toggle() {
    try {
      if (preferred === route.slug) {
        localStorage.removeItem("preferita");
        changeRoute(index);
      } else localStorage.setItem("preferita", route.slug);
      window.dispatchEvent(new Event("route-choice"));
    } catch {
      setWarning(true);
    }
  }

  return (
    <div className="wrap">
      <section className="finder panel" aria-label="Cerca la tua traversata">
        <label>
          <Icon name="pin" size={23} />
          <span>Partenza</span>
          <select value={index} onChange={(e) => changeRoute(+e.target.value)}>
            {origins.map((origin) => {
              const exact = routes.findIndex((r) => r.origin === origin && r.destination === route.destination);
              return (
                <option key={origin} value={exact >= 0 ? exact : routes.findIndex((r) => r.origin === origin)}>
                  {origin}
                </option>
              );
            })}
          </select>
          <Icon name="down" size={16} />
        </label>
        <button
          type="button"
          className="swap"
          aria-label="Inverti partenza e arrivo"
          onClick={() => changeRoute(routes.findIndex((r) => r.slug === route.opposite))}
        >
          <Icon name="swap" size={19} />
        </button>
        <label>
          <Icon name="pin" size={23} />
          <span>Arrivo</span>
          <select value={index} onChange={(e) => changeRoute(+e.target.value)}>
            {routes.map(
              (r, i) =>
                r.origin === route.origin && (
                  <option key={r.slug} value={i}>
                    {r.destination}
                  </option>
                ),
            )}
          </select>
          <Icon name="down" size={16} />
        </label>
        <label className="date-field">
          <Icon name="calendar" size={23} />
          <span>{route.simulation ? "Simulazione" : "Data e ora"}</span>
          <select value={trip?.departure ?? ""} onChange={(e) => setSelection(e.target.value)} disabled={!trip}>
            {!trip && <option value="">Inserisci orario</option>}
            {options.map((t) => {
              const relative = dayLabel(t.departure, now);
              const label =
                !route.simulation && Date.parse(t.departure) <= now
                  ? "In corso (stima)"
                  : relative === "Oggi"
                    ? "Oggi, " + date.format(new Date(t.departure))
                    : relative;
              return (
                <option key={t.departure} value={t.departure}>
                  {label} · {fmtTime(t.departure)}
                </option>
              );
            })}
          </select>
          <Icon name="down" size={16} />
        </label>
        <Link className="primary" href={crossingPath(route.slug, trip?.departure)}>
          {trip ? "Vedi previsione" : "Apri rotta"} <Icon name="arrow" />
        </Link>
      </section>
      <div className="finder-tools">
        <a className="action" href="#tutte">
          <Icon name="route" size={18} /> Tutte le rotte
        </a>
        <button type="button" className="action" onClick={toggle} aria-pressed={preferred === route.slug}>
          <span aria-hidden="true">{preferred === route.slug ? "★" : "☆"}</span>
          {preferred === route.slug ? "Preferita" : "Salva rotta"}
        </button>
      </div>
      {warning && <p role="status">Il browser non permette di salvare la preferenza.</p>}
      {route.simulation && (
        <p className="route-note">
          {route.kind === "seasonal" ? "Collegamento stagionale. " : ""}Simulazione meteo alla stessa ora per
          confrontare i giorni. Verifica le corse e inserisci gli orari del biglietto nella previsione.
        </p>
      )}
      {route.kind === "direct" && (
        <p className="route-note">
          Solo corse dirette. Le partenze con scalo ad Arbatax seguono un altro percorso.
        </p>
      )}
      {!stale && <WeekChart route={route} trips={future[index]} selected={trip?.departure} />}
      <div className="board-heading">
        <h2>{route.simulation ? "Scenari meteo" : compare ? "Partenze a confronto" : "Prossime partenze"}</h2>
        {!compare && (
          <Link className="action" href={"/rotte?rotta=" + route.slug}>
            Confronta i giorni <Icon name="arrow" size={18} />
          </Link>
        )}
      </div>
      {stale && (
        <p className="mb-4 font-medium text-status-serious" role="status">
          Aggiornamento in ritardo. Verifica le condizioni sulle fonti ufficiali.
        </p>
      )}
      <div className="grid gap-5 md:grid-cols-2">
        {pair.map((r) => {
          const i = routes.indexOf(r);
          return (
            <section className="panel min-w-0 overflow-hidden" key={r.slug}>
              <NextSailingCard route={r} trip={future[i][0]} now={now} />
              {compare && future[i].length > 0 && (
                <div className="days">
                  <div className="day-row" aria-hidden="true">
                    <span>Partenza</span>
                    <span>Comfort</span>
                    <span>Onda</span>
                    <span>Vento</span>
                  </div>
                  {future[i].map((t) => (
                    <Link key={t.departure} className="day-row" href={crossingPath(r.slug, t.departure)}>
                      <span>
                        {dayLabel(t.departure, now)}
                        <small>{fmtTime(t.departure)}</small>
                      </span>
                      <strong style={{ color: t.level ? comfortColor(t.level) : undefined }}>
                        {t.label ?? "Parziale"}
                      </strong>
                      <span>{fmt1(t.wave)} m</span>
                      <span>{fmtKn(t.wind)} kn</span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
      <div className="board-note">
        <span>
          {route.simulation
            ? "Orari di esempio"
            : route.kind === "ais"
              ? "Orari abituali"
              : "Calendario indicativo"}{" "}
          · ora italiana. <a href={route.source}>Verifica su {route.company}</a>
        </span>
        {dates[0] && (
          <span>
            <Icon name="clock" size={14} /> Dati del {fmtDayTime(dates[0])}
          </span>
        )}
      </div>
      {compare && (
        <p className="mt-4 max-w-prose text-sm text-ink-muted">
          Onda significativa e vento sono i valori più alti previsti nei punti di passaggio. Per le previsioni
          parziali si considerano solo i punti disponibili.{" "}
          <Link className="action" href="/glossario#comfort">
            Come si legge il comfort
          </Link>
        </p>
      )}
      {!compare && <Reels />}
      <section id="tutte" className="catalog">
        <div className="board-heading">
          <h2>Tutte le rotte</h2>
          <span>
            {routes.length / 2} collegamenti · {origins.length} porti
          </span>
        </div>
        <div className="route-list">
          {routes
            .filter((r) => !r.reverse)
            .map((r) => (
              <div key={r.slug} className={r.corridor === route.corridor ? "current" : ""}>
                <Link href={crossingPath(r.slug)} prefetch={false}>
                  <span>
                    {r.origin} <span aria-hidden="true">↔</span> {r.destination}
                  </span>
                  <small>
                    {r.kind === "ais"
                      ? "Tirrenia · Posizione e puntualità"
                      : r.kind === "seasonal"
                        ? "GNV · Simulazione stagionale"
                        : r.simulation
                          ? "Tirrenia · Simulazione su orario"
                          : r.kind === "direct"
                            ? "Grimaldi Lines · Solo dirette"
                            : "Calendario Grimaldi Lines"}
                  </small>
                </Link>
                <Link
                  className="return-link"
                  prefetch={false}
                  aria-label={r.destination + " verso " + r.origin}
                  href={crossingPath(r.opposite)}
                >
                  Ritorno <Icon name="arrow" size={15} />
                </Link>
              </div>
            ))}
        </div>
        <nav className="mt-4 flex flex-wrap gap-x-7 gap-y-4 border-t border-border pt-5" aria-label="Previsioni per compagnia">
          {operators.map(o => <Link className="action" key={o.slug} href={operatorPath(o.slug)}>
            Meteo traghetti {o.name} <Icon name="arrow" size={17} />
          </Link>)}
        </nav>
      </section>
    </div>
  );
}
