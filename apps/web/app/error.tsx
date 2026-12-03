"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-20">
      <h1 className="font-display text-4xl font-semibold tracking-tight">Previsioni non raggiungibili</h1>
      <p className="mt-3 max-w-prose text-ink-muted">
        Non riesco a leggere i dati in questo momento. Di solito è questione di pochi secondi:
        riprova.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 rounded-full border border-border-strong px-5 py-2 transition-colors hover:border-accent hover:text-accent"
      >
        Riprova
      </button>
    </main>
  );
}
