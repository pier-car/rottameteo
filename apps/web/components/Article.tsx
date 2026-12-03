import Link from "next/link";

import { absoluteUrl, ORGANIZATION_ID, SITE_URL } from "@/lib/site";

interface ArticleShellProps {
  path: string;
  title: string;
  description: string;
  children: React.ReactNode;
}

/** Cornice delle pagine di contenuto: breadcrumb e JSON-LD (Article + BreadcrumbList —
 * seo-rotte SKILL.md §3). Il testo è contenuto, non markup di rich result. */
export default function ArticleShell({ path, title, description, children }: ArticleShellProps) {
  const url = absoluteUrl(path);
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: title,
      description,
      url,
      inLanguage: "it",
      author: { "@id": ORGANIZATION_ID },
      publisher: { "@id": ORGANIZATION_ID },
      mainEntityOfPage: url,
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: title, item: url },
      ],
    },
  ];

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-14 sm:py-16">
      {jsonLd.map((block, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(block) }}
        />
      ))}
      <nav aria-label="Percorso" className="text-sm text-ink-muted">
        <Link href="/" className="hover:text-ink">
          Home
        </Link>{" "}
        › <span className="text-ink">{title}</span>
      </nav>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
      <div className="mt-8 space-y-10 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_p]:mt-3 [&_p]:max-w-prose [&_p]:leading-relaxed [&_p]:text-ink-muted [&_strong]:text-ink">
        {children}
      </div>
    </main>
  );
}
