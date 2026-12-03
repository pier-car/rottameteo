"use client";

import { useRef, useState } from "react";

import DepartureWindows from "@/components/charts/DepartureWindows";
import ProfileChart from "@/components/charts/ProfileChart";
import { ComfortLegend, ConfidenceBadge } from "@/components/ui";
import {
  fetchTraversataClient,
  type Checkpoint,
  type CrossingLeg,
  type PartenzaSlot,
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
}

const col = (legs: CrossingLeg[], pick: (l: CrossingLeg) => number | null | undefined) =>
  legs.map((l) => pick(l) ?? null);

/** Tutto ciò che dipende dall'orario di partenza scelto. Il primo render (verdetto, mappa,
 * grafici, tabella) arriva già nell'HTML del server per l'orario di default: chi cambia
 * orario ricalcola solo la traversata, senza ricaricare la pagina (seo-rotte §5). */
export default function RouteForecast({
  slug,
  checkpoints,
  initialDepartureIso,
  initialTraversata,
  slots,
}: RouteForecastProps) {
  const [departureIso, setDepartureIso] = useState(initialDepartureIso);
  const [inputValue, setInputValue] = useState(toRomeInputValue(initialDepartureIso));
  const [traversata, setTraversata] = useState(initialTraversata);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const request = useRef(0);

  async function select(iso: string) {
    setDepartureIso(iso);
    setInputValue(toRomeInputValue(iso));
    const id = ++request.current;
    setLoading(true);
    setFailed(false);
    const result = await fetchTraversataClient(slug, iso);
    if (id !== request.current) return; // una scelta più recente ha preso il posto di questa
    setLoading(false);
    if (result) setTraversata(result);
    else setFailed(true);
  }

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
        className="mt-8 rounded border border-border bg-surface-raised p-6"
      >
        {worst && complete ? (
          <>
            <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">
              Partenza {fmtDayTime(departureIso)}
              {traversata && <> · arrivo previsto {fmtTime(traversata.arrival)}</>}
            </p>
            <div className="mt-2 flex items-center gap-3">
              <span
                aria-hidden
                className="inline-block h-5 w-5 shrink-0 rounded-full"
                style={{ background: comfortColor(worst.comfort_level ?? 1) }}
              />
              <p className="text-2xl font-semibold tracking-tight">
                Traversata {worst.comfort_label?.toLowerCase()}
              </p>
            </div>
            <p className="mt-3 max-w-prose text-ink-muted">
              Il tratto più impegnativo è <strong className="text-ink">{worst.name}</strong>, intorno
              alle {fmtTime(worst.eta)}: onda di {fmt1(worst.wave_height)} m
              {worst.wave_peak_period != null && <> con periodo di {fmt0(worst.wave_peak_period)} s</>}
              {worst.wave_direction != null && <> da {compass(worst.wave_direction)}</>}
              {worst.douglas_label && (
                <>
                  , mare <em className="not-italic text-ink">{worst.douglas_label.toLowerCase()}</em>{" "}
                  (grado Douglas {worst.douglas_grade})
                </>
              )}
              . Con l&apos;angolo fra onda e rotta e la ripidezza, l&apos;onda che la nave sente
              equivale a {fmt1(worst.hs_eff)} m.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {traversata?.confidence && <ConfidenceBadge confidence={traversata.confidence} />}
              {traversata?.confidence_reason && (
                <span className="text-sm text-ink-muted">{traversata.confidence_reason}</span>
              )}
            </div>
            {traversata?.updated_at && (
              <p className="mt-3 text-xs text-ink-muted">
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

        <div className="mt-6 border-t border-border pt-5">
          <label className="block text-sm font-medium" htmlFor="departure">
            Orario di partenza <span className="font-normal text-ink-muted">(ora italiana)</span>
          </label>
          <input
            id="departure"
            type="datetime-local"
            step={900}
            value={inputValue}
            onChange={(e) => onInput(e.target.value)}
            className="tabular mt-1 rounded border border-border bg-surface px-3 py-2"
          />
          {loading && <p className="mt-2 text-sm text-ink-muted">Calcolo in corso…</p>}
          {failed && (
            <p role="alert" className="mt-2 text-sm text-status-critical">
              Non riesco a calcolare questa partenza adesso. Riprova fra qualche istante.
            </p>
          )}
        </div>
      </section>

      <section className="mt-12" aria-labelledby="quando">
        <h2 id="quando" className="text-xl font-semibold tracking-tight">
          Quando conviene partire
        </h2>
        <p className="mt-2 max-w-prose text-sm text-ink-muted">
          Una barra ogni tre ore. L&apos;altezza è l&apos;onda equivalente nel tratto peggiore della
          traversata, il colore il livello di comfort. Clicca una barra per vedere il dettaglio.
        </p>
        <div className="mt-4 rounded border border-border bg-surface-raised p-4">
          <DepartureWindows slots={slots} selectedIso={departureIso} onSelect={select} />
          <div className="mt-4 border-t border-border pt-3">
            <ComfortLegend />
          </div>
        </div>
      </section>

      <section
        aria-label="Mappa della rotta"
        className="mt-12 aspect-[4/3] overflow-hidden rounded border border-border sm:aspect-video"
      >
        <RouteMapLoader checkpoints={checkpoints} legs={legs} />
      </section>

      <section className="mt-12" aria-labelledby="lungo">
        <h2 id="lungo" className="text-xl font-semibold tracking-tight">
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
        <h2 id="tabella" className="text-xl font-semibold tracking-tight">
          Checkpoint, uno per uno
        </h2>
        <div className="mt-4 overflow-x-auto rounded border border-border">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-surface-raised text-xs uppercase tracking-wide text-ink-muted">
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
