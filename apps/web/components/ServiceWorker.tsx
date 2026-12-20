"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

function subscribe(change: () => void) {
  window.addEventListener("offline", change);
  window.addEventListener("online", change);
  return () => {
    window.removeEventListener("offline", change);
    window.removeEventListener("online", change);
  };
}

export default function ServiceWorker() {
  const path = usePathname();
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator) || !online) return;
    let active = true;
    navigator.serviceWorker.register("/sw.js")
      .then(() => navigator.serviceWorker.ready)
      .then(registration => {
        if (!active || !(path === "/" || path === "/rotte" || path.startsWith("/rotte/"))) return;
        // La prima visita e i passaggi tra pagine con Next Link non generano
        // una richiesta di navigazione intercettabile dal service worker.
        const assets = performance.getEntriesByType("resource")
          .map(entry => new URL(entry.name))
          .filter(url => url.origin === location.origin && url.pathname.startsWith("/_next/static/"))
          .map(url => url.href);
        registration.active?.postMessage({ path, assets });
      }).catch(() => {});
    return () => { active = false; };
  }, [path, online]);

  if (online) return null;
  return <p role="status" className="fixed inset-x-0 bottom-0 z-50 bg-surface-raised p-3 text-center text-sm font-bold text-status-serious shadow-lg">
    Sei offline. I dati salvati possono essere superati. Riconnettiti per aggiornare la previsione.
  </p>;
}
