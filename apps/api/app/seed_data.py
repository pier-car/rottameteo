"""Checkpoint delle 8 rotte — unica fonte di verità, usata da:

- `scripts/validate_waypoints.py` (validazione Livello 1 contro la griglia marina reale);
- il futuro seed del database (tabelle `corridor` / `checkpoint`, ARCHITECTURE.md §3.2).

Dati tracciati a mano in Fase 0 (API_RESEARCH.md §4), validati il 2026-12-02: 64/64
checkpoint superano le tre condizioni (elevation==0, nessuna serie nulla, snap<8km).
Il punto "Rada Palermo" è già la versione corretta (38.30/13.40), non l'originale scartato.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class RawCheckpoint:
    name: str
    lat: float
    lon: float


CORRIDORS: dict[str, list[RawCheckpoint]] = {
    "porto-torres-genova": [
        # Punti sulla rotta che i traghetti seguono davvero: media di 14 traversate Moby
        # (29 novembre - 6 dicembre 2026, tracce AIS di Open Waters), entro 1-2 miglia
        # l'una dall'altra. La rotta passa a est dell'Asinara e 6-15 miglia al largo della
        # costa occidentale della Corsica.
        RawCheckpoint("Rada Porto Torres", 40.87, 8.41),
        RawCheckpoint("Nord-est Asinara", 41.15, 8.44),
        RawCheckpoint("Mar di Sardegna", 41.60, 8.43),
        RawCheckpoint("Ovest Capo Rosso (Corsica)", 42.20, 8.41),
        RawCheckpoint("Ovest Calvi", 42.65, 8.48),
        RawCheckpoint("Mar Ligure sud", 43.15, 8.62),
        RawCheckpoint("Mar Ligure centro", 43.60, 8.75),
        RawCheckpoint("Avvicinamento Liguria", 44.05, 8.89),
        RawCheckpoint("Rada Genova", 44.36, 8.96),
    ],
    "olbia-civitavecchia": [
        RawCheckpoint("Uscita Golfo di Olbia", 40.93, 9.62),
        RawCheckpoint("Est Tavolara", 40.95, 9.90),
        RawCheckpoint("Tirreno ovest", 41.15, 10.25),
        RawCheckpoint("Tirreno centro-ovest", 41.40, 10.70),
        RawCheckpoint("Tirreno centro", 41.65, 11.10),
        RawCheckpoint("Tirreno est", 41.90, 11.50),
        RawCheckpoint("Rada Civitavecchia", 42.05, 11.75),
    ],
    "olbia-livorno": [
        RawCheckpoint("Uscita Golfo di Olbia", 40.95, 9.62),
        RawCheckpoint("Nord Capo Figari", 41.20, 9.75),
        RawCheckpoint("Mar Tirreno nord-Sardegna", 41.70, 9.90),
        RawCheckpoint("Canale di Corsica sud", 42.20, 10.00),
        RawCheckpoint("Canale di Corsica", 42.70, 9.95),
        RawCheckpoint("Est Capraia", 43.05, 10.05),
        RawCheckpoint("Mar Ligure / Toscana", 43.35, 10.15),
        RawCheckpoint("Rada Livorno", 43.52, 10.28),
    ],
    "cagliari-civitavecchia": [
        RawCheckpoint("Golfo di Cagliari", 39.15, 9.15),
        RawCheckpoint("Sud Capo Carbonara", 39.05, 9.50),
        RawCheckpoint("Mar Tirreno sud-Sardegna", 39.40, 10.00),
        RawCheckpoint("Tirreno sud", 39.90, 10.45),
        RawCheckpoint("Tirreno centro-sud", 40.40, 10.90),
        RawCheckpoint("Tirreno centro", 40.90, 11.25),
        RawCheckpoint("Tirreno nord", 41.45, 11.55),
        RawCheckpoint("Rada Civitavecchia", 42.05, 11.76),
    ],
    "cagliari-napoli": [
        RawCheckpoint("Golfo di Cagliari", 39.15, 9.15),
        RawCheckpoint("Sud Capo Carbonara", 39.05, 9.50),
        RawCheckpoint("Tirreno sud-ovest", 39.20, 10.10),
        RawCheckpoint("Tirreno sud", 39.50, 10.90),
        RawCheckpoint("Tirreno centro-sud", 39.85, 11.70),
        RawCheckpoint("Tirreno est", 40.20, 12.50),
        RawCheckpoint("Ovest Isole Pontine", 40.50, 13.30),
        RawCheckpoint("Bocca Grande di Capri", 40.60, 14.05),
        RawCheckpoint("Rada Napoli", 40.78, 14.25),
    ],
    "cagliari-palermo": [
        RawCheckpoint("Golfo di Cagliari", 39.15, 9.15),
        RawCheckpoint("Sud Capo Carbonara", 39.00, 9.50),
        RawCheckpoint("Canale di Sardegna nord", 38.80, 10.10),
        RawCheckpoint("Mar Tirreno sud-ovest", 38.60, 10.80),
        RawCheckpoint("Tirreno sud-ovest 2", 38.45, 11.50),
        RawCheckpoint("Nord Isole Egadi", 38.30, 12.20),
        RawCheckpoint("Nord-ovest Sicilia", 38.25, 12.90),
        RawCheckpoint("Rada Palermo", 38.30, 13.40),
    ],
    "olbia-genova": [
        RawCheckpoint("Uscita Golfo di Olbia", 40.95, 9.62),
        RawCheckpoint("Nord Capo Figari", 41.20, 9.70),
        RawCheckpoint("Bocche di Bonifacio Est", 41.33, 9.45),
        RawCheckpoint("Bocche di Bonifacio Ovest", 41.35, 9.05),
        RawCheckpoint("Ovest Corsica sud", 41.70, 8.40),
        RawCheckpoint("Ovest Capo Rosso", 42.20, 8.30),
        RawCheckpoint("Ovest Calvi", 42.70, 8.40),
        RawCheckpoint("Mar Ligure", 43.40, 8.60),
        RawCheckpoint("Avvicinamento Liguria", 44.05, 8.80),
        RawCheckpoint("Rada Genova", 44.35, 8.90),
    ],
    "porto-torres-barcellona": [
        RawCheckpoint("Rada Porto Torres", 40.87, 8.40),
        RawCheckpoint("Ovest Asinara", 41.05, 8.10),
        RawCheckpoint("Mar di Sardegna", 40.95, 7.20),
        RawCheckpoint("Bacino algero-provenzale", 41.00, 6.00),
        RawCheckpoint("Mar Balearico Est", 41.10, 4.80),
        RawCheckpoint("Mar Balearico", 41.25, 3.60),
        RawCheckpoint("Avvicinamento Catalogna", 41.33, 2.60),
        RawCheckpoint("Rada Barcellona", 41.33, 2.19),
    ],
}

# Snap osservato in Fase 0 (API_RESEARCH.md §4.3) oltre il quale il checkpoint va
# etichettato come approssimato in interfaccia, non come condizione in banchina.
APPROXIMATE_SNAP_KM = {
    ("porto-torres-genova", "Rada Porto Torres"): 10.0,
}
