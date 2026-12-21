"use client";

import Link from "next/link";
import type { BoardRoute } from "@/lib/forecast/board";
import { crossingPath } from "@/lib/forecast/board";
import { fmt1, fmtDayTime } from "@/lib/format";
import { fmtKn } from "@/lib/verdict";
import { useMinute } from "./useMinute";
import { Icon } from "../Icons";

export default function CompanyBoard({ routes, generated }: { routes: BoardRoute[]; generated: number }) {
  const now = useMinute(generated);
  return (
    <div className="grid gap-5 md:grid-cols-2">
      {routes.map(route => {
        const next = route.trips.find(t => Date.parse(t.departure) > now);
        const fresh = route.updatedAt && now - Date.parse(route.updatedAt) < 12 * 3600_000;
        return (
          <section className="panel flex min-w-0 flex-col gap-3 p-5 sm:p-6" key={route.slug}>
            <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              <Link href={crossingPath(route.slug)}>{route.origin} → {route.destination}</Link>
            </h2>
            <p className="text-sm text-ink-muted">
              {route.simulation ? "Simulazione" : route.kind === "ais" ? "Orario abituale" :
                route.kind === "direct" ? "Corsa diretta" : "In calendario"}
              {next && <> · <time dateTime={next.departure}>{fmtDayTime(next.departure)}</time></>}
            </p>
            {fresh && next?.level ? (
              <dl className="grid grid-cols-2 gap-3 border-y border-border py-3 text-sm text-ink-muted">
                <div><dt>Onda significativa max</dt><dd className="text-xl font-bold text-ink">{fmt1(next.wave)} m</dd></div>
                <div><dt>Vento max</dt><dd className="text-xl font-bold text-ink">{next.wind == null ? "N.d." : fmtKn(next.wind) + " nodi"}</dd></div>
              </dl>
            ) : <p>{!route.updatedAt ? "Dati in aggiornamento." : !fresh ? "Aggiornamento in ritardo." :
              next ? "Previsione parziale." : "Nessuna data disponibile nei prossimi sette giorni."}</p>}
            {route.updatedAt && <p className="text-xs text-ink-muted">Dati del {fmtDayTime(route.updatedAt)}</p>}
            <Link className="action mt-auto" prefetch={false} href={crossingPath(route.slug, next?.departure)}
              aria-label={`Apri la previsione da ${route.origin} a ${route.destination}`}>
              {route.simulation ? "Simula la traversata" : "Apri la previsione"} <Icon name="arrow" size={18} />
            </Link>
          </section>
        );
      })}
    </div>
  );
}
