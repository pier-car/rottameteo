import { betterAuth } from "better-auth";
import { db } from "./server/db";

import { API_BASE_URL, SITE_URL } from "@/lib/site";

// Dominio radice da SITE_URL, per il cookie cross-subdomain sotto. Derivazione
// ingenua (ultime due etichette): corretta per bollettinodirotta.it, non per un
// eTLD+1 a più livelli (es. ".co.uk") — non è il nostro caso.
function rootDomain(url: string): string | undefined {
  const hostname = new URL(url).hostname;
  if (hostname === "localhost" || /^\d+\.\d+\.\d+\.\d+$/.test(hostname)) return undefined;
  const labels = hostname.split(".");
  return labels.length > 2 ? `.${labels.slice(-2).join(".")}` : hostname;
}

const cookieDomain = rootDomain(SITE_URL);
const shareCookie = cookieDomain && new URL(API_BASE_URL).hostname.endsWith(`.${cookieDomain.replace(/^\./, "")}`);

// Better Auth come proposto in ARCHITECTURE.md §5.1: vive nello stesso Postgres
// (Neon) già usato per i dati di previsione — nessun servizio di auth separato.
// Email+password per ora: niente chiavi OAuth da gestire, costo zero.
export const auth = betterAuth({
  database: db(),
  baseURL: process.env.BETTER_AUTH_URL ?? SITE_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: [API_BASE_URL],
  emailAndPassword: {
    enabled: true,
  },
  advanced: {
    cookiePrefix: "bdr",
    // Solo se l’API è effettivamente un sottodominio del sito.
    ...(shareCookie && {
      crossSubDomainCookies: { enabled: true, domain: cookieDomain },
    }),
  },
});
