import type { Metadata } from "next";

import MareQui from "@/components/mare/MareQui";
import { absoluteUrl } from "@/lib/site";

const TITLE = "Mare adesso: onde e vento dove sei, per la tua barca";
const DESCRIPTION =
  "Onda e vento nelle prossime 48 ore nel punto dove ti trovi o in un porto della Sardegna, Liguria, Toscana e Corsica, con la finestra più tranquilla per uscire in barca.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: absoluteUrl("/mare") },
};

export default function MarePage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-10 pt-8 sm:pt-14">
      <p className="text-sm font-medium text-accent">Per chi va in barca</p>
      <h1 className="font-display mt-3 text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">
        Com&apos;è il mare dove sei.
      </h1>
      <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-ink-muted">
        Scegli un porto o usa la tua posizione: vedi onda e vento nelle prossime 48 ore e la finestra più tranquilla per
        uscire. Gratis, senza registrazione.
      </p>

      <MareQui />

      <aside className="mt-10 border-t border-border pt-5 text-xs leading-relaxed text-ink-muted">
        <p>
          Previsione di un modello numerico, con celle di qualche chilometro: sottocosta, nelle bocche e vicino ai
          promontori onda e vento reali possono essere diversi. Non sostituisce il bollettino ufficiale (per esempio quello
          dell&apos;Aeronautica Militare) né il giudizio di chi comanda. In caso di dubbio non si esce.
        </p>
        <p className="mt-2">
          Dati: onde da Open-Meteo Marine, vento da Open-Meteo (
          <a href="https://open-meteo.com/" rel="noopener" className="underline underline-offset-2">
            open-meteo.com
          </a>
          , licenza CC BY 4.0). Posizione delle barche: Open Waters AIS.
        </p>
      </aside>
    </main>
  );
}
