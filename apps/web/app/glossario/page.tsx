import type { Metadata } from "next";
import Link from "next/link";

import ArticleShell from "@/components/Article";
import { COMFORT_LEVELS } from "@/components/ui";
import { comfortColor } from "@/lib/comfort";
import { absoluteUrl } from "@/lib/site";

const TITLE = "Glossario: onde, swell, periodo e scala Douglas";
const DESCRIPTION =
  "Cosa significano altezza d'onda significativa, periodo, swell, scala Douglas, onda equivalente e confidenza nelle previsioni del mare, spiegati per chi deve prendere un traghetto.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: absoluteUrl("/glossario") },
};

const DOUGLAS = [
  ["0", "Calmo", "0 m"],
  ["1", "Quasi calmo", "fino a 0,1 m"],
  ["2", "Poco mosso", "0,1 – 0,5 m"],
  ["3", "Mosso", "0,5 – 1,25 m"],
  ["4", "Molto mosso", "1,25 – 2,5 m"],
  ["5", "Agitato", "2,5 – 4 m"],
  ["6", "Molto agitato", "4 – 6 m"],
  ["7", "Grosso", "6 – 9 m"],
  ["8", "Molto grosso", "9 – 14 m"],
  ["9", "Tempestoso", "oltre 14 m"],
];

export default function GlossarioPage() {
  return (
    <ArticleShell path="/glossario" title={TITLE} description={DESCRIPTION}>
      <section id="altezza">
        <h2>Altezza d&apos;onda significativa</h2>
        <p>
          È il numero che si legge più spesso, indicato con <strong>Hs</strong>. Corrisponde alla
          media del terzo più alto delle onde in un certo momento. Un osservatore che guarda il mare
          tende a stimare proprio questo valore. Le onde singole più alte sono più alte della
          media: ogni tanto ne arriva una grossa circa il doppio di Hs, ed è normale.
        </p>
      </section>

      <section id="periodo">
        <h2>Periodo</h2>
        <p>
          Sono i secondi che passano fra due creste successive. Il periodo dice che tipo di onda è:
          un&apos;onda di 1,5 m con periodo di 10 secondi è lunga e ordinata, la nave la sale e la
          scende. La stessa altezza con periodo di 4 o 5 secondi è corta e ripida, e a bordo si sente
          molto di più. Per questo il sito mostra sempre altezza e periodo insieme.
        </p>
      </section>

      <section id="direzione">
        <h2>Direzione</h2>
        <p>
          La direzione di onde e vento è quella da cui <strong>provengono</strong>, come si fa in
          marina: &quot;da nord-ovest&quot; vuol dire che arrivano dal nord-ovest. Rispetto alla rotta
          della nave conta l&apos;angolo: onda di prua, al traverso o di poppa sono tre esperienze
          diverse.
        </p>
      </section>

      <section id="swell">
        <h2>Mare vivo e mare lungo (swell)</h2>
        <p>
          Il <strong>mare vivo</strong> lo genera il vento locale, qui e ora. Il{" "}
          <strong>mare lungo</strong>, o swell, è onda nata lontano, magari in un&apos;altra
          perturbazione, che continua a viaggiare dopo che il vento è calato. Può esserci mare lungo
          anche con cielo sereno e poco vento.
        </p>
      </section>

      <section id="douglas">
        <h2>Scala Douglas</h2>
        <p>
          La scala Douglas descrive lo stato del mare da 0 a 9 in base all&apos;altezza
          dell&apos;onda. È la scala usata nei bollettini italiani, per questo il sito la riporta
          accanto a ogni valore.
        </p>
        <div className="mt-4 overflow-x-auto rounded border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-raised text-xs uppercase tracking-wide text-ink-muted">
              <tr>
                <th className="px-3 py-2 font-medium">Grado</th>
                <th className="px-3 py-2 font-medium">Stato del mare</th>
                <th className="px-3 py-2 font-medium">Altezza d&apos;onda</th>
              </tr>
            </thead>
            <tbody>
              {DOUGLAS.map(([grade, label, range]) => (
                <tr key={grade} className="border-t border-border">
                  <td className="tabular px-3 py-1.5">{grade}</td>
                  <td className="px-3 py-1.5">{label}</td>
                  <td className="tabular px-3 py-1.5">{range}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="comfort">
        <h2>Onda equivalente e livelli di comfort</h2>
        <p>
          L&apos;altezza dell&apos;onda da sola non dice com&apos;è la traversata. Il sito corregge
          Hs con due fattori. Il primo è l&apos;<strong>angolo</strong> fra l&apos;onda e la rotta:
          l&apos;onda al traverso, fra 60° e 120°, fa rollare la nave ed è la più scomoda; di poppa è
          la più mite. Il secondo è la <strong>ripidezza</strong>: a parità di altezza, un periodo
          corto pesa di più. Il risultato è l&apos;<strong>onda equivalente</strong>, cioè
          l&apos;onda che la nave sente, ed è quella che decide il livello.
        </p>
        <ul className="mt-4 space-y-2">
          {COMFORT_LEVELS.map((c) => (
            <li key={c.level} className="flex items-center gap-3">
              <span
                aria-hidden
                className="inline-block h-3.5 w-3.5 shrink-0 rounded-full"
                style={{ background: comfortColor(c.level) }}
              />
              <span className="font-medium">{c.label}</span>
              <span className="tabular text-sm text-ink-muted">onda equivalente {c.range}</span>
            </li>
          ))}
        </ul>
        <p>
          Questo indice è una stima ragionata, non un dato misurato: non è stato tarato su quanti
          passeggeri stanno male a bordo, e chi soffre il mare lo sente prima di quanto dica un
          numero. Per questo i valori grezzi restano sempre visibili accanto al verdetto. Il verdetto
          di una traversata è quello del tratto peggiore.
        </p>
      </section>

      <section id="confidenza">
        <h2>Confidenza</h2>
        <p>
          Ogni previsione è accompagnata da un grado di confidenza: <strong>alta</strong>,{" "}
          <strong>media</strong> o <strong>bassa</strong>. Dipende da quanto i modelli concordano fra
          loro (se uno dice 1 m e un altro 2 m, la previsione è incerta), da quanti modelli ci sono e
          da quanto è lontano il momento previsto: oltre cinque giorni l&apos;errore cresce, oltre
          sette la previsione è indicativa. Il motivo è sempre scritto accanto al grado. Più dettagli
          in{" "}
          <Link href="/fonti-dati" className="underline underline-offset-2">
            fonti e accuratezza
          </Link>
          .
        </p>
      </section>

      <section id="unita">
        <h2>Nodi, miglia e orari</h2>
        <p>
          Il vento è in <strong>nodi</strong> (1 nodo = 1,852 km/h) e le distanze in{" "}
          <strong>miglia nautiche</strong> (1 nm = 1,852 km). Gli orari sono in ora italiana.
          L&apos;<strong>orario di passaggio</strong> è quando la nave arriva a un punto della rotta,
          stimato dalla partenza e dalla durata tipica della traversata.
        </p>
      </section>
    </ArticleShell>
  );
}
