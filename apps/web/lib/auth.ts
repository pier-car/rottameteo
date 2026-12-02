import { betterAuth } from "better-auth";
import { Pool } from "pg";

import { SITE_URL } from "@/lib/site";

// Better Auth come proposto in ARCHITECTURE.md §5.1: vive nello stesso Postgres
// (Neon) già usato per i dati di previsione — nessun servizio di auth separato.
// Email+password per ora: niente chiavi OAuth da gestire, costo zero.
export const auth = betterAuth({
  database: new Pool({ connectionString: process.env.DATABASE_URL }),
  baseURL: process.env.BETTER_AUTH_URL ?? SITE_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  emailAndPassword: {
    enabled: true,
  },
  advanced: {
    // Il backend FastAPI legge la sessione direttamente dalla tabella Postgres
    // (app/auth.py) — nessun cookie firmato lato Python, serve il token grezzo.
    cookiePrefix: "bdr",
  },
});
