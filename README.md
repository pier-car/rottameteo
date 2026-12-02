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
dettagli in ARCHITECTURE.md §14). Resta da fare prima che il job di refresh possa usare la
fonte primaria: registrare un account gratuito su `marine.copernicus.eu`
(API_RESEARCH.md §6).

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
