"""Client Copernicus Marine (CMEMS) — API_RESEARCH.md §1.2.

CMEMS non è un'API REST a bassa latenza: `copernicusmarine.open_dataset` apre il
dataset remoto come `xarray.Dataset` **pigro** (nessun download), poi si estraggono
i soli punti-checkpoint con `.sel(..., method="nearest")`, trasferendo pochi KB.
Va interrogato solo dal job di refresh (ARCHITECTURE.md §1②), mai a runtime.

⚠️ Non verificato con una chiamata reale: al momento della scrittura l'account
Copernicus Marine non era ancora stato registrato (API_RESEARCH.md §6). In
particolare `DEFAULT_DATASET_ID` è una lettura della pagina del prodotto
MEDSEA_ANALYSISFORECAST_WAV_006_017, non confermata con una chiamata vera.
Verificare con `copernicusmarine.describe(product_id="MEDSEA_ANALYSISFORECAST_WAV_006_017")`
una volta disponibili le credenziali, e correggere `CMEMS_DATASET_ID` se necessario
(app/config.py) — senza deploy, è una variabile d'ambiente.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    import xarray as xr

# Lettura della scheda prodotto CMEMS (API_RESEARCH.md §1.2), da confermare.
DEFAULT_DATASET_ID = "cmems_mod_med_wav_anfc_4.2km_PT1H-i"

# Nomenclatura CF/Copernicus -> colonne di app.api (ARCHITECTURE.md §3.3).
VARIABLE_MAP = {
    "VHM0": "wave_height",
    "VMDR": "wave_direction",
    "VTM10": "wave_period",
    "VTPK": "wave_peak_period",
    "VHM0_SW1": "swell_wave_height",
    "VHM0_WW": "wind_wave_height",
}


@dataclass(frozen=True)
class CmemsCheckpointSeries:
    checkpoint_name: str
    run_time: datetime | None
    valid_times: list[datetime]
    values: dict[str, list[float | None]]


def open_wave_dataset(
    username: str,
    password: str,
    bbox: tuple[float, float, float, float],
    start: datetime,
    end: datetime,
    dataset_id: str = DEFAULT_DATASET_ID,
) -> xr.Dataset:
    """`bbox` = (min_lon, min_lat, max_lon, max_lat). Il dataset copre anni di dati
    orari: senza ritaglio nel tempo e nello spazio ogni punto trascinerebbe l'archivio
    intero, invece servono solo i prossimi giorni attorno alla rotta."""
    import copernicusmarine

    min_lon, min_lat, max_lon, max_lat = bbox
    return copernicusmarine.open_dataset(
        dataset_id=dataset_id,
        username=username,
        password=password,
        variables=list(VARIABLE_MAP),
        minimum_longitude=min_lon,
        maximum_longitude=max_lon,
        minimum_latitude=min_lat,
        maximum_latitude=max_lat,
        start_datetime=start.strftime("%Y-%m-%dT%H:%M:%S"),
        end_datetime=end.strftime("%Y-%m-%dT%H:%M:%S"),
    )


def _to_datetimes(raw_times) -> list[datetime]:
    """I tempi di xarray arrivano come numpy datetime64[ns]; `.tolist()` su quel tipo
    restituisce interi in nanosecondi (era il bug che faceva fallire ogni run)."""
    import pandas as pd

    return [t.to_pydatetime().replace(tzinfo=UTC) for t in pd.to_datetime(raw_times)]


def extract_checkpoints(
    dataset: xr.Dataset,
    checkpoints: list[tuple[str, float, float]],
    run_time: datetime | None = None,
) -> list[CmemsCheckpointSeries]:
    """`checkpoints`: (nome, lat, lon). Un `.sel` pigro per punto — solo i valori
    richiesti vengono effettivamente trasferiti dal server CMEMS.

    `run_time` (il ciclo del modello) non è estraibile in modo affidabile dai
    metadati CF standard del dataset: va passato dal chiamante se noto (es. dal
    nome del file/run più recente), altrimenti resta `None` e il job usa l'ora
    della chiamata come approssimazione, etichettata come tale.
    """
    results = []
    for name, lat, lon in checkpoints:
        point = dataset.sel(latitude=lat, longitude=lon, method="nearest")
        valid_times = _to_datetimes(point["time"].values)
        values: dict[str, list[float | None]] = {}
        for cf_name, column in VARIABLE_MAP.items():
            if cf_name not in point.variables:
                continue
            raw = point[cf_name].values.tolist()
            values[column] = [None if isinstance(v, float) and math.isnan(v) else v for v in raw]
        results.append(CmemsCheckpointSeries(name, run_time, valid_times, values))
    return results
