import type { Metadata } from "next";

import NextSailingCard from "@/components/forecast/NextSailingCard";
import type { RouteForecast } from "@/lib/forecast/types";
import { getRouteForecast, PUBLIC_ROUTES } from "@/lib/server/forecast";
import { absoluteUrl } from "@/lib/site";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Rotte dei traghetti",
  description:
    "Le rotte coperte da Bollettino di Rotta: previsione del mare lungo il percorso reale, in andata e in ritorno.",
  alternates: { canonical: absoluteUrl("/rotte") },
};

export default async function RoutesIndexPage() {
  let forecasts: RouteForecast[] = [];
  try {
    const all = await Promise.all(PUBLIC_ROUTES.map((slug) => getRouteForecast(slug)));
    forecasts = all.filter((f): f is RouteForecast => f != null);
  } catch (error) {
    console.error("previsioni non disponibili", error);
  }

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-10 sm:py-14">
      <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">Rotte</h1>
      <p className="mt-3 max-w-prose text-ink-muted">
        Per ora il sito copre la Porto Torres – Genova, nei due sensi. Altre rotte arriveranno quando
        le previsioni su quei percorsi saranno verificate con la stessa cura.
      </p>
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {forecasts.length ? (
          forecasts.map((f) => (
            <NextSailingCard
              key={f.route.slug}
              slug={f.route.slug}
              name={f.route.name}
              companies={f.route.companies}
              sailings={f.sailings}
            />
          ))
        ) : (
          <p className="text-ink-muted">Elenco non disponibile in questo momento.</p>
        )}
      </div>
    </main>
  );
}
