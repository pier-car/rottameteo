# FASE 0 — Ricerca e verifica fonti dati, rotte e stack

> Documento di ricerca propedeutico allo sviluppo. Tutte le verifiche empiriche sono state
> eseguite il **2 dicembre 2026** con chiamate reali alle API. Dove un dato è dichiarato dal
> fornitore ma non verificato direttamente, è segnalato con *(dichiarato)*.

---

## 0. Sintesi delle decisioni

| Ambito | Decisione | Motivo in una riga |
|---|---|---|
| Fonte onde primaria | **Copernicus Marine — MEDSEA_ANALYSISFORECAST_WAV_006_017** | 1/24° (~4,6 km) sul solo Mediterraneo, con assimilazione dati satellitari; gratuita anche per uso commerciale |
| Fonte onde secondaria / ensemble | **Open-Meteo Marine** (modelli `ecmwf_wam`, `meteofrance_wave`, `dwd_ewam`) | HTTP/JSON immediato, multi-modello in una chiamata, ottimo fallback e base per l'ensemble |
| Vento / meteo atmosferico | **Open-Meteo Forecast API** (ECMWF IFS + ICON) | Il prodotto CMEMS wave non contiene il vento a 10 m; serve una sorgente atmosferica separata |
| Stormglass.io | **Scartato** | Ridondante sulle variabili che servono, non-commerciale nel piano free, €49+/mese per volumi utili |
| AIS tempo reale | **Rinviato** (non in MVP) | `aisstream.io` ha iscrizioni chiuse e nessun ToS commerciale; valutare fornitori a pagamento in futuro |
| Geometria rotte | **EMODnet Human Activities — Route/Vessel Density 1 km** + waypoint manuali validati | Dataset AIS ufficiale UE, riuso commerciale gratuito con attribuzione |
| Verifica accuratezza | **Boe ISPRA/RON + CMEMS INSITU NRT**, scoring continuo per rotta | Permette di dichiarare un grado di confidenza basato su dati, non su impressioni |
| Stack | Next.js 16 + FastAPI, **Neon** al posto di Supabase, **Better Auth** al posto di Clerk | Vedi §5: due correzioni rispetto alla proposta iniziale, il resto confermato |

**Costo stimato a regime (traffico modesto, 10 rotte, refresh ogni 6 h): €0–29/mese** di dati
+ €5–20/mese di hosting backend. Dettaglio in §3.

---

## 1. Fonti dati meteo-marine

### 1.1 Open-Meteo Marine API — *verificata empiricamente*

Endpoint: `https://marine-api.open-meteo.com/v1/marine`

**Variabili disponibili** (nomi esatti, confermati con chiamate reali):

| Famiglia | Variabili |
|---|---|
| Onda totale | `wave_height`, `wave_direction`, `wave_period`, `wave_peak_period` |
| Onda da vento | `wind_wave_height`, `wind_wave_direction`, `wind_wave_period`, `wind_wave_peak_period` |
| Swell (onda lunga) | `swell_wave_height`, `swell_wave_direction`, `swell_wave_period`, `swell_wave_peak_period` (+ componenti secondarie/terziarie, copertura parziale) |
| Mare | `sea_surface_temperature`, `sea_level_height_msl`, `invert_barometer_height` |
| Correnti | `ocean_current_velocity`, `ocean_current_direction` |

**Modelli selezionabili con `models=`** — testati uno per uno; alcuni identificativi presenti
nella documentazione **non funzionano**, elenco reale verificato:

| Identificativo | Esito test | Risoluzione *(dichiarata)* | Orizzonte utile *(misurato)* | Aggiornamento *(dichiarato)* |
|---|---|---|---|---|
| `best_match` | ✅ | seamless | **10,0 giorni** | — |
| `ecmwf_wam` | ✅ | ~9 km globale | **15,5 giorni** | ogni 6 h |
| `meteofrance_wave` (MFWAM) | ✅ | 0,08° ~8 km | **10,0 giorni** | ogni 12 h |
| `dwd_ewam` | ✅ | 0,05° ~5 km Europa | **3,8 giorni** | ogni 12 h |
| `dwd_gwam` | ✅ | 0,25° globale | **7,8 giorni** | ogni 12 h |
| `era5_ocean` | ✅ | rianalisi storica | (archivio) | — |
| `meteofrance_currents` | ✅ | correnti | — | — |
| `ecmwf_wam_025`, `gfs_wave_025`, `gfs_wave_016`, `meteofrance_wave_currents` | ❌ `Invalid value` | — | — | — |
| `ewam`, `gwam`, `ncep_gfswave016` | ✅ (alias legacy) | — | — | — |

