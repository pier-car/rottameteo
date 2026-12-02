# FASE 1 — Skill disponibili e requisiti trasversali

> Ricognizione delle skill Claude effettivamente disponibili in questa sessione, caricate e
> valutate il **2 dicembre 2026**, più le best practice sui fronti dove una skill non esiste.
> Dove una skill è stata **eseguita** e non solo letta, è segnalato.

**Esito in una riga:** due fronti su quattro hanno una skill vera e utile (data visualization,
correttezza), uno ne ha una parzialmente trasferibile (design), uno **non ha nessuna skill** e
va coperto con best practice documentate (SEO).

| Fronte | Skill disponibile | Verdetto |
|---|---|---|
| Design | `artifact-design` | ⚠️ Utile ma scritta per gli Artifact: ~60% trasferibile, il resto da ignorare |
| Data visualization | `dataviz` + `scripts/validate_palette.js` | ✅ **Direttamente applicabile, con vincoli vincolanti sul design delle pagine-rotta** |
| Accuratezza e correttezza | `code-review`, `security-review`, `simplify`, `update-config` | ✅ Utili, ma sono comandi di workflow: si usano in Fase 3 su un diff |
| SEO e visibilità | **nessuna** | ❌ Coperto con best practice verificate oggi |

---

## 0. Il nome è fissato: **Bollettino di Rotta**

Verifica di disponibilità eseguita il 2 dicembre 2026:

| Dominio | Metodo | Esito |
|---|---|---|
| `bollettinodirotta.it` | **whois.nic.it (TCP 43, registro autoritativo)** | ✅ **AVAILABLE** |
| `bollettinodirotta.com` | **RDAP Verisign** (404 = libero) | ✅ **libero** |
| `bollettino-di-rotta.it` / `.com` | idem | ✅ liberi (varianti difensive) |
| `bollettinorotta.it` / `.com` | idem | ✅ liberi (varianti difensive) |

Il metodo è stato controllato prima di fidarsene: `google.com` restituisce `200` su RDAP e
`google.it` restituisce `Status: ok` su whois, quindi i `404`/`AVAILABLE` sono informativi e non
falsi negativi.

→ **Nome e dominio canonico: `bollettinodirotta.it`**, con `.com` registrato in difesa e
redirect 301 verso `.it`. Il pubblico è italiano e il `.it` è il segnale giusto.
Da registrare prima della Fase 3, perché dominio canonico, `title`, Open Graph e `sitemap.xml`
dipendono da questa scelta e cambiarli dopo l'indicizzazione costa posizionamento.

