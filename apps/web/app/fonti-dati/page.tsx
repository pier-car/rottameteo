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
          navi fanno davvero, ad esempio a ovest della Corsica nella Porto Torres – Genova. Ogni punto
          è stato verificato contro la griglia dei modelli, per essere sicuri che cada in mare e non a
          terra. Sulla Porto Torres – Genova la lunghezza calcolata, 213 miglia, si discosta dello
          0,9% da quella pubblicata dalle compagnie. Il punto di Porto Torres cade a circa 10 km dal
          primo punto di mare utile del modello e nel sito è indicato come approssimato.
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
