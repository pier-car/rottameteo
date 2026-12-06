"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";

import ProfileChart from "@/components/charts/ProfileChart";
import SeaMap, { type MapGeometry, type MapVessel } from "@/components/SeaMap";
import { comfortColor } from "@/lib/comfort";
import type { Crossing, Leg, RouteInfo, Sailing } from "@/lib/forecast/types";
import { compass, fmt0, fmt1, fmtDayTime, fmtTime, romeInputToIso, toRomeInputValue } from "@/lib/format";
import { mercator } from "@/lib/map/mercator";
import { STALE_MIN } from "@/lib/ships/match";
import type { ShipsResponse } from "@/lib/ships/types";
import { CONFIDENCE_COPY, TIPS, dayLabel, fmtKn, maxOf, meanOf, positionAt, weekSummary, worstLeg, worstSentence } from "@/lib/verdict";

import { ConfidenceBars, DirArrow, LevelChip } from "./Bits";
import LiveShips, { useShips } from "./LiveShips";
import ShareButton from "./ShareButton";

interface RouteViewProps {
  route: Omit<RouteInfo, "checkpoints">;
  sailings: Sailing[];
  geometry: MapGeometry;
  updatedAt: string | null;
  horizonEnd: string | null;
}

// Orologio al minuto: null sul server (la pagina è statica), l'ora vera nel browser.
const subscribeMinute = (cb: () => void) => {
  const id = setInterval(cb, 30_000);
  return () => clearInterval(id);
};
const minuteNow = () => Math.floor(Date.now() / 60_000) * 60_000;

