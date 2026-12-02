# Cache di Next.js 16 e Core Web Vitals

Due argomenti, un solo motivo per tenerli insieme: la cache decide il TTFB, il TTFB decide
l'LCP, e l'LCP è una delle tre metriche che Google misura. Sbagliare la cache è il modo più
rapido di perdere posizionamento su questo sito.

## 1. Il modello di cache di Next.js 16

### Cosa è cambiato

Fino a Next.js 14 la cache era implicita: `fetch` veniva memorizzato, le route erano statiche
per default, e bisognava lavorare per renderle dinamiche. **In Next.js 16 è l'opposto: niente
è in cache se non lo chiedi, e ogni pagina gira dinamica a ogni richiesta.**

Questo non si nota in sviluppo — in locale tutto è veloce — e si nota in produzione come un
TTFB alto su ogni visita. È il tipo di regressione che non produce errori.

### Le due strade

| | ISR classico ✅ *scelta del progetto* | Cache Components |
|---|---|---|
| Come si attiva | Non si attiva niente: `export const revalidate = N` + `generateStaticParams` | `cacheComponents: true` in `next.config.ts`, poi `'use cache'` |
| Controllo del tempo | `revalidate` | `cacheLife()` |
| Invalidazione puntuale | `revalidatePath()` / `revalidateTag()` | `cacheTag()` |
| Stato in Next.js 16 | Funziona **esattamente come prima** | Modello nuovo, opt-in totale |
| Trappole | — | Con il flag attivo, un segmento che esporta `revalidate`, `dynamic` o `fetchCache` **fa fallire la build**; `runtime = 'edge'` non è supportato; se `'use cache'` è in testa al file, anche `generateMetadata` e `generateStaticParams` devono essere `async` |

**La scelta per questo progetto è l'ISR classico**, e la ragione è che il caso d'uso è il più
semplice che esista: i dati cambiano quattro volte al giorno, a orari noti. `revalidate`
allineato al job di refresh risolve tutto senza introdurre un modello nuovo.

`cacheTag()` diventerebbe interessante solo nel giorno in cui il backend volesse invalidare
*una singola rotta* appena finito il suo refresh, invece di aspettare la scadenza. È un
miglioramento, non un requisito di lancio: rimandarlo non costa niente, adottarlo adesso
costa un modello di cache in più da capire.

### Come scegliere `revalidate`

Allinealo al refresh, con un margine. Se il job gira ogni 6 ore, `revalidate` a 6 ore esatte
significa che la pagina scade proprio mentre il job sta scrivendo: la prima richiesta dopo la
scadenza rigenera leggendo dati a metà. Un valore un po' più corto (es. 1–2 ore) fa rigenerare
più spesso leggendo dal database, che è economico, e fa sì che il dato nuovo compaia entro
poco dal refresh senza dipendere da un'invalidazione esplicita.

In concreto: `export const revalidate = 3600`. Il costo è una query al database all'ora per
rotta; il beneficio è che non esiste una finestra in cui la pagina serve dati di due cicli
indietro.

### Cosa rende dinamica una pagina per sbaglio

Una sola di queste, in qualunque punto dell'albero di server component, e la pagina diventa
dinamica per sempre:

- `cookies()`, `headers()`, `draftMode()`
- leggere `searchParams` nella pagina
- `export const dynamic = 'force-dynamic'`
- un `fetch` con `cache: 'no-store'`
- `connection()` / `after()` usati in modo che forzino il rendering per richiesta

**Verifica dopo ogni modifica:** nell'output di `next build` la rotta deve comparire come
statica. Se è diventata dinamica, non andare avanti: cerca quale di queste l'ha causata.
È un controllo di cinque secondi che previene la regressione più costosa del progetto.

### Dove sta la cache, nel complesso

Quattro livelli, ognuno con un compito diverso. Vale la pena averli chiari perché un bug di
"dato vecchio" si diagnostica sapendo quale livello sta rispondendo:

