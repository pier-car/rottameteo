"use client";

import Link from "next/link";

import { Icon } from "./Icons";
import { useSession } from "@/lib/auth-client";

export default function AuthNavLink() {
  const { data: session } = useSession();
  return (
    <Link href={session ? "/account" : "/accedi"} className="login">
      <Icon name="user" size={17} />
      {session ? "Il tuo account" : "Accedi"}
    </Link>
  );
}
