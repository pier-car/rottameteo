---
name: seo-rotte
description: >-
  SEO invariants for Bollettino di Rotta's route pages — the rules that decide whether a
  forecast page ranks on Google. Use this whenever you touch anything under app/rotte/,
  app/sitemap.ts, app/robots.ts, generateMetadata, generateStaticParams, JSON-LD /
  structured data, Open Graph images, canonical URLs, next.config caching, or a page that
  renders a chart or the route map. Also use it when the work sounds like "add a new
  route", "make this page rank", "add structured data", "fix the meta tags", "why is this
  page slow", or any change to how a route page is rendered or cached — even when SEO is
  not mentioned, because these pages exist to be found on Google and the failure modes are
  silent. Not for the FAQ/glossary copy itself (that's editorial), and not for backend
  forecast code that renders no page.
---

# SEO delle pagine-rotta

Le pagine-rotta sono il canale di acquisizione del prodotto: qualcuno digita
"meteo traghetto Porto Torres Genova" la sera prima di partire e deve trovare noi. Tutto il
resto del sito può essere imperfetto; queste pagine no.

Il problema è che gli errori qui **sono silenziosi**. Una pagina senza canonical viene servita,
è bella e non ranka. Una pagina resa dinamica per sbaglio funziona in locale e ha un TTFB
fuori soglia in produzione. Non c'è un test rosso che te lo dice. Per questo gli invarianti
qui sotto vanno verificati esplicitamente, non sperati.

## Prima di toccare qualsiasi cosa: tre fatti del 2026 che smentiscono l'intuizione

Queste tre cose sono cambiate di recente e la maggior parte della documentazione in rete —
e dell'istinto di chi ha fatto SEO prima — è ancora tarata sul mondo precedente.

1. **Next.js 16 non mette più niente in cache per default.** La cache implicita è stata
   rimossa: ogni pagina, componente e funzione gira dinamica a ogni richiesta se non le dici
   il contrario. È l'errore più costoso possibile su questo progetto, perché non si vede in
   sviluppo.
2. **I rich result FAQ sono stati ritirati il 7 maggio 2026**, quelli HowTo già nel 2023.
   Marcare una FAQ con `FAQPage` sperando nell'accordion in SERP è lavoro buttato. La FAQ
   serve ancora, ma come contenuto — non come markup che produce un widget.
3. **schema.org non ha tipi per il meteo.** `WeatherForecast`, `WeatherObservation` e
   `WeatherCondition` **non esistono**. Qualunque guida o snippet che li usi è sbagliato, e
   Google ignora il blocco (o, se contraddice la pagina, lo tratta come spam).

## I sei invarianti

### 1. Una pagina-rotta è statica, sempre

Il contenuto cambia ogni 6 ore, quanto il job di refresh. Non c'è nessuna ragione per cui
debba essere calcolato a ogni visita, e ogni millisecondo di TTFB è LCP che non recuperi.

- `generateStaticParams` deve esistere su `app/rotte/[slug]/page.tsx` ed elencare tutte le
  rotte attive, così le pagine sono generate in build.
- `export const revalidate = <secondi>` allineato al refresh, non un numero inventato.
- **Non attivare `cacheComponents`** in `next.config.ts` senza una ragione precisa: con quel
  flag un segmento che esporta `revalidate`, `dynamic` o `fetchCache` **fa fallire la build**,
  e `runtime = 'edge'` non è supportato. L'ISR classico continua a funzionare in Next.js 16
  esattamente come prima, e per un carico che cambia ogni 6 ore è la scelta semplice e giusta.
- Niente `cookies()`, `headers()` o `searchParams` nella pagina-rotta: una sola lettura di
  quelle API la rende dinamica per sempre. Se serve personalizzazione (rotta preferita,
  unità di misura), va in un componente client che legge `localStorage`, non nel server
  component.

Dopo una modifica, controlla l'output di build: la rotta deve comparire come statica
(`●` / `SSG`), non dinamica (`ƒ`). Se è diventata dinamica, qualcosa l'ha "sporcata" — cerca
l'API dinamica che l'ha causato prima di andare avanti.

### 2. Un solo canonical, costruito da `SITE_URL`

Lo slug di una rotta è una chiave pubblica: una volta che Google l'ha indicizzato, cambiarlo
costa posizionamento e richiede un 301. Trattalo come un identificatore stabile, non come una
stringa di presentazione.

- `generateMetadata` imposta `alternates.canonical` su ogni pagina-rotta.
- L'URL assoluto viene **sempre** da una sola costante alimentata da variabile d'ambiente
  (`SITE_URL`), mai scritto in chiaro nei file. Dominio canonico: `bollettinodirotta.it`;
  il `.com` fa 301 verso il `.it`.
- Slug in forma `origine-destinazione` minuscolo, senza accenti e senza preposizioni:
  `/rotte/porto-torres-genova`.
- Le due direzioni sono **due pagine distinte** (`porto-torres-genova` e
  `genova-porto-torres`), non la stessa pagina con un parametro: sono due ricerche diverse e
  due traversate diverse. Ognuna ha il proprio canonical, che punta a sé stessa.

### 3. Dati strutturati solo sui tipi che Google serve davvero

Il markup deve corrispondere a quello che si vede in pagina. Markup che promette ciò che la
pagina non mostra è segnalabile come structured data spam, e il guadagno è zero comunque.

**Da usare**, in JSON-LD:

| Dove | Tipo | Cosa dà |
|---|---|---|
| Ogni pagina-rotta | `BreadcrumbList` | Rich result attivo e utile |
| Ogni pagina-rotta | `Dataset` (con `spatialCoverage` come `GeoShape` della rotta, `temporalCoverage`, `variableMeasured` come `PropertyValue`, `creator`, `license`, `isAccessibleForFree`) | Visibilità in Google Dataset Search. È accurato: la pagina *è* un dataset |
| Sito | `Organization` + `WebSite` | Nome del sito e pannello di conoscenza |
| Glossario, FAQ | `Article` + `BreadcrumbList` | Rich result attivo |
| Checkpoint | `Place` + `GeoCoordinates`, dentro il `Dataset` | Comprensione geografica |

**Da non usare**: `FAQPage` per ottenere rich result (ritirato), `HowTo` (rimosso), qualsiasi
tipo meteo (inesistente), e in generale un tipo scelto perché "fa più schema" — aggiungere
tipi non migliora il posizionamento, la pertinenza sì.

I template pronti sono in `references/structured-data.md`. Leggilo prima di scrivere un
blocco JSON-LD a mano: contiene le proprietà obbligatorie, che sono la parte che si dimentica.

### 4. La mappa non è l'elemento LCP

Una libreria di mappe è il contenuto più pesante della pagina, in download e in lavoro sul
main thread: minaccia LCP e INP insieme. Ma non è nemmeno la cosa che l'utente deve leggere
per prima — chi arriva da Google vuole sapere *com'è il mare*, e quello è testo.

- In cima alla pagina va il verdetto testuale: grado Douglas, denominazione italiana, grado di
  confidenza. È leggero, è l'LCP, ed è anche la risposta alla domanda.
- La mappa si carica sotto la piega, con `next/dynamic` e `ssr: false`.
- **Ogni contenitore di grafico o mappa ha un'altezza riservata** prima del render, via
  `aspect-ratio` o altezza esplicita. Un contenitore che cresce quando arrivano i dati è la
  causa più banale di CLS fuori soglia, e si previene con una riga di CSS.
- Il layer di hover dei grafici (crosshair e tooltip) va throttled su
  `requestAnimationFrame` e non deve ricalcolare layout dentro l'handler, o sfonda i 200 ms
  di INP su mobile.

Budget da rispettare, misurato al 75° percentile sul campo: **LCP ≤ 2,5 s · INP ≤ 200 ms ·
CLS ≤ 0,1**. Vanno superate tutte e tre. Dettagli e tecniche in
`references/caching-and-vitals.md`.

### 5. Il contenuto indicizzabile è quello gratuito

Qui SEO e modello freemium si incrociano, ed è facile sbagliare in un modo che costa traffico.
Googlebot vede la pagina come un utente non autenticato: **tutto ciò che sta dietro il
paywall è contenuto che non esiste, per il posizionamento.**

- La previsione gratuita (rotta corrente, orizzonte breve) deve essere nel markup servito,
  non caricata dopo l'autenticazione.
- La parte a pagamento va marcata con i dati strutturati di **subscription and paywalled
  content** (`isAccessibleForFree: false` più `hasPart` con il `cssSelector` della sezione
  chiusa) — che Google supporta ancora. Serve a non farsi accusare di cloaking quando
  Googlebot vede meno di un abbonato.
- Non nascondere mai la parte gratuita dietro un'interazione (tab, accordion chiuso,
  "mostra previsione"): va visibile nel primo frame.

