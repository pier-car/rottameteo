# Bollettino di Rotta — Web

Next.js 16.5, App Router. Vedi [`ARCHITECTURE.md`](../../ARCHITECTURE.md) alla radice
del repo per il progetto completo, e la skill `.claude/skills/seo-rotte/` per gli
invarianti delle pagine-rotta.

## Setup

```bash
npm ci
# crea .env.local con DATABASE_URL, BETTER_AUTH_SECRET e SITE_URL=http://localhost:3000
npm run dev             # http://localhost:3000
```

`DATABASE_URL` e `BETTER_AUTH_SECRET` devono essere **identici** a quelli di `apps/api`:
Better Auth vive in questo Postgres (vedi `apps/api/migrations/0002_better_auth_schema.sql`
per lo schema) e FastAPI verifica le sue sessioni con lo stesso secret (`apps/api/app/auth.py`).

## Comandi

```bash
npm run dev
npm run build
npx tsc --noEmit
npm run lint
npm test
```

## Come funziona

Porto Torres–Genova usa il database delle previsioni e delle osservazioni AIS.
Gli altri corridoi interrogano Open-Meteo sul server tramite `lib/server/corridors.ts`.
Andata e ritorno riutilizzano le stesse richieste, con cache di tre ore. Le celle
marine distanti più di 12 km vengono rifiutate. I dati del vento vengono associati
per istante UTC. I limiti dei servizi esterni restano validi anche con la cache.

- `lib/server/forecast.ts`: rotta, checkpoint orientati nel verso di navigazione, serie
  orarie dell'ensemble, corse dei prossimi 7 giorni.
- `lib/forecast/crossing.ts`: calcolo della traversata (ETA per punto, interpolazione,
  indice di comfort) — come in `apps/api/app/crossing.py`, le direzioni si interpolano sul cerchio e l'arrivo ha un verdetto.
- `data/orari.json`: orario abituale della Porto Torres–Genova.
- `data/calendario.json` contiene le date di Grimaldi Lines per Livorno e Barcellona.
  I collegamenti ai PDF sono alla voce `fonti`. Per aggiornare le corse usare le date
  di partenza locali e gli orari HH:MM-HH:MM. Le regole settimanali e i periodi di validità
  delle altre linee sono in `lib/forecast/timetables.ts`. Dopo la scadenza del calendario
  rimane possibile inserire gli orari del biglietto. Le simulazioni hanno etichetta distinta.
- `lib/forecast/exposure.ts` integra il tempo sopra soglia interpolando linearmente
  fra i passaggi. Se manca un punto d'onda, la durata non è disponibile.
- `data/percorsi.json` contiene i riferimenti geografici indicativi. Dopo una modifica
  rigenerare le carte con `npm run basemap` e verificare la costa con `npm test`.
- `app/api/traversata`: calcolo per un orario qualsiasi (nave in ritardo).
- `app/api/navi` + `lib/server/ships.ts` + `lib/ships/match.ts`: navi in rotta adesso, da
  [Open Waters AIS](https://openwaters.io/ais/) (accesso anonimo gratuito; `OPENWATERS_AIS_TOKEN`
  facoltativo per limiti più alti). Riconosce le navi passeggeri dirette al porto di arrivo e
  lungo la rotta, stima l'arrivo in banchina dalla velocità reale. Risposta in cache 60 s: la
  fonte si interroga al massimo una volta al minuto per rotta. I crediti delle fonti vanno
  mostrati accanto ai dati (condizione d'uso).
- `components/SeaMap.tsx` + `lib/map/basemap.ts`: carta in SVG con la costa vera (Natural
  Earth 1:10m, generata da `npm run basemap`), senza tile esterne.

## Pagine

- `/` — selezione di porti e data, prossima partenza per ogni direzione.
- `/rotte/[slug]` — statica con ISR ogni 5 minuti (skill `seo-rotte`): partenze di linea,
  verdetto con consiglio pratico e confidenza, carta con la nave (posizione stimata
  dall'orario durante la traversata), "ora per ora", orario personalizzato, grafici.
- `/rotte`, `/glossario`, `/fonti-dati`, `/chi-siamo`, account (Better Auth e azioni server su Postgres).

## Prove

`npm test` lancia le prove di `lib/ships` (su tracce AIS vere salvate) e `lib/mare`, oltre ai calcoli su traversate, orari e puntualità.

## Limiti noti

- La posizione delle navi viene da ricevitori AIS a terra: in mare aperto il segnale può mancare
  per qualche decina di minuti, e allora la posizione è stimata. Senza navi in rotta, la carta
  mostra la posizione stimata dall'orario.
- La copertura AIS dipende da ricevitori di volontari: buona su Porto Torres–Genova, assente
  per esempio davanti a Olbia. Le altre linee usano tracciati indicativi senza posizione AIS,
  puntualità e avvisi account.
- "Mare qui" (`/mare`) legge Open-Meteo direttamente dal server (cache 30 minuti, coordinate
  GPS arrotondate a 0,05° prima della richiesta). Il piano gratuito è non commerciale e ha limiti di richieste.
- Partenze e arrivi reali (tabella `observed_sailing`) li scrive `apps/api/scripts/observe_sailings.py`
  dopo ogni refresh (passo in `refresh.yml`). Lo script crea la tabella se manca. Con le tracce a
  5 minuti gli orari sono giusti entro una decina di minuti.
- Le eccezioni ai calendari vanno controllate con le compagnie.


## Account e verifiche manuali

Le regole di comfort sono salvate nello stesso Postgres di Better Auth. Aprendo `/account`
si vede il primo superamento della soglia fra le traversate complete. Non è attivo un
servizio di invio email. Per provare il checkout abilita esplicitamente
`NEXT_PUBLIC_STRIPE_SANDBOX=true` e configura `API_BASE_URL` sul server con l’URL della tua
istanza FastAPI dotata delle chiavi Stripe di test. Non servono per consultare le previsioni.

1. Prova entrambe le direzioni, cambia giorno e apri il collegamento in una nuova scheda.
   Ricalcola una partenza personalizzata e verifica che la condivisione mantenga l’orario.
2. Sulla carta prova la tastiera e la selezione dalla lista. Controlla la corrispondenza
   dei punti di passaggio, dei grafici e del riepilogo. Verifica la distinzione tra stima e AIS.
3. In Mare qui cambia porto e profilo, prova il GPS e controlla le viste a 48 e a 16 righe.
4. Su un database di prova registra un utente, crea un avviso, esci, accedi e rimuovilo.
5. Con `npm run build` e `npm start` visita una rotta e ricarica senza rete. Deve essere
   esplicito che si sta leggendo una copia salvata. I dati AIS e gli orari personalizzati
   richiedono la rete.
