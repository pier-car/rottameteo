"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-20">
      <h1 className="text-3xl font-semibold tracking-tight">Previsioni non raggiungibili</h1>
      <p className="mt-3 max-w-prose text-ink-muted">
        Non riesco a leggere i dati in questo momento. Di solito è questione di pochi secondi:
        riprova.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 rounded border border-border bg-surface-raised px-4 py-2 hover:border-accent"
      >
        Riprova
      </button>
    </main>
  );
}
