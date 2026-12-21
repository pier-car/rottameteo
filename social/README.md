# Il mare in 16 secondi

La home e le schede delle rotte hanno due guide permanenti, anche senza accesso a Instagram. I file in `apps/web/public/reel` si rigenerano con `python social/guides.py`. I numeri nei video delle guide sono esempi.

## Edizione del giorno

Il [workflow](../.github/workflows/instagram.yml) legge `/api/bollettino` alle 14.15 UTC (15.15 o 16.15 in Italia). L'ora effettiva dipende dalla coda di GitHub Actions. Un avvio manuale genera solo l'anteprima scaricabile da **Actions → Instagram · Bollettino di Rotta → Artifacts**, conservata per tre giorni. Se non ci sono corse idonee il job lo segnala e termina senza file.

- L'API usa le stesse corse, carte e stime orarie della scheda di rotta. Esclude le simulazioni.
- Entrano solo previsioni complete e aggiornate da non più di 10 ore, con fiducia alta o media in ogni punto, partenza fra 1 e 24 ore e vento disponibile. Precedenza alle partenze entro 12 ore, poi al massimo dell'onda significativa previsto nei punti di passaggio. Per il carosello si privilegiano fino a tre linee distinte prima di includere anche il ritorno.
- Il Reel mostra la prima direzione selezionata. Il marcatore è una simulazione del passaggio, non la posizione AIS. I massimi di vento e onda possono riguardare punti diversi. L'ora evidenziata riguarda l'onda.
- Il job programmato e i push di aggiornamento del progetto video su main salvano il filmato nel database del sito usando il segreto DATABASE_URL già impiegato dal refresh. L'ultima edizione sostituisce la precedente in transazione. La API pubblica serve i file solo fino al primo fra la partenza e le dieci ore dall'aggiornamento dei dati. Le altre direzioni mostrano solo le guide.
- L'MP4 verticale ha 480 fotogrammi a 30 fps, audio strumentale originale e testi impressi. Le informazioni sono leggibili anche senza suono. Ogni direzione ha una carta Natural Earth e un grafico sincronizzati. Il contenuto è per passeggeri e non sostituisce gli avvisi ufficiali.

## Instagram facoltativo

La pubblicazione esterna è spenta per impostazione predefinita. Il sito funziona autonomamente. Per attivarla su un account professionale già autorizzato mediante Instagram Login servono questi valori in **Settings → Secrets and variables → Actions** della repository.

1. In Secrets inserire `IG_USER_ID` e `IG_ACCESS_TOKEN` con accesso al profilo, lettura dei contenuti e pubblicazione. Non inserire mai il token nel codice o nei log. Controllarne scadenza e permessi nella console Meta.
2. In Variables impostare `IG_USERNAME` al nome esatto del profilo. Controllare l'anteprima e il link del sito in bio. Se si riusa il profilo di Istante, verificare che l'altro progetto non lo usi per invii programmati.
3. Solo quando si vuole pubblicare, assegnare `IG_FORMAT` a `reel` oppure `carosello`. Rimuovere la variabile per sospendere gli invii. Con carosello attivo, le immagini sono accessibili a Meta sul dominio per la stessa finestra temporale del filmato.

Solo il primo tentativo del job programmato su main può inviare un contenuto. Nessuna inserzione a pagamento. L'identità deve corrispondere sia all'ID sia al nome. Prima dell'invio il codice verifica orari, previsioni, integrità dei file pubblici e presenza della firma giornaliera fra gli ultimi 25 post. In caso di timeout di pubblicazione controllare il profilo prima di qualsiasi intervento manuale. Un post Instagram già pubblicato resta sul profilo anche quando il video scade sul sito.

## Sviluppo locale

Usare Python 3.12, Node 22, FFmpeg e ffprobe dalla radice della repository.

```sh
npm ci --prefix apps/web --ignore-scripts
python -m pip install -r social/requirements.txt
python -m playwright install chromium --only-shell
python -m unittest discover -s social -v
python social/smoke.py
python social/generate.py
```

Le prove non inviano nulla. L'ultimo comando legge il sito pubblico e richiede una cartella `social/output` vuota. I file prodotti e le credenziali rimangono fuori da Git. Il test di rendering usa solo un esempio temporaneo scollegato dal deploy.
