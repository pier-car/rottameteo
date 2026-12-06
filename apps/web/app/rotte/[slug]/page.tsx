import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import RouteView from "@/components/forecast/RouteView";
import Recommended from "@/components/Recommended";
import type { RouteForecast } from "@/lib/forecast/types";
import { fmtDuration } from "@/lib/format";
import { mapGeometry } from "@/lib/map/geometry";
import { getRouteForecast, getRouteInfo, PUBLIC_ROUTES } from "@/lib/server/forecast";
import { absoluteUrl, ORGANIZATION_ID, SITE_URL } from "@/lib/site";

// Statica e rigenerata ogni 5 minuti: il refresh dei dati gira quattro volte al giorno,
// ma la pagina deve anche togliere le corse già partite.
export const revalidate = 300;

export function generateStaticParams() {
  return PUBLIC_ROUTES.map((slug) => ({ slug }));
}

async function loadInfo(slug: string) {
  try {
    return await getRouteInfo(slug);
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const route = await loadInfo(slug);
  if (!route) return {};
  const title = `Meteo traghetto ${route.origin} ${route.destination}: com'è il mare stasera`;
  const description = `Previsione del mare per i traghetti ${route.origin} – ${route.destination}${route.companies.length ? ` (${route.companies.join(", ")})` : ""}: onda e vento ora per ora lungo la rotta, per ogni partenza dei prossimi giorni.`;
  const url = absoluteUrl(`/rotte/${route.slug}`);
  return {
    title: { absolute: `${title} — Bollettino di Rotta` },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "website", locale: "it_IT" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function RoutePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!(PUBLIC_ROUTES as readonly string[]).includes(slug)) notFound();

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
        <h1 className="font-display text-3xl font-semibold">Previsioni in aggiornamento</h1>
        <p className="mt-3 text-ink-muted">I dati di questa rotta tornano disponibili fra pochi minuti.</p>
      </main>
    );
  }

  const { route, sailings, updated_at, horizon_end } = forecast;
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
      description: `Altezza d'onda, periodo, vento e temperatura del mare su ${checkpoints.length} punti della rotta ${route.name}, all'ora di passaggio della nave, per le partenze dei prossimi giorni.`,
      url,
      inLanguage: "it",
      isAccessibleForFree: true,
      license: "https://creativecommons.org/licenses/by/4.0/",
      creator: { "@id": ORGANIZATION_ID },
      ...(updated_at && { dateModified: updated_at }),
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
        { "@type": "PropertyValue", name: "Temperatura superficiale del mare", unitCode: "CEL" },
      ],
    },
  ];

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-6 sm:py-10">
      {jsonLd.map((j, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(j) }} />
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
          <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            Meteo traghetto {route.origin} → {route.destination}
          </h1>
          <p className="tabular mt-1.5 text-sm text-ink-muted">
            {Math.round(route.distance_nm)} miglia · circa {fmtDuration(route.duration_min)}
            {route.companies.length > 0 && <> · {route.companies.join(", ")}</>}
          </p>
        </div>
        {route.opposite_slug && (
          <Link
            href={`/rotte/${route.opposite_slug}`}
            className="inline-flex items-center gap-2 rounded-full border border-border-strong px-3.5 py-1.5 text-sm hover:border-accent"
          >
            <span aria-hidden>⇄</span> {route.opposite_name}
          </Link>
        )}
      </div>

      <RouteView
        route={routeMeta}
        sailings={sailings}
        geometry={mapGeometry(checkpoints)}
        updatedAt={updated_at}
        horizonEnd={horizon_end}
      />


      <section className="mt-14 max-w-prose" aria-labelledby="leggere">
        <h2 id="leggere" className="text-xl font-semibold tracking-tight">
          Come si calcola
        </h2>
        <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-ink-muted">
          <p>
            La rotta è divisa in {checkpoints.length} punti. Per ogni partenza di linea si calcola l&apos;ora in cui la
            nave passa da ciascun punto e si legge la previsione per quell&apos;ora e quel luogo: il mare a mezzanotte
            al largo della Corsica, non quello in porto alla partenza.
          </p>
          <p>
            Il verdetto è quello del tratto più mosso. Conta l&apos;altezza dell&apos;onda, ma anche quanto è ripida e
            da che lato colpisce la nave: un&apos;onda al traverso fa rollare più di una di poppa. Il{" "}
            <Link href="/glossario#comfort" className="underline underline-offset-2">
              glossario
            </Link>{" "}
            spiega i cinque livelli.
          </p>
          <p>
            I dati vengono da più modelli del mare (Copernicus Marine e Open-Meteo), combinati e confrontati: vedi{" "}
            <Link href="/fonti-dati" className="underline underline-offset-2">
              fonti e accuratezza
            </Link>
            . Non sostituiscono gli avvisi ufficiali né le decisioni della compagnia e del comandante.
          </p>
          <p>
            La posizione delle navi arriva dai segnali AIS che le navi stesse trasmettono, raccolti da ricevitori a terra
            (Open Waters AIS): l&apos;arrivo è stimato dalla velocità reale e dalla distanza che manca lungo la rotta, più
            il tempo di manovra in porto.
          </p>
        </div>
      </section>

      <Recommended />
    </main>
  );
}
