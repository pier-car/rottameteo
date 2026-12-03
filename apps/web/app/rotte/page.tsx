import type { Metadata } from "next";
import Link from "next/link";

import { dataOrNull, fetchRoutes } from "@/lib/api";
import { absoluteUrl } from "@/lib/site";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Rotte dei traghetti per la Sardegna",
  description:
    "Le rotte coperte da Bollettino di Rotta: previsione del mare lungo il percorso reale, in andata e in ritorno.",
  alternates: { canonical: absoluteUrl("/rotte") },
};

export default async function RoutesIndexPage() {
  const routes = dataOrNull(await fetchRoutes()) ?? [];

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-14 sm:py-16">
      <h1 className="rise font-display text-4xl font-semibold tracking-tight sm:text-5xl">Rotte</h1>
      <p className="mt-3 max-w-prose text-ink-muted">
        Per ora il sito copre la Porto Torres – Genova, nei due sensi. Altre rotte e altre
        compagnie arriveranno quando le previsioni su quei percorsi saranno verificate con la
        stessa cura.
      </p>
      {routes.length === 0 ? (
        <p className="mt-8 text-ink-muted">Elenco non disponibile in questo momento.</p>
      ) : (
        <ul className="panel mt-8 divide-y divide-border">
          {routes.map((route) => (
            <li key={route.slug}>
              <Link
                href={`/rotte/${route.slug}`}
                className="flex items-baseline justify-between gap-4 px-5 py-4 transition-colors hover:text-accent"
              >
                <span className="font-medium">{route.display_name}</span>
                <span className="tabular text-sm text-ink-muted">{route.distance_nm} nm</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
