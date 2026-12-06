import Image from "next/image";

import logo from "@/public/consigliati/sailandclean.png";

export const SAIL_AND_CLEAN_URL = "https://www.sailandclean.it/";

/** Un servizio che conosco e consiglio, segnalato come tale. Non è pubblicità a pagamento. */
export default function Recommended() {
  return (
    <aside aria-labelledby="consigliato" className="panel mt-14 overflow-hidden">
      <a
        href={SAIL_AND_CLEAN_URL}
        target="_blank"
        rel="noopener"
        className="group grid items-center gap-5 p-5 sm:grid-cols-[180px_minmax(0,1fr)] sm:p-6"
      >
        <span className="flex w-36 items-center justify-center justify-self-start rounded-xl bg-white p-2.5 sm:w-full sm:px-4 sm:py-3">
          <Image src={logo} alt="Sail&Clean, boat care and delivery" className="h-auto w-full" sizes="180px" />
        </span>
        <span className="block">
          <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">Consigliato</span>
          <span id="consigliato" className="mt-1 block text-lg font-semibold tracking-tight">
            Devi portare la tua barca tra Sardegna e Liguria?
          </span>
          <span className="mt-2 block text-[15px] leading-relaxed text-ink-muted">
            Andrea di Sail&amp;Clean fa trasferimenti di barche fino a 24 metri in tutto il Mediterraneo e cura le
            barche a mano nel nord della Sardegna, da Porto Torres alla Costa Smeralda. Lo conosco e lo consiglio.
          </span>
          <span className="mt-3 inline-block text-sm text-accent group-hover:underline">sailandclean.it →</span>
        </span>
      </a>
    </aside>
  );
}
