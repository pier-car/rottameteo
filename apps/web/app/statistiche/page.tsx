import ArticleShell from "@/components/Article";
import { TrafficReport } from "@/components/Traffic";

const title = "Statistiche del sito";
const description = "Visite e pagine viste su Bollettino di Rotta. Qui puoi escludere il tuo browser dai conteggi.";
export const metadata = { title, description, robots: { index: false } };

export default function Statistics() {
  return (
    <ArticleShell title={title} path="/statistiche" description={description}>
      <TrafficReport />
      <section>
        <h2>Come leggiamo i numeri</h2>
        <p><strong>Schede attive.</strong> Schede che hanno inviato un segnale negli ultimi 90 secondi.
          Una persona può aprirne più di una. Il segnale si ferma quando la pagina è nascosta o dopo cinque minuti di inattività.</p>
        <p><strong>Visite.</strong> Contiamo un ingresso da un altro sito o senza provenienza nota quando una pagina pubblica
          resta visibile per almeno due secondi. Spostarsi tra le pagine dello stesso sito aumenta solo le <strong>pagine viste</strong>.
          Ricaricare la pagina non aumenta i contatori. Un nuovo ingresso della stessa persona può contare di nuovo.</p>
        <p><strong>Da Google.</strong> Visite per cui il browser indica google.it o google.com come provenienza.
          Alcuni browser nascondono questa informazione. Il dato può comprendere altri servizi Google e differire dai clic di Search Console.</p>
        <p>Le pagine dell’account e questa pagina sono escluse. Filtriamo i robot riconoscibili, ma i dati sono indicativi.
          I giorni iniziano a mezzanotte in Italia.</p>
      </section>
      <section>
        <h2>Dati e preferenze</h2>
        <p>Il contatore conserva totali giornalieri senza IP, account, indirizzi delle pagine visitate o termini cercati.
          Per le schede attive usa un codice casuale. Quando lasci la pagina lo salva nella memoria di sessione della scheda
          e lo riutilizza solo in caso di ricarica entro 90 secondi. Alla chiusura della scheda la memoria di sessione viene eliminata.
          Il server tiene separati il codice e l’ora dell’ultimo segnale dai totali.
          Elimina i codici scaduti al successivo aggiornamento delle presenze.</p>
        <p>Non usiamo cookie per queste statistiche. L’esclusione viene ricordata nella memoria locale del browser.
          Rispettiamo anche i segnali Do Not Track e Global Privacy Control.</p>
      </section>
    </ArticleShell>
  );
}
