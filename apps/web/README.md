# Bollettino di Rotta — Web

Next.js 16.5, App Router. Vedi [`ARCHITECTURE.md`](../../ARCHITECTURE.md) alla radice
del repo per il progetto completo, e la skill `.claude/skills/seo-rotte/` per gli
invarianti delle pagine-rotta.

## Setup

```bash
npm install
cp .env.example .env   # poi compila DATABASE_URL e BETTER_AUTH_SECRET
npm run dev             # http://localhost:3000
```

`DATABASE_URL` e `BETTER_AUTH_SECRET` devono essere **identici** a quelli di `apps/api`:
Better Auth vive in questo Postgres (vedi `apps/api/migrations/0002_better_auth_schema.sql`
per lo schema) e FastAPI verifica le sue sessioni con lo stesso secret (`apps/api/app/auth.py`).

## Comandi

```bash
npm run dev
npm run build
npm run lint
```

## Cosa esiste già

- Pagine-rotta statiche (`app/rotte/[slug]`), homepage, `sitemap.ts`/`robots.ts` —
  conformi alla skill `seo-rotte` (build verificata: SSG, non dinamica).
- Autenticazione email+password con Better Auth (`lib/auth.ts`, `app/accedi`,
  `app/account`) — nessun provider OAuth, costo zero.
- Gestione alert e avvio del checkout Stripe (sandbox) dalla pagina `/account`.

## Cosa manca ancora

- Pagina `/fonti-dati` (linkata dalle pagine-rotta, non ancora scritta).
- Pagina `/pro` dedicata con il dettaglio del piano (oggi il checkout parte da `/account`).
- Non testato end-to-end: serve un `DATABASE_URL` reale per login/alert/billing
  (senza, il backend risponde 503/401, non crasha — vedi `apps/api/README.md`).
