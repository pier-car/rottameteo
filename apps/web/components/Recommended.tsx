export const SAIL_AND_CLEAN_URL = "https://www.sailandclean.it/";

/** Un servizio che conosco e consiglio, segnalato come tale: una riga discreta, senza
 * logo né immagini. Non è pubblicità a pagamento. */
export default function Recommended() {
  return (
    <aside aria-label="Consigliato" className="mt-12 border-t border-border pt-5 text-sm text-ink-muted">
      <span className="mr-2 text-xs font-medium uppercase tracking-wider">Consigliato</span>
      Devi spostare la tua barca tra Sardegna e Liguria?{" "}
      <a href={SAIL_AND_CLEAN_URL} target="_blank" rel="noopener" className="text-accent underline-offset-4 hover:underline">
        Sail&amp;Clean
      </a>{" "}
      fa trasferimenti di barche fino a 24 metri e cura delle barche nel nord Sardegna.
    </aside>
  );
}
