import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getBoard } from "@/lib/server/forecast";
import { absoluteUrl } from "@/lib/site";
import { operators, operatorPath } from "@/lib/forecast/presentation";
import CompanyBoard from "@/components/forecast/CompanyBoard";

export const revalidate = 300;
export const dynamicParams = false;
type Props = { params: Promise<{ compagnia: string }> };

export function generateStaticParams() {
  return operators.map(o => ({ compagnia: o.slug }));
}

async function current(params: Props["params"]) {
  const { compagnia } = await params;
  return operators.find(o => o.slug === compagnia) ?? notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { name, description, slug } = await current(params);
  const title = "Meteo " + name + " per la Sardegna";
  const url = absoluteUrl(operatorPath(slug));
  return {
    title, description, alternates: { canonical: url },
    openGraph: { title, description, url, type: "website", locale: "it_IT",
      siteName: "Bollettino di Rotta", images: [absoluteUrl("/traversata.webp")] },
  };
}

export default async function Company({ params }: Props) {
  const { name, slug } = await current(params);
  const tirrenia = slug === "tirrenia";
  const board = await getBoard(false, name);
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Rotte", path: "/rotte" },
    { name, path: operatorPath(slug) },
  ];
  const schema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem", position: i + 1, name: c.name, item: absoluteUrl(c.path),
    })),
  };
  return <main className="wrap pt-8 pb-6">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
    <nav aria-label="Percorso" className="text-sm text-ink-muted">
      <Link href="/">Home</Link> › <Link href="/rotte">Rotte</Link> › {name}
    </nav>
    <p className="eyebrow mt-8">Traghetti da e per la Sardegna</p>
    <h1 className="mt-3 text-4xl font-extrabold tracking-tight sm:text-5xl">Meteo traghetti {name}</h1>
    <p className="mt-4 max-w-2xl leading-relaxed text-ink-muted">
      {tirrenia
        ? "Che mare troverai stanotte? Confronta le condizioni fra Genova e Porto Torres o simula la traversata fra Civitavecchia e Olbia con l’orario del biglietto."
        : "Controlla come cambiano le onde tra la Sardegna e Livorno, Civitavecchia, Napoli, Palermo o Barcellona. Apri la tua rotta per confrontare i giorni di partenza."}
    </p>
    <p className="route-note mb-8">Previsioni indipendenti di Bollettino di Rotta. Per orari, ritardi e cancellazioni fanno fede le comunicazioni di {name}.</p>
    <CompanyBoard {...board} />
    <section className="method">
      <h2>{tirrenia ? "Se hai già il biglietto Tirrenia" : "Come leggere il calendario Grimaldi Lines"}</h2>
      <p className="mt-3 max-w-2xl leading-relaxed text-ink-muted">
        {tirrenia
          ? "Sulla Genova–Porto Torres usiamo l’orario notturno abituale. Per le navi in viaggio, quando il segnale AIS è disponibile, trovi anche la posizione e l’arrivo stimato. Sulla Civitavecchia–Olbia gli orari sono esempi per confrontare il meteo."
          : "Per ogni direzione mostriamo la prima partenza in calendario nei prossimi sette giorni. Fra Cagliari e Civitavecchia consideriamo soltanto le corse dirette. La previsione non copre il percorso con scalo ad Arbatax."}
      </p>
      <p className="mt-3 max-w-2xl leading-relaxed text-ink-muted">
        Se l’orario è diverso, apri la rotta e inserisci partenza e arrivo. Il bollettino ricalcola quando passerai nei tratti più mossi.
        Le ore sono espresse nel fuso italiano. <Link href="/fonti-dati">Fonti e limiti delle previsioni</Link>
      </p>
      <h3 className="mt-6 font-bold">Orari sul sito di {name}</h3>
      <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-3">
        {board.routes.filter(r => !r.reverse).map(r => <li key={r.slug}>
          <a className="action" href={r.source}>{r.origin} ↔ {r.destination} ↗</a>
        </li>)}
      </ul>
    </section>
  </main>;
}
