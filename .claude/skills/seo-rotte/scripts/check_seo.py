#!/usr/bin/env python3
"""Heuristic SEO guard for Bollettino di Rotta route pages.

This is a grep-level check, not a parser: it catches the regressions that are known to
happen on this project and that produce no error of their own. A clean run does not mean
the page is correct -- it means none of the known traps are visible in the source. The
checklist in SKILL.md is still the authority.

Usage:
    python .claude/skills/seo-rotte/scripts/check_seo.py [--root .] [--strict] [--json]

Exit codes:
    0  no errors (warnings allowed, unless --strict)
    1  at least one error (or, with --strict, at least one warning)
    2  nothing to check -- the frontend does not exist yet
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path

CODE_SUFFIXES = {".ts", ".tsx", ".js", ".jsx", ".mts", ".mjs"}
STYLE_SUFFIXES = {".css", ".scss"}
SKIP_DIRS = {"node_modules", ".next", ".git", "dist", "build", "coverage", ".turbo"}

ERROR, WARNING = "error", "warning"


@dataclass
class Finding:
    level: str
    rule: str
    message: str
    file: str = ""
    line: int = 0

    def render(self) -> str:
        where = f"{self.file}:{self.line}" if self.file else "(progetto)"
        mark = "ERRORE " if self.level == ERROR else "avviso "
        return f"  {mark} [{self.rule}] {where}\n          {self.message}"


@dataclass
class Report:
    findings: list[Finding] = field(default_factory=list)

    def add(self, level: str, rule: str, message: str, path: Path | None = None,
            line: int = 0, root: Path | None = None) -> None:
        rel = ""
        if path is not None and root is not None:
            try:
                rel = path.relative_to(root).as_posix()
            except ValueError:
                rel = path.as_posix()
        self.findings.append(Finding(level, rule, message, rel, line))

    @property
    def errors(self) -> list[Finding]:
        return [f for f in self.findings if f.level == ERROR]

    @property
    def warnings(self) -> list[Finding]:
        return [f for f in self.findings if f.level == WARNING]


def iter_files(root: Path, suffixes: set[str]) -> list[Path]:
    out = []
    for path in root.rglob("*"):
        if not path.is_file() or path.suffix not in suffixes:
            continue
        if any(part in SKIP_DIRS for part in path.parts):
            continue
        out.append(path)
    return out


def scan_lines(path: Path) -> list[tuple[int, str]]:
    try:
        text = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return []
    return list(enumerate(text.splitlines(), start=1))


# --- rule 1: schema.org types that do not exist, and rich results that were retired ----

NONEXISTENT_TYPES = ("WeatherForecast", "WeatherObservation", "WeatherCondition")
RETIRED_MARKUP = {
    "FAQPage": 'il rich result FAQ e stato ritirato il 7 maggio 2026: usa "Article"',
    "HowTo": "i rich result HowTo sono stati rimossi: nessun effetto in SERP",
    "SearchAction": "il sitelinks searchbox e stato ritirato a novembre 2023",
}
BAD_UNIT_CODES = re.compile(r'"unitCode"\s*:\s*"(?!(?:MTR|SEC|KNT|CEL|MTS|DD|HUR|PRC|KMT)")([^"]{1,6})"')


def check_structured_data(root: Path, report: Report) -> None:
    for path in iter_files(root, CODE_SUFFIXES):
        for num, line in scan_lines(path):
            for bad in NONEXISTENT_TYPES:
                if bad in line:
                    report.add(
                        ERROR, "schema-inesistente",
                        f'"{bad}" non esiste in schema.org: il blocco viene ignorato. '
                        'Per una pagina-rotta il tipo corretto e "Dataset".',
                        path, num, root)
            for bad, why in RETIRED_MARKUP.items():
                if f'"{bad}"' in line or f"'{bad}'" in line:
                    report.add(WARNING, "schema-ritirato", f'"{bad}": {why}.', path, num, root)
            match = BAD_UNIT_CODES.search(line)
            if match:
                report.add(
                    WARNING, "unitcode",
                    f'unitCode "{match.group(1)}" non e un codice UN/CEFACT e viene ignorato '
                    "(metri: MTR, secondi: SEC, nodi: KNT, Celsius: CEL).",
                    path, num, root)


# --- rule 2: the route page must be statically generated ------------------------------

DYNAMIC_MARKERS = {
    r"\bcookies\s*\(": "cookies()",
    r"\bheaders\s*\(": "headers()",
    r"\bdraftMode\s*\(": "draftMode()",
    r"""dynamic\s*=\s*['"]force-dynamic['"]""": "dynamic = 'force-dynamic'",
    r"""cache:\s*['"]no-store['"]""": "cache: 'no-store'",
}


