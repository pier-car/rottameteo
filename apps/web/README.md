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

## Come funziona

Il sito legge le previsioni **direttamente dal database** (lo stesso `DATABASE_URL` del
login), non dall'API su Render: niente attese quando il servizio gratuito è spento.

- `lib/server/forecast.ts`: rotta, checkpoint orientati nel verso di navigazione, serie
  orarie dell'ensemble, corse dei prossimi 7 giorni.
- `lib/forecast/crossing.ts`: calcolo della traversata (ETA per punto, interpolazione,
  indice di comfort) — stessa logica di `apps/api/app/crossing.py`, verificata a parità
  sugli stessi dati; in più le direzioni si interpolano sul cerchio e l'arrivo ha un verdetto.
- `data/orari.json`: orari di linea, inseriti a mano. Unica fonte degli orari.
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

- `/` — prossima partenza di ogni rotta con verdetto, e le successive.
- `/rotte/[slug]` — statica con ISR ogni 5 minuti (skill `seo-rotte`): partenze di linea,
  verdetto con consiglio pratico e confidenza, carta con la nave (posizione stimata
  dall'orario durante la traversata), "ora per ora", orario personalizzato, grafici.
- `/rotte`, `/glossario`, `/fonti-dati`, `/chi-siamo`, account (Better Auth + API Render).

## Prove

`npm test` lancia le prove di `lib/ships` (su tracce AIS vere salvate) e `lib/mare`.

## Limiti noti

- La posizione delle navi viene da ricevitori AIS a terra: in mare aperto il segnale può mancare
  per qualche decina di minuti, e allora la posizione è stimata. Senza navi in rotta, la carta
  mostra la posizione stimata dall'orario.
- La copertura AIS dipende da ricevitori di volontari: buona su Porto Torres–Genova, assente
  per esempio davanti a Olbia. Per questo le altre rotte non sono pubblicate: durata, percorso e
  orari vanno prima misurati con `apps/api/scripts/measure_routes.py`.
- "Mare qui" (`/mare`) legge Open-Meteo direttamente dal server (cache 30 minuti, coordinate
  arrotondate a 0,05°). Il piano gratuito è non commerciale e ha limiti di richieste.
- Partenze e arrivi reali (tabella `observed_sailing`) li scrive `apps/api/scripts/observe_sailings.py`
  dopo ogni refresh (passo in `refresh.yml`). Lo script crea la tabella se manca. Con le tracce a
  5 minuti gli orari sono giusti entro una decina di minuti.
- Gli orari di linea sono quelli abituali indicati a mano: da confrontare con le tabelle
  ufficiali delle compagnie.
