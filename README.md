# Bollettino di Rotta

[bollettinodirotta.it](https://bollettinodirotta.it) mostra il mare previsto per i traghetti
tra Porto Torres e Genova nei due sensi. La stima usa nove punti del percorso e l’ora di
passaggio in ciascuno, calcolata dalla partenza. La pagina [Mare qui](https://bollettinodirotta.it/mare)
mostra le successive 48 ore vicino a un porto, alla posizione GPS arrotondata o a una barca
identificata dal suo MMSI.

## Come funziona

- [Web](apps/web/README.md) su Vercel. Next.js legge le previsioni dal database. La home e
  le rotte sono statiche con rigenerazione ogni cinque minuti. L’orario scelto si può
  condividere tramite il parametro `partenza` in formato ISO con fuso orario.
- [API](apps/api/README.md) in Python. Il [job di refresh](.github/workflows/refresh.yml)
  aggiorna le serie meteo quattro volte al giorno. Un secondo passaggio registra le
  traversate osservate via AIS. Il successo del job principale da solo non certifica la
  disponibilità di tutte le fonti.
- Gli altri corridoi presenti nel seed sono di studio. Gli orari in
  [orari.json](apps/web/data/orari.json) descrivono lo scenario abituale. Per variazioni,
  soppressioni e conferme fa fede la compagnia.
- Le soglie di comfort sono indicazioni sperimentali. Gli avvisi personali si consultano
  nell’account. Non è attivo un servizio di invio email. Il checkout Stripe è opzionale
  e limitato alla modalità di test.

## Configurazione di una nuova installazione

I documenti [API_RESEARCH.md](API_RESEARCH.md), [SKILLS.md](SKILLS.md) e
[ARCHITECTURE.md](ARCHITECTURE.md) descrivono le decisioni iniziali. Per i comandi correnti
consulta i README delle due app.

1. **Database — Neon** (`neon.com`, gratuito). Creare un progetto, abilitare PostGIS
   (`CREATE EXTENSION postgis;`, già nella prima migrazione), copiare la connection string
   in `DATABASE_URL` in **entrambi** `apps/api/.env` e `apps/web/.env.local` (devono coincidere).
   Poi: `cd apps/api && python scripts/migrate.py` applica lo schema. Su un database vuoto esegui poi `python scripts/seed_db.py` e `python scripts/run_refresh.py`.
2. **Copernicus Marine** (`marine.copernicus.eu`, gratuito, ~2 minuti). Incollare utente e
   password in `COPERNICUSMARINE_SERVICE_USERNAME`/`_PASSWORD` in `apps/api/.env`.
   Verificare anche `DEFAULT_DATASET_ID` in `apps/api/app/sources/cmems.py` — non è stato
   possibile confermarlo senza un account: il docstring del file spiega come farlo.
3. **Secret di Better Auth**: generare con `openssl rand -base64 32` e incollare lo
   **stesso valore** in `BETTER_AUTH_SECRET` di `apps/api/.env` e `apps/web/.env.local`.
4. **Stripe** (`stripe.com`, dashboard in modalità Test). Creare un prodotto "Pro" con un
   prezzo ricorrente, copiare l'id (`price_...`) in `STRIPE_PRICE_PRO`. Copiare la chiave
   segreta di test (`sk_test_...`) in `STRIPE_SECRET_KEY`. Il webhook secret
   (`whsec_...`, in `STRIPE_WEBHOOK_SECRET`) si ottiene creando l'endpoint
   `https://<api>/api/v1/billing/webhook` nella dashboard Stripe (o con `stripe listen`
   in locale) — nessun pagamento vero finché si usano chiavi di test.
5. **Open-Meteo e Open Waters AIS**. Verifica le condizioni e i limiti di utilizzo dei servizi
   prima di un impiego commerciale. Conserva i crediti insieme ai dati visualizzati.
6. **Hosting**. La root del progetto Vercel è `apps/web`. Imposta `SITE_URL` sul dominio web
   effettivo e configura il database e il secret di sessione. Per il servizio FastAPI si può
   utilizzare [render.yaml](render.yaml). Il processo di aggiornamento legge le variabili
   indicate nel [workflow](.github/workflows/refresh.yml) dai secrets di GitHub.

## Verifiche

Dalla radice esegui `python .claude/skills/seo-rotte/scripts/check_seo.py` per il controllo
euristico. Esegui le suite separate nelle due app e controlla che la build di Next generi
le due rotte come pagine statiche. Per una verifica completa servono anche dati aggiornati,
le credenziali delle fonti abilitate e una prova del sito dopo la pubblicazione.
