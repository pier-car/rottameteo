import type { Metadata } from "next";

import ArticleShell from "@/components/Article";
import { absoluteUrl } from "@/lib/site";

const TITLE = "Chi siamo";
const DESCRIPTION =
  "Chi ha costruito Bollettino di Rotta e perché: un sardo che da anni prende il traghetto per Genova e voleva sapere com'è il mare prima di partire.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: absoluteUrl("/chi-siamo") },
};

export default function ChiSiamoPage() {
  return (
    <ArticleShell path="/chi-siamo" title={TITLE} description={DESCRIPTION}>
      <section>
        <p>
          Mi chiamo Pierpaolo Careddu, sono sardo. Ho studiato Ingegneria Fisica e poi Fisica dei
          Sistemi Complessi al Politecnico di Torino. Per anni mi sono spostato fra la Sardegna e
          Torino quasi sempre in traghetto, soprattutto sulla Porto Torres – Genova.
        </p>
        <p>
          La sera prima di partire cercavo sempre la stessa informazione: com&apos;era il mare lungo
          la rotta. Le app che usavo davano il meteo del porto di partenza o di quello di arrivo, o
          una previsione costiera generica. Di quello che si incontra a metà strada, fra
          l&apos;Asinara e la Corsica o nel Mar Ligure, dicevano poco. E il mare lì può essere molto
          diverso da quello che si vede dal molo.
        </p>
      </section>
      <section>
        <h2>Cosa fa il sito</h2>
        <p>
          Calcola la previsione in più punti lungo il percorso reale della nave e la legge
          all&apos;ora in cui la nave ci passa, non all&apos;ora di partenza. Combina più modelli
          d&apos;onda, a partire da quello ufficiale europeo per il Mediterraneo, e dice quanto
          concordano. Il risultato è un verdetto in cinque livelli, con i valori grezzi accanto, per
          chi vuole controllare.
        </p>
        <p>
          Ho scelto di partire da una sola rotta, nei due sensi, per verificarla bene prima di
          allargare il servizio ad altre rotte e compagnie.
        </p>
      </section>
      <section>
        <h2>Cosa non è</h2>
        <p>
          Non è un servizio ufficiale e non sostituisce i bollettini della Guardia Costiera o
          dell&apos;Aeronautica Militare, né le decisioni della compagnia e del comandante. È uno
          strumento per capirci qualcosa in più prima di partire. I limiti dei dati sono spiegati in
          modo esplicito alla pagina delle fonti.
        </p>
      </section>
    </ArticleShell>
  );
}
