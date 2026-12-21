import { operators, operatorPath } from "../forecast/presentation.ts";
import { connection } from "../forecast/board.ts";

const pages = new Set(["/", "/rotte", "/mare", "/fonti-dati", "/chi-siamo", "/glossario", ...operators.map(o => operatorPath(o.slug))]);

export function isPublicPage(path: string) {
  return pages.has(path) || (path.startsWith("/rotte/") && !!connection(path.slice(7)));
}

export type Activity = "google" | "arrival" | "view" | "pulse" | "leave";

// Una provenienza viene attribuita solo alla pagina di ingresso, mai alle successive
// navigazioni di Next. Il referrer completo rimane nel browser.
export function firstEvent(kind: string, referrer: string, origin: string): Activity {
  if (kind === "reload" || kind === "back_forward") return "pulse";
  if (referrer) {
    try {
      const url = new URL(referrer);
      if (url.origin === origin) return "view";
      if (/^(www\.)?google\.(com|it)$/.test(url.hostname)) return "google";
    } catch { /* Provenienza non riconoscibile. */ }
  }
  return "arrival";
}

export function validEvent(event: string, tab: string): event is Activity {
  return ["google", "arrival", "view", "pulse", "leave"].includes(event)
    && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(tab);
}

export type Day = { day: string; visits: number; views: number; google: number };
export type Traffic = { active: number; total: number; since: string | null; week: Day[] };
