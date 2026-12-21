import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import Punctuality from "@/components/forecast/Punctuality";
import RouteView from "@/components/forecast/RouteView";
import Recommended from "@/components/Recommended";
import Reels from "@/components/Reels";
import type { RouteForecast } from "@/lib/forecast/types";
import { punctualSentence, type PunctualRow, shipName, summarize } from "@/lib/forecast/punctuality";
import { operatorPath, operators, routeMetadata, routeSummary } from "@/lib/forecast/presentation";
import { connection } from "@/lib/forecast/board";
import { habitualDepartures } from "@/lib/forecast/schedule";
import { fmtDuration } from "@/lib/format";
import { mapGeometry } from "@/lib/map/geometry";
import { getRouteForecast, PUBLIC_ROUTES } from "@/lib/server/forecast";
import { getPunctuality } from "@/lib/server/observed";
import { absoluteUrl, ORGANIZATION_ID, SITE_URL } from "@/lib/site";

// Statica e rigenerata ogni 5 minuti: il refresh dei dati gira quattro volte al giorno,
// ma la pagina deve anche togliere le corse già partite.
export const revalidate = 300;

export function generateStaticParams() {
  return PUBLIC_ROUTES.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const route = connection(slug);
  if (!route) return {};
  const { title, description } = routeMetadata(route);
  const url = absoluteUrl(`/rotte/${route.slug}`);
  return {
    title: { absolute: `${title} — Bollettino di Rotta` },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: "Bollettino di Rotta", type: "website", locale: "it_IT" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function RoutePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const line = connection(slug);
  if (!line) notFound();
  const operator = operators.find(o => o.name === line.company);

  let forecast: RouteForecast | null = null;
  try {
    forecast = await getRouteForecast(slug);
  } catch (error) {
    // Database irraggiungibile: la pagina dice che i dati arrivano a breve e si rigenera
    // fra 5 minuti, invece di mandare in errore la build o il visitatore.
    console.error("previsioni non disponibili", error);
  }
  if (!forecast) {
    return (
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-12">
        <h1 className="font-display text-3xl font-semibold">Meteo traghetto {line.origin} → {line.destination}</h1>
        <p className="mt-3 text-ink-muted">Previsioni in aggiornamento. Al momento non abbiamo dati per questa traversata. Riprova tra qualche minuto.</p>
        <p className="mt-3"><a className="underline" href={line.source}>Orari ufficiali {line.company}</a> · <Link className="underline" href="/rotte">Tutte le rotte</Link></p>
      </main>
    );
  }

  const { route, sailings, updated_at, horizon_end } = forecast;
  const observed = line.kind==="ais" ? await getPunctuality(route.slug,route.duration_min) : [];
  const ships = [...new Set(observed.map((r) => shipName(r.ship_name)).filter((n) => n !== "Nave di linea"))];
  const url = absoluteUrl(`/rotte/${route.slug}`);
  const { checkpoints, ...routeMeta } = route;

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "Rotte", item: `${SITE_URL}/rotte` },
        { "@type": "ListItem", position: 3, name: route.name, item: url },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "Dataset",
      name: `Previsioni meteo-marine — traghetto ${route.name}`,
      description: `Altezza d'onda, periodo e vento su ${checkpoints.length} punti della rotta ${route.name}, all'ora di passaggio della nave, per i prossimi giorni.`,
      url,
      inLanguage: "it",
      isAccessibleForFree: true,
      license: "https://creativecommons.org/licenses/by/4.0/",
      creator: { "@id": ORGANIZATION_ID },
      ...(updated_at && { dateModified: updated_at }),
      ...(sailings.length && horizon_end && {
        temporalCoverage: `${sailings[0].crossing.departure}/${[sailings.at(-1)!.crossing.arrival, horizon_end].sort()[0]}`,
      }),
      spatialCoverage: {
        "@type": "Place",
        name: `Rotta ${route.name}`,
        geo: {
          "@type": "GeoShape",
          line: checkpoints.map((c) => `${c.lat.toFixed(3)},${c.lon.toFixed(3)}`).join(" "),
        },
      },
      variableMeasured: [
        { "@type": "PropertyValue", name: "Altezza d'onda significativa", unitCode: "MTR" },
        { "@type": "PropertyValue", name: "Velocità del vento a 10 m", unitCode: "KNT" },
        ...(line.kind==="ais" ? [{ "@type": "PropertyValue", name: "Temperatura superficiale del mare", unitCode: "CEL" }] : []),
      ],
    },
  ];

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-6 sm:py-10">
      {jsonLd.filter(j => j["@type"] !== "Dataset" || sailings.some(s => s.crossing.complete)).map((j, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(j).replace(/</g, "\\u003c") }} />
      ))}

      <nav aria-label="Percorso" className="text-sm text-ink-muted">
        <Link href="/" className="hover:text-ink">
          Home
        </Link>{" "}
        ›{" "}
        <Link href="/rotte" className="hover:text-ink">
          Rotte
        </Link>{" "}
        › <span className="text-ink">{route.name}</span>
      </nav>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h1 className="font-display mt-4 text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            <span className="eyebrow mb-2 flex w-fit">Meteo traghetto</span>{" "}
            {route.origin} → {route.destination}
          </h1>
          <p className="tabular mt-1.5 text-sm text-ink-muted">
            {Math.round(route.distance_nm)} miglia · {line.simulation ? "esempio" : "durata di riferimento"} {fmtDuration(route.duration_min)}
            {route.companies.length > 0 && <> · {route.companies.join(", ")}</>}
            {ships.length > 0 && <> · navi: {ships.join(", ")}</>}
          </p>
        </div>
      </div>

      <RouteView
        key={route.slug}
        generated={forecast.generated}
        route={routeMeta}
        sailings={sailings}
        geometry={mapGeometry(checkpoints,line.corridor)}
        updatedAt={updated_at}
        horizonEnd={horizon_end}
      />

      {line.kind==="ais" && <Punctuality rows={observed} destination={route.destination} />}
      <Reels key={slug} slug={slug} />


      <section className="mt-14 max-w-prose" aria-labelledby="leggere">
        <h2 id="leggere" className="text-xl font-semibold tracking-tight">
          Come si calcola
        </h2>
        <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-ink-muted">
          <p>
            La rotta è divisa in {checkpoints.length} punti. Per ogni orario si stima quando la
            nave passerà in ogni punto, in proporzione alle miglia percorse. Per ogni passaggio si interpola la previsione fra le due ore più vicine.
          </p>
          <p>
            Il livello di comfort è quello del punto meno confortevole. Conta l&apos;altezza dell&apos;onda, ma anche quanto è ripida e
            da che lato colpisce la nave: un&apos;onda al traverso fa rollare più di una di poppa. Il{" "}
            <Link href="/glossario#comfort" className="underline underline-offset-2">
              glossario
            </Link>{" "}
            spiega i cinque livelli.
          </p>
          <p>
            {line.kind==="ais" ? "Confrontiamo i dati Copernicus Marine e Open-Meteo." :
              "Onde ECMWF WAM, confronto con MFWAM e vento a 10 metri via Open-Meteo. Il percorso è indicativo."} Consulta{" "}
            <Link href="/fonti-dati" className="underline underline-offset-2">
              fonti e accuratezza
            </Link>
            . Non sostituiscono gli avvisi ufficiali né le decisioni della compagnia e del comandante.
          </p>
          {line.kind==="ais" && <p>
            La posizione delle navi arriva dai segnali AIS che le navi stesse trasmettono, raccolti da ricevitori a terra
            (Open Waters AIS): l&apos;arrivo è stimato dalla velocità reale e dalla distanza che manca lungo la rotta, più
            il tempo di manovra in porto.
          </p>}
        </div>
      </section>

      <Faq route={route} observed={observed} />
      <nav className="mt-10 flex flex-wrap gap-x-7 gap-y-4 border-t border-border pt-6" aria-label="Altre previsioni">
        <Link className="action" href={`/rotte/${line.opposite}`}>Meteo {route.destination} → {route.origin}</Link>
        {operator && <Link className="action" href={operatorPath(operator.slug)}>Meteo traghetti {operator.name}</Link>}
        <Link className="action" href="/rotte">Confronta tutte le rotte</Link>
      </nav>

      {line.kind==="ais" && <Recommended />}
    </main>
  );
}

