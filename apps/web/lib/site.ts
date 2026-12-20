/** Unica fonte del dominio canonico — SKILLS.md §0, seo-rotte SKILL.md §2.
 * Mai scrivere l'URL in chiaro altrove: tutto parte da qui. */
export const SITE_URL = (process.env.SITE_URL || (process.env.VERCEL_ENV === "production" ? "https://bollettinodirotta.it" : "http://localhost:3000")).replace(/\/$/, "");

export const API_BASE_URL = (process.env.API_BASE_URL || "http://localhost:8000").replace(/\/$/, "");

export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
