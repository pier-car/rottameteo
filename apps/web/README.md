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
- `components/SeaMap.tsx` + `lib/map/basemap.ts`: carta in SVG con la costa vera (Natural
  Earth 1:10m, generata da `npm run basemap`), senza tile esterne.

## Pagine

- `/` — prossima partenza di ogni rotta con verdetto, e le successive.
- `/rotte/[slug]` — statica con ISR ogni 5 minuti (skill `seo-rotte`): partenze di linea,
  verdetto con consiglio pratico e confidenza, carta con la nave (posizione stimata
  dall'orario durante la traversata), "ora per ora", orario personalizzato, grafici.
- `/rotte`, `/glossario`, `/fonti-dati`, `/chi-siamo`, account (Better Auth + API Render).

## Limiti noti

- La posizione della nave è stimata da orario di partenza e durata tipica (11 h), non da AIS.
- Gli orari di linea sono quelli abituali indicati a mano: da confrontare con le tabelle
  ufficiali delle compagnie.
