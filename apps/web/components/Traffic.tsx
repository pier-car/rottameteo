"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { firstEvent, isPublicPage, type Activity, type Traffic } from "@/lib/statistiche/events";

const api = "/api/statistiche";
const preference = "bdr-escludi-statistiche";
const change = "bdr-preferenza";
const handover = "bdr-ricarica";
const options = { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" } as const;

function subscribe(callback: () => void) {
  window.addEventListener(change, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(change, callback);
    window.removeEventListener("storage", callback);
  };
}
function mode() {
  if (navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl)
    return "private";
  try { return localStorage.getItem(preference) === "1" ? "excluded" : "included"; }
  catch { return "blocked"; }
}
const useMode = () => useSyncExternalStore(subscribe, mode, () => "pending" as const);

// Il passaggio di consegne vale solo per un refresh della stessa scheda.
// Una normale apertura (incluse le schede duplicate) genera sempre una nuova chiave.
function tabKey() {
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  try {
    const previous = sessionStorage.getItem(handover);
    sessionStorage.removeItem(handover);
    if (previous && nav?.type === "reload") {
      const [id, until] = previous.split("/");
      if (Number(until) > Date.now() && /^[a-f0-9-]{36}$/.test(id)) return id;
    }
  } catch { /* Il conteggio delle presenze resta approssimativo. */ }
  return crypto.randomUUID();
}

function useActivity(path: string, enabled: boolean) {
  const tab = useRef("");
  const first = useRef(true);
  useEffect(() => {
    if (!enabled || !isPublicPage(path) || navigator.webdriver || !crypto.randomUUID) return;
    if (!tab.current) tab.current = tabKey();
    let counted = false;
    let timer: number | undefined;
    let lastInteraction = Date.now();

    function send(event: Activity) {
      void fetch(api, {
        ...options, method: "POST", keepalive: true,
        headers: { "X-Bdr-Event": event, "X-Bdr-Tab": tab.current },
      }).then(response => {
        if (response.ok && event !== "pulse") window.dispatchEvent(new Event("bdr-counted"));
      }).catch(() => {});
    }
    function check() {
      timer = undefined;
      if (document.visibilityState !== "visible" || !navigator.onLine || mode() !== "included" ||
          Date.now() - lastInteraction > 300_000) return;
      if (!counted) {
        const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
        send(first.current ? firstEvent(nav?.type ?? "navigate", document.referrer, location.origin) : "view");
        counted = true;
        first.current = false;
      } else send("pulse");
      timer = window.setTimeout(check, 50_000);
    }
    function wake() {
      lastInteraction = Date.now();
      if (timer === undefined && document.visibilityState === "visible")
        timer = window.setTimeout(check, 2000);
    }
    function pause() {
      window.clearTimeout(timer);
      timer = undefined;
    }
    function visibility() {
      if (document.visibilityState === "visible") wake();
      else pause();
    }
    function leave() {
      pause();
      if (!counted) return;
      if (mode() === "included") {
        try { sessionStorage.setItem(handover, tab.current + "/" + (Date.now() + 90_000)); }
        catch { /* Senza memoria di sessione la presenza decade comunque. */ }
      }
      send("leave");
    }
    const signals = ["pageshow", "online", "pointerdown", "keydown", "scroll"];
    signals.forEach(name => window.addEventListener(name, wake, { passive: true }));
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", leave);
    wake();
    return () => {
      pause();
      if (counted && (!isPublicPage(location.pathname) || mode() !== "included")) send("leave");
      signals.forEach(name => window.removeEventListener(name, wake));
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", leave);
    };
  }, [path, enabled]);
}

function useTraffic() {
  const target = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<Traffic | null>();
  useEffect(() => {
    const element = target.current;
    if (!element) return;
    let visible = false;
    let request: AbortController | undefined;
    let timer: number | undefined;
    function refresh() {
      request?.abort();
      window.clearTimeout(timer);
      if (!visible || document.visibilityState !== "visible") return;
      const controller = new AbortController();
      request = controller;
      fetch(api, { ...options, signal: controller.signal })
        .then(response => response.status === 200 ? response.json() : null)
        .then(result => { if (!controller.signal.aborted) setData(result); })
        .catch(() => { if (!controller.signal.aborted) setData(null); });
      timer = window.setTimeout(refresh, 60_000);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refresh();
    });
    observer.observe(element);
    window.addEventListener("bdr-counted", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      observer.disconnect();
      window.removeEventListener("bdr-counted", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.clearTimeout(timer);
      request?.abort();
    };
  }, []);
  return { target, data };
}

const format = new Intl.NumberFormat("it-IT");
const day = (s: string) => s.split("-").reverse().join("/");

function Totals({ data }: { data?: Traffic | null }) {
  if (data === null) return <p role="status">Statistiche temporaneamente non disponibili.</p>;
  return <dl className="traffic-totals">
    {[
      ["Schede attive", data?.active],
      ["Visite oggi", data?.week[0].visits],
      ["Visite totali", data?.total],
    ].map(([label, value]) => <div key={label}>
      <dt>{label}</dt>
      <dd>{typeof value === "number" ? format.format(value) : "–"}</dd>
    </div>)}
  </dl>;
}

function Summary() {
  const { target, data } = useTraffic();
  return <div ref={target} className="traffic-summary">
    <Totals data={data} />
    <Link href="/statistiche" className="inline-flex items-center gap-2 font-bold hover:underline">
      Statistiche e preferenze <span aria-hidden="true">→</span>
    </Link>
  </div>;
}

export default function TrafficFooter() {
  const path = usePathname();
  const status = useMode();
  useActivity(path, status === "included");
  return isPublicPage(path) ? <Summary /> : null;
}

function Preference() {
  const current = useMode();
  const [error, setError] = useState(false);
  const excluded = current === "excluded";
  function toggle() {
    try {
      try { sessionStorage.removeItem(handover); } catch { /* memoria di sessione disattivata */ }
      if (excluded) localStorage.removeItem(preference);
      else localStorage.setItem(preference, "1");
      window.dispatchEvent(new Event(change));
      setError(false);
    } catch { setError(true); }
  }
  return <section className="panel p-5 sm:p-7">
    <h2>Le tue visite</h2>
    <p role="status">{current === "pending" ? "Verifica delle preferenze…" :
      current === "private" ? "Visite escluse per le impostazioni di privacy del browser." :
      current === "blocked" ? "Memoria locale non disponibile. Visite escluse." :
      excluded ? "Questo browser è escluso dai conteggi su questo dispositivo." :
        "Questo browser partecipa ai conteggi. Aprire questa pagina non aggiunge visite."}</p>
    {(excluded || current === "included") && <>
      <button onClick={toggle} type="button" className="mt-4 rounded-xl bg-accent px-5 py-3 font-bold text-white">
        {excluded ? "Includi di nuovo questo browser" : "Escludi questo browser"}
      </button>
      {error && <p role="alert">Preferenza non salvata. Controlla la memoria locale del browser.</p>}
      <p className="text-sm">La scelta vale da ora e rimane nella memoria locale finché non cancelli i dati del sito. Ripetila sugli altri browser e dispositivi che usi.</p>
    </>}
  </section>;
}

export function TrafficReport() {
  const { target, data } = useTraffic();
  const peak = Math.max(1, ...(data?.week.map(row => row.visits) ?? []));
  return <>
    <div ref={target} className="traffic-banner">
      <Totals data={data} />
      {data && <div className="mt-4 text-sm text-slate-200">
        {data.since ? "Conteggi dal " + day(data.since) : "In attesa della prima visita"} · Ora italiana
      </div>}
    </div>
    <Preference />
    {data && <section>
      <h2>Ultimi sette giorni</h2>
      <table className="traffic-week">
        <thead><tr><th scope="col">Giorno</th><th scope="col">Visite</th><th scope="col">Da Google</th><th scope="col">Pagine viste</th></tr></thead>
        <tbody>{data.week.map((row, i) => {
          const known = data.since && row.day >= data.since;
          return <tr key={row.day}>
            <th scope="row">{i === 0 ? "Oggi" : day(row.day).slice(0,5)}</th>
            <td><span aria-hidden="true" style={{width: row.visits / peak * 100 + "%"}} />{known ? format.format(row.visits) : "–"}</td>
            <td>{known ? format.format(row.google) : "–"}</td>
            <td>{known ? format.format(row.views) : "–"}</td>
          </tr>;
        })}</tbody>
      </table>
      <p className="text-sm">Il trattino indica i giorni precedenti all’avvio dei conteggi. La pagina si aggiorna ogni minuto quando è visibile.</p>
    </section>}
  </>;
}
