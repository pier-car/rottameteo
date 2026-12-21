"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

import ProfileChart from "@/components/charts/ProfileChart";
import type { MapGeometry, MapVessel } from "@/components/SeaMap";
import { Icon } from "@/components/Icons";
import { WaveWindow } from "./WaveWindow";
import { crossingPath, connection } from "@/lib/forecast/board";
import { comfortColor } from "@/lib/comfort";
import type { Crossing, Leg, RouteInfo, Sailing } from "@/lib/forecast/types";
import { compass, fmtDuration, fmt0, fmt1, fmtDayTime, fmtTime, romeInputToIso, toRomeInputValue } from "@/lib/format";
import { mercator } from "@/lib/map/mercator";
import { STALE_MIN } from "@/lib/ships/match";
import type { ShipsResponse } from "@/lib/ships/types";
import { CONFIDENCE_COPY, TIPS, dayLabel, fmtKn, maxOf, meanOf, positionAt, weekSummary, worstLeg, worstSentence } from "@/lib/verdict";

import { ConfidenceBars, DirArrow, LevelChip } from "./Bits";
import LiveShips, { useShips } from "./LiveShips";
import ShareButton from "./ShareButton";

const SeaMap = dynamic(() => import("@/components/SeaMap"), { ssr: false });

function subscribeDeparture(cb: () => void) {
  window.addEventListener("popstate", cb);
  window.addEventListener("departure-change", cb);
  return () => {
    window.removeEventListener("popstate", cb);
    window.removeEventListener("departure-change", cb);
  };
}

function readDeparture() {
  return window.location.search;
}

interface RouteViewProps {
  route: Omit<RouteInfo, "checkpoints">;
  sailings: Sailing[];
  geometry: MapGeometry;
  updatedAt: string | null;
  horizonEnd: string | null;
  generated: number;
}

// Orologio al minuto: null sul server (la pagina è statica), l'ora vera nel browser.
const subscribeMinute = (cb: () => void) => {
  const id = setInterval(cb, 30_000);
  return () => clearInterval(id);
};
const minuteNow = () => Math.floor(Date.now() / 60_000) * 60_000;

