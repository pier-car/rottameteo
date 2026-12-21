"use client";

import { useEffect, useState } from "react";

import { delayLabel } from "@/lib/forecast/punctuality";
import { fmt0, fmtTime } from "@/lib/format";
import { STALE_MIN } from "@/lib/ships/match";
import type { ShipOnRoute, ShipsResponse } from "@/lib/ships/types";

const REFRESH_MS = 60_000;

/** Navi della rotta, ricaricate ogni minuto finché la pagina è in vista. */
export function useShips(slug: string | null): ShipsResponse | null {
  const [result, setResult] = useState<{ slug: string; data: ShipsResponse } | null>(null);
  useEffect(() => {
    if (!slug) return;
    let alive = true;
    let request = 0;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      const id = ++request;
      fetch(`/api/navi?rotta=${slug}`, { signal: AbortSignal.timeout(20_000) })
        .then((r) => (r.ok ? (r.json() as Promise<ShipsResponse>) : null))
        .then((d) => {
          if (alive && id === request) setResult(d ? { slug, data: d } : null);
        })
        .catch(() => { if (alive && id === request) setResult(null); });
    };
    load();
    const id = setInterval(load, REFRESH_MS);
    document.addEventListener("visibilitychange", load);
    return () => {
      alive = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", load);
    };
  }, [slug]);
  return result?.slug === slug ? result.data : null;
}

/** "Open Waters AIS (https://…). AISHub (https://…)" → nomi con link, senza doppioni. */
export function credits(lines: string[]): { name: string; url: string | null }[] {
  const seen = new Map<string, string | null>();
  for (const line of lines) {
    for (const part of line.split(/\.\s+/)) {
      const m = part.trim().match(/^(.+?)\s*\((https?:\/\/[^)]+)\)\.?$/);
      const name = (m ? m[1] : part).trim().replace(/\.$/, "");
      if (name && !seen.has(name)) seen.set(name, m ? m[2] : null);
    }
  }
  return [...seen].map(([name, url]) => ({ name, url }));
}

function delayText(min: number | null): string | null {
  if (min == null) return null;
  if (Math.abs(min) <= 15) return "in linea con l’orario abituale";
  return `circa ${delayLabel(min)} rispetto all’orario abituale`;
}

function ago(min: number): string {
  if (min < 1) return "adesso";
  if (min < 60) return `${min} min fa`;
  return `${Math.floor(min / 60)} h ${min % 60} min fa`;
}

interface Props {
  data: ShipsResponse | null;
  origin: string;
  destination: string;
}

export default function LiveShips({ data, origin, destination }: Props) {
  if (!data) return null;
  if (!data.ships.length) {
    return (
      <p id="navi-ora" className="mt-4 flex items-start gap-2 text-sm text-ink-muted">
        <span aria-hidden className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-border-strong" />
        <span>
          {data.unavailable
            ? "Posizione delle navi non disponibile in questo momento."
            : "Nessuna nave rilevata ora su questa rotta. Il segnale AIS può mancare in mare aperto."}
        </span>
      </p>
    );
  }

  const sources = credits(data.attribution);
  return (
    <section aria-labelledby="navi-ora" className="panel mt-5 p-5 sm:p-6">
      <h2 id="navi-ora" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
        <span aria-hidden className="relative inline-flex h-2 w-2">
          <span className="ping absolute inline-flex h-full w-full rounded-full bg-accent opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
        </span>
        Navi in rotta adesso
      </h2>
      <ul className="mt-4 grid gap-5 md:grid-cols-2">
        {data.ships.map((s) => (
          <ShipCard key={s.mmsi} ship={s} origin={origin} destination={destination} />
        ))}
      </ul>
      <p className="mt-5 text-xs leading-relaxed text-ink-muted">
        Posizioni trasmesse dalle navi via AIS e raccolte da ricevitori a terra: in mare aperto il segnale può mancare
        per qualche decina di minuti. L&apos;arrivo è stimato dalla velocità reale; non è un dato della compagnia.
        {sources.length > 0 && (
          <>
            {" "}
            Dati AIS:{" "}
            {sources.map((c, i) => (
              <span key={c.name}>
                {i > 0 && ", "}
                {c.url ? (
                  <a href={c.url} rel="noopener" className="underline underline-offset-2">
                    {c.name}
                  </a>
                ) : (
                  c.name
                )}
              </span>
            ))}
            .
          </>
        )}
      </p>
    </section>
  );
}

function ShipCard({ ship: s, origin, destination }: { ship: ShipOnRoute; origin: string; destination: string }) {
  const pct = s.total_nm ? Math.min(100, (s.progress_nm / s.total_nm) * 100) : 0;
  const stale = s.age_min >= STALE_MIN;

  if (s.status === "in_port") {
    return (
      <li className="rounded-xl border border-border bg-surface-raised p-4">
        <p className="text-xs text-ink-muted">In porto a {origin} · segnale {ago(s.age_min)}</p>
        <p className="mt-1 text-lg font-semibold tracking-tight">{s.name ?? "Nave di linea"}</p>
        <p className="mt-1 text-sm text-ink-muted">
          destinazione {destination}
          {s.sailing_departure && <> · partenza da orario {fmtTime(s.sailing_departure)}</>}
        </p>
      </li>
    );
  }

  const delay = delayText(s.delay_min);
  return (
    <li className="rounded-xl border border-border bg-surface-raised p-4">
      <p className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-lg font-semibold tracking-tight">{s.name ?? "Nave di linea"}</span>
        <span className="tabular text-xs text-ink-muted">{s.sog != null ? `${fmt0(s.sog)} nodi` : ""}</span>
      </p>
      {s.eta && (
        <p className="mt-3 text-sm text-ink-muted">
          Arrivo stimato a {destination}
          <span className="font-display mt-0.5 block text-4xl font-semibold tabular-nums tracking-tight text-ink">
            {s.remaining_nm < 1 ? "In arrivo" : `${fmtTime(s.eta)}`}
          </span>
        </p>
      )}
      {delay && s.scheduled_arrival && (
        <p className="mt-0.5 text-sm">
          {delay}
          <span className="text-ink-muted"> (arrivo da orario {fmtTime(s.scheduled_arrival)})</span>
        </p>
      )}

      <div className="mt-4" aria-hidden>
        <div className="relative h-1.5 rounded-full bg-border">
          <div className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${pct}%` }} />
          <div
            className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-accent"
            style={{ left: `${pct}%` }}
          />
        </div>
        <div className="mt-1.5 flex justify-between text-[11px] text-ink-muted">
          <span>{origin}</span>
          <span>{destination}</span>
        </div>
      </div>
      <p className="tabular mt-2 text-xs text-ink-muted">
        {fmt0(s.progress_nm)} miglia fatte · {fmt0(s.remaining_nm)} all&apos;arrivo ·{" "}
        {stale ? (
          <span className="text-status-warning">ultimo segnale {ago(s.age_min)}, posizione stimata</span>
        ) : (
          <>posizione delle {fmtTime(s.seen)} ({ago(s.age_min)})</>
        )}
      </p>
    </li>
  );
}