const ORE = (min: number) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} ore` : `${h} ore e ${m} minuti`;
};

/** Le domande che chi cerca questa traversata si fa davvero, con risposte dai dati della
 * rotta. Testo normale, senza dati strutturati: i risultati FAQ di Google sono stati ritirati. */
function Faq({ route, observed }: { route: RouteForecast["route"]; observed: PunctualRow[] }) {
  const line = connection(route.slug)!;
  const departures = habitualDepartures(route.slug);
  const punctual = summarize(observed);
  const where = `${route.origin} → ${route.destination}`;
  return (
    <section className="mt-14 max-w-prose" aria-labelledby="domande">
      <h2 id="domande" className="text-xl font-semibold tracking-tight">
        Domande frequenti sulla traversata {where}
      </h2>
      <dl className="mt-4 space-y-5 text-[15px] leading-relaxed">
        <div>
          <dt className="font-medium">Quanto dura il traghetto {where}?</dt>
          <dd className="mt-1 text-ink-muted">
            La rotta è lunga circa {Math.round(route.distance_nm)} miglia nautiche. La durata di riferimento è di{" "}
            {ORE(route.duration_min)} e può cambiare in base alla corsa. Puoi indicare partenza e arrivo del tuo biglietto.
          </dd>
        </div>
        {departures.length > 0 && (
          <div>
            <dt className="font-medium">A che ora parte il traghetto {where}?</dt>
            <dd className="mt-1 text-ink-muted">
              {departures.length === 1 ? "L'orario abituale è" : "Gli orari abituali sono"}{" "}
              {departures
                .map((d) => `alle ${d.time}, con arrivo previsto verso le ${d.arrival} (${d.companies.join(" / ")})`)
                .join("; ")}
              . Sono orari abituali: controlla sempre la tabella della compagnia per la tua data.
            </dd>
          </div>
        )}
        {punctual && punctual.with_schedule > 0 && (
          <div>
            <dt className="font-medium">Il traghetto {where} arriva in orario?</dt>
            <dd className="mt-1 text-ink-muted">
              {punctualSentence(punctual, route.destination)}{" "}
              Gli orari reali di partenza e arrivo sono nella tabella &quot;Com&apos;è andata nei giorni scorsi&quot;,
              ricavata dai segnali AIS delle navi.
            </dd>
          </div>
        )}
        <div>
          <dt className="font-medium">Come sarà il mare tra {route.origin} e {route.destination}?</dt>
          <dd className="mt-1 text-ink-muted">
            {routeSummary(line)}{" "}
            La carta segue la nave da {route.origin} verso {route.destination}.
            Se viaggi di notte, controlla anche le ore dopo mezzanotte. La barra sotto la previsione indica
            il tempo stimato con onde pari o superiori alla soglia scelta.
          </dd>
        </div>
        <div>
          <dt className="font-medium">Il traghetto parte anche con il mare mosso?</dt>
          <dd className="mt-1 text-ink-muted">
            Lo decidono la compagnia e il comandante, non questo sito. Con una previsione &quot;Da evitare&quot; o
            &quot;Impegnativa&quot; conviene controllare gli avvisi della compagnia prima di partire.
          </dd>
        </div>
        {line.kind==="ais" && <div>
          <dt className="font-medium">Posso vedere dov&apos;è la nave?</dt>
          <dd className="mt-1 text-ink-muted">
            Quando è disponibile un segnale AIS, puoi vedere la posizione della nave, l&apos;arrivo stimato e il
            ritardo rispetto all&apos;orario abituale. Dal telefono puoi anche installare il sito sulla schermata Home: se a bordo
            manca il segnale, si riapre con l&apos;ultima previsione scaricata.
          </dd>
        </div>}
      </dl>
    </section>
  );
}
