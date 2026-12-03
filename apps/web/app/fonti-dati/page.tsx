import type { Metadata } from "next";

import ArticleShell from "@/components/Article";
import { dataOrNull, fetchAccuratezza } from "@/lib/api";
import { fmt1 } from "@/lib/format";
import { absoluteUrl } from "@/lib/site";

export const revalidate = 3600;

const TITLE = "Fonti dei dati e accuratezza";
const DESCRIPTION =
  "Da dove vengono le previsioni di Bollettino di Rotta, come vengono combinate, quanto sono affidabili e quali sono i limiti.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: absoluteUrl("/fonti-dati") },
};

const SOURCE_NAMES: Record<string, string> = {
  cmems_medwav: "Copernicus Marine (Med-WAV)",
  om_ecmwf_wam: "ECMWF WAM (via Open-Meteo)",
  om_mfwam: "MFWAM (via Open-Meteo)",
  om_dwd_ewam: "DWD EWAM (via Open-Meteo)",
};

export default async function FontiDatiPage() {
  const scores = dataOrNull(await fetchAccuratezza()) ?? [];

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
          La fascia chiara nel grafico dell&apos;onda mostra il minimo e il massimo fra i modelli.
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
          Il grado dipende dalla dispersione fra i modelli rispetto all&apos;onda media: sotto il 15%
          è alta, fra 15% e 30% media, sopra bassa. Una sola fonte disponibile abbassa la confidenza,
          così come un orizzonte oltre cinque giorni (non più alta) e oltre sette (sempre bassa). La
          dispersione e il motivo sono scritti accanto al grado.
        </p>
      </section>

      <section>
        <h2>Accuratezza misurata</h2>
        {scores.length === 0 ? (
          <p>
            Il confronto sistematico con le osservazioni reali (boe, satellite) non è ancora attivo.
            Finché non lo è, non dichiariamo errori medi che non abbiamo misurato. Quando partirà, i
            risultati compariranno qui, per fonte e per orizzonte di previsione.
          </p>
        ) : (
          <>
            <p>
              Errore dei modelli rispetto alle osservazioni, per fonte e orizzonte di previsione.
              RMSE e bias sono in metri.
            </p>
            <div className="mt-4 overflow-x-auto rounded border border-border">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="bg-surface-raised text-xs uppercase tracking-wide text-ink-muted">
                  <tr>
                    <th className="px-3 py-2 font-medium">Fonte</th>
                    <th className="px-3 py-2 font-medium">Orizzonte</th>
                    <th className="px-3 py-2 font-medium">RMSE</th>
                    <th className="px-3 py-2 font-medium">Bias</th>
                    <th className="px-3 py-2 font-medium">Campioni</th>
                  </tr>
                </thead>
                <tbody>
                  {scores.map((s, i) => (
                    <tr key={i} className="border-t border-border">
                      <td className="px-3 py-1.5">{SOURCE_NAMES[s.source_code] ?? s.source_code}</td>
                      <td className="tabular px-3 py-1.5">{s.lead_hours} h</td>
                      <td className="tabular px-3 py-1.5">{fmt1(s.rmse)}</td>
                      <td className="tabular px-3 py-1.5">{fmt1(s.bias)}</td>
                      <td className="tabular px-3 py-1.5">{s.n_samples}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <section>
        <h2>Limiti</h2>
        <p>
          Sono previsioni numeriche: il margine di errore esiste e cresce con i giorni. I modelli
          hanno risoluzione di qualche chilometro e non vedono le condizioni locali strette vicino ai
          porti o fra le isole. Gli orari di passaggio sono stimati da una durata tipica, non dagli
          orari reali della singola corsa. L&apos;indice di comfort è una stima, non una misura del
          malessere a bordo. Per decidere, usa il sito insieme agli avvisi ufficiali e alle
          comunicazioni della compagnia.
        </p>
      </section>
    </ArticleShell>
  );
}
