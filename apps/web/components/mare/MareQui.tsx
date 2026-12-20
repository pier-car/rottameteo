"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { Icon } from "@/components/Icons";
import { credits as parseCredits } from "@/components/forecast/LiveShips";
import { comfortColor } from "@/lib/comfort";
import { douglasGrade, douglasLabel } from "@/lib/forecast/comfort";
import { compass, dayKey, fmt0, fmt1, fmtDay, fmtDayTime, fmtTime } from "@/lib/format";
import { ALL_PLACES, PLACE_GROUPS } from "@/lib/mare/places";
import { beaufort, BOAT_PROFILES, bestWindow, seaLevel, snap, withinLimits } from "@/lib/mare/scale";
import type { MareResponse } from "@/lib/server/mare";

type Where =
  | { kind: "place"; id: string }
  | { kind: "gps"; lat: number; lon: number }
  | { kind: "boat"; lat: number; lon: number; name: string | null; seen: string };

interface BoatFound {
  found: true;
  name: string | null;
  lat: number;
  lon: number;
  seen: string;
  attribution: string[];
}

const STORE = "mare-qui";

function coords(w: Where): { lat: number; lon: number } {
  if (w.kind === "place") {
    const p = ALL_PLACES.find((x) => x.id === w.id) ?? ALL_PLACES[0];
    return { lat: p.lat, lon: p.lon };
  }
  return { lat: snap(w.lat), lon: snap(w.lon) };
}

function whereLabel(w: Where): string {
  if (w.kind === "place") return `vicino a ${ALL_PLACES.find((x) => x.id === w.id)?.name ?? ""}`;
  if (w.kind === "boat") return w.name ? `dove si trova ${w.name}` : "dove si trova la tua barca";
  return "dove sei";
}

const STORE_EVENT = "mare-qui-change";

