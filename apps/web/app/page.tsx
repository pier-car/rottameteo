import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import DepartureBoard from "@/components/forecast/DepartureBoard";
import { Icon } from "@/components/Icons";
import { getBoard } from "@/lib/server/forecast";
import { absoluteUrl } from "@/lib/site";

export const revalidate = 300;
export const metadata: Metadata = { alternates: { canonical: absoluteUrl("/") } };

export default async function Home() {
  const board = await getBoard();
  return (
    <main className="flex-1">
      <section className="hero">
        <Image src="/traversata.webp" alt="" fill preload unoptimized />
        <div className="wrap">
          <p className="eyebrow">Traghetti Sardegna e Liguria</p>
          <h1>Che mare troverai<br />in traghetto?</h1>
          <p className="intro">Onde, vento e comfort lungo la rotta tra Porto Torres e Genova, all’ora in cui passerai in ogni punto.</p>
        </div>
      </section>

      <DepartureBoard {...board} />

      <div className="wrap">
        <section className="coastal">
          <Icon name="boat" size={42} />
          <div>
            <h2>Vai in barca?</h2>
            <p>Controlla onde e vento per le prossime 48 ore in un porto o nella tua posizione.</p>
          </div>
          <Link className="action" href="/mare">Apri Mare qui <Icon name="arrow" size={18} /></Link>
        </section>
        <section className="method">
          <p className="eyebrow">Come funziona</p>
          <h2>Dal porto al mare aperto</h2>
          <div className="grid gap-8 sm:grid-cols-3">
            <div>
              <Icon name="route" size={28} />
              <h3>Nove punti lungo la rotta</h3>
              <p>Le tracce dei traghetti indicano il percorso abituale, a est dell’Asinara e al largo della Corsica.</p>
              <Link href="/chi-siamo">La storia del progetto</Link>
            </div>
            <div>
              <Icon name="clock" size={28} />
              <h3>Il mare all’ora di passaggio</h3>
              <p>Calcoliamo quando la nave raggiungerà ciascun punto. Se l’orario cambia, puoi inserire quello del biglietto.</p>
              <Link href="/fonti-dati">Fonti e accuratezza</Link>
            </div>
            <div>
              <Icon name="wave" size={28} />
              <h3>Il tratto più movimentato</h3>
              <p>Altezza, periodo e direzione delle onde ci aiutano a stimare dove sentirai di più il movimento della nave.</p>
              <Link href="/glossario#comfort">I cinque livelli di comfort</Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
