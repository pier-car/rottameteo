"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";

import { comfortColor } from "@/lib/comfort";
import type { Sailing } from "@/lib/forecast/types";
import { fmt1, fmtTime } from "@/lib/format";
import { dayLabel, fmtKn, maxOf, worstLeg, worstSentence } from "@/lib/verdict";

import { LevelChip } from "./Bits";
import { useShips } from "./LiveShips";

const subscribe = (cb: () => void) => {
  const id = setInterval(cb, 60_000);
  return () => clearInterval(id);
};
const minuteNow = () => Math.floor(Date.now() / 60_000) * 60_000;

interface Props {
  slug: string;
  name: string;
  companies: string[];
  sailings: Sailing[];
}

/** Scheda della home: la prossima partenza di una rotta e le successive in una riga. */
export default function NextSailingCard({ slug, name, companies, sailings }: Props) {
  const nowMs = useSyncExternalStore(subscribe, minuteNow, () => null);
  const visible = nowMs == null ? sailings : sailings.filter((s) => new Date(s.crossing.departure).getTime() > nowMs);
  const next = visible[0];
  const c = next?.crossing;
  const w = c ? worstLeg(c) : null;
  const level = c?.complete ? (w?.comfort_level ?? null) : null;
  const underway = useShips(slug)?.ships.find((s) => s.status === "underway");

  return (
    <Link
      href={`/rotte/${slug}`}
      className="panel group relative block overflow-hidden p-5 transition-colors hover:border-border-strong sm:p-6"
      style={level != null ? { backgroundImage: `radial-gradient(420px 180px at 100% 0%, ${comfortColor(level)}22, transparent 70%)` } : undefined}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-display text-xl font-semibold tracking-tight">{name}</h3>
        <span className="text-xs text-ink-muted">{companies.join(" · ")}</span>
      </div>

      {underway && (
        <p className="mt-3 flex items-center gap-2 text-sm">
          <span aria-hidden className="relative inline-flex h-2 w-2">
            <span className="ping absolute inline-flex h-full w-full rounded-full bg-accent opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
          </span>
          <span>
            In navigazione ora: <strong className="font-medium">{underway.name ?? "nave di linea"}</strong>
            {underway.eta && <>, arrivo stimato {fmtTime(underway.eta)}</>}
          </span>
        </p>
      )}

      {c ? (
        <>
          <p className="mt-4 text-sm text-ink-muted">
            Prossima partenza ·{" "}
            <span className="tabular text-ink">
              {dayLabel(c.departure, nowMs)} {fmtTime(c.departure)}
            </span>
          </p>
          {level != null && w ? (
            <>
              <p className="font-display mt-1 text-4xl font-semibold tracking-tight" style={{ color: comfortColor(level) }}>
                {w.comfort_label}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">{worstSentence(c)}</p>
              <p className="mt-3 text-sm">
                onda fino a {fmt1(maxOf(c.legs, (l) => l.wave_height))} m · vento fino a{" "}
                {fmtKn(maxOf(c.legs, (l) => l.wind_kn))} nodi
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-ink-muted">Previsione non ancora pronta per questa partenza.</p>
          )}

          {visible.length > 1 && (
            <ul className="mt-5 flex gap-1.5 overflow-hidden border-t border-border pt-4" aria-label="Partenze successive">
              {visible.slice(1, 7).map((s) => {
                const sw = worstLeg(s.crossing);
                return (
                  <li key={s.crossing.departure} className="min-w-0 flex-1">
                    <span className="block truncate text-[11px] text-ink-muted">{dayLabel(s.crossing.departure, nowMs)}</span>
                    <span className="tabular block text-xs">{fmtTime(s.crossing.departure)}</span>
                    <span className="mt-1 block">
                      {s.crossing.complete && sw ? (
                        <LevelChip level={sw.comfort_level} label={null} />
                      ) : (
                        <span className="text-[11px] text-ink-muted">—</span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : (
        <p className="mt-4 text-sm text-ink-muted">Nessuna partenza in programma nei prossimi giorni.</p>
      )}
      <span className="mt-4 inline-block text-sm text-accent group-hover:underline">Ora per ora e carta →</span>
    </Link>
  );
}
