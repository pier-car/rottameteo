import { betterAuth } from "better-auth";
import { Pool } from "pg";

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

// Better Auth come proposto in ARCHITECTURE.md §5.1: vive nello stesso Postgres
// (Neon) già usato per i dati di previsione — nessun servizio di auth separato.
// Email+password per ora: niente chiavi OAuth da gestire, costo zero.
export const auth = betterAuth({
  database: new Pool({ connectionString: process.env.DATABASE_URL }),
  baseURL: process.env.BETTER_AUTH_URL ?? SITE_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: [API_BASE_URL],
  emailAndPassword: {
    enabled: true,
  },
  advanced: {
    // Il backend FastAPI legge la sessione direttamente dalla tabella Postgres
    // (app/auth.py) — nessun cookie firmato lato Python, serve il token grezzo.
    cookiePrefix: "bdr",
    // ⚠️ Perché il cookie di sessione arrivi dal browser ad apps/api (Render),
    // apps/web (Vercel) e apps/api DEVONO condividere lo stesso domino radice
    // (es. bollettinodirotta.it e api.bollettinodirotta.it) — un cookie non
    // attraversa MAI due domini registrabili diversi (es. *.vercel.app e
    // *.onrender.com), qualunque opzione si imposti qui: è un limite del
    // browser, non di configurazione. Finché si testa su sottodomini gratuiti
    // separati, login/alert/billing non possono funzionare end-to-end — vedi
    // root README.md "Cosa resta da fare".
    ...(cookieDomain && {
      crossSubDomainCookies: { enabled: true, domain: cookieDomain },
    }),
  },
});
