# Bollettino di Rotta

Previsioni meteo-marine lungo le rotte dei traghetti da e per la Sardegna, calcolate su più
checkpoint GPS lungo il percorso reale della nave — non solo sui porti di partenza e arrivo.

Dominio canonico previsto: `bollettinodirotta.it`

## Stato del progetto

| Fase | Contenuto | Stato |
|---|---|---|
| 0 | Ricerca e verifica fonti dati, rotte, stack → [`API_RESEARCH.md`](API_RESEARCH.md) | ✅ completata |
| 1 | Skill e requisiti trasversali → [`SKILLS.md`](SKILLS.md) | ✅ completata |
| 2 | Architettura → [`ARCHITECTURE.md`](ARCHITECTURE.md) | ✅ completata |
| 3 | Sviluppo (backend, frontend, test, deploy) | 🟨 avviata il 2026-12-02 |

## Struttura del repo

```
apps/api/   FastAPI — comfort index, geometria/ETA, client Open-Meteo, API pubblica,
            migrazioni SQL (vedi apps/api/README.md per setup e comandi)
apps/web/   Next.js 16.5 — pagine-rotta statiche (ISR), conformi a .claude/skills/seo-rotte/
```

Decisioni aperte di ARCHITECTURE.md §6 risolte il 2026-12-02 (Better Auth, taratura
dell'indice di navigabilità, etichette di comfort: tutte confermate senza modifiche —
dettagli in ARCHITECTURE.md §14).

Job di refresh, alert, Better Auth e Stripe (sandbox) sono scritti e testati dove possibile
senza infrastruttura reale — vedi `apps/api/README.md` e `apps/web/README.md` per il
dettaglio di cosa è verificato e cosa no. **Niente è online**: manca un Postgres (Neon)
reale, l'account Copernicus Marine, e le chiavi vere in `.env`. Vedi la sezione
"Cosa resta da fare" più sotto.

- [`.claude/skills/seo-rotte/`](.claude/skills/seo-rotte/) — skill di progetto che impone gli
  invarianti SEO delle pagine-rotta, con un controllo euristico eseguibile
  (`python .claude/skills/seo-rotte/scripts/check_seo.py`).

## In breve

- **Fonte dati primaria**: Copernicus Marine, prodotto `MEDSEA_ANALYSISFORECAST_WAV_006_017`
  (1/24° ≈ 4,6 km, orario, orizzonte 10 giorni, con assimilazione di dati satellitari).
- **Fonte secondaria e base dell'ensemble**: Open-Meteo Marine (ECMWF-WAM, MFWAM, DWD EWAM).
- **64 checkpoint** su 8 rotte, validati: sulla Porto Torres–Genova la lunghezza calcolata
  (213 nm) si discosta dello 0,9% da quella pubblicata (215 nm).
- Stack previsto: Next.js 16 + Tailwind su Vercel, FastAPI su Render, Postgres/PostGIS su Neon,
  Redis su Upstash, Stripe.

Il dettaglio di ogni scelta, con le motivazioni e i rischi aperti, è in
[`API_RESEARCH.md`](API_RESEARCH.md) e [`SKILLS.md`](SKILLS.md).

## Cosa resta da fare per avere il sito online con dati reali

Nell'ordine in cui serve farle:

1. **Database — Neon** (`neon.com`, gratuito). Creare un progetto, abilitare PostGIS
   (`CREATE EXTENSION postgis;`, già nella prima migrazione), copiare la connection string
   in `DATABASE_URL` in **entrambi** `apps/api/.env` e `apps/web/.env` (devono coincidere).
   Poi: `cd apps/api && python scripts/migrate.py` applica lo schema.
2. **Copernicus Marine** (`marine.copernicus.eu`, gratuito, ~2 minuti). Incollare utente e
   password in `COPERNICUSMARINE_SERVICE_USERNAME`/`_PASSWORD` in `apps/api/.env`.
   Verificare anche `DEFAULT_DATASET_ID` in `apps/api/app/sources/cmems.py` — non è stato
   possibile confermarlo senza un account: il docstring del file spiega come farlo.
