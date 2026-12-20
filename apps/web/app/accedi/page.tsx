"use client";

import Link from "next/link";
import { useState } from "react";

import { signIn, signUp } from "@/lib/auth-client";

export default function AccediPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const result = mode === "signin"
        ? await signIn.email({ email: email.trim(), password })
        : await signUp.email({ email: email.trim(), password, name: name.trim() });
      if (result.error) {
        setError(mode === "signin" ? "Accesso non riuscito. Controlla email e password." : "Registrazione non riuscita. Controlla i dati o prova ad accedere.");
        return;
      }
      // La nuova pagina legge il cookie appena impostato, senza riusare la sessione anonima.
      window.location.replace("/account");
    } catch {
      setError("Servizio non disponibile. Riprova tra poco.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto w-full panel mt-12 max-w-md px-6 py-9 sm:px-9">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">
        {mode === "signin" ? "Accedi" : "Crea un account"}
      </h1>

      <p className="mt-2 text-sm text-ink-muted">Salva le soglie di comfort per le rotte che segui. Le <Link className="underline" href="/rotte">previsioni</Link> sono accessibili a tutti.</p>
      <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4">
        {mode === "signup" && (
          <div>
            <label htmlFor="name" className="block text-sm text-ink-muted">
              Nome
            </label>
            <input
              id="name" autoComplete="name" pattern=".*\S.*"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border-strong bg-surface px-3 py-2"
            />
          </div>
        )}
        <div>
          <label htmlFor="email" className="block text-sm text-ink-muted">
            Email
          </label>
          <input
            id="email" autoComplete="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-lg border border-border-strong bg-surface px-3 py-2"
          />
        </div>
        <div>
          <label htmlFor="password" className="block text-sm text-ink-muted">
            Password {mode === "signup" && "(almeno 8 caratteri)"}
          </label>
          <input
            id="password" autoComplete={mode === "signin" ? "current-password" : "new-password"}
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-lg border border-border-strong bg-surface px-3 py-2"
          />
        </div>

        {error && <p className="text-sm text-status-critical">{error}</p>}

        <button
          type="submit"
          disabled={pending}
          className="mt-2 rounded-xl bg-accent px-4 py-3 font-bold text-accent-ink disabled:opacity-60"
        >
          {pending ? "Un momento…" : mode === "signin" ? "Accedi" : "Crea account"}
        </button>
      </form>

      <button
        type="button"
        disabled={pending} onClick={() => { setError(null); setMode(mode === "signin" ? "signup" : "signin"); }}
        className="mt-4 text-sm text-ink-muted underline"
      >
        {mode === "signin" ? "Non hai un account? Registrati" : "Hai già un account? Accedi"}
      </button>
    </main>
  );
}