> Nota: finché il dominio non è registrato, nel codice va usata **una sola costante**
> (`SITE_URL` da variabile d'ambiente), mai l'URL in chiaro sparso nei file.

---

## 1. Design — `artifact-design`

**Stato: caricata e letta integralmente.**

### Cos'è davvero

La skill è scritta per gli *Artifact* (pagine HTML singole ospitate su claude.ai). **Non è una
skill per applicazioni Next.js.** Va quindi usata come manuale di fondamenti, scartando
l'impalcatura specifica. Distinguo esplicito, perché applicare la parte sbagliata produrrebbe
codice assurdo in un progetto Next.js:

| Trasferibile al progetto | Da ignorare (specifico degli Artifact) |
|---|---|
| Gerarchia tipografica, abbinamento di caratteri, misura di riga ~65 caratteri, scala tipografica | Allowlist CDN imposta da CSP (cdnjs, jsdelivr) |
| Scelta deliberata dei neutri (grigio con bias di tinta verso l'accento) | Scheletro di publish senza `<html>`/`<head>` |
| Pattern a token per light/dark con tre stati (esplicito chiaro, esplicito scuro, "system" non marcato) | `favicon` emoji, parametro `icon`, `window.claude.*` |
| "Non tutto è una card": bordo, riempimento, raggio e ombra si spendono per ruolo | Limite di 16 MB, `data:` URI, safe-area insets del publish |
| Layout con flex/grid e `gap` invece di margini per elemento | Regola "guarda una volta sola e pubblica" |
| Copy come materiale di design: voce attiva, un controllo dice cosa fa | |
| **"Quando è una UI, non un documento"**: la sintesi prima del dettaglio, lo stato codificato nella forma oltre che nel numero | |
| **Il catalogo dei cliché da evitare** (sotto) | |

### Il pezzo più prezioso: il catalogo anti-cliché

Hai chiesto esplicitamente un design "non template-generico" e nessun tono da AI. La skill
nomina i look in cui si addensa il design generato da AI, e questo è un elenco operativo di
**cose da non fare**:

- fondo crema caldo `#F4F1EA` + display serif + accento terracotta;
- quasi-nero con un unico tocco di verde acido o vermiglio;
- filetti stile broadsheet con colonne dense;
- hero con gradiente viola→blu su bianco;
- **Inter o Space Grotesk** come carattere "sicuro";
- **emoji come marcatori di sezione**;
- tutto centrato; `rounded-lg` su ogni blocco; barra d'accento su card arrotondate.

Due osservazioni che valgono per noi in particolare:

1. **Tailwind spinge per default verso metà di questa lista** (`rounded-lg`, Inter, card
   uniformi). Usare Tailwind va bene, ma i token di progetto — caratteri, raggi, ombre, neutri —
   vanno **definiti in `tailwind.config` prima di scrivere il primo componente**, non ereditati.
2. La skill impone anche un'altra regola che ci riguarda: *"i dispositivi strutturali — numeri,
   eyebrow, divisori — devono codificare qualcosa di vero sul contenuto, non decorarlo"*. Qui
   abbiamo una numerazione **legittima**: i checkpoint lungo la rotta sono una sequenza reale e
   ordinata. Numerarli è informazione, non ornamento. È uno dei pochi casi in cui il marcatore
   numerato è giustificato.

### Cosa resta da fare in Fase 2/3

La skill chiede un **piano di design** (4–6 colori nominati, 2+ ruoli tipografici, un concetto
di layout in una o due frasi) **prima** di scrivere codice. Va redatto in Fase 2 e deve
coordinarsi con la palette dati di §2: le due palette non sono indipendenti (vedi il vincolo
sui colori di stato).

---

## 2. Data visualization — `dataviz`

**Stato: caricata, riferimenti letti, validatore eseguito.** È la skill più utile delle quattro
e l'unica che **vincola** scelte di prodotto già in Fase 2.

### Vincoli non negoziabili che cambiano il progetto

**① Mai grafici a doppio asse.** La skill lo chiama *"l'errore numero uno"*. Questo colpisce
direttamente l'idea ovvia per la pagina-rotta: *onde + vento sulla stessa timeline con due assi
y*. Non si può fare. La soluzione corretta sono **small multiples impilati che condividono
l'asse x del tempo** — onde, vento, temperatura come tre riquadri allineati verticalmente, con
un unico crosshair che li attraversa. Risultato migliore anche per l'utente: i tre pannelli si
leggono in parallelo invece di accavallarsi.

**② I colori di stato sono riservati e fissi.** L'indicatore "semaforo" di navigabilità **deve**
usare la palette di stato, non un colore di serie, e **non può** affidarsi al colore da solo:

| Ruolo | Hex | Contrasto su fondo chiaro | Su fondo scuro |
|---|---|---|---|
| good | `#0ca30c` | 3,27 | 5,19 |
| warning | `#fab219` | 1,79 ⚠️ | 9,49 |
| serious | `#ec835a` | 2,57 ⚠️ | 6,60 |
| critical | `#d03b3b` | 4,68 | 3,62 |

`warning` e `serious` sono **sotto 3:1 sul fondo chiaro per scelta progettuale**: la mitigazione
obbligatoria è l'accoppiata **icona + etichetta**. Tradotto nel nostro caso: il semaforo di
navigabilità mostra sempre **il grado Douglas scritto e la denominazione italiana**
("4 — Molto mosso"), con il colore come rinforzo. Che è anche la cosa giusta da fare per un
utente che deve decidere se imbarcarsi: un pallino giallo non dice niente, "molto mosso, onde
1,25–2,50 m" sì.

**③ Le tinte categoriche hanno un ordine fisso e non si ciclano.** Le forme "all-pairs"
(scatter, small multiples, choropleth) **si fermano a 3 serie**. Conseguenza concreta: se un
giorno mostriamo il confronto fra modelli (CMEMS, ECMWF, MFWAM) in un grafico di dispersione
dell'ensemble, **tre è esattamente il tetto** — e per fortuna sono tre. Un quarto modello va
accorpato o messo in un pannello separato, non colorato con una tinta nuova.

**④ Il validatore si esegue, non si ragiona.** Testato in questa sessione:

```
node scripts/validate_palette.js "#1f6feb,#2da44e,#bf8700" --mode light
```

Una terna del tutto plausibile (blu mare / verde ok / ambra allerta) **è stata bocciata**:

```
[FAIL] CVD separation   worst adjacent #bf8700↔#2da44e ΔE 5.0 (protan) · tritan 7.1
```

Cioè: per un daltonico protanopico — circa l'8% degli uomini — ambra e verde sono lo stesso
colore. Su un indicatore che dice *"il mare è ok"* oppure *"attenzione"* questo non è un
dettaglio estetico, **è un difetto di sicurezza dell'informazione**. Node v25.9.0 è presente,
il validatore gira: in Fase 3 va messo in CI sulla palette di progetto.

### Forme scelte per la pagina-rotta

Applicando la tabella "il compito → la forma" della skill:

| Cosa deve capire l'utente | Forma scelta | Colore |
|---|---|---|
| "Come sarà la traversata?" (il verdetto) | **Hero figure + stat tile**: grado Douglas massimo previsto, denominazione, icona, confidenza | palette di stato |
| Andamento di onde / vento / temperatura nel tempo | **Small multiples impilati**, asse x del tempo condiviso, crosshair unico | sequenziale (una tinta) |
| **Onde lungo la rotta e nel tempo insieme** | **Heatmap: checkpoint (y, ordinati da porto a porto) × ora (x)** | sequenziale blu, più scuro = più alto |
| Dispersione fra i modelli = incertezza | banda attorno alla linea d'ensemble | 1 tinta + grigio |
| Angolo relativo onda/rotta per tratto | indicatore direzionale sulla mappa | — |

La **heatmap checkpoint × ora è la trovata centrale del prodotto**: una sola immagine in cui si
legge *dove* e *quando* il mare peggiora lungo la traversata. È esattamente l'informazione che
nessuna app concorrente può dare, perché nessuna ha i checkpoint. La skill la raccomanda come
forma d'elezione per "confrontare magnitudini su una griglia", con colore sequenziale a una sola
tinta — e vieta il rainbow, che è precisamente l'errore in cui cadono tutte le mappe d'onda
esistenti.

### Parametri del design system da riempire in Fase 2

La skill è agnostica e consuma parametri. Da definire (valori di riferimento disponibili in
`references/palette.md` e adattabili):

ramp di tinte · ordine categorico · tinta sequenziale di default · coppia divergente ·
**palette di stato (fissa, non tematizzabile)** · fill a texture per il caso daltonismo
completo / stampa / `forced-colors` · superfici chiara e scura (il validatore le richiede) ·
controlli di filtro.

Altre regole da rispettare, raccolte: marcatori sottili, linee 2 px, estremi dati arrotondati
4 px, marker ≥ 8 px, stacco di 2 px fra riempimenti adiacenti, griglia e assi recessivi,
etichette dirette selettive (mai un numero su ogni punto), **il testo porta i token di testo e
mai il colore della serie**, legenda sempre presente da 2 serie in su, `tabular-nums` solo dove
le cifre si incolonnano, **layer di hover attivo per default**, dark mode *progettata* e
validata sulla propria superficie e non ottenuta per inversione, vista tabellare sempre
disponibile.

---

## 3. Accuratezza e correttezza

### Skill disponibili

| Skill | Cosa fa | Come la useremo |
|---|---|---|
| `code-review` | Rivede il diff corrente per bug di correttezza, con livelli di sforzo da `low` a `max`; `--fix` applica, `--comment` commenta la PR | **Gate su ogni PR in Fase 3.** Livello `high` sul codice di fetch/validazione/cache, `medium` sul resto |
| `security-review` | Rassegna di sicurezza delle modifiche sul branch | Prima del lancio pubblico e a ogni modifica che toccherà Stripe, Better Auth o gli endpoint API |
| `simplify` | Riuso, semplificazione, efficienza — solo qualità, non caccia ai bug | Dopo ogni blocco di sviluppo, non durante |
| `update-config` | Configura hook in `settings.json`, eseguiti dall'harness | **Hook post-edit** che gira `ruff` + `pytest` sul backend e `tsc --noEmit` + `eslint` sul frontend: il controllo smette di dipendere dalla disciplina |
| `init` | Genera `CLAUDE.md` con la documentazione della codebase | All'inizio della Fase 3, così le convenzioni di progetto sono scritte una volta |
| `run` | Avvia l'app e verifica una modifica nell'app reale, non solo nei test | Verifica visiva delle pagine-rotta |
| `deep-research` | Coordina subagent di ricerca e produce un report | Per chiudere le **due questioni di geometria** rimaste aperte (Bocche di Bonifacio, distanza dalla costa corsa) con i raster EMODnet |
| `skill-creator` | Crea, modifica e valuta skill | Vedi §5: proposta di una skill di progetto per la SEO |

> ⚠️ `code-review`, `security-review` e `simplify` operano **su un diff**. Su un repository che
> contiene solo documentazione non c'è niente da rivedere: sono state individuate e documentate,
> non eseguite. Eseguirle adesso avrebbe prodotto un risultato vuoto.

### Best practice da implementare (nessuna skill le copre)

**Validazione dei dati in ingresso — tre livelli.** Il livello 1 nasce già dalla Fase 0:

1. **Validazione dei checkpoint** (una volta, e in CI sul seed): le tre condizioni trovate
   empiricamente in Fase 0 — `elevation == 0.0` **e** nessuna serie interamente `null` **e**
   snap richiesto↔servito `< 8 km`. *Il caso Palermo ha dimostrato che un punto a terra può
   restituire un'altezza d'onda plausibile e non nulla*: senza tutte e tre le condizioni
   l'errore passa in produzione.
2. **Validazione di plausibilità fisica** a ogni refresh, per variabile:
   - `wave_height` 0–15 m (oltre, nel Mediterraneo, è un errore di modello, non una mareggiata);
   - `swell_wave_height ≤ wave_height` e `wind_wave_height ≤ wave_height`, con tolleranza —
     è un'identità fisica, se si rompe il dato è corrotto;
   - `wave_period` 1–25 s; `sea_surface_temperature` 5–32 °C in Mediterraneo;
   - direzioni in 0–360; **continuità temporale**: un salto di Hs superiore a ~1,5 m in un'ora è
     sospetto e va segnalato, non mostrato in silenzio.
3. **Validazione di freschezza**: ogni record porta il timestamp del ciclo del modello. Un dato
   più vecchio di N ore si mostra **etichettato come non aggiornato**, non si mostra come fresco
   e non si nasconde del tutto.

**Catena di fallback, esplicita e visibile all'utente**:
`CMEMS → Open-Meteo (ECMWF-WAM) → Open-Meteo (MFWAM) → cache precedente etichettata come tale →
stato "dato non disponibile"`. La regola che conta: **non inventare mai un valore interpolato
per riempire un buco senza dirlo.** Il campo `source` e il campo `confidence` viaggiano con ogni
previsione fino all'interfaccia.

**Testing** (da impostare in Fase 3):
- `pytest` + **`respx`** per simulare le risposte HTTP di Open-Meteo, inclusi i casi che abbiamo
  osservato davvero: array JSON per multi-località vs oggetto singolo, `400` su modello non
  valido, serie `null` su punto a terra, `elevation != 0` con dati non nulli;
- **fixture registrate da risposte reali**, non inventate a mano — le risposte vere hanno
  stranezze che non si immaginano;
- **test basati su proprietà** (Hypothesis) sulla conversione Hs → grado Douglas: monotonia e
  copertura completa dei confini di scala (0,10 / 0,50 / 1,25 / 2,50 / 4 / 6 / 9 / 14 m), dove
  gli errori off-by-one sono quasi garantiti;
- test di integrazione **schedulato in CI** che verifica che gli identificativi dei modelli
  Open-Meteo configurati siano ancora validi: in Fase 0 ne abbiamo trovati **quattro documentati
  che rispondono `400`**, quindi è un rischio reale, non teorico.

**Monitoraggio e alert** — il job di refresh è il punto di rottura del sistema: se tace, il sito
mostra dati vecchi senza che nessuno lo sappia.

| Strumento | Free tier verificato | Ruolo |
|---|---|---|
| **Healthchecks.io** | **20 check**, open-source e auto-ospitabile | **Dead man's switch**: il job deve segnalare attivamente il successo, il silenzio viene trattato come guasto. È la primitiva giusta per un cron |
| **Sentry** (+ Sentry Crons) | Crons: **1 monitor gratuito**, poi ~$0,78/monitor | Errori applicativi di backend e frontend; conviene se Sentry c'è già |
| Better Stack | 10 monitor | Più ampio, ma **non supporta le espressioni cron** → inadatto al caso d'uso |

**Scelta: Healthchecks.io per i cron** (un check per rotta o per gruppo di rotte, con una soglia
di grazia coerente col refresh ogni 6 h) **+ Sentry per gli errori**. Un refresh fallito deve
produrre un alert, e il sito deve degradare mostrando l'età del dato.

> Nota su `schedule` e `loop`: esistono come skill e creano agenti Claude schedulati. Sono utili
> in sviluppo, ma **il monitoraggio di produzione non deve dipendere da un agente Claude** —
> deve essere un cron del provider più un dead man's switch. Documentate e scartate per questo
> uso.

---

## 4. SEO e visibilità — nessuna skill, best practice verificate

**Non esiste alcuna skill di SEO in questa sessione.** Quanto segue è stato verificato oggi
contro le fonti, perché in quest'area la conoscenza invecchia male — e due assunzioni del brief
iniziale vanno corrette.

### ⚠️ Correzione 1: la FAQ non darà un rich result

Il brief ipotizza che una sezione FAQ sia "contenuto informativo che Google premia". Per metà è
vero, per metà no:

- **Google ha ritirato completamente il rich result FAQ il 7 maggio 2026.** Da giugno 2026 è
  sparito anche il filtro in Search Console e il supporto nel Rich Results Test; da agosto 2026
  l'API. I rich result **HowTo** erano già stati rimossi nel 2023.
- `FAQPage` come markup **non è deprecato**: resta valido, semplicemente Google non lo
  trasforma più in un accordion nei risultati.

→ **La FAQ e il glossario vanno scritti comunque**, ma per le ragioni giuste: contenuto che
intercetta ricerche informazionali ("cosa significa altezza d'onda significativa", "quanto si
sente il mare in traghetto"), costruisce fiducia e **viene citato dagli assistenti AI**, che
sono un canale di traffico reale nel 2026. Non per un widget nella SERP che non esiste più.
Marcarli come `Article` con `BreadcrumbList`, non come `FAQPage`.

### ⚠️ Correzione 2: schema.org non ha tipi per il meteo

Verificato sulla gerarchia completa di schema.org: **non esistono `WeatherForecast`,
`WeatherObservation` né `WeatherCondition`.** Qualunque guida che li suggerisca è sbagliata.
Esistono invece `Dataset`, `Observation`, `QuantitativeValue`, `Place`, `GeoCoordinates`.

**Piano di dati strutturati realistico:**

| Pagina | Markup | Beneficio atteso |
|---|---|---|
| Ogni pagina-rotta | `BreadcrumbList` | ✅ Rich result ancora attivo e utile |
| Ogni pagina-rotta | `Dataset` + `DataCatalog` con `spatialCoverage` (`GeoShape` della rotta), `temporalCoverage`, `variableMeasured` (`PropertyValue`), `creator`, `license` | Visibilità in **Google Dataset Search** (non nella SERP generale). Onesto e accurato: è letteralmente un dataset |
| Sito | `Organization` + `WebSite` | Pannello di conoscenza, nome del sito nei risultati |
| Glossario / FAQ | `Article` + `BreadcrumbList` | ✅ Rich result attivo |
| Checkpoint | `Place` + `GeoCoordinates` dentro il `Dataset` | Comprensione geografica |

**Da non usare**: `FAQPage` per i rich result (ritirato), `HowTo` (rimosso), tipi meteo
(inesistenti). La regola generale è quella che vale sempre: il markup deve corrispondere a ciò
che è visibile in pagina, altrimenti si rischia la segnalazione come structured data spam.

### ⚠️ Correzione 3 — la più importante: Next.js 16 non mette più niente in cache

**Next.js 16 ha rimosso la cache implicita: per default ogni pagina, componente e funzione gira
in modo dinamico a ogni richiesta.** Per un sito il cui posizionamento dipende da pagine-rotta
veloci, questo è **il singolo rischio tecnico più grosso dello stack**: scritto con ingenuità, il
sito renderizza da zero a ogni visita, con TTFB e LCP fuori soglia.

Due strade, da scegliere in Fase 2:

| | ISR classico | Cache Components |
|---|---|---|
| Come | **non** attivare `cacheComponents`; usare `export const revalidate = N` e `generateStaticParams` | attivare `cacheComponents` in `next.config.ts`, usare `'use cache'` + `cacheLife()` + `cacheTag()` |
| Stato | Continua a funzionare **esattamente come prima** in Next.js 16 | Modello nuovo, opt-in totale |
| Attenzione | — | **Con il flag attivo, un segmento che esporta `revalidate`, `dynamic` o `fetchCache` fa fallire la build**, e `runtime = 'edge'` non è supportato. Se il direttivo è in testa al file, anche `generateMetadata` e `generateStaticParams` devono essere `async` |

**Raccomandazione: partire con l'ISR classico.** È noto, documentato, e il nostro caso d'uso è
il più semplice possibile — i dati cambiano ogni 6 ore e `revalidate` allineato al job di
refresh risolve tutto. `cacheTag()` diventerebbe interessante solo quando servisse invalidare
una singola rotta su richiesta del backend: valutabile dopo, non al lancio.

### Checklist tecnica Next.js (App Router)

- `generateMetadata` per rotta: `title`, `description`, `alternates.canonical`, `openGraph`,
  `twitter`. **Un solo canonical per pagina**, derivato da `SITE_URL`.
- `generateStaticParams` su `/rotte/[slug]` → le pagine-rotta sono generate in build, non su
  richiesta.
- `app/sitemap.ts` e `app/robots.ts` (API native, generate dall'elenco rotte in database:
  la sitemap non va mantenuta a mano).
- Immagini Open Graph **per rotta**, generate con `next/og` a build time — una card che mostra
  la rotta e il mare previsto è ciò che fa cliccare un link condiviso su WhatsApp, che per un
  pubblico italiano in partenza è un canale reale.
- `lang="it"`, dati strutturati in **JSON-LD**.
- URL puliti e stabili: `/rotte/porto-torres-genova`. **Lo slug è una chiave pubblica**: una
  volta indicizzato non si cambia più senza un 301.

### Core Web Vitals — soglie 2026 e dove rischiamo

Soglie "good", valutate al **75° percentile dei caricamenti reali** (campo CrUX), **tutte e tre
da superare**:

| Metrica | Good | Poor |
|---|---|---|
| **LCP** | ≤ 2,5 s | > 4,0 s |
| **INP** | ≤ 200 ms | > 500 ms |
| **CLS** | ≤ 0,1 | > 0,25 |

I rischi specifici di *questo* sito, in ordine di gravità:

1. **La mappa.** Una libreria di mappe è pesante in download e in lavoro sul main thread:
   minaccia sia LCP sia INP. → **la mappa non deve essere l'elemento LCP**: il verdetto
   testuale e il grado Douglas vanno in cima, la mappa si carica dopo, sotto la piega, con
   `next/dynamic` e `ssr: false`.
2. **CLS da grafici e mappa.** Qualunque contenitore di grafico o mappa **deve avere
   altezza riservata** prima del render, via `aspect-ratio` o altezza fissa. È la causa più
   banale e più frequente di CLS fuori soglia.
3. **INP dal layer di hover.** La skill `dataviz` impone crosshair e tooltip per default; su
   mobile e su macchine lente un handler non throttled sfonda i 200 ms. → throttle a
   `requestAnimationFrame`, nessun ricalcolo di layout dentro l'handler.
4. **Font.** `display: swap` e preload del solo carattere del titolo; i caratteri sono una causa
   classica insieme di LCP lento e CLS.

### Checklist post-lancio

Google Search Console (proprietà + sitemap) · Bing Webmaster Tools · test dei dati strutturati
sui tipi **ancora supportati** · PageSpeed Insights su una pagina-rotta reale, **da mobile** ·
verifica dei CWV su dati di campo dopo 28 giorni (CrUX ha bisogno di traffico: i numeri di lab
non bastano) · controllo che le pagine-rotta siano servite statiche e non dinamiche · verifica
che `robots.txt` non blocchi le immagini OG.

---

## 5. Skill valutate e non pertinenti

Documentate per completezza della ricognizione, così non vengono ricercate di nuovo:

`developing-with-streamlit` (dashboard Python, non è il nostro frontend) · `claude-api`
(nessun LLM nel prodotto) · `docx`, `pptx`, `xlsx`, `pdf`, `google-workspace`, `docs`
(produzione documenti) · `artifact-capabilities`, `artifact-diagramming`,
`artifact-emulator` (specifiche degli Artifact) · `computer-use`, `built-in-browser`,
`chrome-browser`, `claude-in-chrome` (automazione; `claude-in-chrome` potrà servire in Fase 3
per guardare il rendering reale) · `morning`, `import-memory`, `keybindings-help`,
`fewer-permission-prompts` (ergonomia della sessione, non del prodotto).

## 6. Una proposta su cui mi serve la tua decisione

Il fronte SEO è l'unico senza skill, ed è anche quello in cui le informazioni **scadono**: in un
anno sono stati ritirati i rich result FAQ, rimossi quelli HowTo e ribaltato il modello di cache
di Next.js. Una checklist dentro `SKILLS.md` verrà letta una volta e dimenticata.

Posso usare `skill-creator` per costruire una **skill di progetto** in
`.claude/skills/seo-rotte/`, che si attivi automaticamente quando si tocca una pagina-rotta o
i metadati, e che imponga: canonical unico, `generateStaticParams` presente, JSON-LD solo sui
tipi supportati, altezza riservata sui contenitori di grafici, mappa fuori dall'LCP.
Diventerebbe un controllo che scatta da sé invece di una buona intenzione.

**Costo: mezz'ora circa. Dimmi se la vuoi** — in caso contrario la salto e i contenuti di §4
restano come riferimento scritto.

---

## Fonti

Skill caricate in sessione: `dataviz` (con `references/choosing-a-form.md`,
`references/palette.md`, `scripts/validate_palette.js` eseguito), `artifact-design`.

Verifiche esterne:
[schema.org — gerarchia completa dei tipi](https://schema.org/docs/full.html) ·
[Google — Dataset structured data](https://developers.google.com/search/docs/data-types/dataset) ·
[Google ritira i rich result FAQ (maggio 2026)](https://www.bluehost.com/blog/google-ends-faq-rich-results/) ·
[FAQ schema nel 2026: cosa è confermato](https://www.quattr.com/blog/faq-schema-in-2026) ·
[Google rimuove i rich result HowTo](https://www.searchenginejournal.com/google-completely-removes-how-to-rich-results/496479/) ·
[Quali dati strutturati Google premia ancora nel 2026](https://hirebalzac.ai/google-rich-results-structured-data/) ·
[Next.js — direttiva `use cache`](https://nextjs.org/docs/app/api-reference/directives/use-cache) ·
[Next.js 16 Cache Components: guida alla migrazione](https://www.buildwithmatija.com/blog/nextjs-use-cache-migration-guide) ·
[Core Web Vitals: soglie 2026](https://prooflytics.io/blog/core-web-vitals-thresholds-2026-lcp-inp-cls) ·
[Core Web Vitals spiegati: LCP, INP, CLS nel 2026](https://blog.blazingcdn.com/en-us/core-web-vitals-explained-lcp-inp-and-cls-in-2026) ·
[Better Stack vs Healthchecks.io](https://betterstack.com/community/comparisons/better-stack-vs-healthchecks-io/) ·
[Migliori strumenti di monitoraggio cron 2026](https://hyperping.com/blog/best-cron-job-monitoring-tools)

Disponibilità domini: registro `.it` via `whois.nic.it` (TCP 43) · RDAP Verisign per `.com`.