3. **Secret di Better Auth**: generare con `openssl rand -base64 32` e incollare lo
   **stesso valore** in `BETTER_AUTH_SECRET` di `apps/api/.env` e `apps/web/.env`.
4. **Stripe** (`stripe.com`, dashboard in modalità Test). Creare un prodotto "Pro" con un
   prezzo ricorrente, copiare l'id (`price_...`) in `STRIPE_PRICE_PRO`. Copiare la chiave
   segreta di test (`sk_test_...`) in `STRIPE_SECRET_KEY`. Il webhook secret
   (`whsec_...`, in `STRIPE_WEBHOOK_SECRET`) si ottiene creando l'endpoint
   `https://<api>/api/v1/billing/webhook` nella dashboard Stripe (o con `stripe listen`
   in locale) — nessun pagamento vero finché si usano chiavi di test.
5. **Open-Meteo**: nulla da fare subito — il piano gratuito basta in sviluppo. Solo al
   primo lancio commerciale serve il piano Standard (€29/mese) e una API key in
   `OPEN_METEO_API_KEY` (API_RESEARCH.md §1.1 — è un vincolo di licenza, non tecnico).
6. **Opzionali ma consigliati prima del lancio pubblico**: Upstash Redis (cache),
   Healthchecks.io (dead man's switch sul job — `HEALTHCHECKS_PING_URL`), Sentry
   (`SENTRY_DSN`). Il sito funziona senza, più lento e senza alert se il job si ferma.
7. **Hosting**: Vercel per `apps/web` (collegare il repo, variabili d'ambiente dal punto
   1/3), Render (piano free, solo servizio web) per `apps/api`. Il job di refresh **non**
   gira su Render (nessun piano gratuito per i "cron"): gira da GitHub Actions
   (`.github/workflows/refresh.yml`, 07:30/13:30/21:30/01:30 UTC, ARCHITECTURE.md §4.1).
   Impostare in GitHub → Settings → Secrets and variables → Actions → *New repository
   secret* questi nomi esatti (gli stessi del gruppo `bollettino-shared` in `render.yaml`):
   `DATABASE_URL`, `COPERNICUSMARINE_SERVICE_USERNAME`, `COPERNICUSMARINE_SERVICE_PASSWORD`,
   `BETTER_AUTH_SECRET`, `SITE_URL`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`,
   `STRIPE_PRICE_PRO`, `HEALTHCHECKS_PING_URL`, `SENTRY_DSN`, `UPSTASH_REDIS_REST_URL`,
   `UPSTASH_REDIS_REST_TOKEN`, `OPEN_METEO_API_KEY`. Quelli opzionali possono restare vuoti.
   `SITE_URL` e `API_BASE_URL` vanno aggiornati con i domini reali una volta assegnati.
8. **Dominio**: `bollettinodirotta.it` è libero ma non registrato (SKILLS.md §0) — fin
   qui si può testare su sottodomini gratuiti Vercel/Render, come previsto.

Checklist di verifica dopo il punto 1: `curl https://<api>/salute` deve rispondere senza
`503`. Dopo il punto 4, un test di iscrizione da `/accedi` e un alert da `/account` sono il
modo più rapido per controllare che tutto il filo (Better Auth → Postgres → FastAPI) sia
davvero collegato.

> ⚠️ **Login, alert e billing non possono funzionare su sottodomini gratuiti separati.**
> Il cookie di sessione di Better Auth attraversa il browser solo fra sottodomini dello
> **stesso dominio registrabile** (es. `bollettinodirotta.it` e `api.bollettinodirotta.it`).
> Un sito su `*.vercel.app` e un'API su `*.onrender.com` sono due domini diversi: nessuna
> configurazione del codice può farli condividere un cookie, è un limite del browser. Le
> pagine-rotta pubbliche funzionano comunque (non richiedono login); solo accedi/account/
> alert/billing restano bloccati finché web e API non sono sotto lo stesso dominio reale
> (punto 8). `apps/web/lib/auth.ts` è già pronto per quel momento (`crossSubDomainCookies`
> si attiva da solo quando `SITE_URL` non è `localhost`).