def find_route_tree(root: Path) -> Path | None:
    for candidate in root.rglob("rotte"):
        if candidate.is_dir() and any(p in ("app", "src") for p in candidate.parts):
            if not any(part in SKIP_DIRS for part in candidate.parts):
                return candidate
    return None


def check_route_pages(root: Path, report: Report) -> None:
    tree = find_route_tree(root)
    if tree is None:
        report.add(WARNING, "struttura",
                   "nessuna cartella app/rotte trovata: controllo delle pagine-rotta saltato.")
        return

    pages = [p for p in iter_files(tree, CODE_SUFFIXES) if p.stem in ("page", "layout")]
    page_files = [p for p in pages if p.stem == "page"]
    if not page_files:
        report.add(WARNING, "struttura", "nessun page.tsx sotto app/rotte.")
        return

    for path in page_files:
        text = path.read_text(encoding="utf-8", errors="replace")
        is_dynamic_segment = "[" in path.parent.name

        if is_dynamic_segment and "generateStaticParams" not in text:
            report.add(
                ERROR, "non-statica",
                "segmento dinamico senza generateStaticParams: le pagine-rotta verrebbero "
                "generate a ogni richiesta invece che in build.",
                path, 1, root)

        if "alternates" not in text or "canonical" not in text:
            report.add(
                ERROR, "canonical",
                "manca alternates.canonical in generateMetadata: senza canonical la pagina "
                "viene servita ma rischia la deduplicazione da parte di Google.",
                path, 1, root)

    for path in iter_files(tree, CODE_SUFFIXES):
        for num, line in scan_lines(path):
            if line.lstrip().startswith(("//", "*", "/*")):
                continue
            for pattern, label in DYNAMIC_MARKERS.items():
                if re.search(pattern, line):
                    report.add(
                        ERROR, "non-statica",
                        f"{label} sotto app/rotte rende la pagina dinamica per sempre. "
                        "Spostalo in un componente client o rimuovilo.",
                        path, num, root)


# --- rule 3: the build-breaking cacheComponents + revalidate combination --------------

def check_cache_model(root: Path, report: Report) -> None:
    configs = [p for p in root.rglob("next.config.*")
               if p.suffix in CODE_SUFFIXES and not any(s in p.parts for s in SKIP_DIRS)]
    uses_cache_components = False
    for path in configs:
        text = path.read_text(encoding="utf-8", errors="replace")
        if re.search(r"cacheComponents\s*:\s*true", text):
            uses_cache_components = True
            report.add(
                WARNING, "cache-model",
                "cacheComponents e attivo. Il progetto ha scelto l'ISR classico; con questo "
                "flag un segmento che esporta revalidate/dynamic/fetchCache fa fallire la "
                "build e runtime = 'edge' non e supportato.",
                path, 1, root)

    if not uses_cache_components:
        return

    for path in iter_files(root, CODE_SUFFIXES):
        for num, line in scan_lines(path):
            if re.search(r"export\s+const\s+(revalidate|dynamic|fetchCache)\b", line):
                report.add(
                    ERROR, "cache-model",
                    "questo export e incompatibile con cacheComponents attivo: la build "
                    "fallira. Scegli una delle due strade, non entrambe.",
                    path, num, root)


# --- rule 4: sitemap, robots, and the single SITE_URL constant ------------------------

HARDCODED_DOMAIN = re.compile(r"https?://(?:www\.)?bollettinodirotta\.(?:it|com)")


def check_site_wide(root: Path, report: Report) -> None:
    app_dirs = [p for p in root.rglob("app")
                if p.is_dir() and not any(s in p.parts for s in SKIP_DIRS)]
    if not app_dirs:
        return
    app = min(app_dirs, key=lambda p: len(p.parts))

    for required, why in (
        ("sitemap", "la sitemap va generata dalle rotte attive, non mantenuta a mano"),
        ("robots", "robots.txt va generato, e deve non bloccare le immagini Open Graph"),
    ):
        if not any((app / f"{required}{sfx}").exists() for sfx in CODE_SUFFIXES):
            report.add(WARNING, "struttura", f"manca app/{required}.ts: {why}.")

    for path in iter_files(root, CODE_SUFFIXES):
        if path.stem in ("env", "config", "constants", "site") or "SITE_URL" in path.stem:
            continue
        for num, line in scan_lines(path):
            if HARDCODED_DOMAIN.search(line):
                report.add(
                    WARNING, "site-url",
                    "dominio scritto in chiaro: usa l'unica costante SITE_URL, altrimenti un "
                    "cambio di dominio o di ambiente lascia canonical sbagliati in giro.",
                    path, num, root)