export default function RouteView({ route, sailings, geometry, updatedAt, horizonEnd }: RouteViewProps) {
  const nowMs = useSyncExternalStore(subscribeMinute, minuteNow, () => null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [custom, setCustom] = useState<Crossing | null>(null);
  const [selectedLeg, setSelectedLeg] = useState<number | null>(null);
  const [customValue, setCustomValue] = useState("");
  const [customState, setCustomState] = useState<"idle" | "loading" | "error">("idle");
  const request = useRef(0);
  const shipsData = useShips(route.slug);
  const vessels = useMemo(() => mapVessels(geometry, shipsData), [geometry, shipsData]);

  // Le corse già arrivate spariscono; quella in navigazione resta, ed è la prima.
  const visible = useMemo(
    () => (nowMs == null ? sailings : sailings.filter((s) => new Date(s.crossing.arrival).getTime() > nowMs)),
    [sailings, nowMs],
  );
  const sailing = visible.find((s) => s.crossing.departure === chosen) ?? visible[0] ?? null;
  const crossing = custom ?? sailing?.crossing ?? null;
  const summary = useMemo(() => weekSummary(visible), [visible]);

  function choose(iso: string) {
    request.current++;
    setChosen(iso);
    setCustom(null);
    setCustomState("idle");
    setSelectedLeg(null);
  }

  async function loadCustom(value: string) {
    setCustomValue(value);
    const iso = romeInputToIso(value);
    if (!iso) return;
    const id = ++request.current;
    setCustomState("loading");
    try {
      const res = await fetch(`/api/traversata?rotta=${route.slug}&partenza=${encodeURIComponent(iso)}`);
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as Crossing;
      if (id !== request.current) return;
      setCustom(data);
      setSelectedLeg(null);
      setCustomState("idle");
    } catch {
      if (id === request.current) setCustomState("error");
    }
  }

  if (!crossing) {
    return (
      <p className="panel mt-8 p-6 text-ink-muted">
        Nessuna partenza in programma nei prossimi giorni, o previsioni non ancora disponibili.
      </p>
    );
  }

  const legs = crossing.legs;
  const depMs = new Date(crossing.departure).getTime();
  const arrMs = new Date(crossing.arrival).getTime();
  const live = nowMs != null && nowMs >= depMs && nowMs <= arrMs;
  const nowPos = live ? positionAt(crossing, nowMs) : null;
  // Con una nave vera sulla carta, la stima dall'orario non serve.
  const ship = shipPosition(geometry, legs, selectedLeg, vessels.length ? null : nowPos);
  const worst = worstLeg(crossing);
  const level = worst?.comfort_level ?? null;

  return (
    <>
      {/* Partenze di linea: si sceglie la corsa, non un orario a caso. */}
      <section aria-label="Partenze" className="-mx-5 mt-6 sm:mx-0">
        <ul className="flex snap-x gap-2 overflow-x-auto px-5 pb-2 sm:flex-wrap sm:px-0">
          {visible.map((s) => {
            const c = s.crossing;
            const w = worstLeg(c);
            const selected = !custom && s === sailing;
            const isLive = nowMs != null && nowMs >= new Date(c.departure).getTime();
            return (
              <li key={c.departure} className="snap-start">
                <button
                  type="button"
                  onClick={() => choose(c.departure)}
                  aria-pressed={selected}
                  className={`flex w-[7.5rem] flex-col gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                    selected ? "border-accent bg-surface-high" : "border-border bg-surface-raised hover:border-border-strong"
                  }`}
                >
                  <span className="text-xs text-ink-muted">{isLive ? "In navigazione" : dayLabel(c.departure, nowMs)}</span>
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

      {summary && !custom && (
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-muted">
          <span className="text-ink">
            Partenza migliore dei prossimi giorni: {dayLabel(summary.best.crossing.departure, nowMs)}{" "}
            {fmtTime(summary.best.crossing.departure)}
          </span>
          {" "}({worstLeg(summary.best.crossing)?.comfort_label?.toLowerCase()}, onda fino a{" "}
          {fmt1(maxOf(summary.best.crossing.legs, (l) => l.wave_height))} m).
          {summary.rough.length > 0 && (
            <>
              {" "}Da evitare:{" "}
              {summary.rough
                .slice(0, 3)
                .map((s) => `${dayLabel(s.crossing.departure, nowMs)} ${fmtTime(s.crossing.departure)}`)
                .join(", ")}
              {summary.rough.length > 3 && ` e altre ${summary.rough.length - 3}`}.
            </>
          )}
        </p>
      )}

      <LiveShips data={shipsData} origin={route.origin} destination={route.destination} />

      <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
          {/* Verdetto */}
          <section
            aria-label="Verdetto della traversata"
            className="panel relative min-w-0 overflow-hidden p-5 sm:p-7 lg:col-start-1"
            style={
              crossing.complete && level != null
                ? { backgroundImage: `radial-gradient(520px 220px at 100% 0%, ${comfortColor(level)}26, transparent 70%)` }
                : undefined
            }
          >
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
              {live && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" /> In navigazione
                </span>
              )}
              <span className="tabular">
                {fmtDayTime(crossing.departure)} → {fmtTime(crossing.arrival)}
              </span>
              {!custom && sailing && <span>{sailing.companies.join(" · ")}</span>}
              {custom && <span>orario scelto da te</span>}
            </p>

            {crossing.complete && worst ? (
              <>
                <h2 className="font-display mt-3 text-[2.6rem] font-semibold leading-[1.02] tracking-tight sm:text-6xl">
                  <span className="sr-only">Traversata </span>
                  <span style={{ color: comfortColor(level ?? 1) }}>{worst.comfort_label}</span>
                </h2>
                <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink">{worstSentence(crossing)}</p>
                <div className="mt-4">
                  <ShareButton
                    title={`Meteo traghetto ${route.name}`}
                    text={`${route.name}, ${dayLabel(crossing.departure, nowMs)} ${fmtTime(crossing.departure)}: ${worst.comfort_label}. Onda fino a ${fmt1(maxOf(legs, (l) => l.wave_height))} m, vento fino a ${fmtKn(maxOf(legs, (l) => l.wind_kn))} nodi.`}
                    path={`/rotte/${route.slug}`}
                  />
                </div>
                {level != null && <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-muted">{TIPS[level]}</p>}

                <dl className="mt-6 grid grid-cols-3 gap-3 border-t border-border pt-5">
                  <Stat label="Onda max" value={fmt1(maxOf(legs, (l) => l.wave_height))} unit="m" />
                  <Stat
                    label="Vento max"
                    value={fmtKn(maxOf(legs, (l) => l.wind_kn))}
                    unit="nodi"
                    hint={`raffiche ${fmtKn(maxOf(legs, (l) => l.gusts_kn))}`}
                  />
                  <Stat label="Mare" value={fmt1(meanOf(legs, (l) => l.sea_temperature))} unit="°C" />
                </dl>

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
                Per questa partenza la previsione non copre ancora tutta la traversata
                {horizonEnd && <> (i modelli arrivano fino a {fmtDayTime(horizonEnd)})</>}. Torna a controllare nei
                prossimi giorni.
              </p>
            )}
          </section>

        {/* Carta: subito dopo il verdetto su telefono, fissa a destra su schermo largo. */}
          <section aria-label="Carta della rotta" className="panel overflow-hidden lg:sticky lg:top-20 lg:col-start-2 lg:row-span-4 lg:row-start-1">
            <div className="aspect-[4/5] max-h-[70vh] w-full lg:max-h-none">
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
                    ? "▲ posizione reale della nave (AIS)"
                    : live
                    ? "▲ posizione stimata dall'orario di partenza"
                    : "Tocca un punto per l'orario di passaggio"}
              </span>
              <span className="inline-flex items-center gap-1">
                <DirArrow from={0} /> verso delle onde
              </span>
            </div>
          </section>

          {/* Ora per ora */}
          <section aria-labelledby="ora-per-ora" className="panel min-w-0 overflow-hidden lg:col-start-1">
            <div className="flex items-baseline justify-between px-5 pt-5 sm:px-6">
              <h2 id="ora-per-ora" className="text-lg font-semibold tracking-tight">
                Ora per ora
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
                          {isNow && <span className="text-accent">● la nave è qui ora (stima)</span>}
                          {isWorst && <span className="text-ink">▲ tratto più mosso</span>}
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
            <summary className="cursor-pointer list-none text-sm font-medium marker:hidden">
              <span className="text-accent group-open:hidden">＋</span>
              <span className="hidden text-accent group-open:inline">－</span> La nave parte a un altro orario?
            </summary>
            <p className="mt-3 text-sm text-ink-muted">
              Inserisci l&apos;orario reale di partenza (ora italiana): la previsione si ricalcola sull&apos;orario di passaggio
              in ogni punto.
            </p>
            <input
              type="datetime-local"
              value={customValue || toRomeInputValue(crossing.departure)}
              onChange={(e) => void loadCustom(e.target.value)}
              className="tabular mt-3 rounded-lg border border-border-strong bg-surface px-3 py-2 text-ink"
              aria-label="Orario di partenza"
            />
            {customState === "loading" && <p className="mt-2 text-sm text-ink-muted">Calcolo in corso…</p>}
            {customState === "error" && <p className="mt-2 text-sm text-status-serious">Calcolo non riuscito, riprova.</p>}
            {custom && (
              <button type="button" onClick={() => sailing && choose(sailing.crossing.departure)} className="mt-3 block text-sm text-accent underline underline-offset-2">
                Torna alla corsa di linea
              </button>
            )}
          </details>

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
          Previsioni aggiornate {fmtDayTime(updatedAt)} · {route.distance_nm.toLocaleString("it-IT")} miglia, durata
          considerata {Math.round(crossing.duration_min / 60)} ore.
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
function mapVessels(geometry: MapGeometry, data: ShipsResponse | null): MapVessel[] {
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
        label: s.name ?? "Nave",
        x,
        y,
        heading: s.heading ?? s.cog ?? 0,
        trail,
        lastFix: stale ? p(s.lon, s.lat) : null,
      };
    });
}
