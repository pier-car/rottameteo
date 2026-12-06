"use client";

import { useEffect } from "react";

/** Registra il service worker (solo in produzione): serve a riaprire l'ultima previsione
 * quando a bordo manca il segnale. */
export default function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
