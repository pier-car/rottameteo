"use client";

import Link from "next/link";
import { Icon } from "@/components/Icons";
import { comfortStatus } from "@/lib/comfort";
import { crossingPath, type BoardRoute } from "@/lib/forecast/board";
import { fmt1, fmtTime, fmtDay } from "@/lib/format";
import { dayLabel, fmtKn } from "@/lib/verdict";
import { credits, useShips } from "./LiveShips";

interface Props {
  route: BoardRoute;
  trip?: BoardRoute["trips"][number];
  now: number;
}

export default function NextSailingCard({ route, trip, now }: Props) {
  const { slug, origin, destination } = route;
  const ais = useShips(route.kind==="ais" ? slug : null);
  const underway = ais?.ships.find(s => s.status === "underway");

  return (
    <>
      <Link className="sailing" href={crossingPath(slug, trip?.departure)}>
        <div className="sailing-title">
          <h3>{origin} <Icon name="arrow" size={20} /> {destination}</h3>
          <span className="open-trip"><Icon name="arrow" size={19} /></span>
        </div>
        {trip ? (
          <>
            <p className="sailing-time"><Icon name="calendar" size={16} />
              {dayLabel(trip.departure, now)} · {fmtTime(trip.departure)} – {fmtTime(trip.arrival)}
              <span>({fmtDay(trip.arrival)})</span>{route.simulation && " · Esempio"}
            </p>
            <div className="conditions">
              <div>
                <span>Comfort</span>
                {trip.level ?
                  <strong className={`rating ${comfortStatus(trip.level)}`}>{trip.label}</strong> :
                  <strong className="text-sm">Incompleta</strong>}
              </div>
              <div>
                <span><Icon name="wave" size={17} /> Onda max</span>
                <strong>{fmt1(trip.wave)} <small>m</small></strong>
              </div>
              <div>
                <span><Icon name="wind" size={17} /> Vento max</span>
                <strong>{fmtKn(trip.wind)} <small>nodi</small></strong>
              </div>
            </div>
          </>
        ) : <p className="mt-4 text-ink-muted">Nessuna data disponibile. Apri la rotta per calcolare il tuo viaggio.</p>}
      </Link>
      {underway && ais && (
        <div className="border-t border-border px-6 py-3 text-xs text-ink-muted">
          <Link className="action" href={`${crossingPath(slug, underway.sailing_departure ?? undefined)}#navi-ora`}>
            <Icon name="ship" size={17} /> {underway.name ?? "Nave in rotta"}
            {underway.eta && <> · arrivo stimato {fmtTime(underway.eta)}</>}
          </Link>
          <p className="mt-1">AIS · {credits(ais.attribution).map(c => c.name).join(", ")} · segnale delle {fmtTime(underway.seen)}</p>
        </div>
      )}
    </>
  );
}
