import Link from "next/link";

import { fetchRoutes } from "@/lib/api";

export const revalidate = 3600;

export default async function HomePage() {
  const routes = await fetchRoutes();

  return (
    <main className="flex-1 mx-auto w-full max-w-3xl px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Bollettino di Rotta</h1>
      <p className="mt-3 max-w-prose text-ink-muted">
        Previsioni meteo-marine lungo le rotte dei traghetti da e per la Sardegna, calcolate
        su più checkpoint GPS lungo il percorso reale della nave — non solo sui porti di
        partenza e arrivo.
      </p>

      <h2 className="mt-12 text-sm font-medium uppercase tracking-wide text-ink-muted">
        Rotte
      </h2>
      {routes.length === 0 ? (
        <p className="mt-4 text-ink-muted">
          Nessuna rotta disponibile al momento: il backend non è ancora collegato a un database.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-border border-y border-border">
          {routes.map((route) => (
            <li key={route.slug}>
              <Link
                href={`/rotte/${route.slug}`}
                className="flex items-baseline justify-between gap-4 py-4 hover:text-accent"
              >
                <span className="font-medium">{route.display_name}</span>
                <span className="tabular text-sm text-ink-muted">
                  {route.distance_nm} nm
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
