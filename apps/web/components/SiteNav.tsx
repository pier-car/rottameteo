"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import AuthNavLink from "./AuthNavLink";
import { Icon, Wordmark } from "./Icons";

export const links = [
  ["/", "Home"], ["/rotte", "Rotte"], ["/mare", "Mare qui"],
  ["/glossario", "Glossario"], ["/fonti-dati", "Fonti"], ["/chi-siamo", "Chi siamo"],
];

export default function SiteNav() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  return (
    <header className="masthead" onKeyDown={e => {
      if (e.key === "Escape" && open) { setOpen(false); toggle.current?.focus(); }
    }} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <div className="wrap">
        <Link href="/" onClick={() => setOpen(false)}><Wordmark /></Link>
        <button ref={toggle} type="button" className="menu-toggle" aria-label="Menu" aria-expanded={open}
          aria-controls="sections" onClick={() => setOpen(!open)}><Icon name={open ? "close" : "menu"} size={24} /></button>
        <nav id="sections" className={open ? "expanded" : ""} aria-label="Principale" onClick={() => setOpen(false)}>
          {links.map(([href, label]) => (
            <Link key={href} href={href} aria-current={path === href || (href === "/rotte" && path.startsWith("/rotte/")) ? "page" : undefined}>
              {label}
            </Link>
          ))}
          <AuthNavLink />
        </nav>
      </div>
    </header>
  );
}
