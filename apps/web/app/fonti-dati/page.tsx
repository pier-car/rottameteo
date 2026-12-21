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
          orari, previsione a dieci giorni, con dati satellitari assimilati. È la fonte principale della Porto Torres–Genova.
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
          davanti a Olbia). Puntualità e posizione AIS sulla carta sono disponibili solo fra Genova e Porto Torres.
        </p>
      </section>

      <section>
        <h2>Partenze, arrivi e ritardi</h2>
        <p>
          Sulla Porto Torres–Genova, quattro volte al giorno il sito guarda le tracce AIS delle navi passeggeri passate dai porti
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
          Tra Porto Torres e Genova, per ogni punto e per ogni ora i modelli d&apos;onda vengono combinati con una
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
          Su questa linea i dati si aggiornano quattro volte al giorno, circa ogni sei ore. La data
          dell&apos;ultimo aggiornamento è scritta sulla pagina di ogni rotta.
        </p>
      </section>

      <section>
        <h2>Le altre sette linee</h2>
        <p>Usiamo percorsi indicativi, controllati rispetto alla costa Natural Earth. Le compagnie possono seguire un itinerario diverso. Tra Olbia e Genova simuliamo il passaggio a est della Corsica. Fra Cagliari e Civitavecchia consideriamo soltanto le corse dirette.</p>
        <p>Da <a href="https://open-meteo.com/en/docs/marine-weather-api">Open-Meteo Marine</a> leggiamo altezza, direzione e periodo di picco ECMWF WAM. Confrontiamo l’altezza con Météo-France MFWAM. Vento e raffiche provengono dal modello atmosferico di Open-Meteo. Le risposte sono riutilizzate per tre ore. L’ora indicata è quella di acquisizione, distinta dall’ora di emissione del modello.</p>
        <p>Su queste tratte la confidenza è al massimo media. È bassa se manca il confronto, se lo scarto fra i modelli supera il 30% dell’altezza ECMWF (con riferimento minimo di un metro) oppure oltre cinque giorni. La fascia fra i modelli esprime il loro disaccordo e non quantifica l’errore rispetto al mare osservato.</p>
        <p>Abbiamo consultato gli orari delle compagnie il 21 dicembre 2026. Per Livorno, Napoli, Palermo, Barcellona e la linea diretta Cagliari–Civitavecchia mostriamo le corse in calendario di Grimaldi Lines. La disponibilità va verificata sul sito della compagnia. Su Olbia–Genova e Olbia–Civitavecchia mostriamo scenari alla stessa ora per confrontare il meteo di giorni diversi.</p>
      </section>

      <section>
        <h2>La rotta</h2>
        <p>
          Sulla Porto Torres – Genova i punti di previsione sono ricavati dalle tracce AIS di 14
          traversate di linea di fine novembre e inizio dicembre 2026, che passano a est
          dell&apos;Asinara e a 6-15 miglia dalla costa occidentale della Corsica, entro 1-2 miglia
          l&apos;una dall&apos;altra. La rotta è lunga circa 212 miglia. Ogni punto è verificato
          contro la griglia dei modelli, per essere sicuri che cada in mare e non a terra. A Porto Torres il riferimento per le onde è al largo. La cella marina usata nella verifica di Open-Meteo è a circa 10 km dal punto di passaggio. La distanza indicata è quella dalla rotta alla cella e può variare fra modelli. Il dato non descrive il mare in banchina.
        </p>
      </section>

      <section>
        <h2>Confidenza</h2>
        <p>
          Sulla Porto Torres–Genova il grado dipende da quanto i modelli differiscono fra loro sull&apos;altezza d&apos;onda,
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
          linea e dalla durata della corsa o dagli orari che hai inserito. La nave può variare velocità e percorso. L&apos;indice di comfort è una stima, non una misura del
          malessere a bordo. Per decidere, usa il sito insieme agli avvisi ufficiali e alle
          comunicazioni della compagnia.
        </p>
      </section>
    </ArticleShell>
  );
}