# --- rule 5: the map must not be the LCP element, containers need reserved height -----

MAP_LIB = re.compile(r"""^\s*import\s[^;]*from\s+['"](maplibre-gl|mapbox-gl|leaflet)['"]""")
# The trailing lookahead keeps `routes.map(...)` (Array.prototype.map) from reading as a
# CSS class named "map".
SLOT_HINT = re.compile(r"""(?:class(?:Name)?=["'][^"']*|\.)((?:chart|map|grafico|mappa)[\w-]*)(?!\w|-|\()""",
                       re.IGNORECASE)
# Matches both CSS (`aspect-ratio`, `min-height`) and JSX style objects (`aspectRatio`,
# `minHeight`), plus Tailwind's arbitrary-height and aspect utilities.
RESERVED_HEIGHT = re.compile(
    r"aspect-ratio|aspectRatio|\baspect-\[|\baspect-(?:square|video)\b"
    r"|min-height|minHeight|min-h-|paddingTop|padding-top"
    r"|\bh-\[|\bh-(?:\d|screen|full)|height\s*:"
)


def check_layout_stability(root: Path, report: Report) -> None:
    tree = find_route_tree(root)
    scope = tree if tree is not None else root

    for path in iter_files(scope, CODE_SUFFIXES):
        for num, line in scan_lines(path):
            if MAP_LIB.match(line):
                report.add(
                    WARNING, "mappa-lcp",
                    "import statico di una libreria di mappe in una pagina-rotta: caricala con "
                    "next/dynamic e ssr: false, sotto la piega, perche minaccia LCP e INP.",
                    path, num, root)

    style_text = "\n".join(
        p.read_text(encoding="utf-8", errors="replace")
        for p in iter_files(root, STYLE_SUFFIXES)
    )
    for path in iter_files(scope, CODE_SUFFIXES):
        text = path.read_text(encoding="utf-8", errors="replace")
        slots = {m.group(1) for m in SLOT_HINT.finditer(text)}
        if not slots:
            continue
        if not (RESERVED_HEIGHT.search(text) or RESERVED_HEIGHT.search(style_text)):
            report.add(
                WARNING, "cls",
                f"contenitore di grafico/mappa ({', '.join(sorted(slots)[:3])}) senza altezza "
                "riservata: aggiungi aspect-ratio o un'altezza esplicita, altrimenti il "
                "contenitore cresce quando arrivano i dati e il CLS sfonda la soglia.",
                path, 1, root)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", default=".", help="project root (default: current directory)")
    parser.add_argument("--strict", action="store_true", help="treat warnings as failures")
    parser.add_argument("--json", action="store_true", help="machine-readable output")
    args = parser.parse_args()

    root = Path(args.root).resolve()
    frontend_exists = any(
        p.is_dir() and not any(s in p.parts for s in SKIP_DIRS) for p in root.rglob("app")
    )
    if not frontend_exists:
        if args.json:
            print(json.dumps({"status": "skipped", "reason": "no app/ directory"}))
        else:
            print("Nessuna cartella app/ trovata: il frontend non esiste ancora, niente da "
                  "controllare.")
        return 2

    report = Report()
    check_structured_data(root, report)
    check_route_pages(root, report)
    check_cache_model(root, report)
    check_site_wide(root, report)
    check_layout_stability(root, report)

    if args.json:
        print(json.dumps(
            {"status": "ok" if not report.errors else "failed",
             "findings": [f.__dict__ for f in report.findings]},
            indent=2, ensure_ascii=False))
    else:
        if report.errors:
            print(f"\n{len(report.errors)} errore/i:")
            for f in report.errors:
                print(f.render())
        if report.warnings:
            print(f"\n{len(report.warnings)} avviso/i:")
            for f in report.warnings:
                print(f.render())
        if not report.findings:
            print("Nessuno dei pattern di errore noti trovato.")
        print("\nQuesto e un controllo euristico: la checklist in SKILL.md resta l'autorita.")

    if report.errors:
        return 1
    return 1 if (args.strict and report.warnings) else 0


if __name__ == "__main__":
    sys.exit(main())
