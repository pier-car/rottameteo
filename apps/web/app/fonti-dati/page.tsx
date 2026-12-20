import type { Metadata } from "next";

import ArticleShell from "@/components/Article";
import { absoluteUrl } from "@/lib/site";

const TITLE = "Fonti dei dati e accuratezza";
const DESCRIPTION =
  "Da dove vengono le previsioni di Bollettino di Rotta, come vengono combinate, quanto sono affidabili e quali sono i limiti.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: absoluteUrl("/fonti-dati") },
};

export default function FontiDatiPage() {
  return (
    <ArticleShell path="/fonti-dati" title={TITLE} description={DESCRIPTION}>
      <section>
        <h2>Le fonti</h2>
        <p>
          <strong>Copernicus Marine Service</strong>, prodotto{" "}
          <code className="tabular break-all">MEDSEA_ANALYSISFORECAST_WAV_006_017</code>: il modello
          d&apos;onda ufficiale europeo per il Mediterraneo. Risoluzione di circa 4,6 km, dati
          orari, previsione a dieci giorni, con dati satellitari assimilati. È la fonte principale.
        </p>
        <p>
          <strong>Open-Meteo</strong>, API Marine: altri modelli d&apos;onda, ECMWF WAM, MFWAM e DWD
          EWAM, e la temperatura superficiale del mare. Il vento a 10 metri viene dall&apos;API
          meteorologica di Open-Meteo, perché il prodotto Copernicus delle onde non lo include.
        </p>
        <p>
          Dati Copernicus: &quot;Generated using E.U. Copernicus Marine Service Information&quot;.
          Dati Open-Meteo: licenza CC BY 4.0.
        </p>
      </section>

      <section>
        <h2>Posizione delle navi</h2>
        <p>
          Le navi trasmettono via radio, con il sistema AIS, posizione, rotta, velocità e porto di
          destinazione. Il sito legge questi segnali da{" "}
          <a href="https://openwaters.io/ais/" rel="noopener">Open Waters AIS</a>, che li raccoglie da
          ricevitori a terra, fra cui la rete{" "}
          <a href="https://www.aishub.net" rel="noopener">AISHub</a> e aisstream.io. Una nave conta
          per una rotta se è una nave passeggeri e segue il percorso verso il porto di arrivo. Se manca la destinazione dichiarata, il riconoscimento si basa su posizione, direzione e velocità e può essere incerto.
        </p>
        <p>
          L&apos;arrivo è stimato dalla distanza che manca lungo la rotta e dalla velocità reale della
          nave, più il tempo di manovra in porto misurato sulle tracce (circa 30 minuti a Genova, 15 a
          Porto Torres). Non è un dato della compagnia. In mare aperto il segnale può mancare per
          qualche decina di minuti: in quel caso la posizione mostrata è una stima, ed è indicato da
          quanto manca il segnale.
        </p>
        <p>
          I ricevitori sono in gran parte di volontari, quindi la copertura non è uniforme: è buona
          nei porti e lungo la rotta Porto Torres–Genova, scarsa o assente in altre zone (per esempio
          davanti a Olbia). È il motivo per cui per ora il sito pubblica solo le rotte che si possono
          misurare e controllare con dati veri.
        </p>
      </section>

      <section>
        <h2>Partenze, arrivi e ritardi</h2>
        <p>
          Quattro volte al giorno il sito guarda le tracce AIS delle navi passeggeri passate dai porti
          della rotta e registra ogni traversata completa: la partenza è l&apos;ultima posizione ferma in
          porto, l&apos;arrivo la prima posizione ferma nel porto d&apos;arrivo. Con un punto ogni cinque
          minuti questi orari sono giusti entro una decina di minuti. Conserviamo il nome e il codice MMSI della nave, gli orari, la durata e, quando disponibili, i dati di mare e vento della traversata.
        </p>
        <p>
          Il ritardo è calcolato rispetto all&apos;orario abituale della rotta, non a quello del singolo
          biglietto, e non è un dato della compagnia. Un arrivo entro 15 minuti dall&apos;orario conta
          come puntuale.
        </p>
      </section>

      <section>
        <h2>Mare qui</h2>
        <p>
          La pagina <a href="/mare">Mare qui</a> mostra onda e vento nelle prossime 48 ore in un punto
          a scelta. Le onde vengono dal modello marino di{" "}
          <a href="https://open-meteo.com/" rel="noopener">Open-Meteo</a>, il vento dal suo modello
          atmosferico (licenza CC BY 4.0). Sono celle di qualche chilometro: vicino a riva e dentro i
          porti il mare reale può essere diverso. Le soglie per decidere se uscire sono indicative.
          Se cerchi una barca, l’MMSI viene inviato al servizio AIS e ricordato nel browser. La posizione GPS viene arrotondata a 0,05° sul dispositivo prima della richiesta.
        </p>
      </section>

      <section>
        <h2>Come si arriva al numero che vedi</h2>
        <p>
          Per ogni punto della rotta e per ogni ora i modelli d&apos;onda vengono combinati con una
          media pesata. I pesi di partenza sono 0,50 per Copernicus, 0,30 per ECMWF, 0,20 per MFWAM e
          0,15 per DWD EWAM, quest&apos;ultimo solo entro 92 ore. Sono pesi scelti a monte, in base
          alla qualità dichiarata dei modelli, e non ancora tarati su misure reali: se una fonte manca
          in quel momento, gli altri pesi si ridistribuiscono.
        </p>
        <p>
          Prima di essere usati, i dati passano un controllo: valori fuori da intervalli plausibili,
          serie vuote e punti che il modello colloca sulla terraferma vengono scartati o segnalati.
          Nei grafici, la fascia chiara attorno all&apos;onda mostra il minimo e il massimo fra i modelli.
        </p>
        <p>
          I dati si aggiornano quattro volte al giorno, circa ogni sei ore. La data
          dell&apos;ultimo aggiornamento è scritta sulla pagina di ogni rotta.
        </p>
      </section>

      <section>
        <h2>La rotta</h2>
        <p>
          I punti di previsione non stanno su una linea retta fra i porti: seguono il percorso che le
          navi fanno davvero. Sulla Porto Torres – Genova sono ricavati dalle tracce AIS di 14
          traversate di linea di fine novembre e inizio dicembre 2026, che passano a est
          dell&apos;Asinara e a 6-15 miglia dalla costa occidentale della Corsica, entro 1-2 miglia
          l&apos;una dall&apos;altra. La rotta è lunga circa 212 miglia. Ogni punto è verificato
          contro la griglia dei modelli, per essere sicuri che cada in mare e non a terra. A Porto Torres il riferimento per le onde è al largo. La cella marina usata nella verifica di Open-Meteo è a circa 10 km dal punto di passaggio. La distanza indicata è quella dalla rotta alla cella e può variare fra modelli. Il dato non descrive il mare in banchina.
        </p>
      </section>

      <section>
        <h2>Confidenza</h2>
        <p>
          Il grado dipende da quanto i modelli differiscono fra loro sull&apos;altezza d&apos;onda,
          rispetto all&apos;onda prevista e comunque ad almeno un metro: con mare calmo una differenza di
          pochi centimetri non rende incerta la previsione. Sotto il 15% è alta, fra 15% e 30% media,
          sopra bassa. Una sola fonte disponibile abbassa la confidenza, così come un orizzonte oltre
          cinque giorni (non più alta) e oltre sette (sempre bassa). Il motivo è scritto accanto.
        </p>
      </section>

      <section>
        <h2>Accuratezza misurata</h2>
        <p>
          Il confronto sistematico con le osservazioni reali (boe, satellite) non è ancora attivo.
          Finché non lo è, non dichiariamo errori medi che non abbiamo misurato. Quando partirà, i
          risultati compariranno qui, per fonte e per orizzonte di previsione.
        </p>
      </section>

      <section>
        <h2>Limiti</h2>
        <p>
          Sono previsioni numeriche: il margine di errore esiste e cresce con i giorni. I modelli
          hanno risoluzione di qualche chilometro e non vedono le condizioni locali strette vicino ai
          porti o fra le isole. Gli orari di passaggio sono stimati dall&apos;orario di partenza di
          linea e da una durata tipica di 11 ore, non dalla posizione reale della nave. L&apos;indice di comfort è una stima, non una misura del
          malessere a bordo. Per decidere, usa il sito insieme agli avvisi ufficiali e alle
          comunicazioni della compagnia.
        </p>
      </section>
    </ArticleShell>
  );
}
