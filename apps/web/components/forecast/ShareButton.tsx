"use client";

import { useState } from "react";

interface Props {
  title: string;
  text: string;
  path: string;
}

/** Condividi con il foglio di condivisione del telefono (WhatsApp, Messaggi…); dove non
 * c'è, copia il testo con il link. */
export default function ShareButton({ title, text, path }: Props) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = `${window.location.origin}${path}`;
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (error) {
        if ((error as Error).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("Copia il testo", `${text} ${url}`);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() => void share()}
        className="inline-flex items-center gap-1.5 rounded-full border border-border-strong px-3 py-1.5 text-sm hover:border-accent"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          aria-hidden
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M12 3v13M7 8l5-5 5 5" />
        </svg>
        <span aria-live="polite">{copied ? "Copiato" : "Condividi"}</span>
      </button>
      <button
        type="button"
        className="rounded-full bg-[#e5f6ec] px-4 py-2 text-sm font-bold text-[#116041]"
        onClick={() => {
          const message = text + " " + window.location.origin + path;
          window.open("https://wa.me/?text=" + encodeURIComponent(message), "_blank", "noopener,noreferrer");
        }}
      >
        WhatsApp
      </button>
    </div>
  );
}