1. **Postgres** — la verità. Scritto dal job di refresh.
2. **Upstash Redis** — cache calda delle risposte già composte per rotta, con TTL allineato al
   prossimo refresh. Evita di ricomporre l'ensemble a ogni rigenerazione.
3. **ISR di Next.js** — la pagina HTML generata, con `revalidate`.
4. **CDN di Vercel** — distribuzione.

Il frontend non parla mai con le API esterne. Se una pagina mostra dati freschi solo dopo un
redeploy, il livello da guardare è il 3; se li mostra vecchi subito dopo il refresh, è il 2.

## 2. Core Web Vitals

### Le soglie

Valutate al **75° percentile dei caricamenti reali** (dati di campo CrUX, non di laboratorio),
e vanno superate **tutte e tre**:

| Metrica | Cosa misura | Good | Poor |
|---|---|---|---|
| **LCP** | tempo per dipingere l'elemento più grande | ≤ 2,5 s | > 4,0 s |
| **INP** | reattività all'interazione | ≤ 200 ms | > 500 ms |
| **CLS** | stabilità visiva | ≤ 0,1 | > 0,25 |

Nota pratica: CrUX ha bisogno di traffico reale e di una finestra di 28 giorni. Nelle prime
settimane dopo il lancio esisteranno solo i numeri di laboratorio di PageSpeed Insights, che
sono un indizio, non il verdetto. Non inseguire un punteggio Lighthouse perfetto: inseguire
le tre metriche sul campo.

### I quattro rischi di questo sito, in ordine

**① La mappa — minaccia LCP e INP insieme.**
È il contenuto più pesante della pagina, ma non è quello che l'utente deve leggere per primo.
- In cima va il verdetto testuale (grado Douglas, denominazione, confidenza): leggero, ed è
  l'LCP.
- La mappa entra con `next/dynamic` e `ssr: false`, sotto la piega.
- MapLibre invece di librerie più pesanti; la rotta è una polilinea con marker, non serve
  altro.

**② CLS da grafici e mappa — il più banale e il più frequente.**
Ogni contenitore che si riempie dopo il primo render deve avere **altezza riservata prima**:

```css
.chart-slot { aspect-ratio: 16 / 9; }      /* oppure height: 280px */
.map-slot   { aspect-ratio: 4 / 3; min-height: 320px; }
```

Si previene con una riga. Si diagnostica male, perché dipende dalla velocità della rete di
chi visita.

**③ INP dal layer di hover dei grafici.**
Il crosshair e il tooltip sono richiesti dal design dei grafici, ma un handler `mousemove` non
throttled sfonda i 200 ms su un telefono di fascia media.
- Throttle su `requestAnimationFrame`, un solo frame di lavoro per movimento.
- Nessuna lettura di `getBoundingClientRect` dentro l'handler: misura una volta e riusa, e
  rimisura su `resize`.
- Su touch il crosshair segue il dito: le soglie di hit target vanno più larghe del marker.

**④ Font.**
Causa classica di LCP lento *e* di CLS, insieme.
- `next/font` con `display: 'swap'`.
- Preload del **solo** carattere usato nel titolo; gli altri pesi arrivano dopo.
- Fallback stack dichiarato con metriche simili, così lo swap non muove il testo.

### Dove misurare

| Strumento | Cosa dà | Quando |
|---|---|---|
| `next build` | statico vs dinamico, peso dei bundle | a ogni modifica |
| PageSpeed Insights, **da mobile**, su una pagina-rotta reale | numeri di laboratorio + campo se disponibile | prima del lancio e dopo ogni cambio importante |
| Search Console → Core Web Vitals | i numeri che contano, sul campo | dopo 28 giorni di traffico |

La misurazione da **mobile** non è un dettaglio: chi cerca il meteo del traghetto la sera
prima di partire lo fa dal telefono, spesso in condizioni di rete mediocri. È quello il
percentile che conta.
