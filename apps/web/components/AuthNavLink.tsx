"use client";

import Link from "next/link";

import { useSession } from "@/lib/auth-client";

export default function AuthNavLink() {
  const { data: session } = useSession();
  return (
    <Link href={session ? "/account" : "/accedi"} className="text-sm hover:text-accent">
      {session ? "Il tuo account" : "Accedi"}
    </Link>
  );
}