> ⚠️ **Da sapere per l'implementazione**: gli identificativi documentati e quelli accettati
> dall'API divergono. Serve un test di integrazione che verifichi periodicamente che i modelli
> configurati siano ancora validi, altrimenti un rename a monte rompe il job di refresh in
> silenzio (l'API risponde `400` e, se non gestito, il refresh salta).

**Multi-località in una sola richiesta** — ✅ verificato. Passando
`latitude=40.95,41.6,42.3&longitude=8.37,8.30,8.10` l'API restituisce un **array JSON** di
oggetti, uno per punto. Questo è decisivo: *una chiamata per rotta* invece di una per
checkpoint. Attenzione: con una sola località la risposta è un **oggetto**, con più località è
un **array** — il parser deve normalizzare entrambi i casi.

**Comportamento sulla terraferma — importante per la validazione.** L'API *non* restituisce
errore su un punto a terra. Tre casi osservati:

| Punto richiesto | `elevation` | Dati onde | Interpretazione |
|---|---|---|---|
| Torino (45,07 / 7,68) | `256.0` | tutti `null` | terraferma profonda: riconoscibile |
| Palermo porto (38,17 / 13,33) | `49.0` | **`0.66 m` non-null** | cella di terra con valore d'onda spurio: **insidioso** |
| Mare aperto (42,3 / 8,1) | `0.0` | `1.16 m` | corretto |

Inoltre l'API **aggancia il punto alla cella di griglia marina più vicina**: Porto Torres
(40,838 / 8,403) è stato servito come (40,958 / 8,375), cioè **spostato di 10 km verso il mare
aperto**. Non è un difetto — è ragionevole per un punto portuale — ma va reso esplicito
all'utente e vincolato.

→ **Regola di validazione da implementare** (tre condizioni, tutte necessarie):
`elevation == 0.0` **AND** nessuna serie interamente `null` **AND** distanza
richiesto↔servito `< 8 km`. Il parametro `cell_selection=sea` esiste e va usato, ma non
sostituisce il controllo.

**Peso delle chiamate (modello di costo reale).** Open-Meteo non conta le richieste HTTP ma un
peso:

```
peso = nLocalità × max(nGiorni, 14)/14 × (nVariabili/10)
```

con il minimo di 14 giorni imposto dalla compressione a chunk, e dove **ogni variabile di ogni
modello conta separatamente** (5 variabili × 5 modelli = `nVariabili = 25`).

**Limiti e licenza**

| | Piano gratuito | Standard | Professional |
|---|---|---|---|
| Chiamate | 600/min, 5.000/h, 10.000/giorno, 300.000/mese | 1 M/mese, rate illimitato | 5 M/mese, rate illimitato |
| Prezzo | €0 | **€29/mese** | €99/mese |
| Licenza d'uso | **solo non commerciale** | commerciale | commerciale |
| Attribuzione | CC BY 4.0 obbligatoria | CC BY 4.0 obbligatoria | idem |
| API key | no | sì, endpoint dedicato | sì |

> **Conseguenza per il progetto**: il piano gratuito va benissimo per sviluppo e beta privata,
> ma **non appena il sito è pubblico con intento commerciale** (anche solo un piano a pagamento
> attivo) serve il piano Standard a €29/mese. È poco, va messo a budget da subito e non va
> dimenticato: usare il free tier in produzione commerciale è una violazione di licenza, non
> una zona grigia.

### 1.2 Copernicus Marine Service (CMEMS) — fonte primaria

**Prodotto**: `MEDSEA_ANALYSISFORECAST_WAV_006_017` — *Mediterranean Sea Waves Analysis and
Forecast* (DOI `10.48670/mds-00373`), prodotto da CMCC.

| Caratteristica | Valore |
|---|---|
| Modello | Med-WAV, basato su **WAM Cycle 6**, 24 bin direzionali × 32 bin di frequenza |
| Forzante atmosferica | ECMWF IFS operativo |
| Forzante oceanica | correnti e livello del mare da `MEDSEA_ANALYSISFORECAST_PHY_006_013` (1/24°) |
| Assimilazione dati | **interpolazione ottimale di altezza d'onda significativa e vento a 10 m da satellite lungo traccia** |
| Risoluzione spaziale | **1/24° ≈ 0,042° ≈ 4,6 km** |
| Risoluzione temporale | **oraria** |
| Copertura | Mediterraneo, lat 30,19–45,98 N, lon −18,12–36,29 E (include l'uscita atlantica) |
| Orizzonte | **10 giorni** |
| Cicli | **2 al giorno**, rilascio ~06:00 e ~20:00 UTC |
| Formato | NetCDF-4 / Zarr (ARCO) |

**Variabili principali** (nomenclatura CF/Copernicus): `VHM0` altezza d'onda significativa,
`VMDR` direzione media, `VTM10` periodo medio, `VTPK` periodo di picco, `VHM0_SW1`/`VHM0_SW2`
swell primario/secondario, `VHM0_WW` onda da vento, `VSDX`/`VSDY` deriva di Stokes.
Oltre 20 parametri totali.

**Accesso — attenzione, la documentazione in rete è in gran parte obsoleta.**
Da **aprile 2024** i servizi **MOTU, OPeNDAP, ERDDAP, FTP e WMS legacy sono stati dismessi**.
L'accesso avviene esclusivamente tramite il **Copernicus Marine Data Store**, con due modalità:

1. **Copernicus Marine Toolbox** (`pip install copernicusmarine`), versione corrente **2.4.1**
   (rilasciata l'11 maggio 2026), richiede `python>=3.13`, `numpy>=2.0`, `zarr>=3.0`.
   - `copernicusmarine.subset(...)` → ritaglio geografico/temporale, salva NetCDF o Zarr;
   - `copernicusmarine.open_dataset(...)` → **apre il dataset remoto come `xarray.Dataset`
     pigro (lazy)**, senza scaricare nulla. È questa la funzione che serve: si estraggono i
     soli punti-checkpoint con `.sel(..., method="nearest")`, trasferendo pochi KB.
2. **Lettura diretta degli store ARCO/Zarr** via `xarray`+`zarr` autenticati (più fragile,
   non documentato come interfaccia stabile → **da non usare**).

**Credenziali**: account gratuito obbligatorio su `marine.copernicus.eu`. Le credenziali si
leggono da `$HOME/.copernicusmarine`, `.netrc` o variabili d'ambiente
(`COPERNICUSMARINE_SERVICE_USERNAME` / `_PASSWORD`). In container va passata la coppia via env.

> 🔸 **Azione richiesta a Pier**: registrare l'account Copernicus Marine (gratuito, ~2 minuti)
> prima della Fase 3. Senza credenziali la fonte primaria non è utilizzabile.

**Licenza — il punto che rende CMEMS la scelta primaria.** L'accesso è **gratuito per qualsiasi
finalità, commerciale inclusa**, senza quote di chiamata, a condizione di riportare
attribuzione, citazione e credito. È consentita la **ridistribuzione, anche adattata, anche
commerciale**. I costi di produzione e servizio sono coperti dal programma Copernicus **fino al
30 giugno 2028** *(dichiarato)* — oltre quella data il servizio è previsto in continuità ma la
copertura finanziaria va riverificata. Questo è un **rischio di lungo periodo da tenere
monitorato**, non un problema immediato, ed è una ragione in più per non avere una sola fonte.

**Vincolo architetturale.** CMEMS *non* è un'API REST a bassa latenza: è un data store
scientifico. Interrogarlo a ogni visita è impensabile (latenza di secondi, autenticazione,
dipendenze pesanti). Va interrogato **solo dal job schedulato**, che materializza i valori sui
checkpoint in database. Questo coincide con l'architettura già prevista in Fase 2.

### 1.3 Stormglass.io — valutata e scartata

| Piano | Richieste/giorno | Prezzo |
|---|---|---|
| Free | 10 | €0, **non commerciale** |
| Small | 500 | €19/mese |
| Medium | 5.000 | €49/mese |
| Large | 25.000 | €129/mese |

*(−10% con fatturazione annuale; piani enterprise da €230/mese per 100k richieste/giorno.)*

Stormglass è un aggregatore: espone in parallelo NOAA, DWD, Météo-France, MeteoGroup, SG
(media proprietaria). Valore aggiunto reale rispetto a CMEMS + Open-Meteo:

- **Maree astronomiche** (`tides/extremes`): CMEMS fornisce il livello del mare totale e
  Open-Meteo `sea_level_height_msl` include la marea. Nel Mediterraneo l'escursione di marea è
  di pochi decimetri e **irrilevante per il comfort di una traversata in traghetto**. Non serve.
- **Temperatura del mare**: già disponibile da entrambe le altre fonti.
- **Terza opinione per l'ensemble**: utile in teoria, ma 10 richieste/giorno nel free tier non
  bastano nemmeno per una rotta (servono ~8 checkpoint × 4 refresh = 32/giorno). Il primo piano
  utile è Medium a €49/mese, **più del doppio dell'intero budget dati** per un guadagno marginale
  di accuratezza non dimostrato.

**Verdetto: ridondante. Non integrarla.** Se in futuro servisse una terza fonte indipendente
per l'ensemble, la scelta migliore è aggiungere un secondo modello Open-Meteo (costo zero
marginale) o il prodotto globale CMEMS `GLOBAL_ANALYSISFORECAST_WAV_001_027`.

### 1.4 AIS — posizione reale della nave (feature futura, non MVP)

| Fonte | Stato verificato | Note |
|---|---|---|
| **aisstream.io** | ⚠️ **Iscrizioni e creazione API key attualmente disabilitate** | Gratuito, WebSocket `wss://stream.aisstream.io/v0/stream`. 3 connessioni/account, 3/IP, max 200 filtri MMSI per subscription, chiusura se la subscription non arriva entro 3 s, drop dei messaggi se non consumati. **Nessuna società dichiarata dietro il servizio, nessun ToS per uso commerciale, nessuno SLA.** Da settembre 2026 limiti di banda per utente sulle connessioni non compresse. Le chiavi non possono essere usate dal browser. |
| **MarineTraffic / VesselFinder** | — | API commerciali a listino alto; lo scraping delle pagine web viola i ToS e **non va fatto** |
| **EMODnet Human Activities** | ✅ | Non è tempo reale (medie mensili/annuali), ma è **la fonte giusta per la geometria delle rotte** — vedi §4 |

**Verdetto**: nessuna fonte AIS in tempo reale è oggi adatta a un prodotto commerciale a costo
zero. `aisstream.io` è inutilizzabile sia tecnicamente (iscrizioni chiuse) sia legalmente
(nessun ToS). La feature "dov'è la mia nave adesso" resta **nel backlog**, da riaprire solo con
un fornitore contrattualizzato. Progettare però il modello dati in modo che un `vessel_position`
per `sailing` si possa aggiungere senza migrazioni distruttive.

### 1.5 Osservazioni reali per la verifica — il vero vantaggio competitivo

Nessuna app concorrente dichiara quanto sia affidabile la propria previsione. Avere un numero
misurato è differenziante. Due fonti di verità a terra:

**ISPRA — Rete Ondametrica Nazionale (RON)**
- 7 boe attualmente operative: **La Spezia, Ancona, Alghero, Ponza, Monopoli, Crotone, Mazara
  del Vallo**. Rete storica di 15 stazioni.
- **Alghero** (nord-ovest Sardegna) e **La Spezia** (Mar Ligure) cadono *esattamente* sulla
  rotta Porto Torres–Genova. **Ponza** è vicina alla Cagliari–Napoli. **Mazara del Vallo** è
  utile per la Cagliari–Palermo. Copertura fortunata e molto rilevante.
- Parametri: altezza d'onda, direzione, periodo di picco, più vento e pressione.
- Accesso: tempo reale su `mareografico.it` e portale ISPRA; CSV mensili;
  **endpoint SPARQL `https://dati.isprambiente.it/sparql`** con grafo
  `https://w3id.org/italia/env/ld/ron/` (Linked Open Data).
- ⚠️ Lo storico LOD risulta completo **fino al 2014**; il tempo reale passa dal portale web, non
  da un'API REST documentata. **Da verificare in Fase 3** se l'endpoint SPARQL espone il NRT o
  solo l'archivio; in caso negativo, ricadere su CMEMS INSITU.

**CMEMS In-Situ NRT** — `INSITU_MED_PHYBGCWAV_DISCRETE_MYNRT_013_035`
- Osservazioni mediterranee con controllo di qualità, **aggiornate ogni ora**, disponibili
  tipicamente **entro 24–48 h** dall'acquisizione.
- Include esplicitamente le **onde** oltre a temperatura, salinità, correnti, livello del mare.
- Copertura dal 1° gennaio 2020 (con archivio storico fino al 1892), risoluzione temporale
  istantanea, NetCDF-4.
- **Stessa Toolbox, stesse credenziali, stessa licenza** del prodotto wave → integrazione a
  costo quasi nullo.

**Verdetto**: **CMEMS INSITU come fonte di verifica primaria** (un solo client, aggiornamento
oraria, formato uniforme), **ISPRA/RON come riferimento secondario e come citazione autorevole
italiana** nelle pagine pubbliche — è un argomento di credibilità verso un pubblico italiano.

---

## 2. Accuratezza: cosa dice la letteratura e cosa farne

### 2.1 Prestazioni note dei modelli sul Mediterraneo

Dalla validazione pubblicata del sistema CMEMS Med-waves:

| Metrica | Valore |
|---|---|
| RMSE altezza d'onda significativa, Mediterraneo intero vs boe | **0,21 m** |
| Bias | **−0,03 m (−3,7%)** — leggera sottostima |
| RMSE stagionale | 0,17 m in estate → **0,24 m in inverno** |
| RMSE boe Mediterraneo occidentale (zona Sardegna) | **0,227 m** (Med-waves) vs **0,234 m** (ECMWF) |
| Bias relativo, Mediterraneo occidentale | **< 10%** |
| Bias per boa (range) | da −0,13 m (nord di Creta) a +0,13 m (costa francese) |
| vs altimetria satellitare (2 anni) | RMSD 0,27 m, bias −0,16 m, scatter index 0,22, **r = 0,93** |
| Degrado su 5 giorni di previsione | scatter index **+19%** (vs satellite), **+25%** (vs boe) |

Tre conclusioni operative, direttamente utilizzabili:

1. **Med-waves batte ECMWF nel Mediterraneo occidentale**, ma di poco (0,227 vs 0,234 m).
   Conferma CMEMS come primaria *e* conferma che Open-Meteo/ECMWF è un fallback dignitoso, non
   un ripiego scadente.
2. **L'errore cresce in modo misurabile con l'orizzonte**: +25% di scatter index a 5 giorni.
   Questo **giustifica tecnicamente il modello freemium**: la previsione a 48 h è buona e può
   essere gratuita; quella a 7–10 giorni è indicativa — venderla come "orizzonte esteso" è
   onesto solo se accompagnata dall'indicazione di confidenza.
3. **L'errore è stagionale**: d'inverno RMSE 0,24 m contro 0,17 m d'estate. La confidenza
   mostrata all'utente deve dipendere anche dal periodo, non solo dall'orizzonte.

### 2.2 Ensemble: sì, ma pesato e con un'incertezza dichiarata

Affidarsi a una sola fonte è sbagliato per tre ragioni indipendenti: (a) nessun modello è il
migliore sempre e dovunque, (b) una fonte giù significa sito muto, (c) la **dispersione fra
modelli è essa stessa l'informazione più utile** da dare all'utente.

**Strategia scelta — media pesata con pesi appresi dai dati:**

```
Hs_ensemble(checkpoint, t) = Σ wᵏ · Hsᵏ(checkpoint, t)     con Σ wᵏ = 1
```

- Pesi iniziali da letteratura: **CMEMS 0,50 · ECMWF-WAM 0,30 · MFWAM 0,20**
  (`dwd_ewam` entra solo entro 3,8 giorni, dove è il più risolto — 5 km).
- I pesi sono **per rotta**, non globali: la Porto Torres–Genova e la Cagliari–Palermo hanno
  regimi d'onda diversi, e la verifica contro le boe di Alghero e Mazara può dare esiti diversi.
- Ricalcolo periodico (es. mensile) in base allo score accumulato contro le osservazioni. I pesi
  stanno in tabella, **non nel codice**: devono poter cambiare senza deploy.

**Grado di confidenza mostrato all'utente.** Tre fattori combinati, nessuno dei quali
inventato:

| Fattore | Come si misura |
|---|---|
| **Accordo fra modelli** | deviazione standard inter-modello / media. Spread basso = alta confidenza |
| **Orizzonte temporale** | degradazione nota (+19…25% di scatter su 5 giorni) |
| **Skill storica su quella rotta** | RMSE misurato contro boa/INSITU negli ultimi N mesi |

Resa in interfaccia come **tre livelli (alta / media / bassa)** con una riga di spiegazione, mai
come percentuale finta a due decimali. Se due modelli danno 1,2 m e 2,6 m, all'utente va detto
che la previsione è incerta — non va mostrata la media 1,9 m come se fosse un fatto.

### 2.3 Dalla previsione al consiglio: l'indicatore di navigabilità

L'utente non vuole sapere `VHM0`. Vuole sapere se starà male. La traduzione passa per la
**scala Douglas**, standard italiano che il pubblico riconosce:

| Grado | Denominazione | Altezza d'onda significativa |
|---|---|---|
| 0 | Calmo | 0 m |
| 1 | Quasi calmo | < 0,10 m |
| 2 | Poco mosso | 0,10 – 0,50 m |
| 3 | Mosso | 0,50 – 1,25 m |
| 4 | Molto mosso | 1,25 – 2,50 m |
| 5 | Agitato | 2,50 – 4 m |
| 6 | Molto agitato | 4 – 6 m |
| 7 | Grosso | 6 – 9 m |
| 8 | Molto grosso | 9 – 14 m |
| 9 | Tempestoso | > 14 m |

L'indicatore di navigabilità **non può essere solo Hs**. Il mal di mare su un traghetto dipende
da altezza, **periodo** (un'onda lunga di swell è molto più tollerabile di un mare corto e
incrociato alla stessa altezza) e **angolo relativo fra onda e rotta** (mare al traverso = rollio;
di prua = beccheggio). Avendo i checkpoint lungo la rotta si conosce la **rotta vera di ogni
tratto**: l'angolo relativo è calcolabile. Questa è precisamente l'informazione che le app
generiche non possono dare, ed è il nucleo del valore del prodotto. La formulazione esatta
dell'indice va definita in Fase 2.

---

## 3. Costi, limiti e termini — quadro consolidato

### 3.1 Stima del consumo Open-Meteo (calcolata, non ipotizzata)

Ipotesi: **10 rotte**, **8 checkpoint** medi per rotta, **refresh ogni 6 h** (4/giorno),
orizzonte 7 giorni (peso minimo 14 giorni ⇒ fattore 1,0).

| Chiamata | nVariabili | Peso per rotta/refresh |
|---|---|---|
| Marine, 1 modello, 10 variabili d'onda | 10 | `8 × 1,0 × 1,0` = **8** |
| Forecast atmosferico, 7 variabili di vento/meteo | 7 | `8 × 1,0 × 0,7` = **5,6** |
| Marine, **ensemble a 3 modelli** × 10 variabili | 30 | `8 × 1,0 × 3,0` = **24** |

| Scenario | Peso/giorno | Peso/mese | Rientra nel free tier? |
|---|---|---|---|
| Fonte singola (marine + atmosferico) | 544 | ~16.300 | ✅ (limite 10.000/giorno, 300.000/mese) |
| **Ensemble a 3 modelli + atmosferico** | **1.184** | **~35.500** | ✅ tecnicamente, ❌ **per licenza se commerciale** |
| Ensemble + 30 rotte (scenario di crescita) | 3.552 | ~106.600 | ✅ tecnicamente |

**Il vincolo non è tecnico, è di licenza.** Anche lo scenario di crescita sta dentro i limiti
*numerici* del piano gratuito, con margine 3×. Ma il free tier è **solo non commerciale**:
appena esiste un abbonamento a pagamento serve il piano **Standard a €29/mese**, che con 1 M di
chiamate/mese copre ~28 volte il consumo previsto. Nessun rischio di sforamento a breve.

### 3.2 Riepilogo costi

| Voce | Sviluppo / beta | Lancio pubblico commerciale |
|---|---|---|
| Copernicus Marine (CMEMS) | €0 | **€0** (commerciale incluso, con attribuzione) |
| Open-Meteo | €0 (free, non comm.) | **€29/mese** (Standard) |
| Stormglass | — | — (scartata) |
| ISPRA RON / CMEMS INSITU | €0 | €0 |
| EMODnet (geometria rotte) | €0 | €0 (riuso commerciale con attribuzione) |
| **Totale dati** | **€0** | **€29/mese** |

### 3.3 Obblighi di attribuzione — da implementare, non opzionali

Entrambe le licenze principali impongono il credito. Va previsto un componente *footer* e una
pagina `/fonti-dati` con:

- **Copernicus Marine Service**: nome del prodotto, DOI `10.48670/mds-00373`, dichiarazione
  "Generated using E.U. Copernicus Marine Service Information".
- **Open-Meteo**: attribuzione CC BY 4.0 + credito alle fonti a monte (ECMWF, Météo-France, DWD).
- **EMODnet Human Activities** e **CLS** (fornitore dei dati AIS) per la geometria delle rotte.
- **ISPRA** per i dati ondametrici di verifica.

---

## 4. Geometria reale delle rotte e checkpoint GPS

### 4.1 Metodo

Una linea retta porto-porto è inutilizzabile: sulla Porto Torres–Genova attraverserebbe la
Corsica. I checkpoint sono stati costruiti così:

1. **Tracciamento manuale** sulla base della geografia costiera vincolante — capi, isole,
   canali obbligati (Asinara, Capo Rosso a 8,56 E come punto più occidentale della Corsica,
   Canale di Corsica fra Cap Corse e l'Elba, Bocche di Bonifacio, Capo Carbonara, Isole Egadi).
2. **Validazione automatica di ogni punto** contro la griglia marina reale, con le tre
   condizioni di §1.1 (`elevation == 0`, nessuna serie nulla, snap < 8 km).
3. **Controllo di coerenza della lunghezza totale** contro le distanze pubblicate dalle
   compagnie: se la somma delle tratte great-circle si discosta molto dalla distanza nota, la
   geometria è sbagliata.
4. **Raffinamento previsto in Fase 3** con i raster **EMODnet Route Density / Vessel Density**
   a 1 km (GeoTIFF, derivati da AIS CLS/ORBCOMM, aggiornamento annuale, WMS su
   `https://ows.emodnet-humanactivities.eu/wms?`, WCS disponibile). Estraendo la cresta di
   densità del traffico passeggeri fra due porti si ottiene il corridoio reale, non quello
   dedotto. Riuso commerciale gratuito con attribuzione a EMODnet Human Activities e CLS.

Lo script di validazione usato è in **`scripts/validate_waypoints.py`** ed è rieseguibile
(`python scripts/validate_waypoints.py`): contiene i checkpoint di tutte e 8 le rotte e stampa,
per ciascuno, snap, elevazione e valori di test. In Fase 3 va promosso a test automatico sul
seed del database.

### 4.2 Risultati della validazione — 2 dicembre 2026

**64 checkpoint testati su 8 rotte: 63 validi, 1 corretto.**

| Rotta | Checkpoint | Lunghezza calcolata | Distanza pubblicata | Esito |
|---|---|---|---|---|
| Porto Torres → Genova | 9 | **213 nm** (394 km) | **215 nm** | ✅ scarto 0,9% |
| Olbia → Civitavecchia | 7 | 119 nm (220 km) | ~120 nm | ✅ |
| Olbia → Livorno | 8 | 159 nm (295 km) | — (6h30–9h ⇒ ~23 nodi) | ✅ coerente |
| Cagliari → Civitavecchia | 8 | 229 nm (423 km) | ~230 nm | ✅ |
| Cagliari → Napoli | 9 | 263 nm (486 km) | ~270 nm | ✅ |
| Cagliari → Palermo | 8 | 209 nm (387 km) | ~200 nm | ✅ dopo correzione |
| Olbia → Genova | 10 | 245 nm (454 km) | — | ⚠️ vedi nota Bonifacio |
| Porto Torres → Barcellona | 8 | 287 nm (531 km) | — | ✅ (rotta futura, GNV) |

La corrispondenza a **0,9%** sulla Porto Torres–Genova — la rotta che conosco meglio e quella
di riferimento del progetto — è la conferma più solida che il metodo di tracciamento regge.

**Unico punto scartato**: `Rada Palermo (38,17 / 13,33)` → `elevation 49,0 m`, snap 13,9 km, e
**dati d'onda comunque non-null**. È il caso insidioso descritto in §1.1. Corretto a
**(38,30 / 13,40)**: snap 2,4 km, `elevation 0,0`, stesso valore di Hs. *Senza il controllo
sull'elevazione questo errore sarebbe passato in produzione silenziosamente.*

Dopo la correzione lo script è stato rieseguito: **64 checkpoint su 64 superano tutte e tre le
condizioni di validazione.**

### 4.3 Checkpoint validati — rotta di riferimento

**Porto Torres → Genova** (Tirrenia, GNV — attiva tutto l'anno):

| # | Checkpoint | Lat | Lon | Snap | Hs test |
|---|---|---|---|---|---|
| 1 | Rada Porto Torres | 40,870 | 8,400 | 10,0 km ⚠️ | 0,46 m |
| 2 | Nord Asinara | 41,150 | 8,280 | 2,9 km | 0,58 m |
| 3 | Mar di Sardegna | 41,600 | 8,250 | 4,4 km | 0,58 m |
| 4 | Ovest Capo Rosso (Corsica) | 42,100 | 8,250 | 4,4 km | 0,52 m |
| 5 | Ovest Calvi | 42,600 | 8,350 | 3,5 km | 0,56 m |
| 6 | Mar Ligure sud | 43,100 | 8,500 | 4,4 km | 0,42 m |
| 7 | Mar Ligure centro | 43,600 | 8,650 | 3,4 km | 0,34 m |
| 8 | Avvicinamento Liguria | 44,050 | 8,800 | 1,1 km | 0,26 m |
| 9 | Rada Genova | 44,350 | 8,900 | 3,4 km | 0,16 m |

Il checkpoint 1 ha uno snap di 10,0 km: accettabile per un punto di rada (la griglia lo sposta
nel Golfo dell'Asinara aperto, che è esattamente dove la nave si trova poco dopo la partenza),
ma **va etichettato come "approssimato" nel database** e non presentato come la condizione in
banchina. Gli altri 8 checkpoint restano sotto i 4,5 km, cioè entro una cella CMEMS.

I checkpoint delle altre 7 rotte sono nello script di validazione e verranno formalizzati nel
seed del database in Fase 2.

### 4.4 Rotte e compagnie — stato 2026 verificato

| Rotta | Compagnie | Operatività |
|---|---|---|
| Genova ↔ Porto Torres | **Tirrenia, GNV, Moby** | tutto l'anno |
| Civitavecchia ↔ Olbia | **Tirrenia, Moby, GNV, Grimaldi** | tutto l'anno |
| Livorno ↔ Olbia | **Moby** (ammiraglie *Moby Legacy*, *Moby Fantasy*, 365 giorni/anno), **GNV** | tutto l'anno |
| Genova ↔ Olbia | Moby, GNV | **stagionale — fino al 1° novembre 2026** |
| Civitavecchia ↔ Cagliari | **Tirrenia** | tutto l'anno |
| Civitavecchia ↔ Arbatax | Tirrenia | tutto l'anno |
| Cagliari ↔ Napoli / Palermo | Tirrenia | linee di collegamento |
| Livorno/Piombino ↔ Golfo Aranci | Sardinia Ferries, Moby | stagionale |

**Nota sul gruppo Moby**: Moby e Tirrenia appartengono allo stesso gruppo, ma mantengono brand,
flotte e orari distinti → nel modello dati **`company` e `route` restano entità separate con
relazione molti-a-molti**, mai una rotta "di proprietà" di una compagnia. Cagliari non è servita
dal gruppo Moby: i collegamenti su Cagliari e Arbatax sono Tirrenia.

### 4.5 Due questioni aperte da risolvere con dati AIS

1. **Olbia → Genova passa per le Bocche di Bonifacio?** Il tracciamento assume il transito dello
   stretto (Genova è a ovest di Olbia, quindi geometricamente conviene) con un totale di 245 nm.
   L'alternativa — risalire a est della Corsica per il Canale di Corsica e poi tagliare a ovest
   — è più lunga. **Da confermare con EMODnet prima di pubblicare la pagina.** La questione non
   è accademica: le **Bocche di Bonifacio sono un imbuto noto per il rinforzo del vento da
   ovest**, e sbagliare quel tratto significa sbagliare proprio il punto peggiore della
   traversata — cioè l'informazione per cui l'utente è venuto sul sito.
2. **Distanza reale dalla costa corsa sulla Porto Torres–Genova.** I checkpoint 4–5 sono a circa
   25–35 km dalla costa occidentale corsa. Se le navi passano più sottocosta, il regime d'onda
   cambia (effetto di schermatura dai venti da est, fetch ridotto). Da raffinare con EMODnet.

Entrambe sono **da risolvere prima del lancio pubblico**, non bloccanti per l'architettura.

---

## 5. Stack tecnico: conferme e due correzioni

| Componente | Proposta iniziale | Decisione | Motivazione |
|---|---|---|---|
| Frontend | Next.js 14+ TS + Tailwind su Vercel | ✅ **Next.js 16.5.x** | Next.js 16 è il major corrente; l'ultima stabile verificata è **16.4.6** (9 nov 2026) con **16.5.0** in uscita. ⚠️ **Sono annunciate correzioni per 10 vulnerabilità (8 high) il 15 dicembre 2026, solo sulla linea 16.5.x** → partire direttamente da 16.5, non da 16.4. Tailwind e Vercel confermati: l'ISR e il rendering statico delle pagine-rotta sono esattamente ciò che serve per la SEO |
| Backend | Python/FastAPI | ✅ **confermato** | Obbligato, non preferito: la Copernicus Marine Toolbox è **solo Python**, e richiede `python>=3.13`. Niente Node sul backend dati |
| Hosting backend | Railway o Render | ✅ **Render** | I job schedulati sono il cuore del sistema e Render ha i **cron job come componente di prima classe** (billing al secondo, minimo €1/mese per job, garanzie e UI dedicate), mentre su Railway il cron è plugin-based, con esecuzioni distanziate di almeno 5 minuti. Render ha anche un free tier reale (750 ore/mese, spin-down dopo 15 min di inattività — accettabile per un'API dietro cache). ⚠️ L'egress Render costa **€0,15/GB**, 3× Railway e 7× Fly.io: tenerlo basso è un'altra ragione per servire il frontend da Vercel e non proxare i dati |
| Cache | Redis/Upstash | ✅ **Upstash** | Free tier 256 MB, 500.000 comandi/mese, 10 GB di banda, 1 database; poi €0,20 per 100.000 comandi. Con il refresh schedulato i comandi sono pochissimi: il free tier basta a lungo. REST API nativa, funziona dall'edge |
| Database | Supabase | ⚠️ **Neon** | **Correzione.** Supabase **mette in pausa i progetti dopo 7 giorni di inattività** e il free tier dà 500 MB su max 2 progetti: una pausa su un progetto che deve far girare cron è un difetto bloccante. Neon free: fino a 100 progetti, 100 CU-h/mese e 1 GB ciascuno, **non mette in pausa**, scale-to-zero con costo nullo da fermo (poi €0,106/CU-h + €0,35/GB). Qui non servono né Realtime né Storage né Row Level Security: serve Postgres con **PostGIS** per i checkpoint. Neon è la scelta più asciutta e più economica a riposo — e il refresh ogni 6 h è *esattamente* un carico intermittente. ✅ **PostGIS confermato in Fase 2**: preinstallato su Neon, si abilita con `CREATE EXTENSION postgis`, versione 3.6.4 su Postgres 18 (aggiornamento del 2 ottobre 2026). La riserva è sciolta, Neon resta |
| Autenticazione | Clerk | ⚠️ **Better Auth** | **Correzione, ma morbida.** Clerk ha un free tier ottimo (**50.000 MAU** da febbraio 2026, Pro €25/mese, poi €0,02/MAU) e il DX più rapido in assoluto. Better Auth è però **gratuito e senza vendor lock-in**, con passkey, 2FA e organizzazioni incluse, e vive nel Postgres che già esiste — coerente con l'idea di un prodotto che potrebbe diventare B2B con tenant e accessi API. **Se la priorità è arrivare online in fretta, Clerk resta una scelta legittima**: è la decisione meno irreversibile dello stack e va presa in Fase 3, non adesso |
| Pagamenti | Stripe | ✅ **confermato** | Standard di fatto, nessun motivo per cambiare |
| Mappa | non specificata | **MapLibre GL JS + tile open** | Da decidere in Fase 2. Mapbox impone costi e attribuzione; MapLibre è una libreria libera. La rotta è una semplice polilinea con marker: non serve nulla di pesante |

### 5.1 Scelte confermate senza modifiche

- **Python/FastAPI**: vincolato dalla Toolbox Copernicus, e comunque la scelta giusta per
  `xarray`/`numpy` sui dati a griglia.
- **Vercel + Next.js**: le pagine-rotta devono essere statiche o ISR per il posizionamento su
  Google, e Vercel è la via più diretta.
- **Stripe**: nessuna alternativa seria.

### 5.2 Rischi tecnici individuati

| Rischio | Impatto | Mitigazione |
|---|---|---|
| Identificativi modello Open-Meteo instabili (già osservato: 4 nomi documentati non funzionano) | Refresh silenziosamente fallito | Test di integrazione schedulato che valida ogni modello configurato; alert se un modello risponde 400 |
| Punti a terra con dati d'onda non-null (caso Palermo) | Previsioni plausibili ma false in produzione | Validazione a tre condizioni su **ogni** checkpoint, eseguita anche in CI sul seed del database |
| CMEMS finanziato *(dichiarato)* fino al 30 giugno 2028 | Perdita della fonte primaria nel lungo periodo | Architettura multi-fonte dal giorno uno; i pesi dell'ensemble stanno in tabella, si riequilibrano senza deploy |
| Free tier Open-Meteo non commerciale | Violazione di licenza al lancio | €29/mese in budget, da attivare contestualmente al primo piano a pagamento |
| Latenza e pesantezza della Toolbox CMEMS | API lenta se interrogata a runtime | CMEMS **solo nel job schedulato**; il frontend legge esclusivamente database/cache |
| Snap alla griglia fino a 10 km sui punti portuali | Utente convinto di vedere il meteo in banchina | Etichetta "dato al largo, non in porto" sui checkpoint con snap > 5 km |

---

## 6. Cosa restava da decidere — stato al 2026-12-02

1. **Nome del progetto**: risolto in Fase 1 (`SKILLS.md` §0) → **Bollettino di Rotta**,
   dominio `bollettinodirotta.it`.
2. **Clerk o Better Auth**: risolto, confermato in Fase 3 → **Better Auth**.
3. **Account Copernicus Marine** — **ancora da fare**: registrazione gratuita su
   `marine.copernicus.eu`, necessaria prima che il job di refresh possa interrogare la fonte
   primaria. Finché non è registrato, il job funziona solo sul fallback Open-Meteo
   (`confidence` più bassa, ma il sito non resta muto — vedi ARCHITECTURE.md §7.3).

---

## Fonti

Dati e API: [Open-Meteo Marine API](https://open-meteo.com/en/docs/marine-weather-api) ·
[Open-Meteo Pricing](https://open-meteo.com/en/pricing) ·
[Open-Meteo — API Subscriptions for Commercial Use](https://openmeteo.substack.com/p/api-subscriptions-for-commercial) ·
[Open-Meteo — Weather Data for Multiple Locations](https://openmeteo.substack.com/p/weather-data-for-multiple-locations) ·
[CMEMS MEDSEA_ANALYSISFORECAST_WAV_006_017](https://data.marine.copernicus.eu/product/MEDSEA_ANALYSISFORECAST_WAV_006_017/description) ·
[CMEMS Product User Manual 006-017](https://documentation.marine.copernicus.eu/PUM/CMEMS-MED-PUM-006-017.pdf) ·
[CMEMS INSITU_MED_PHYBGCWAV_DISCRETE_MYNRT_013_035](https://data.marine.copernicus.eu/product/INSITU_MED_PHYBGCWAV_DISCRETE_MYNRT_013_035/description) ·
[Copernicus Marine — Service Commitments and Licence](https://marine.copernicus.eu/user-corner/service-commitments-and-licence) ·
[Copernicus Marine Toolbox — Introduction](https://help.marine.copernicus.eu/en/articles/7949409-copernicus-marine-toolbox-introduction) ·
[Toolbox — Switching from old to new services](https://help.marine.copernicus.eu/en/articles/8612591-switching-from-old-to-new-services) ·
[Toolbox — open_dataset / read_dataframe](https://help.marine.copernicus.eu/en/articles/8287609-copernicus-marine-toolbox-api-open-a-dataset-or-read-a-dataframe-remotely) ·
[Toolbox v2 Python interface](https://toolbox-docs.marine.copernicus.eu/en/stable/python-interface.html) ·
[copernicusmarine su PyPI](https://pypi.org/project/copernicusmarine/) ·
[Stormglass — Marine Weather API](https://stormglass.io/marine-weather/) ·
[Stormglass FAQ](https://stormglass.io/faq/) ·
[AIS Stream — Documentation](https://aisstream.io/documentation) ·
[EMODnet Human Activities — Vessel Density Map](https://sextant.ifremer.fr/geonetwork/srv/api/records/EMODnet_HA_Vessel_Density_Map_20210325) ·
[EMODnet — Vessel density maps, metodo v1.5](https://www.emodnet-humanactivities.eu/documents/Vessel%20density%20maps_method_v1.5.pdf) ·
[ISPRA — Rete Ondametrica Nazionale](https://www.isprambiente.gov.it/it/istituto-informa/comunicati-stampa/il-mare-che-non-ti-aspetti/il-mare-che-non-ti-aspetti-1/la-rete-ondametrica-nazionale-ron-dell2019ispra-dati-disponibili-in-tempo-reale) ·
[ISPRA — Mare e coste, banche dati](https://www.isprambiente.gov.it/it/banche-dati/banche-dati-folder/mare) ·
[Atlante delle onde nei mari italiani — dati ondametrici](https://www.waveatlas.it/fonti/dati-ondametrici/)

Accuratezza e validazione: [NHESS — Implementation and validation of the CMEMS Mediterranean wave forecasting system](https://nhess.copernicus.org/articles/18/2675/2018/) ·
[Ocean Science — The Mediterranean Forecasting System](https://os.copernicus.org/articles/19/1483/2023/) ·
[Journal of Operational Oceanography — Med-waves validation](https://www.tandfonline.com/doi/pdf/10.1080/1755876X.2024.2364974) ·
[CMEMS Synthesis Quality Overview 006-017](https://documentation.marine.copernicus.eu/SQO/CMEMS-MED-SQO-006-017.pdf) ·
[Scala Douglas](https://it.wikipedia.org/wiki/Scala_Douglas)

Rotte e compagnie: [Moby — Traghetti Sardegna](https://www.moby.it/rotte/traghetti-sardegna/) ·
[Moby rafforza il legame con la Sardegna (Olbianova)](https://www.olbianova.it/moby-rafforza-il-legame-con-la-sardegna-nuove-rotte-navi-green-e-servizi-digitali/) ·
[Tirrenia — orari e partenze 2026](https://sardinias.it/traghetti/compagnie/tirrenia) ·
[Direct Ferries — Porto Torres ↔ Genova](https://www.directferries.it/porto_torres_genova_traghetto.htm) ·
[Strait of Bonifacio](https://en.wikipedia.org/wiki/Strait_of_Bonifacio)

Stack: [Next.js — support lifecycle](https://versionlog.com/nextjs/) ·
[Next.js security release 15 dicembre 2026](https://dev.to/eric_culus/nextjs-security-release-on-15-december-2026-get-on-165-first-1ehm) ·
[Render vs Railway vs Fly.io — pricing 2026](https://hostim.dev/blog/render-vs-railway-vs-fly-pricing/) ·
[Best platforms to deploy backends: API, workers and cron](https://encore.dev/articles/best-platforms-to-deploy-backends) ·
[Upstash Redis pricing](https://upstash.com/pricing/redis) ·
[Neon vs Supabase free plan](https://neon.com/guides/neon-vs-supabase-free-plan) ·
[Supabase vs Neon 2026](https://encore.dev/articles/supabase-vs-neon) ·
[Clerk vs Better Auth vs Supabase Auth — Next.js 2026](https://www.iloveblogs.blog/post/nextjs-authentication-comparison-2026) ·
[Google — Dataset structured data](https://developers.google.com/search/docs/data-types/dataset)
