-- Schema di Better Auth (apps/web/lib/auth.ts), email+password senza provider OAuth.
-- Nomi di tabelle e colonne presi dalla definizione reale della libreria
-- (node_modules/@better-auth/core/dist/db/get-tables.mjs in better-auth 1.7.29),
-- non ricostruiti a memoria: Better Auth usa camelCase e richiede identificatori
-- tra virgolette in Postgres. Se in futuro si aggiungono plugin (OAuth, 2FA,
-- organizzazioni), questo file va aggiornato di conseguenza — Better Auth non è
-- stato lasciato gestire le proprie migrazioni per non introdurre un secondo
-- meccanismo di migrazione oltre a scripts/migrate.py.

CREATE TABLE "user" (
  id             TEXT PRIMARY KEY,
  name           TEXT NOT NULL,
  email          TEXT NOT NULL UNIQUE,
  "emailVerified" BOOLEAN NOT NULL DEFAULT FALSE,
  image          TEXT,
  "createdAt"    TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt"    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE "session" (
  id          TEXT PRIMARY KEY,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  token       TEXT NOT NULL UNIQUE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId"    TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE
);
CREATE INDEX ON "session" ("userId");

CREATE TABLE "account" (
  id                      TEXT PRIMARY KEY,
  "accountId"             TEXT NOT NULL,
  "providerId"            TEXT NOT NULL,
  "userId"                TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  "accessToken"           TEXT,
  "refreshToken"          TEXT,
  "idToken"               TEXT,
  "accessTokenExpiresAt"  TIMESTAMPTZ,
  "refreshTokenExpiresAt" TIMESTAMPTZ,
  scope                   TEXT,
  password                TEXT,
  "createdAt"             TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt"             TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON "account" ("userId");

CREATE TABLE "verification" (
  id          TEXT PRIMARY KEY,
  identifier  TEXT NOT NULL,
  value       TEXT NOT NULL,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON "verification" (identifier);

-- ARCHITECTURE.md §3.6: subscription/alert_rule/api_key referenziano user_id come TEXT
-- "id del provider di auth" — ora è "user"."id" di Better Auth. Nessuna FK dichiarata
-- verso "user" in quelle tabelle (create nella migrazione 0001) per tenere i due schemi
-- disaccoppiati: Better Auth gestisce le proprie tabelle in autonomia.
