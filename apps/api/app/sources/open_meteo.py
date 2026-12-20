"""Client Open-Meteo Marine/Forecast — API_RESEARCH.md §1.1.

Incapsula le tre stranezze verificate empiricamente in Fase 0:
  - risposta oggetto singolo vs array per multi-località;
  - un identificativo di modello non valido risponde 400, non un array vuoto;
  - un punto a terra può restituire dati d'onda non-null (validazione a parte, vedi
    `validate_checkpoint`).
"""

from __future__ import annotations

from dataclasses import dataclass

import httpx

from app.geo import haversine_km

MARINE_URL = "https://marine-api.open-meteo.com/v1/marine"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"

# Identificativi verificati in Fase 0 — alcuni nomi documentati rispondono 400.
VALID_MARINE_MODELS = {
    "best_match",
    "ecmwf_wam",
    "meteofrance_wave",
    "dwd_ewam",
    "dwd_gwam",
    "era5_ocean",
    "meteofrance_currents",
    "ewam",
    "gwam",
    "ncep_gfswave016",
}


class OpenMeteoModelError(Exception):
    """Un identificativo di modello non è (più) accettato dall'API: possibile rename a monte."""


class OpenMeteoRequestPoint:
    __slots__ = ("name", "lat", "lon")

    def __init__(self, name: str, lat: float, lon: float) -> None:
        self.name = name
        self.lat = lat
        self.lon = lon


# Vicino alla costa l'API con cell_selection=sea non descrive la banchina.
# Riferimenti in mare aperto per le due rade, distinti dalla geometria AIS.
# La distanza complessiva dalla rotta resta memorizzata e visibile sul sito.
OFFSHORE_POINTS = {
    (40.87, 8.40): (40.90, 8.40),  # Golfo dell’Asinara, verso nord
    (40.93, 9.62): (40.94, 9.63),  # uscita del Golfo di Olbia
}


def marine_point(name: str, lat: float, lon: float) -> OpenMeteoRequestPoint:
    return OpenMeteoRequestPoint(name, *OFFSHORE_POINTS.get((lat, lon), (lat, lon)))


@dataclass(frozen=True)
class CheckpointWeather:
    requested_name: str
    requested_lat: float
    requested_lon: float
    served_lat: float
    served_lon: float
    elevation: float | None
    snap_km: float
    hourly: dict[str, list[float | None]]
    hourly_time: list[str]


async def fetch_marine(
    client: httpx.AsyncClient,
    points: list[OpenMeteoRequestPoint],
    hourly_vars: list[str],
    models: list[str] | None = None,
    forecast_days: int = 10,
    timeout: float = 60.0,
) -> list[CheckpointWeather]:
    """Una sola chiamata multi-località per corridoio (API_RESEARCH.md §1.1)."""
    if models:
        unknown = set(models) - VALID_MARINE_MODELS
        if unknown:
            raise OpenMeteoModelError(f"modelli non riconosciuti: {sorted(unknown)}")

    params = {
        "latitude": ",".join(str(p.lat) for p in points),
        "longitude": ",".join(str(p.lon) for p in points),
        "hourly": ",".join(hourly_vars),
        "forecast_days": str(forecast_days),
        "cell_selection": "sea",
        "timezone": "UTC",
    }
    if models:
        params["models"] = ",".join(models)

    resp = await client.get(MARINE_URL, params=params, timeout=timeout)
    if resp.status_code == 400:
        raise OpenMeteoModelError(f"Open-Meteo ha risposto 400: {resp.text}")
    resp.raise_for_status()
    payload = resp.json()
    served = payload if isinstance(payload, list) else [payload]

    results = []
    for point, loc in zip(points, served, strict=True):
        s_lat, s_lon = loc["latitude"], loc["longitude"]
        hourly = loc.get("hourly", {})
        hourly_time = hourly.get("time", [])
        series = {k: v for k, v in hourly.items() if k != "time"}
        results.append(
            CheckpointWeather(
                requested_name=point.name,
                requested_lat=point.lat,
                requested_lon=point.lon,
                served_lat=s_lat,
                served_lon=s_lon,
                elevation=loc.get("elevation"),
                snap_km=haversine_km(point.lat, point.lon, s_lat, s_lon),
                hourly=series,
                hourly_time=hourly_time,
            )
        )
    return results


@dataclass(frozen=True)
class CheckpointWind:
    requested_name: str
    hourly: dict[str, list[float | None]]
    hourly_time: list[str]


async def fetch_wind(
    client: httpx.AsyncClient,
    points: list[OpenMeteoRequestPoint],
    forecast_days: int = 10,
    timeout: float = 60.0,
) -> list[CheckpointWind]:
    """Vento a 10 m dall'API Forecast (ECMWF IFS + ICON, `best_match` di default):
    il prodotto CMEMS wave e Open-Meteo Marine non includono il vento, serve una
    sorgente atmosferica separata (API_RESEARCH.md §1.1)."""
    params = {
        "latitude": ",".join(str(p.lat) for p in points),
        "longitude": ",".join(str(p.lon) for p in points),
        "hourly": "wind_speed_10m,wind_gusts_10m,wind_direction_10m",
        "forecast_days": str(forecast_days),
        "timezone": "UTC",
    }
    resp = await client.get(FORECAST_URL, params=params, timeout=timeout)
    resp.raise_for_status()
    payload = resp.json()
    served = payload if isinstance(payload, list) else [payload]

    results = []
    for point, loc in zip(points, served, strict=True):
        hourly = loc.get("hourly", {})
        results.append(
            CheckpointWind(
                requested_name=point.name,
                hourly={k: v for k, v in hourly.items() if k != "time"},
                hourly_time=hourly.get("time", []),
            )
        )
    return results


@dataclass(frozen=True)
class CheckpointValidation:
    is_valid: bool
    elevation_ok: bool
    no_all_null_ok: bool
    snap_ok: bool
    all_null_series: list[str]
    snap_km: float
    elevation: float | None


def validate_checkpoint(
    weather: CheckpointWeather, max_snap_km: float = 8.0
) -> CheckpointValidation:
    """Le tre condizioni di API_RESEARCH.md §1.1 — nessuna da sola basta.

    Il caso Palermo (Fase 0): un punto a terra (elevation 49 m) ha restituito
    Hs non-null. Solo le tre condizioni insieme intercettano quel caso.
    """
    elevation_ok = weather.elevation == 0.0
    all_null_series = [
        key
        for key, values in weather.hourly.items()
        if not values or all(v is None for v in values)
    ]
    no_all_null_ok = bool(weather.hourly_time and weather.hourly) and not all_null_series
    snap_ok = weather.snap_km < max_snap_km
    return CheckpointValidation(
        is_valid=elevation_ok and no_all_null_ok and snap_ok,
        elevation_ok=elevation_ok,
        no_all_null_ok=no_all_null_ok,
        snap_ok=snap_ok,
        all_null_series=all_null_series,
        snap_km=weather.snap_km,
        elevation=weather.elevation,
    )
