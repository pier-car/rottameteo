import type { Metadata } from "next";
import DepartureBoard from "@/components/forecast/DepartureBoard";
import { getBoard } from "@/lib/server/forecast";
import { absoluteUrl } from "@/lib/site";

export const revalidate = 300;
export const metadata: Metadata = {
  title: "Meteo rotta per rotta in Sardegna",
  description: "Confronta il meteo lungo le rotte dei traghetti per la Sardegna. Previsioni di onde e vento tra Italia e Spagna, all’orario della nave.",
  alternates: { canonical: absoluteUrl("/rotte") },
};

export default async function RoutesIndexPage() {
  const board = await getBoard();
  return (
    <main className="flex-1 pb-12">
      <div className="wrap pt-10">
        <p className="eyebrow">Traghetti da e per la Sardegna</p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">Meteo rotta per rotta</h1>
        <p className="mt-3 max-w-prose text-ink-muted">Scegli i porti e confronta onde, vento e comfort previsti nei due sensi nei prossimi sette giorni.</p>
      </div>
      <DepartureBoard {...board} compare />
    </main>
  );
}
