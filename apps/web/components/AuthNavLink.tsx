"use client";

import Link from "next/link";

import { useSession } from "@/lib/auth-client";

export default function AuthNavLink() {
  const { data: session } = useSession();
  return (
    <Link href={session ? "/account" : "/accedi"} className="rounded-full border border-border-strong px-3 py-1 text-sm text-ink transition-colors hover:border-accent hover:text-accent">
      {session ? "Il tuo account" : "Accedi"}
    </Link>
  );
}
