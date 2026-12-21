import type { Metadata } from "next";
import DepartureBoard from "@/components/forecast/DepartureBoard";
import { getBoard } from "@/lib/server/forecast";
import { absoluteUrl } from "@/lib/site";

export const revalidate = 300;
export const metadata: Metadata = {
  title: "Rotte dei traghetti",
  description: "Confronta le condizioni previste per le prossime traversate tra Sardegna, penisola, Sicilia e Spagna.",
  alternates: { canonical: absoluteUrl("/rotte") },
};

export default async function RoutesIndexPage() {
  const board = await getBoard();
  return (
    <main className="flex-1 pb-12">
      <div className="wrap pt-10">
        <p className="eyebrow">Rotte</p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">Confronta le traversate</h1>
        <p className="mt-3 max-w-prose text-ink-muted">Scegli i porti e confronta onde, vento e comfort previsti nei due sensi nei prossimi sette giorni.</p>
      </div>
      <DepartureBoard {...board} compare />
    </main>
  );
}
