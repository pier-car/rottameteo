"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import DepartureWindows from "@/components/charts/DepartureWindows";
import ProfileChart from "@/components/charts/ProfileChart";
import CrossingRibbon from "@/components/CrossingRibbon";
import { ComfortLegend, ConfidenceBadge } from "@/components/ui";
import {
  fetchTraversataClient,
  type Checkpoint,
  type CrossingLeg,
  type PartenzaSlot,
  type Sailing,
  type Traversata,
} from "@/lib/api";
import { comfortColor } from "@/lib/comfort";
import {
  compass,
  fmt0,
  fmt1,
  fmtDayTime,
  fmtTime,
  romeInputToIso,
  toRomeInputValue,
} from "@/lib/format";

import RouteMapLoader from "./RouteMapLoader";

interface RouteForecastProps {
  slug: string;
  checkpoints: Checkpoint[];
  initialDepartureIso: string;
  initialTraversata: Traversata | null;
  slots: PartenzaSlot[];
  sailings: Sailing[];
  hasSchedule: boolean;
}

const col = (legs: CrossingLeg[], pick: (l: CrossingLeg) => number | null | undefined) =>
  legs.map((l) => pick(l) ?? null);

const values = (legs: CrossingLeg[], pick: (l: CrossingLeg) => number | null | undefined) =>
  legs.map(pick).filter((v): v is number => v != null);
