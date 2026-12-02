# Dati strutturati — template pronti

Tutto in **JSON-LD** dentro `<script type="application/ld+json">`. In Next.js si rende con

```tsx
<script
  type="application/ld+json"
  dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
/>
```

`JSON.stringify` su un oggetto costruito in codice, mai una stringa template concatenata a
mano: i valori arrivano dal database e un apice in un nome di porto romperebbe il blocco.

## Indice

1. [Dataset — la pagina-rotta](#1-dataset--la-pagina-rotta)
2. [BreadcrumbList](#2-breadcrumblist)
3. [Organization + WebSite](#3-organization--website)
4. [Article — glossario e FAQ](#4-article--glossario-e-faq)
5. [Contenuto a pagamento](#5-contenuto-a-pagamento)
6. [Cosa non usare e perché](#6-cosa-non-usare-e-perché)

---

## 1. `Dataset` — la pagina-rotta

Il tipo corretto per una pagina di previsioni, perché è letteralmente ciò che la pagina è:
una serie di misure su punti geografici in un intervallo di tempo. Dà visibilità in **Google
Dataset Search** — non un rich result nella SERP generale. Aspettativa calibrata: è un canale
secondario, ma è onesto e costa poco.

Proprietà **obbligatorie** per Google: `name`, `description`. Tutto il resto è consigliato, ma
`spatialCoverage`, `temporalCoverage`, `variableMeasured`, `creator` e `license` sono ciò che
rende il blocco effettivamente utile.

```json
{
  "@context": "https://schema.org",
  "@type": "Dataset",
  "name": "Previsioni meteo-marine — traghetto Porto Torres → Genova",
  "description": "Altezza d'onda, swell, vento e temperatura del mare previsti su 9 checkpoint lungo la rotta del traghetto da Porto Torres a Genova, aggiornati ogni 6 ore.",
  "url": "https://bollettinodirotta.it/rotte/porto-torres-genova",
  "inLanguage": "it",
  "isAccessibleForFree": true,
  "license": "https://creativecommons.org/licenses/by/4.0/",
  "creator": { "@id": "https://bollettinodirotta.it/#organization" },
  "dateModified": "2026-12-02T08:14:00Z",
  "temporalCoverage": "2026-12-02T00:00:00Z/2026-12-09T00:00:00Z",
  "spatialCoverage": {
    "@type": "Place",
    "name": "Rotta Porto Torres – Genova (Mar di Sardegna, Mar Ligure)",
    "geo": {
      "@type": "GeoShape",
      "line": "40.870,8.400 41.150,8.280 41.600,8.250 42.100,8.250 42.600,8.350 43.100,8.500 43.600,8.650 44.050,8.800 44.350,8.900"
    }
  },
  "variableMeasured": [
    {
      "@type": "PropertyValue",
      "name": "Altezza d'onda significativa",
      "alternateName": "significant wave height",
      "unitCode": "MTR",
      "description": "Media del terzo di onde più alte, in metri."
    },
    {
      "@type": "PropertyValue",
      "name": "Altezza dello swell",
      "unitCode": "MTR"
    },
    {
      "@type": "PropertyValue",
      "name": "Periodo d'onda",
      "unitCode": "SEC"
    },
    {
      "@type": "PropertyValue",
      "name": "Velocità del vento a 10 m",
      "unitCode": "KNT"
    },
    {
      "@type": "PropertyValue",
      "name": "Temperatura superficiale del mare",
      "unitCode": "CEL"
    }
  ],
  "isBasedOn": [
    {
      "@type": "Dataset",
      "name": "Mediterranean Sea Waves Analysis and Forecast",
      "identifier": "https://doi.org/10.48670/mds-00373",
      "creator": { "@type": "Organization", "name": "E.U. Copernicus Marine Service" }
    }
  ]
}
```

Note sui campi che si sbagliano facilmente:

- **`geo.line`** vuole coppie `lat,lon` separate da spazio. Vanno generate dai checkpoint
  ordinati per `seq`, non scritte a mano.
- **`unitCode`** usa i codici UN/CEFACT, non simboli: `MTR` metri, `SEC` secondi, `KNT` nodi,
  `CEL` gradi Celsius, `MTS` metri al secondo. `"m"` o `"°C"` sono ignorati.
- **`temporalCoverage`** è un intervallo ISO 8601 con `/`, e deve coprire *la finestra che la
  pagina mostra davvero*.
- **`dateModified`** viene dal timestamp dell'ultimo refresh, non da `new Date()`: deve dire la
  verità su quando il dato è cambiato.
- **`creator`** usa `@id` per riferirsi all'`Organization` dichiarata una volta sola nel layout.

## 2. `BreadcrumbList`

L'unico rich result di questa pagina che Google mostra ancora nella SERP. Vale la pena farlo
bene: tre livelli, e **la pagina corrente non ha `item`**.

```json
{
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
    {
      "@type": "ListItem",
      "position": 1,
      "name": "Home",
      "item": "https://bollettinodirotta.it/"
    },
    {
      "@type": "ListItem",
      "position": 2,
      "name": "Rotte",
      "item": "https://bollettinodirotta.it/rotte"
    },
    {
      "@type": "ListItem",
      "position": 3,
      "name": "Porto Torres – Genova"
    }
  ]
}
```

Il breadcrumb dichiarato deve corrispondere a un breadcrumb **visibile** in pagina.

## 3. `Organization` + `WebSite`

Una volta sola, nel layout radice. Con `@id` stabile, così gli altri blocchi lo referenziano
invece di duplicarlo.

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://bollettinodirotta.it/#organization",
      "name": "Bollettino di Rotta",
      "url": "https://bollettinodirotta.it/",
      "logo": "https://bollettinodirotta.it/logo.png",
      "description": "Previsioni meteo-marine lungo le rotte dei traghetti da e per la Sardegna."
    },
    {
      "@type": "WebSite",
      "@id": "https://bollettinodirotta.it/#website",
      "url": "https://bollettinodirotta.it/",
      "name": "Bollettino di Rotta",
      "inLanguage": "it",
      "publisher": { "@id": "https://bollettinodirotta.it/#organization" }
    }
  ]
}
```

> Non aggiungere `potentialAction` / `SearchAction` per il sitelinks searchbox: Google l'ha
> ritirato nel novembre 2023. È markup morto.

## 4. `Article` — glossario e FAQ

La FAQ e il glossario sono contenuto informativo, e `Article` è il tipo che Google serve
ancora. Qui `FAQPage` **non** va usato per i rich result: ritirato il 7 maggio 2026.

```json
{
  "@context": "https://schema.org",
  "@type": "Article",
  "headline": "Che cos'è l'altezza d'onda significativa",
  "description": "Perché un'onda da 1,5 metri non significa che tutte le onde siano alte 1,5 metri, e come leggere il dato prima di una traversata.",
  "inLanguage": "it",
  "datePublished": "2026-12-02",
  "dateModified": "2026-12-02",
  "author": { "@id": "https://bollettinodirotta.it/#organization" },
  "publisher": { "@id": "https://bollettinodirotta.it/#organization" },
  "mainEntityOfPage": {
    "@type": "WebPage",
    "@id": "https://bollettinodirotta.it/glossario/altezza-onda-significativa"
  }
}
```

Se un giorno serve un formato domanda-risposta marcato, il tipo vivo è **`QAPage`** (una sola
domanda per pagina, con risposte), non `FAQPage`. Da usare solo se la pagina è davvero
strutturata così.

## 5. Contenuto a pagamento

Googlebot arriva come utente anonimo. Se vede meno di un abbonato e non lo dichiari, è
cloaking. Il tipo di dati strutturati **subscription and paywalled content** è ancora
supportato ed è il modo corretto di dirlo.

```json
{
  "@context": "https://schema.org",
  "@type": "Dataset",
  "name": "Previsioni meteo-marine — traghetto Porto Torres → Genova",
  "isAccessibleForFree": false,
  "hasPart": [
    {
      "@type": "WebPageElement",
      "isAccessibleForFree": false,
      "cssSelector": ".previsione-estesa"
    }
  ]
}
```

Due condizioni perché funzioni:

- `cssSelector` deve puntare al **contenitore reale** della sezione chiusa. Se la classe cambia
  in un refactor, il markup mente: va presa da una costante condivisa col componente, non
  riscritta.
- La parte **gratuita** resta `isAccessibleForFree: true` a livello di pagina solo se è
  effettivamente il contenuto principale servito. Se la pagina nel suo insieme è chiusa, il
  valore di pagina è `false`.

## 6. Cosa non usare e perché

| Tipo | Stato | Conseguenza se lo usi |
|---|---|---|
| `WeatherForecast`, `WeatherObservation`, `WeatherCondition` | **Non esistono in schema.org** | Blocco ignorato; se contraddice la pagina, rischio di segnalazione |
| `FAQPage` per ottenere i rich result | Rich result ritirato il **7 maggio 2026** | Nessun effetto in SERP. Il markup resta valido ma inutile a questo scopo |
| `HowTo` | Rimosso da mobile (ago. 2023) e desktop | Nessun effetto |
| `WebSite` + `SearchAction` (sitelinks searchbox) | Ritirato a nov. 2023 | Nessun effetto |
| `Product` / `AggregateRating` su una pagina-rotta | Fuori contesto | Una previsione non è un prodotto recensito: markup fuorviante |
| `Event` per una partenza | Tecnicamente plausibile, ma non è ciò che la pagina mostra | Mismatch fra markup e contenuto visibile |

La regola che riassume tutte le righe sopra: **il markup descrive la pagina, non la desidera.**
Aggiungere tipi non migliora il posizionamento; la corrispondenza con il contenuto sì.
