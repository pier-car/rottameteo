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

- **Pagina-rotta** (`app/rotte/[slug]`), statica con ISR e conforme alla skill `seo-rotte`
  (build verificata: SSG): verdetto con grado di confidenza e motivo, selettore di
  partenza in ora italiana, "quando conviene partire" (una barra ogni 3 ore per 7 giorni),
  mappa con i tratti colorati per livello di comfort, quattro grafici lungo la rotta
  (onda con fascia min–max fra modelli, periodo, vento con raffiche, temperatura del mare)
  e tabella dei checkpoint. Grafici in SVG con tooltip, tastiera e alternativa in tabella.
  Immagine Open Graph per rotta (`opengraph-image.tsx`).
- Homepage con il verdetto in tempo reale per le due direzioni, `/rotte`, `/glossario`,
  `/fonti-dati` (fonti, pesi, confidenza, limiti, accuratezza misurata se presente),
  `/chi-siamo`, pagine 404 e di errore, `sitemap.ts`/`robots.ts`.
- **Degrado controllato**: se l'API è irraggiungibile (es. Render in sleep) la home mostra un
  messaggio e la pagina-rotta risponde con un errore che Next non mette in cache, invece di
  congelare per un'ora una pagina "senza dati". Il client API (`lib/api.ts`) distingue
  404 vero (`notfound`) da indisponibilità (`unavailable`) e aspetta fino a 25 s il
  risveglio dell'API.
- MapLibre 6 cerca il suo worker accanto al proprio modulo, che col bundler non esiste più:
  `scripts/copy-maplibre-worker.mjs` (agganciato a `predev`/`prebuild`) lo copia in
  `public/` e `components/RouteMap.tsx` lo indica con `setWorkerUrl`. Senza, la mappa non
  si avvia in produzione.
- Autenticazione email+password con Better Auth (`lib/auth.ts`, `app/accedi`,
  `app/account`) — nessun provider OAuth, costo zero. Il client (`lib/auth-client.ts`)
  usa l'origine della pagina: `SITE_URL` è una variabile solo-server.
- Gestione alert e avvio del checkout Stripe (sandbox) dalla pagina `/account`.

## Cosa manca ancora

- Pagina `/pro` dedicata con il dettaglio del piano (oggi il checkout parte da `/account`).
- Non testato end-to-end: serve un `DATABASE_URL` reale per login/alert/billing
  (senza, il backend risponde 503/401, non crasha — vedi `apps/api/README.md`).
- Gli orari di passaggio usano la durata tipica della rotta, non l'orario reale della
  singola corsa.