function subscribeStore(cb: () => void) {
  window.addEventListener(STORE_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(STORE_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

interface Saved {
  placeId?: string;
  boatId?: string;
  mmsi?: string;
}

function save(patch: Saved) {
  try {
    const prev = JSON.parse(localStorage.getItem(STORE) ?? "{}");
    localStorage.setItem(STORE, JSON.stringify({ ...prev, ...patch }));
    window.dispatchEvent(new Event(STORE_EVENT));
  } catch {}
}

export default function MareQui() {
  // Ultima scelta (porto, tipo di barca, MMSI) dal telefono: al ritorno si riparte da lì.
  const raw = useSyncExternalStore(
    subscribeStore,
    () => { try { return localStorage.getItem(STORE); } catch { return null; } },
    () => null,
  );
  const saved = useMemo<Saved>(() => {
    try {
      const value = raw && JSON.parse(raw);
      return value && typeof value === "object" ? value : {};
    } catch {
      return {};
    }
  }, [raw]);

  const [picked, setPicked] = useState<Where | null>(null);
  const where: Where =
    picked ??
    (saved.placeId && ALL_PLACES.some((p) => p.id === saved.placeId)
      ? { kind: "place", id: saved.placeId }
      : { kind: "place", id: "porto-torres" });
  const request = useRef(0);
  const [pickedProfile, setProfile] = useState<string | null>(null);
  const [attempt, retry] = useState(0);
  const boatId = pickedProfile ?? saved.boatId ?? "media";
  const [typedMmsi, setMmsi] = useState<string | null>(null);
  const mmsi = typedMmsi ?? saved.mmsi ?? "";

  const [result, setResult] = useState<{ key: string; data: MareResponse | null }>({ key: "", data: null });
  const [note, setNote] = useState<string | null>(null);
  const [boatBusy, setBoatBusy] = useState(false);
  const [credits, setCredits] = useState<string[]>([]);

  const { lat, lon } = coords(where);
  const key = `${lat},${lon},${attempt}`;
  function setWhere(next: Where) {
    request.current++;
    setBoatBusy(false);
    setNote(null);
    setPicked(next);
  }
  useEffect(() => {
    const refresh = () => { if (!document.hidden) retry(n => n + 1); };
    const timer = setInterval(refresh, 15 * 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, []);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/api/mare?lat=${lat}&lon=${lon}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<MareResponse>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => !ctrl.signal.aborted && setResult({ key, data: d }))
      .catch((e) => {
        if (e.name !== "AbortError") setResult({ key, data: null });
      });
    return () => ctrl.abort();
  }, [key, lat, lon]);
  const data = result.key === key ? result.data : null;
  const state: "idle" | "loading" | "error" = result.key === key ? (data ? "idle" : "error") : "loading";

  const locate = () => {
    setNote(null);
    if (!navigator.geolocation) return setNote("Il telefono non fornisce la posizione: scegli un porto dall'elenco.");
    const token = ++request.current;
    setBoatBusy(false);
    setNote("Cerco la posizione…");
    navigator.geolocation.getCurrentPosition(
      (p) => token === request.current && setWhere({ kind: "gps", lat: p.coords.latitude, lon: p.coords.longitude }),
      () => token === request.current && setNote("Posizione non disponibile: scegli un porto dall'elenco."),
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 300_000 },
    );
  };

  const findBoat = async () => {
    setNote(null);
    const id = mmsi.replace(/\s/g, "");
    if (!/^\d{9}$/.test(id)) return setNote("L'MMSI ha 9 cifre (lo trovi sulla radio VHF/DSC o sul certificato di stazione).");
    const token = ++request.current;
    setBoatBusy(true);
    try {
      const r = await fetch(`/api/barca?mmsi=${id}`);
      const d = (await r.json()) as BoatFound | { found: false };
      if (token !== request.current) return;
      if (!r.ok) throw new Error("AIS non disponibile");
      if (!d.found) {
        setNote(
          "Nessun segnale AIS recente da questa barca. I ricevitori a terra non coprono tutto il mare, e la barca deve avere l'AIS acceso: usa l'elenco dei porti o la tua posizione.",
        );
      } else {
        setWhere({ kind: "boat", lat: d.lat, lon: d.lon, name: d.name, seen: d.seen });
        setCredits(d.attribution);
        save({ mmsi: id });
      }
    } catch {
      if (token === request.current) setNote("Servizio AIS non disponibile. Riprova fra poco.");
    } finally {
      if (token === request.current) setBoatBusy(false);
    }
  };

  const profile = BOAT_PROFILES.find((b) => b.id === boatId) ?? BOAT_PROFILES[1];
  const window = useMemo(() => (data ? bestWindow(data.hours, profile) : null), [data, profile]);
  const now = data?.hours[0];

  return (
    <div className="mt-8">
      <section aria-labelledby="dove" className="panel p-5 sm:p-6">
        <h2 id="dove" className="text-lg font-semibold tracking-tight">
          Dove?
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="text-ink-muted">Un porto o un approdo</span>
            <select
              value={where.kind === "place" ? where.id : ""}
              onChange={(e) => {
                if (!e.target.value) return;
                setWhere({ kind: "place", id: e.target.value });
                save({ placeId: e.target.value });
              }}
              className="mt-1 block w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-ink"
            >
              {where.kind !== "place" && <option value="">— {whereLabel(where)} —</option>}
              {PLACE_GROUPS.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.places.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="text-ink-muted">Che barca hai?</span>
            <select
              value={boatId}
              onChange={(e) => {
                setProfile(e.target.value);
                save({ boatId: e.target.value });
              }}
              className="mt-1 block w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-ink"
            >
              {BOAT_PROFILES.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label} ({b.hint})
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={locate}
            className="rounded-lg bg-accent px-4 py-2.5 text-sm font-bold text-white"
          >
            <span className="inline-flex items-center gap-2"><Icon name="locate" size={17} /> Usa la mia posizione</span>
          </button>
          <span className="text-xs text-ink-muted">
            La posizione resta sul tuo telefono: al server arriva solo un punto arrotondato a qualche km.
          </span>
        </div>

        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-ink-muted">Trova la mia barca dall&apos;AIS (MMSI)</summary>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <input
              inputMode="numeric"
              autoComplete="off"
              placeholder="MMSI a 9 cifre"
              value={mmsi}
              onChange={(e) => setMmsi(e.target.value.replace(/[^\d\s]/g, "").slice(0, 11))}
              className="tabular w-44 rounded-lg border border-border bg-surface px-3 py-2.5"
              aria-label="MMSI della barca"
            />
            <button
              type="button"
              disabled={boatBusy}
              onClick={findBoat}
              className="rounded-lg border border-border-strong px-4 py-2.5 font-medium hover:bg-surface disabled:opacity-50"
            >
              {boatBusy ? "Cerco…" : "Cerca"}
            </button>
          </div>
          <p className="mt-2 text-xs text-ink-muted">
            Funziona se la barca trasmette l&apos;AIS ed è in vista di un ricevitore a terra. Si cerca una barca per volta,
            solo per numero.
          </p>
        </details>
        {note && (
          <p role="status" className="mt-3 text-sm text-status-warning">
            {note}
          </p>
        )}
      </section>

      {state === "error" && !data && (
        <p className="panel mt-5 p-5 text-ink-muted">Previsione non disponibile per questo punto. <button className="action" onClick={() => retry(n => n + 1)}>Riprova</button></p>
      )}
      {state === "loading" && !data && <p className="mt-5 text-ink-muted">Carico la previsione…</p>}

      {data && now && (
        <div className={state === "loading" ? "opacity-60 transition-opacity" : "transition-opacity"}>
          <section aria-labelledby="adesso" className="panel mt-5 p-5 sm:p-6">
            <h2 id="adesso" className="text-lg font-semibold tracking-tight">
              Previsione {whereLabel(where)}
            </h2>
            <p className="mt-1 text-sm text-ink-muted">Ora di riferimento · {fmtDayTime(now.t)} (Italia)</p>
            {where.kind === "boat" && (
              <p className="mt-1 text-xs text-ink-muted">
                Ultima posizione AIS della barca del {fmtDayTime(where.seen)}.
                {credits.length > 0 && <> Dati AIS: {parseCredits(credits).map((c) => c.name).join(", ")}.</>}
              </p>
            )}
            {!data.has_waves ? (
              <p className="mt-3 text-sm text-ink-muted">
                Dati delle onde non disponibili in questo punto.
              </p>
            ) : (
              data.distance_km != null &&
              data.distance_km >= 1 && (
                <p className="mt-1 text-xs text-ink-muted">
                  Onde del punto in mare più vicino, a circa {data.distance_km} km.
                </p>
              )
            )}
            {now.wind == null && <p className="mt-2 text-sm text-ink-muted">Vento non disponibile per quest’ora.</p>}
            {now.hs == null && data.has_waves && <p className="mt-2 text-sm text-ink-muted">Onde non disponibili per quest’ora.</p>}
            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              {now.hs != null && (
                <div>
                  <dt className="text-xs text-ink-muted">Onda</dt>
                  <dd className="mt-1">
                    <span
                      className="font-display text-4xl font-semibold tabular-nums tracking-tight"
                      style={{ color: comfortColor(seaLevel(now.hs)) }}
                    >
                      {fmt1(now.hs)} m
                    </span>
                    <span className="mt-1 block text-sm text-ink-muted">
                      {douglasLabel(douglasGrade(now.hs))} (Douglas {douglasGrade(now.hs)})
                      {now.tp != null && <> · periodo {fmt0(now.tp)} s</>}
                      {now.wave_dir != null && <> · da {compass(now.wave_dir)}</>}
                    </span>
                  </dd>
                </div>
              )}
              {now.wind != null && (
                <div>
                  <dt className="text-xs text-ink-muted">Vento</dt>
                  <dd className="mt-1">
                    <span className="font-display text-4xl font-semibold tabular-nums tracking-tight">
                      {fmt0(now.wind)} nodi
                    </span>
                    <span className="mt-1 block text-sm text-ink-muted">
                      {beaufort(now.wind).name} (forza {beaufort(now.wind).force})
                      {now.gust != null && <> · raffiche {fmt0(now.gust)}</>}
                      {now.wind_dir != null && <> · da {compass(now.wind_dir)}</>}
                    </span>
                  </dd>
                </div>
              )}
            </dl>
          </section>

          <section aria-labelledby="finestra" className="panel mt-5 p-5 sm:p-6">
            <h2 id="finestra" className="text-lg font-semibold tracking-tight">
              Intervallo entro le soglie
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Per {profile.label.toLowerCase()}: onda fino a {fmt1(profile.maxHs)} m e raffiche fino a {profile.maxWind} nodi.
              Sono soglie indicative di comfort. Verifica gli avvisi ufficiali e valuta barca ed equipaggio.
            </p>
            {window ? (
              <p className="mt-3 text-lg">
                <span className="font-semibold">
                  {fmtDayTime(window.from)} – {fmtDayTime(new Date(Date.parse(window.to) + 3_600_000).toISOString())}
                </span>
                <span className="block text-sm text-ink-muted">
                  {window.hours} ore consecutive entro le soglie (onda al massimo {fmt1(window.maxHs)} m, raffiche al massimo{" "}
                  {fmt0(window.maxWind)} nodi).
                </span>
              </p>
            ) : (
              <p className="mt-3 text-lg font-semibold">
                {data.hours.some(h => withinLimits(h, profile) == null)
                  ? "Dati incompleti. Non risultano tre ore consecutive con tutti i valori entro le soglie."
                  : "Nelle prossime 48 ore non risultano tre ore consecutive entro le soglie."}
              </p>
            )}
          </section>

          <section aria-labelledby="ore" className="panel mt-5 p-5 sm:p-6">
            <h2 id="ore" className="text-lg font-semibold tracking-tight">
              Ora per ora, prossime 48 ore
            </h2>
            <HourTable hours={data.hours} profile={profile} />
          </section>
        </div>
      )}
    </div>
  );
}

function HourTable({ hours, profile }: { hours: MareResponse["hours"]; profile: (typeof BOAT_PROFILES)[number] }) {
  const [hourly, setHourly] = useState(true);
  const rows = hourly ? hours : hours.filter((_, i) => i % 3 === 0);
  return (
    <div className="mt-4 overflow-x-auto">
      <button className="action mb-4" onClick={() => setHourly(!hourly)}>
        {hourly ? "Mostra ogni 3 ore" : "Mostra tutte le ore"}
      </button>
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-ink-muted">
          <tr>
            <th className="py-1.5 pr-3 font-normal">Ora</th>
            <th className="py-1.5 pr-3 font-normal">Onda</th>
            <th className="py-1.5 font-normal">Vento</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((h, i) => {
            const head = i === 0 || dayKey(rows[i - 1].t) !== dayKey(h.t);
            const ok = withinLimits(h, profile);
            return (
              <FragmentRow key={h.t} head={head} label={fmtDay(h.t)}>
                <td className="py-2 pr-3 align-top">
                  <span className="tabular">{fmtTime(h.t)}</span>
                  {h.hs != null && (
                    <span className={`block text-xs ${ok ? "text-status-good" : "text-ink-muted"}`}>
                      {ok == null ? "dati parziali" : ok ? "entro soglia" : "oltre soglia"}
                    </span>
                  )}
                </td>
                <td className="py-2 pr-3 align-top">
                  {h.hs != null ? (
                    <>
                      <span className="tabular" style={{ color: comfortColor(seaLevel(h.hs)) }}>
                        {fmt1(h.hs)} m
                      </span>
                      <span className="block text-xs text-ink-muted">{douglasLabel(douglasGrade(h.hs)).toLowerCase()}</span>
                    </>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="py-2 align-top">
                  {h.wind != null ? (
                    <>
                      <span className="tabular">
                        {fmt0(h.wind)} nodi {h.wind_dir != null && <span className="text-ink-muted">{compass(h.wind_dir)}</span>}
                      </span>
                      {h.gust != null && <span className="block text-xs text-ink-muted">raffiche {fmt0(h.gust)}</span>}
                    </>
                  ) : (
                    "—"
                  )}
                </td>
              </FragmentRow>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function FragmentRow({ head, label, children }: { head: boolean; label: string; children: React.ReactNode }) {
  return (
    <>
      {head && (
        <tr>
          <th colSpan={3} scope="colgroup" className="pb-1 pt-4 text-left text-xs font-medium uppercase tracking-wider text-ink-muted">
            {label}
          </th>
        </tr>
      )}
      <tr className="border-t border-border">{children}</tr>
    </>
  );
}