export default function RouteView({ route, sailings, geometry, updatedAt, horizonEnd, generated }: RouteViewProps) {
  const nowMs = useSyncExternalStore(subscribeMinute, minuteNow, () => generated);
  const query = useSyncExternalStore(subscribeDeparture, readDeparture, () => "");
  const params = new URLSearchParams(query);
  const chosen = params.get("partenza");
  const duration = params.get("durata");
  const line = connection(route.slug)!;
  const observed = line.kind==="ais";
  const [result, setResult] = useState<{ key: string; data: Crossing | null } | null>(null);
  const [selectedLeg, setSelectedLeg] = useState<number | null>(null);
  const [invalid, setInvalid] = useState(false);
  const shipsData = useShips(observed ? route.slug : null);
  const visible = useMemo(
    () => sailings.filter(s => Date.parse(s.crossing.arrival) > nowMs), [sailings, nowMs],
  );
  const upcoming = useMemo(
    () => visible.filter(s => Date.parse(s.crossing.departure) > nowMs), [visible, nowMs],
  );
  const sailing = chosen ? visible.find(s => s.crossing.departure === chosen && (duration===null || +duration===s.crossing.duration_min)) : upcoming[0] ?? visible[0];
  const summary = useMemo(() => weekSummary(upcoming), [upcoming]);
  const custom = !!chosen && !sailing;
  const key = custom ? `${route.slug}:${chosen}:${duration}` : "";
  const requested = custom ? chosen : null;
  useEffect(() => {
    if (!requested) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ rotta: route.slug, partenza: requested });
    if (duration != null) params.set("durata",duration);
    fetch(`/api/traversata?${params}`, { signal: controller.signal })
      .then(async res => res.ok ? await res.json() as Crossing : null)
      .then(data => { if (!controller.signal.aborted) setResult({ key, data }); })
      .catch(() => { if (!controller.signal.aborted) setResult({ key, data: null }); });
    return () => controller.abort();
  }, [requested, key, route.slug, duration]);

  const crossing = sailing?.crossing ?? (custom && result?.key === key ? result.data : null);
  function choose(iso?: string, minutes?: number) {
    setSelectedLeg(null);
    setInvalid(false);
    window.history.replaceState(null, "", crossingPath(route.slug, iso, minutes));
    window.dispatchEvent(new Event("departure-change"));
  }

  const defaultStart = crossing?.departure ?? new Date(Math.ceil(generated/3600000)*3600000).toISOString();
  const ticket = (
    <details className="panel ticket group p-5 sm:p-6" open={custom || !crossing || line.simulation}>
      <summary className="cursor-pointer text-sm font-bold text-accent">{line.simulation ? "Inserisci gli orari del biglietto" : "La nave parte a un altro orario?"}</summary>
      <p className="mt-3 text-sm text-ink-muted">Usa data e ora italiane. Se lasci vuoto l’arrivo, stimiamo una durata di {fmtDuration(crossing?.duration_min ?? route.duration_min)}.</p>
      <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const iso = romeInputToIso(String(data.get("departure")));
        const arrival = String(data.get("arrival") ?? "");
        const end = arrival ? romeInputToIso(arrival) : null;
        const minutes = iso && end ? (Date.parse(end)-Date.parse(iso))/60000 : crossing?.duration_min ?? route.duration_min;
        if (!iso || (arrival && !end) || minutes<180 || minutes>1440) { setInvalid(true); return; }
        choose(iso,minutes);
      }}>
        <label>Partenza<input type="datetime-local" required name="departure" key={defaultStart}
          defaultValue={toRomeInputValue(defaultStart)}
          className="tabular rounded-lg border border-border-strong bg-surface px-2 py-2 text-ink" /></label>
        <label>Arrivo facoltativo<input type="datetime-local" name="arrival" key={crossing?.arrival}
          defaultValue={custom && crossing && duration ? toRomeInputValue(crossing.arrival) : ""}
          className="tabular rounded-lg border border-border-strong bg-surface px-2 py-2 text-ink" /></label>
        <button className="rounded-lg bg-accent px-4 py-2 font-semibold text-white">Ricalcola</button>
      </form>
      {invalid && <p role="alert" className="mt-2 text-sm text-status-serious">Verifica data, ora e cambio d’ora. La durata deve essere tra 3 e 24 ore.</p>}
      {custom && <button onClick={() => choose()} className="action mt-3">Torna alle partenze</button>}
    </details>
  );

  if (!crossing) {
    const loading = custom && result?.key !== key;
    return (
      <div className="mt-6 grid gap-4">
        <p role="status">{loading ? "Calcolo la traversata…" : custom
          ? "Orario fuori dall’intervallo o previsione non disponibile. Scegli una partenza nei prossimi sette giorni."
          : "Nessuna corsa in calendario nei prossimi sette giorni. Puoi calcolare il meteo con gli orari del biglietto."}</p>
        {!loading && ticket}
        <a className="action" href={line.source}>Verifica gli orari su {line.company}</a>
        <Link className="action" href={crossingPath(line.opposite)}>Inverti rotta</Link>
      </div>
    );
  }

  const legs = crossing.legs;
  const depMs = new Date(crossing.departure).getTime();
  const partialWind = legs.some(l=>l.wind_kn==null);
  const arrMs = new Date(crossing.arrival).getTime();
  const live = nowMs != null && nowMs >= depMs && nowMs <= arrMs;
  const vessels = live && !custom ? mapVessels(geometry, shipsData).filter(v =>
    !v.departure || v.departure === crossing.departure
  ) : [];
  const nowPos = observed && live && !custom && !shipsData?.ships.some(s => s.status === "in_port" && s.sailing_departure === crossing.departure) ? positionAt(crossing, nowMs) : null;
  // Con una nave vera sulla carta, la stima dall'orario non serve.
  const ship = shipPosition(geometry, legs, selectedLeg, vessels.length ? null : nowPos);
  const worst = worstLeg(crossing);
  const level = worst?.comfort_level ?? null;
  const isStale = updatedAt && nowMs - Date.parse(updatedAt) > 12 * 3_600_000;

  return (
    <>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-ink-muted">
        <p>{line.simulation ? "Simulazione" : observed ? "Orari abituali" : "Calendario indicativo"} · ora italiana · <a className="underline underline-offset-2" href={line.source}>Verifica su {line.company}</a></p>
        {route.opposite_slug && (
          <Link className="action" href={crossingPath(route.opposite_slug, observed || line.simulation ? crossing.departure : undefined, custom && (observed || line.simulation) ? crossing.duration_min : undefined)}>
            <Icon name="swap" size={18} /> Inverti rotta
          </Link>
        )}
      </div>
      {!observed && <p className="route-note">
        {line.simulation && <strong>{line.kind==="seasonal" ? "Linea stagionale. " : ""}Orari di esempio. Nessuna corsa confermata. </strong>}
        {line.kind==="direct" && <strong>Solo viaggi diretti, senza scalo ad Arbatax. </strong>}
        Percorso indicativo{line.kind==="seasonal" ? " a est della Corsica" : ""}. Onde ECMWF e confronto con MFWAM.
      </p>}
      {line.simulation && <div className="mt-4">{ticket}</div>}
      {isStale && <p role="status" className="mt-4 font-semibold text-status-serious">Aggiornamento in ritardo. Ultimi dati del {fmtDayTime(updatedAt)}.</p>}
      <section aria-label="Partenze" className="-mx-5 mt-4 sm:mx-0">
        <ul className="departure-tabs flex snap-x gap-2 overflow-x-auto px-5 pb-2 sm:px-0">
          {visible.map((s) => {
            const c = s.crossing;
            const w = worstLeg(c);
            const selected = !custom && s === sailing;
            const isLive = !line.simulation && nowMs != null && nowMs >= new Date(c.departure).getTime();
            return (
              <li key={c.departure} className="snap-start">
                <button
                  type="button"
                  onClick={() => choose(c.departure)}
                  aria-pressed={selected}
                  ref={node => {
                    if (node && selected && chosen) {
                      const strip = node.parentElement?.parentElement;
                      if (strip && strip.scrollWidth > strip.clientWidth) {
                        strip.scrollLeft = node.offsetLeft - strip.clientWidth / 2 + node.clientWidth / 2;
                      }
                    }
                  }}
                  className={`flex h-full w-[8rem] flex-col gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                    selected ? "border-accent bg-surface-high" : "border-border bg-surface-raised hover:border-border-strong"
                  }`}
                >
                  <span className="text-xs text-ink-muted">{isLive ? "In corso (stima)" : dayLabel(c.departure, nowMs)}</span>
                  <span className="tabular text-lg font-medium leading-none">{fmtTime(c.departure)}</span>
                  {c.complete && w ? (
                    <LevelChip level={w.comfort_level} label={w.comfort_label} />
                  ) : (
                    <span className="text-xs text-ink-muted">Previsione non pronta</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {summary && !isStale && !custom && (
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-muted">
          <span className="text-ink">
            {line.simulation ? "Scenario più tranquillo" : "Partenza più tranquilla"} · {dayLabel(summary.best.crossing.departure, nowMs)}{" "}
            {fmtTime(summary.best.crossing.departure)}
          </span>
          {" "}({worstLeg(summary.best.crossing)?.comfort_label?.toLowerCase()}, onda fino a{" "}
          {fmt1(maxOf(summary.best.crossing.legs, (l) => l.wave_height))} m).
          {summary.rough.length > 0 && (
            <>
              {" "}Comfort basso:{" "}
              {summary.rough
                .slice(0, 3)
                .map((s) => `${dayLabel(s.crossing.departure, nowMs)} ${fmtTime(s.crossing.departure)}`)
                .join(", ")}
              {summary.rough.length > 3 && ` e ${summary.rough.length === 4 ? "un’altra" : `altre ${summary.rough.length - 3}`}`}.
            </>
          )}
        </p>
      )}



      <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
          {/* Verdetto */}
          <section
            aria-label="Verdetto della traversata"
            className="panel verdict relative min-w-0 overflow-hidden p-5 sm:p-7 lg:col-start-1"
            style={
              crossing.complete && level != null
                ? { backgroundImage: `radial-gradient(520px 220px at 100% 0%, ${comfortColor(level)}26, transparent 70%)` }
                : undefined
            }
          >
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
              {live && !custom && !line.simulation && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" /> {vessels.length ? "Segnale AIS" : "In viaggio secondo l’orario"}
                </span>
              )}
              <span className="tabular">
                {fmtDayTime(crossing.departure)} → {fmtDayTime(crossing.arrival)}
              </span>
              {!custom && sailing && <span>{sailing.companies.join(" · ")}</span>}
              {custom && <span>orario scelto da te</span>}
            </p>

            {crossing.complete && worst ? (
              <>
                <h2 className="font-display mt-3 text-[clamp(1.72rem,8vw,3.4rem)] font-extrabold leading-tight tracking-tight">
                  <span className="sr-only">Traversata </span>
                  <span style={{ color: comfortColor(level ?? 1) }}>{worst.comfort_label}</span>
                </h2>
                <p className="mt-2 font-semibold">Mare {worst.douglas_label?.toLowerCase()} (Douglas {worst.douglas_grade}) nel punto meno confortevole</p>
                <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink">{worstSentence(crossing)}</p>
                <div className="mt-4">
                  <ShareButton
                    title={`Meteo traghetto ${route.name}`}
                    text={`${line.simulation || custom ? "Simulazione · " : ""}${route.name}, ${fmtDayTime(crossing.departure)} · ${worst.comfort_label}. Onda significativa fino a ${fmt1(maxOf(legs, l=>l.wave_height))} m. Tratto meno confortevole verso le ${fmtTime(worst.eta)}. ${observed ? "" : "Percorso indicativo. "}Apri la previsione aggiornata.`}
                    key={crossing.departure+":"+crossing.duration_min}
                    path={crossingPath(route.slug, crossing.departure, custom ? crossing.duration_min : undefined)}
                  />
                </div>
                {level != null && <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-muted">{TIPS[level]}</p>}

                <dl className="mt-6 grid grid-cols-3 gap-3 border-t border-border pt-5">
                  <Stat label="Onda max" value={fmt1(maxOf(legs, (l) => l.wave_height))} unit="m" />
                  <Stat
                    label={partialWind ? "Vento · dati parziali" : "Vento max"}
                    value={fmtKn(maxOf(legs, (l) => l.wind_kn))}
                    unit="nodi"
                    hint={`raffiche ${fmtKn(maxOf(legs, (l) => l.gusts_kn))} kn`}
                  />
                  {observed ? <Stat label="Temperatura media del mare" value={fmt1(meanOf(legs, (l) => l.sea_temperature))} unit="°C" />
                    : <Stat label="Periodo nel tratto critico" value={fmt1(worst.wave_period)} unit="s" />}
                </dl>

                <WaveWindow crossing={crossing} />
                {worst.approx_km != null && <p className="mt-4 text-sm text-ink-muted">
                  Nel punto meno confortevole la cella di riferimento dista circa {fmt0(worst.approx_km)} km.
                </p>}
                {crossing.confidence && (
                  <p className="mt-5 flex items-start gap-2.5 text-sm">
                    <span className="mt-1">
                      <ConfidenceBars confidence={crossing.confidence} />
                    </span>
                    <span>
                      {CONFIDENCE_COPY[crossing.confidence].title}
                      {crossing.confidence_reason && (
                        <span className="block text-xs text-ink-muted">{crossing.confidence_reason}.</span>
                      )}
                    </span>
                  </p>
                )}
              </>
            ) : (
              <p className="mt-4 max-w-xl leading-relaxed text-ink-muted">
                Per questo orario i dati sono incompleti
                {horizonEnd && <> (i modelli arrivano fino a {fmtDayTime(horizonEnd)})</>}. Controlla di nuovo più vicino alla partenza.
              </p>
            )}
          </section>

        {/* Carta: subito dopo il verdetto su telefono, fissa a destra su schermo largo. */}
          <section aria-label="Carta della rotta" className="panel overflow-hidden lg:sticky lg:top-20 lg:col-start-2 lg:row-span-4 lg:row-start-1">
            <div className="w-full bg-[#081520]" style={{aspectRatio: geometry.width+"/"+geometry.height}}>
              <SeaMap
                geometry={geometry}
                legs={legs}
                origin={route.origin}
                destination={route.destination}
                selected={selectedLeg}
                onSelect={(i) => setSelectedLeg(selectedLeg === i ? null : i)}
                ship={ship}
                vessels={vessels}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2.5 text-xs text-ink-muted">
              <span>
                {selectedLeg != null
                  ? `${legs[selectedLeg].name}: passaggio alle ${fmtTime(legs[selectedLeg].eta)}`
                  : vessels.length
                    ? vessels.some(v => v.lastFix) ? "▲ posizione stimata dall’ultimo segnale AIS" : "▲ posizione da AIS"
                    : nowPos
                    ? "▲ posizione stimata dall'orario di partenza"
                    : "Tocca un punto per l'orario di passaggio"}
              </span>
              <span className="inline-flex items-center gap-1">
                <DirArrow from={0} /> verso delle onde
              </span>
            </div>
          </section>

          {!line.simulation && <div className="min-w-0 lg:col-start-1">
            {ticket}
            {observed && <LiveShips data={shipsData} origin={route.origin} destination={route.destination} />}
          </div>}
          {/* Ora per ora */}
          <section aria-labelledby="ora-per-ora" className="panel min-w-0 overflow-hidden lg:col-start-1">
            <div className="flex items-baseline justify-between px-5 pt-5 sm:px-6">
              <h2 id="ora-per-ora" className="text-lg font-semibold tracking-tight">
                Punti di passaggio
              </h2>
              <span className="text-xs text-ink-muted">onda · vento · comfort</span>
            </div>
            <ol className="mt-3">
              {legs.map((leg, i) => {
                const isWorst = i === crossing.worst_index && (level ?? 0) >= 2;
                const isNow = !vessels.length && nowPos?.index === i;
                return (
                  <li key={leg.name}>
                    <button
                      type="button"
                      onClick={() => setSelectedLeg(selectedLeg === i ? null : i)}
                      aria-pressed={selectedLeg === i}
                      className={`grid w-full grid-cols-[3.4rem_minmax(0,1fr)_auto] items-center gap-x-3 border-t border-border/70 px-5 py-3 text-left transition-colors sm:px-6 ${
                        selectedLeg === i ? "bg-surface-high" : "hover:bg-surface-high/50"
                      }`}
                    >
                      <span className="tabular text-sm">{fmtTime(leg.eta)}</span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">
                          {i === 0 ? `Partenza · ${route.origin}` : i === legs.length - 1 ? `Arrivo · ${route.destination}` : leg.name}
                        </span>
                        <span className="tabular mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-ink-muted">
                          <span className="inline-flex items-center gap-1">
                            <DirArrow from={leg.wave_direction} /> {fmt1(leg.wave_height)} m
                            {leg.wave_period != null && <> · {fmt0(leg.wave_period)} s</>}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <DirArrow from={leg.wind_direction} /> {fmtKn(leg.wind_kn)} kn
                            {leg.wind_direction != null && <> da {compass(leg.wind_direction)}</>}
                          </span>
                          {leg.approx_km != null && <span>Dato indicativo · cella di riferimento a circa {fmt0(leg.approx_km)} km</span>}
                          {isNow && <span className="text-accent">● la nave è qui ora (stima)</span>}
                          {isWorst && <span className="text-ink">▲ comfort minimo</span>}
                        </span>
                      </span>
                      <LevelChip level={leg.comfort_level} label={leg.comfort_label} />
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>

          <details className="panel group min-w-0 p-5 sm:p-6 lg:col-start-1">
            <summary className="cursor-pointer list-none text-sm font-medium">
              <span className="text-accent group-open:hidden">＋</span>
              <span className="hidden text-accent group-open:inline">－</span> Grafici lungo la rotta
            </summary>
            <div className="mt-4 grid gap-4">
              <ProfileChart
                title="Altezza d'onda"
                unit="m"
                legs={legs}
                series={[{ label: "Onda", values: legs.map((l) => l.wave_height) }]}
                band={{ min: legs.map((l) => l.wave_height_min), max: legs.map((l) => l.wave_height_max) }}
              />
              <ProfileChart
                title="Vento"
                unit="nodi"
                legs={legs}
                decimals={0}
                series={[
                  { label: "Vento", values: legs.map((l) => l.wind_kn) },
                  { label: "Raffiche", values: legs.map((l) => l.gusts_kn), tone: "secondary" },
                ]}
              />
            </div>
          </details>
      </div>

      {updatedAt && (
        <p className="mt-6 text-xs text-ink-muted">
          {observed ? "Previsioni aggiornate" : "Dati acquisiti"} {fmtDayTime(updatedAt)} · {route.distance_nm.toLocaleString("it-IT")} miglia, durata
          considerata {fmtDuration(crossing.duration_min)}.
        </p>
      )}
    </>
  );
}

function Stat({ label, value, unit, hint }: { label: string; value: string; unit: string; hint?: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="mt-1">
        <span className="font-display text-2xl font-semibold tabular-nums sm:text-3xl">{value}</span>{" "}
        <span className="text-xs text-ink-muted">{unit}</span>
        {hint && <span className="block text-xs text-ink-muted">{hint}</span>}
      </dd>
    </div>
  );
}

function shipPosition(
  geometry: MapGeometry,
  legs: Leg[],
  selected: number | null,
  nowPos: { index: number; fraction: number } | null,
) {
  const pts = geometry.points;
  const headingTo = (i: number) => {
    const a = pts[Math.min(i, pts.length - 2)];
    const b = pts[Math.min(i, pts.length - 2) + 1];
    return (Math.atan2(b[0] - a[0], -(b[1] - a[1])) * 180) / Math.PI;
  };
  if (selected != null) {
    return { x: pts[selected][0], y: pts[selected][1], heading: headingTo(selected), live: false };
  }
  if (nowPos && legs.length) {
    const a = pts[nowPos.index];
    const b = pts[Math.min(nowPos.index + 1, pts.length - 1)];
    return {
      x: a[0] + (b[0] - a[0]) * nowPos.fraction,
      y: a[1] + (b[1] - a[1]) * nowPos.fraction,
      heading: headingTo(nowPos.index),
      live: true,
    };
  }
  return null;
}

/** Navi in navigazione → coordinate della carta, con la scia e l'eventuale ultima posizione
 * ricevuta quando quella mostrata è stimata. */
function mapVessels(geometry: MapGeometry, data: ShipsResponse | null): (MapVessel & { departure: string | null })[] {
  if (!data) return [];
  const p = (lon: number, lat: number) => mercator(geometry.projection, lon, lat);
  return data.ships
    .filter((s) => s.status === "underway")
    .map((s) => {
      const [x, y] = p(s.est_lon, s.est_lat);
      const stale = s.age_min >= STALE_MIN;
      const trail = s.track.map(([lon, lat]) => p(lon, lat));
      if (!stale) trail.push([x, y]);
      return {
        key: String(s.mmsi),
        departure: s.sailing_departure,
        label: s.name ?? "Nave",
        x,
        y,
        heading: s.heading ?? s.cog ?? 0,
        trail,
        lastFix: stale ? p(s.lon, s.lat) : null,
      };
    });
}
