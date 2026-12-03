"""Metadati delle rotte — porti, compagnie, durate — a complemento della geometria
pura di `seed_data.py`. Usato solo da `scripts/seed_db.py`.

Le durate tipiche (`typical_duration_min`) sono **stime** ricavate dalla velocità
media e dalla distanza, non orari reali di compagnia — ARCHITECTURE.md §13 elenca
esplicitamente "Orari reali delle partenze per compagnia" come rinviato a quando
saranno disponibili. Vanno confermate con le tabelle orarie pubblicate prima del
lancio pubblico; senza, l'utente può comunque scegliere l'orario a mano in pagina.

Gli UN/LOCODE sono lasciati `None` dove non se ne ha certezza (solo Porto Torres e
Genova sono citati esplicitamente in ARCHITECTURE.md §3.2): non si inventa un
codice che si presenta come ufficiale.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class PortMeta:
    slug: str
    name: str
    country_code: str
    lat: float
    lon: float
    un_locode: str | None = None


PORTS: dict[str, PortMeta] = {
    "porto-torres": PortMeta("porto-torres", "Porto Torres", "IT", 40.8398, 8.4034, "ITPTO"),
    "genova": PortMeta("genova", "Genova", "IT", 44.4068, 8.9080, "ITGOA"),
    "olbia": PortMeta("olbia", "Olbia", "IT", 40.9243, 9.5041),
    "civitavecchia": PortMeta("civitavecchia", "Civitavecchia", "IT", 42.0942, 11.7961),
    "livorno": PortMeta("livorno", "Livorno", "IT", 43.5485, 10.3106),
    "cagliari": PortMeta("cagliari", "Cagliari", "IT", 39.2098, 9.1095),
    "napoli": PortMeta("napoli", "Napoli", "IT", 40.8378, 14.2555),
    "palermo": PortMeta("palermo", "Palermo", "IT", 38.1247, 13.3613),
    "barcellona": PortMeta("barcellona", "Barcellona", "ES", 41.3539, 2.1591),
}

COMPANIES = {
    "tirrenia": "Tirrenia",
    "gnv": "GNV",
    "moby": "Moby",
    "grimaldi": "Grimaldi Lines",
}


@dataclass(frozen=True)
class CompanyService:
    company_slug: str
    typical_duration_min: int
    season_start: str | None = None
    season_end: str | None = None


@dataclass(frozen=True)
class CorridorMeta:
    origin_port: str
    dest_port: str
    sea_areas: list[str]
    companies: list[CompanyService]


# Durate: stima a velocità media di crociera 19-20 nodi sulla distanza del
# corridoio (API_RESEARCH.md §4.2), salvo dove un valore reale è citato nel
# documento (Porto Torres-Genova: 11h, confermato in ARCHITECTURE.md §5).
CORRIDORS_META: dict[str, CorridorMeta] = {
    "porto-torres-genova": CorridorMeta(
        "porto-torres",
        "genova",
        ["Mar di Sardegna", "Mar Ligure"],
        [
            CompanyService("tirrenia", 660),
            CompanyService("gnv", 660),
            CompanyService("moby", 660),
        ],
    ),
    "olbia-civitavecchia": CorridorMeta(
        "olbia",
        "civitavecchia",
        ["Mar Tirreno"],
        [
            CompanyService("tirrenia", 480),
            CompanyService("moby", 480),
            CompanyService("gnv", 480),
            CompanyService("grimaldi", 480),
        ],
    ),
    "olbia-livorno": CorridorMeta(
        "olbia",
        "livorno",
        ["Mar Tirreno", "Mar Ligure"],
        [CompanyService("moby", 450), CompanyService("gnv", 450)],
    ),
    "cagliari-civitavecchia": CorridorMeta(
        "cagliari",
        "civitavecchia",
        ["Mar Tirreno"],
        [CompanyService("tirrenia", 780)],
    ),
    "cagliari-napoli": CorridorMeta(
        "cagliari",
        "napoli",
        ["Mar Tirreno"],
        [CompanyService("tirrenia", 960)],
    ),
    "cagliari-palermo": CorridorMeta(
        "cagliari",
        "palermo",
        ["Canale di Sardegna", "Mar Tirreno"],
        [CompanyService("tirrenia", 720)],
    ),
    "olbia-genova": CorridorMeta(
        "olbia",
        "genova",
        ["Bocche di Bonifacio", "Mar Ligure"],
        [
            # Stagionale: ARCHITECTURE.md §4.4 — "fino al 1 novembre 2026". Data di
            # ripresa annuale non nota: season_start lasciato vuoto piuttosto che
            # inventato.
            CompanyService("moby", 750, season_end="2026-11-01"),
            CompanyService("gnv", 750, season_end="2026-11-01"),
        ],
    ),
    "porto-torres-barcellona": CorridorMeta(
        "porto-torres",
        "barcellona",
        ["Mar di Sardegna", "Mar Balearico"],
        [CompanyService("gnv", 1020)],
    ),
}
