import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-20">
      <h1 className="font-display text-4xl font-semibold tracking-tight">Pagina non trovata</h1>
      <p className="mt-3 max-w-prose text-ink-muted">
        L&apos;indirizzo non corrisponde a nessuna pagina del sito. Le rotte disponibili sono
        elencate nella pagina{" "}
        <Link href="/rotte" className="underline underline-offset-2">
          Rotte
        </Link>
        .
      </p>
    </main>
  );
}