### 6. Sitemap e robots si generano, non si scrivono

- `app/sitemap.ts` costruisce la sitemap **dall'elenco delle rotte attive in database**. Una
  sitemap mantenuta a mano diverge dalla realtà alla prima rotta aggiunta, e nessuno se ne
  accorge.
- `lastModified` per ogni pagina-rotta viene dal timestamp dell'ultimo refresh, così un
  crawler capisce che il contenuto si muove.
- `app/robots.ts`, non un file statico. Verifica che **non blocchi le immagini Open Graph**:
  un errore frequente e invisibile, che rompe le anteprime condivise.
- Immagini Open Graph **per rotta**, generate con `next/og` a build time. Un link condiviso su
  WhatsApp con la rotta e il mare previsto è un canale reale per un pubblico italiano in
  partenza, e una card generica lo spreca.

## Come chiudere un lavoro su una pagina-rotta

Prima di dire che è fatta, passa questa lista. Se non puoi verificare una voce, dillo invece
di assumerla.

1. L'output di build mostra la rotta come **statica**, non dinamica.
2. `generateStaticParams` copre tutte le rotte attive.
3. `alternates.canonical` presente, assoluto, derivato da `SITE_URL`, e punta a sé stesso.
4. JSON-LD presente e **solo** sui tipi della tabella al punto 3 — nessun tipo meteo, nessun
   `FAQPage` messo lì per i rich result.
5. Il JSON-LD descrive ciò che è visibile in pagina.
6. Ogni contenitore di grafico e la mappa hanno altezza riservata.
7. La mappa è dinamica, `ssr: false`, sotto la piega.
8. La previsione gratuita è nel markup servito a un utente anonimo.
9. La rotta compare in `sitemap.xml` con un `lastModified` sensato.
10. Esiste un'immagine OG specifica per questa rotta.

Per un controllo rapido e meccanico dei punti automatizzabili:

```bash
python .claude/skills/seo-rotte/scripts/check_seo.py
```

Lo script è **euristico**: cerca per grep i pattern di errore noti (tipi schema inesistenti,
`FAQPage`, canonical mancante, contenitori senza altezza, import statico della mappa). Un suo
"pulito" non sostituisce la lista sopra, ma intercetta a costo zero le regressioni più comuni
— ed è pensato per girare in CI.

## Riferimenti

| File | Quando leggerlo |
|---|---|
| `references/structured-data.md` | Prima di scrivere o modificare un blocco JSON-LD |
| `references/caching-and-vitals.md` | Prima di toccare `next.config.ts`, la cache, la mappa o un grafico |
