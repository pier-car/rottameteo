import type { Metadata } from "next";
import DepartureBoard from "@/components/forecast/DepartureBoard";
import { getBoard } from "@/lib/server/forecast";
import { absoluteUrl } from "@/lib/site";

export const revalidate = 300;
export const metadata: Metadata = {
  title: "Rotte dei traghetti",
  description: "Confronta le condizioni previste per le prossime traversate fra Porto Torres e Genova, in entrambe le direzioni.",
  alternates: { canonical: absoluteUrl("/rotte") },
};

export default async function RoutesIndexPage() {
  const board = await getBoard();
  return (
    <main className="flex-1 pb-12">
      <div className="wrap pt-10">
        <p className="eyebrow">Rotte</p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">Porto Torres e Genova</h1>
        <p className="mt-3 max-w-prose text-ink-muted">Confronta le previsioni nei due sensi. Seleziona un orario per vedere il mare lungo il percorso, la carta e le navi rilevate.</p>
      </div>
      <DepartureBoard {...board} compare />
    </main>
  );
}