const maxOf = (legs: CrossingLeg[], pick: (l: CrossingLeg) => number | null | undefined) => {
  const v = values(legs, pick);
  return v.length ? Math.max(...v) : null;
};
const meanOf = (legs: CrossingLeg[], pick: (l: CrossingLeg) => number | null | undefined) => {
  const v = values(legs, pick);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

function Stat({ label, value, unit, hint }: { label: string; value: string; unit: string; hint?: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-[0.12em] text-ink-muted">{label}</dt>
      <dd className="mt-1.5">
        <span className="font-display text-3xl font-semibold tabular-nums tracking-tight">{value}</span>{" "}
        <span className="text-sm text-ink-muted">{unit}</span>
        {hint && <span className="block text-xs text-ink-muted">{hint}</span>}
      </dd>
    </div>
  );
}

/** Tutto ciò che dipende dall'orario di partenza scelto. Il primo render (verdetto, mappa,
 * grafici, tabella) arriva già nell'HTML del server per l'orario di default: chi cambia
 * orario ricalcola solo la traversata, senza ricaricare la pagina (seo-rotte §5). */
export default function RouteForecast({
  slug,
  checkpoints,
  initialDepartureIso,
  initialTraversata,
  slots,
  sailings,
  hasSchedule,
}: RouteForecastProps) {
  const [departureIso, setDepartureIso] = useState(initialDepartureIso);
  const [inputValue, setInputValue] = useState(toRomeInputValue(initialDepartureIso));
  const [traversata, setTraversata] = useState(initialTraversata);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const request = useRef(0);
  const cache = useRef(
    new Map<string, Traversata>(initialTraversata ? [[initialDepartureIso, initialTraversata]] : []),
  );
  // La pagina è generata fino a pochi minuti prima: le corse già partite non vanno mostrate.
  // Nel browser l'ora reale (al minuto), sul server null: nessuna differenza in idratazione.
  const nowMs = useSyncExternalStore(
    () => () => {},
    () => Math.floor(Date.now() / 60000) * 60000,
    () => null,
  );
  const upcoming = useMemo(
    () => (nowMs == null ? sailings : sailings.filter((x) => new Date(x.departure).getTime() >= nowMs)),
    [sailings, nowMs],
  );

  async function select(iso: string) {
    setDepartureIso(iso);
    setInputValue(toRomeInputValue(iso));
    const id = ++request.current;
    const cached = cache.current.get(iso);
    if (cached) {
      setTraversata(cached);
      setLoading(false);
      setFailed(false);
      return;
    }
    setLoading(true);
    setFailed(false);
    const result = await fetchTraversataClient(slug, iso);
    if (result) cache.current.set(iso, result);
    if (id !== request.current) return; // una scelta più recente ha preso il posto di questa
    setLoading(false);
    if (result) setTraversata(result);
    else setFailed(true);
  }

  useEffect(() => {
    const now = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const next = sailings.filter((x) => new Date(x.departure).getTime() >= now);
    // Se il default generato è ormai nel passato, passa alla prossima corsa (o al prossimo slot).
    if (new Date(initialDepartureIso).getTime() < now) {
      const target =
        next[0]?.departure ?? slots.find((x) => new Date(x.departure).getTime() >= now)?.departure;
      if (target) timer = setTimeout(() => void select(target), 0);
    }
    // Precarica le prossime corse: il click successivo è istantaneo.
    let cancelled = false;
    (async () => {
      for (const x of next.slice(0, 4)) {
        if (cancelled) return;
        if (cache.current.has(x.departure)) continue;
        const r = await fetchTraversataClient(slug, x.departure);
        if (r) cache.current.set(x.departure, r);
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // Solo al montaggio: è il confronto con l'ora reale del visitatore.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onInput(value: string) {
    setInputValue(value);
    const iso = romeInputToIso(value);
    if (iso) void select(iso);
  }

  const legs = traversata?.legs ?? [];
  const worst = traversata?.worst_leg ?? null;
  const complete = traversata?.complete ?? false;
  const hasAnyData = legs.some((l) => l.wave_height != null);

  return (
    <>
      <section
        aria-label="Verdetto per la partenza scelta"
        aria-busy={loading}
        className="panel rise rise-1 relative mt-8 overflow-hidden p-6 sm:p-8"
        style={
          worst && complete
            ? {
                backgroundImage: `radial-gradient(640px 260px at 88% -10%, ${comfortColor(worst.comfort_level ?? 1)}2e, transparent 70%)`,
              }
            : undefined
        }
      >
        {loading && (
          <p role="status" className="absolute right-5 top-4 text-xs text-ink-muted">
            Calcolo in corso…
          </p>
        )}
        {worst && complete ? (
          <>
            <p className="tabular text-xs uppercase tracking-[0.14em] text-ink-muted">
              Partenza {fmtDayTime(departureIso)}
              {traversata && <> · arrivo previsto {fmtTime(traversata.arrival)}</>}
            </p>
            <p className="font-display mt-3 text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
              Traversata{" "}
              <span style={{ color: comfortColor(worst.comfort_level ?? 1) }}>
                {worst.comfort_label?.toLowerCase()}
              </span>
            </p>
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-ink-muted">
              Il tratto più impegnativo è <strong className="font-medium text-ink">{worst.name}</strong>,
              intorno alle {fmtTime(worst.eta)}: onda di {fmt1(worst.wave_height)} m
              {worst.wave_peak_period != null && <> con periodo di {fmt0(worst.wave_peak_period)} s</>}
              {worst.wave_direction != null && <> da {compass(worst.wave_direction)}</>}
              {worst.douglas_label && (
                <>
                  , mare {worst.douglas_label.toLowerCase()} (grado Douglas {worst.douglas_grade})
                </>
              )}
              . Per l&apos;angolo con la rotta e la ripidezza, la nave sente un&apos;onda di{" "}
              {fmt1(worst.hs_eff)} m.
            </p>

            <div className="mt-8">
              <CrossingRibbon legs={legs} />
            </div>

            <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-border pt-6 sm:grid-cols-4">
              <Stat label="Onda massima" value={fmt1(maxOf(legs, (l) => l.wave_height))} unit="m" />
              <Stat
                label="Vento massimo"
                value={fmt0(maxOf(legs, (l) => l.wind_speed_kn))}
                unit="nodi"
                hint={`raffiche ${fmt0(maxOf(legs, (l) => l.wind_gusts_kn))}`}
              />
              <Stat label="Temperatura del mare" value={fmt1(meanOf(legs, (l) => l.sea_surface_temperature))} unit="°C" />
              <div>
                <dt className="text-xs uppercase tracking-[0.12em] text-ink-muted">Confidenza</dt>
                <dd className="mt-2">
                  {traversata?.confidence && <ConfidenceBadge confidence={traversata.confidence} />}
                </dd>
              </div>
            </dl>
            {traversata?.confidence_reason && (
              <p className="mt-4 text-sm text-ink-muted">{traversata.confidence_reason}.</p>
            )}
            {traversata?.updated_at && (
              <p className="tabular mt-2 text-xs text-ink-muted">
                Previsioni aggiornate {fmtDayTime(traversata.updated_at)} (ora italiana).
              </p>
            )}
          </>
        ) : hasAnyData ? (
          <p className="text-ink-muted">
            Per questo orario la previsione non copre tutta la traversata: i modelli arrivano a circa
            dieci giorni, e la nave attraversa la rotta in {Math.round((traversata?.duration_min ?? 0) / 60)}{" "}
            ore. Scegli una partenza più vicina.
          </p>
        ) : (
          <p className="text-ink-muted">
            Per questo orario non ci sono previsioni. I modelli guardano avanti di circa dieci
            giorni da adesso e i dati si aggiornano ogni sei ore: scegli una partenza più vicina, o
            riprova più tardi se è già dentro questo periodo.
          </p>
        )}

        <div className="mt-8 border-t border-border pt-6">
          <label className="block text-sm font-medium" htmlFor="departure">
            Cambia orario di partenza <span className="font-normal text-ink-muted">(ora italiana)</span>
          </label>
          <input
            id="departure"
            type="datetime-local"
            step={900}
            value={inputValue}
            onChange={(e) => onInput(e.target.value)}
            className="tabular mt-2 rounded-lg border border-border-strong bg-surface px-3 py-2 transition-colors hover:border-accent"
          />
          {loading && <p className="mt-2 text-sm text-ink-muted">Calcolo in corso…</p>}
          {failed && (
            <p role="alert" className="mt-2 text-sm text-status-critical">
              Non riesco a calcolare questa partenza adesso. Riprova fra qualche istante.
            </p>
          )}
        </div>
      </section>

      <section
        aria-label="Mappa della rotta"
        className="panel rise rise-2 mt-6 aspect-[4/3] overflow-hidden sm:aspect-video"
      >
        <RouteMapLoader checkpoints={checkpoints} legs={legs} />
      </section>

      {upcoming.length > 0 && (
        <section className="mt-12" aria-labelledby="corse">
          <h2 id="corse" className="text-2xl font-semibold tracking-tight">
            Corse in programma
          </h2>
          <p className="mt-2 max-w-prose text-sm text-ink-muted">
            Le partenze di linea dei prossimi giorni, con il verdetto per ciascuna. Scegline una per
            vedere il dettaglio.
          </p>
          <ul className="mt-4 grid gap-2">
            {upcoming.map((s) => {
              const selected = s.departure === departureIso;
              return (
                <li key={`${s.company}-${s.ship}-${s.departure}`}>
                  <button
                    type="button"
                    onClick={() => void select(s.departure)}
                    aria-pressed={selected}
                    className={`panel flex w-full flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3 text-left ${
                      selected ? "border-accent" : ""
                    }`}
                  >
                    <span>
                      <span className="tabular block text-sm text-ink-muted">
                        {fmtDayTime(s.departure)}
                      </span>
                      <span className="font-medium">
                        {s.company}
                        {s.ship && <span className="text-ink-muted"> · {s.ship}</span>}
                      </span>
                    </span>
                    {s.comfort_level != null ? (
                      <span className="flex items-center gap-2 text-sm">
                        <span
                          aria-hidden
                          className="inline-block h-2.5 w-2.5 rounded-full"
                          style={{ background: comfortColor(s.comfort_level) }}
                        />
                        {s.comfort_label}
                        {s.confidence && <ConfidenceBadge confidence={s.confidence} />}
                      </span>
                    ) : (
                      <span className="text-sm text-ink-muted">Previsione non ancora disponibile</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {!hasSchedule && (
        <p className="panel mt-8 p-4 text-sm text-ink-muted">
          Gli orari di linea delle compagnie su questa rotta non sono ancora inseriti: puoi
          comunque scegliere tu l&apos;orario di partenza.
        </p>
      )}

      <section className="mt-12" aria-labelledby="quando">
        <h2 id="quando" className="text-2xl font-semibold tracking-tight">
          {upcoming.length > 0 ? "Altri orari di partenza" : "Quando conviene partire"}
        </h2>
        <p className="mt-2 max-w-prose text-sm text-ink-muted">
          Una barra ogni tre ore. L&apos;altezza è l&apos;onda equivalente nel tratto peggiore della
          traversata, il colore il livello di comfort. Clicca una barra per vedere il dettaglio.
        </p>
        <div className="panel mt-4 p-4 sm:p-5">
          <DepartureWindows slots={slots} selectedIso={departureIso} onSelect={select} />
          <div className="mt-4 border-t border-border pt-3">
            <ComfortLegend />
          </div>
        </div>
      </section>

      <section className="mt-12" aria-labelledby="lungo">
        <h2 id="lungo" className="text-2xl font-semibold tracking-tight">
          Condizioni lungo la rotta
        </h2>
        <p className="mt-2 max-w-prose text-sm text-ink-muted">
          Ogni punto è calcolato per l&apos;ora in cui la nave ci passa, non per l&apos;ora di
          partenza.
        </p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <ProfileChart
            title="Altezza d'onda"
            unit="m"
            legs={legs}
            series={[{ label: "Onda significativa", values: col(legs, (l) => l.wave_height) }]}
            band={{
              min: col(legs, (l) => l.wave_height_min),
              max: col(legs, (l) => l.wave_height_max),
            }}
          />
          <ProfileChart
            title="Periodo d'onda"
            unit="s"
            legs={legs}
            series={[{ label: "Periodo di picco", values: col(legs, (l) => l.wave_peak_period) }]}
          />
          <ProfileChart
            title="Vento a 10 m"
            unit="nodi"
            legs={legs}
            decimals={0}
            series={[
              { label: "Vento", values: col(legs, (l) => l.wind_speed_kn) },
              { label: "Raffiche", values: col(legs, (l) => l.wind_gusts_kn), tone: "secondary" },
            ]}
          />
          <ProfileChart
            title="Temperatura del mare"
            unit="°C"
            legs={legs}
            zeroBased={false}
            series={[
              { label: "Superficie", values: col(legs, (l) => l.sea_surface_temperature) },
            ]}
          />
        </div>
      </section>

      <section className="mt-12" aria-labelledby="tabella">
        <h2 id="tabella" className="text-2xl font-semibold tracking-tight">
          Checkpoint, uno per uno
        </h2>
        <div className="panel mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="text-xs uppercase tracking-[0.1em] text-ink-muted">
              <tr>
                <th className="px-3 py-2 font-medium">Punto</th>
                <th className="px-3 py-2 font-medium">Passaggio</th>
                <th className="px-3 py-2 font-medium">Onda</th>
                <th className="px-3 py-2 font-medium">Periodo</th>
                <th className="px-3 py-2 font-medium">Vento</th>
                <th className="px-3 py-2 font-medium">Mare</th>
                <th className="px-3 py-2 font-medium">Douglas</th>
                <th className="px-3 py-2 font-medium">Comfort</th>
              </tr>
            </thead>
            <tbody>
              {legs.map((leg) => (
                <tr key={leg.seq} className="border-t border-border align-top">
                  <td className="px-3 py-2">
                    {leg.name}
                    <span className="tabular block text-xs text-ink-muted">
                      {fmt0(leg.cumulative_nm)} nm
                      {leg.is_approximate && " · punto approssimato"}
                    </span>
                  </td>
                  <td className="tabular px-3 py-2">{fmtTime(leg.eta)}</td>
                  <td className="tabular px-3 py-2">
                    {fmt1(leg.wave_height)} m
                    <span className="block text-xs text-ink-muted">
                      da {compass(leg.wave_direction)}
                    </span>
                  </td>
                  <td className="tabular px-3 py-2">
                    {leg.wave_peak_period == null ? "—" : `${fmt0(leg.wave_peak_period)} s`}
                  </td>
                  <td className="tabular px-3 py-2">
                    {leg.wind_speed_kn == null ? "—" : `${fmt0(leg.wind_speed_kn)} nodi`}
                    <span className="block text-xs text-ink-muted">
                      {leg.wind_gusts_kn == null ? "" : `raffiche ${fmt0(leg.wind_gusts_kn)} · `}
                      da {compass(leg.wind_direction)}
                    </span>
                  </td>
                  <td className="tabular px-3 py-2">
                    {leg.sea_surface_temperature == null
                      ? "—"
                      : `${fmt1(leg.sea_surface_temperature)} °C`}
                  </td>
                  <td className="px-3 py-2">
                    {leg.douglas_label ? `${leg.douglas_grade} · ${leg.douglas_label}` : "—"}
                  </td>
                  <td className="px-3 py-2">
                    {leg.comfort_label ? (
                      <span className="inline-flex items-center gap-2">
                        <span
                          aria-hidden
                          className="inline-block h-2.5 w-2.5 rounded-full"
                          style={{ background: comfortColor(leg.comfort_level ?? 1) }}
                        />
                        {leg.comfort_label}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-ink-muted">
          L&apos;ultimo punto è l&apos;arrivo: non ha un tratto successivo, quindi non ha un livello
          di comfort proprio.
        </p>
      </section>
    </>
  );
}
