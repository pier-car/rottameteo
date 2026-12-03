"""Job di refresh — ARCHITECTURE.md §4: fetch → valida → ensemble → materializza.

Isolamento per fonte: un'eccezione in una fonte non interrompe le altre (§4.2).
Idempotente: `forecast` ha PK (checkpoint_id, source_id, valid_time) con
ON CONFLICT DO UPDATE, quindi rilanciare il job non duplica righe.

⚠️ Non eseguito end-to-end: richiede un DATABASE_URL reale e, per CMEMS,
credenziali Copernicus Marine — nessuna delle due era disponibile al momento
della scrittura (API_RESEARCH.md §6). I pezzi che compone (client Open-Meteo,
ensemble, validazione Livello 1/2) sono testati separatamente in isolamento.
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime

import httpx
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.comfort import douglas_grade
from app.config import get_settings
from app.db import session_scope
from app.ensemble import classify_confidence, weighted_combine
from app.jobs.healthchecks import ping_failure, ping_success
from app.sources import cmems
from app.sources.open_meteo import OpenMeteoRequestPoint, fetch_marine, fetch_wind
from app.validation import (
    check_all_null,
    check_component_not_exceeding_total,
    check_hourly_jump,
    check_range_direction,
    check_range_period,
    check_range_sst,
    check_range_wave_height,
    worst_action,
)

logger = logging.getLogger(__name__)

MARINE_HOURLY_VARS = [
    "wave_height",
    "wave_direction",
    "wave_period",
    "wave_peak_period",
    "swell_wave_height",
    "wind_wave_height",
    "sea_surface_temperature",
]

# Un calcolo per modello Open-Meteo invece che un'unica chiamata multi-modello:
# il formato della risposta con più modelli nella stessa richiesta (suffissi per
# variabile) non è stato riverificato in questa sessione, mentre il formato a un
# modello per chiamata è esattamente quello testato in Fase 0 (API_RESEARCH.md §1.1).
# Costa 3 chiamate invece di 1, ma il margine di quota è ampio (API_RESEARCH.md §3.1).
OPEN_METEO_MODELS = ["ecmwf_wam", "meteofrance_wave", "dwd_ewam"]
MODEL_TO_SOURCE_CODE = {
    "ecmwf_wam": "om_ecmwf_wam",
    "meteofrance_wave": "om_mfwam",
    "dwd_ewam": "om_dwd_ewam",
}

# om_dwd_ewam non ha un peso scritto in ARCHITECTURE.md §7.2 (solo "entra entro 92
# ore, dove è il più risolto"): 0.15 è una scelta operativa, non un valore del
# documento. weighted_combine rinormalizza sulle fonti disponibili, quindi la
# somma non deve fare 1 — contano solo le proporzioni relative.
DEFAULT_WEIGHTS = {
    "cmems_medwav": 0.50,
    "om_ecmwf_wam": 0.30,
    "om_mfwam": 0.20,
    "om_dwd_ewam": 0.15,
}

# ARCHITECTURE.md §7.2: dwd_ewam entra solo entro questo orizzonte.
DWD_EWAM_HORIZON_HOURS = 92


async def _load_corridors(session: AsyncSession) -> list[dict]:
    result = await session.execute(
        text(
            """
            SELECT DISTINCT c.id, c.slug
            FROM corridor c
            JOIN route r ON r.corridor_id = c.id
            WHERE r.active
            """
        )
    )
    return [dict(row) for row in result.mappings().all()]


async def _load_checkpoints(session: AsyncSession, corridor_id: int) -> list[dict]:
    result = await session.execute(
        text(
            """
            SELECT id, seq, name, ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lon
            FROM checkpoint
            WHERE corridor_id = :corridor_id AND active
            ORDER BY seq
            """
        ),
        {"corridor_id": corridor_id},
    )
    return [dict(row) for row in result.mappings().all()]


async def _load_source_weights(session: AsyncSession, corridor_id: int) -> dict[str, float]:
    """Pesi per corridoio se esistono, altrimenti il default globale (§7.2)."""
    result = await session.execute(
        text(
            """
            -- ::float8: weight è NUMERIC, asyncpg lo mappa a Decimal e
            -- weighted_combine() lo mischia con float (mean, variance) — stessa
            -- classe di bug delle colonne NUMERIC lette in app/api/rotte.py.
            SELECT fs.code, sw.weight::float8 AS weight
            FROM source_weight sw
            JOIN forecast_source fs ON fs.id = sw.source_id
            WHERE sw.variable = 'wave_height'
              AND (sw.corridor_id = :corridor_id OR sw.corridor_id IS NULL)
            ORDER BY sw.corridor_id NULLS LAST
            """
        ),
        {"corridor_id": corridor_id},
    )
    rows = {row["code"]: row["weight"] for row in result.mappings().all()}
    return rows or DEFAULT_WEIGHTS


async def _source_id(session: AsyncSession, code: str) -> int | None:
    result = await session.execute(
        text("SELECT id FROM forecast_source WHERE code = :code"), {"code": code}
    )
    row = result.mappings().first()
    return row["id"] if row else None


def _validate_series(series: dict[datetime, dict]) -> dict[datetime, tuple[str, list]]:
    """Valida un'intera serie oraria di un checkpoint+fonte (ARCHITECTURE.md §7.1).

    A differenza di un controllo riga per riga, questo permette le due regole che
    hanno bisogno di contesto temporale: `all_null` sull'intera serie (non su un
    singolo valore, altrimenti un solo buco orario si scarterebbe da solo mentre
    una serie interamente nulla su una variabile secondaria non si noterebbe mai)
    e `jump_1h`, che confronta con l'ora precedente.
    """
    ordered_times = sorted(series)
    all_null_wave_height = check_all_null([series[t].get("wave_height") for t in ordered_times])

    results: dict[datetime, tuple[str, list]] = {}
    previous_hs: float | None = None
    for t in ordered_times:
        row = series[t]
        hs = row.get("wave_height")
        findings = [
            all_null_wave_height,
            check_range_wave_height(hs),
            check_range_period(row.get("wave_period"), "wave_period"),
            check_range_period(row.get("wave_peak_period"), "wave_peak_period"),
            check_range_direction(row.get("wave_direction"), "wave_direction"),
            check_range_direction(row.get("wind_direction_10m"), "wind_direction_10m"),
            check_range_sst(row.get("sea_surface_temperature")),
            check_component_not_exceeding_total(row.get("swell_wave_height"), hs, "swell_gt_total"),
            check_component_not_exceeding_total(
                row.get("wind_wave_height"), hs, "windwave_gt_total"
            ),
            check_hourly_jump(previous_hs, hs),
        ]
        previous_hs = hs
        action = worst_action(findings)
        quality = {"accepted": "ok", "flagged": "suspect", "rejected": "rejected"}[action]
        results[t] = (quality, [f for f in findings if f is not None])
    return results


async def _upsert_forecast_rows(
    session: AsyncSession,
    checkpoint_id: int,
    source_id: int,
    run_time: datetime,
    series: dict[datetime, dict],
) -> int:
    written = 0
    quality_by_time = _validate_series(series)
    for valid_time, row in series.items():
        quality, findings = quality_by_time[valid_time]
        await session.execute(
            text(
                """
                INSERT INTO forecast
                    (checkpoint_id, source_id, valid_time, run_time, wave_height,
                     wave_direction, wave_period, wave_peak_period, swell_wave_height,
                     wind_wave_height, sea_surface_temperature, wind_speed_10m,
                     wind_gusts_10m, wind_direction_10m, quality)
                VALUES
                    (:checkpoint_id, :source_id, :valid_time, :run_time, :wave_height,
                     :wave_direction, :wave_period, :wave_peak_period, :swell_wave_height,
                     :wind_wave_height, :sea_surface_temperature, :wind_speed_10m,
                     :wind_gusts_10m, :wind_direction_10m, :quality)
                ON CONFLICT (checkpoint_id, source_id, valid_time) DO UPDATE SET
                    run_time = EXCLUDED.run_time,
                    wave_height = EXCLUDED.wave_height,
                    wave_direction = EXCLUDED.wave_direction,
                    wave_period = EXCLUDED.wave_period,
                    wave_peak_period = EXCLUDED.wave_peak_period,
                    swell_wave_height = EXCLUDED.swell_wave_height,
                    wind_wave_height = EXCLUDED.wind_wave_height,
                    sea_surface_temperature = EXCLUDED.sea_surface_temperature,
                    wind_speed_10m = EXCLUDED.wind_speed_10m,
                    wind_gusts_10m = EXCLUDED.wind_gusts_10m,
                    wind_direction_10m = EXCLUDED.wind_direction_10m,
                    quality = EXCLUDED.quality,
                    ingested_at = now()
                """
            ),
            {
                "checkpoint_id": checkpoint_id,
                "source_id": source_id,
                "valid_time": valid_time,
                "run_time": run_time,
                "quality": quality,
                **{
                    k: row.get(k)
                    for k in (
                        "wave_height",
                        "wave_direction",
                        "wave_period",
                        "wave_peak_period",
                        "swell_wave_height",
                        "wind_wave_height",
                        "sea_surface_temperature",
                        "wind_speed_10m",
                        "wind_gusts_10m",
                        "wind_direction_10m",
                    )
                },
            },
        )
        for finding in findings:
            await session.execute(
                text(
                    """
                    INSERT INTO data_anomaly
                        (checkpoint_id, source_id, valid_time, rule, severity, observed,
                         expected, action)
                    VALUES (:checkpoint_id, :source_id, :valid_time, :rule, :severity,
                             :observed, :expected, :action)
                    """
                ),
                {
                    "checkpoint_id": checkpoint_id,
                    "source_id": source_id,
                    "valid_time": valid_time,
                    "rule": finding.rule,
                    "severity": finding.severity,
                    "observed": finding.observed,
                    "expected": finding.expected,
                    "action": finding.action,
                },
            )
        written += 1
    return written


async def _fetch_open_meteo_model(
    client: httpx.AsyncClient, model: str, checkpoints: list[dict]
) -> dict[int, dict[datetime, dict]]:
    """Ritorna {checkpoint_id: {valid_time: {variabile: valore}}}."""
    points = [OpenMeteoRequestPoint(str(cp["id"]), cp["lat"], cp["lon"]) for cp in checkpoints]
    weather = await fetch_marine(client, points, MARINE_HOURLY_VARS, models=[model])
    wind = await fetch_wind(client, points)

    by_checkpoint: dict[int, dict[datetime, dict]] = {}
    for cp, w, wnd in zip(checkpoints, weather, wind, strict=True):
        times = [datetime.fromisoformat(t).replace(tzinfo=UTC) for t in w.hourly_time]
        # Vento e onde sono due chiamate HTTP indipendenti verso endpoint diversi:
        # si allineano per ora effettiva, non per posizione nell'array — le due
        # griglie orarie potrebbero non coincidere esattamente (disponibilità
        # diversa per modello, outage parziale).
        wind_times = [datetime.fromisoformat(t).replace(tzinfo=UTC) for t in wnd.hourly_time]
        wind_index_by_time = {t: i for i, t in enumerate(wind_times)}

        series: dict[datetime, dict] = {}
        for i, valid_time in enumerate(times):
            row = {var: w.hourly.get(var, [None] * len(times))[i] for var in MARINE_HOURLY_VARS}
            wind_i = wind_index_by_time.get(valid_time)
            if wind_i is not None:
                row["wind_speed_10m"] = wnd.hourly.get("wind_speed_10m", [])[wind_i]
                row["wind_gusts_10m"] = wnd.hourly.get("wind_gusts_10m", [])[wind_i]
                row["wind_direction_10m"] = wnd.hourly.get("wind_direction_10m", [])[wind_i]
            else:
                row["wind_speed_10m"] = row["wind_gusts_10m"] = row["wind_direction_10m"] = None
            series[valid_time] = row
        by_checkpoint[cp["id"]] = series
    return by_checkpoint


def _fetch_cmems_sync(
    username: str, password: str, checkpoints: list[dict]
) -> dict[int, dict[datetime, dict]]:
    """Sincrono e bloccante (la Toolbox CMEMS lo è): va chiamato con
    `run_in_threadpool`, mai direttamente da una funzione async."""
    dataset = cmems.open_wave_dataset(username, password)
    points = [(str(cp["id"]), cp["lat"], cp["lon"]) for cp in checkpoints]
    series_list = cmems.extract_checkpoints(dataset, points)

    by_checkpoint: dict[int, dict[datetime, dict]] = {}
    for cp, series in zip(checkpoints, series_list, strict=True):
        rows: dict[datetime, dict] = {}
        for i, valid_time in enumerate(series.valid_times):
            vt = valid_time if valid_time.tzinfo else valid_time.replace(tzinfo=UTC)
            # Il controllo è sulla lunghezza della serie di QUESTA variabile, non su
            # quella dei tempi: una variabile CF più corta/irregolare non deve
            # sollevare un IndexError che abortirebbe tutta l'ingestione CMEMS.
            rows[vt] = {
                var: values[i] if i < len(values) else None for var, values in series.values.items()
            }
        by_checkpoint[cp["id"]] = rows
    return by_checkpoint


async def _refresh_cmems(
    session: AsyncSession, run_id: int, corridor: dict, checkpoints: list[dict]
) -> int:
    settings = get_settings()
    source_id = await _source_id(session, "cmems_medwav")
    if source_id is None:
        return 0
    if (
        not settings.copernicusmarine_service_username
        or not settings.copernicusmarine_service_password
    ):
        await _record_source_result(
            session,
            run_id,
            source_id,
            "skipped",
            datetime.now(UTC),
            0,
            "credenziali non configurate",
        )
        return 0

    started = datetime.now(UTC)
    try:
        by_checkpoint = await run_in_threadpool(
            _fetch_cmems_sync,
            settings.copernicusmarine_service_username,
            settings.copernicusmarine_service_password,
            checkpoints,
        )
        total_rows = 0
        for checkpoint_id, series in by_checkpoint.items():
            total_rows += await _upsert_forecast_rows(
                session, checkpoint_id, source_id, started, series
            )
        await session.commit()
        await _record_source_result(session, run_id, source_id, "ok", started, total_rows, None)
        return total_rows
    except Exception as exc:  # noqa: BLE001 - isolamento per fonte, §4.2
        await session.rollback()
        logger.exception("fonte cmems_medwav fallita sul corridoio %s", corridor["slug"])
        await _record_source_result(session, run_id, source_id, "failed", started, 0, str(exc))
        return 0


async def _refresh_corridor(session: AsyncSession, run_id: int, corridor: dict) -> dict[str, int]:
    """Ritorna {source_code: righe_scritte}; isolamento per fonte (§4.2)."""
    checkpoints = await _load_checkpoints(session, corridor["id"])
    if not checkpoints:
        return {}

    written_by_source: dict[str, int] = {}
    written_by_source["cmems_medwav"] = await _refresh_cmems(session, run_id, corridor, checkpoints)

    async with httpx.AsyncClient() as client:
        for model in OPEN_METEO_MODELS:
            source_code = MODEL_TO_SOURCE_CODE[model]
            source_id = await _source_id(session, source_code)
            if source_id is None:
                logger.warning("forecast_source assente per %s, salto", source_code)
                continue
            started = datetime.now(UTC)
            try:
                by_checkpoint = await _fetch_open_meteo_model(client, model, checkpoints)
                total_rows = 0
                for checkpoint_id, series in by_checkpoint.items():
                    total_rows += await _upsert_forecast_rows(
                        session, checkpoint_id, source_id, started, series
                    )
                await session.commit()
                written_by_source[source_code] = total_rows
                await _record_source_result(
                    session, run_id, source_id, "ok", started, total_rows, None
                )
            except Exception as exc:  # noqa: BLE001 - isolamento per fonte, §4.2:
                # un'eccezione qualunque (non solo OpenMeteoModelError/httpx.HTTPError)
                # non deve abortire l'intero run — coerente con _refresh_cmems sopra.
                await session.rollback()
                logger.exception("fonte %s fallita sul corridoio %s", source_code, corridor["slug"])
                await _record_source_result(
                    session, run_id, source_id, "failed", started, 0, str(exc)
                )

    return written_by_source


async def _record_source_result(
    session: AsyncSession,
    run_id: int,
    source_id: int,
    status: str,
    run_time: datetime,
    rows_written: int,
    error: str | None,
) -> None:
    await session.execute(
        text(
            """
            INSERT INTO refresh_source_result
                (run_id, source_id, status, run_time, rows_written, error)
            VALUES (:run_id, :source_id, :status, :run_time, :rows_written, :error)
            ON CONFLICT (run_id, source_id) DO UPDATE SET
                status = EXCLUDED.status, rows_written = EXCLUDED.rows_written,
                error = EXCLUDED.error
            """
        ),
        {
            "run_id": run_id,
            "source_id": source_id,
            "status": status,
            "run_time": run_time,
            "rows_written": rows_written,
            "error": error,
        },
    )
    await session.commit()


async def _build_ensemble_for_checkpoint(
    session: AsyncSession, checkpoint_id: int, weights: dict
) -> int:
    rows = await session.execute(
        text(
            """
            -- ::float8 su tutte le NUMERIC: weighted_combine() e classify_confidence()
            -- fanno aritmetica con float, Decimal li romperebbe allo stesso modo.
            SELECT f.valid_time, f.run_time, fs.code AS source_code, f.quality,
                   f.wave_height::float8 AS wave_height,
                   f.wave_direction::float8 AS wave_direction,
                   f.wave_period::float8 AS wave_period,
                   f.wave_peak_period::float8 AS wave_peak_period,
                   f.swell_wave_height::float8 AS swell_wave_height,
                   f.wind_speed_10m::float8 AS wind_speed_10m,
                   f.wind_gusts_10m::float8 AS wind_gusts_10m,
                   f.wind_direction_10m::float8 AS wind_direction_10m,
                   f.sea_surface_temperature::float8 AS sea_surface_temperature
            FROM forecast f
            JOIN forecast_source fs ON fs.id = f.source_id
            WHERE f.checkpoint_id = :checkpoint_id AND f.quality != 'rejected'
            ORDER BY f.valid_time
            """
        ),
        {"checkpoint_id": checkpoint_id},
    )
    by_time: dict[datetime, list[dict]] = {}
    for row in rows.mappings().all():
        by_time.setdefault(row["valid_time"], []).append(dict(row))

    written = 0
    for valid_time, source_rows in by_time.items():
        # dwd_ewam entra solo entro il suo orizzonte utile (§7.2): fuori da quello
        # la sua stessa riga esiste (fetch riuscito) ma non deve pesare sulla media.
        eligible_rows = [
            r
            for r in source_rows
            if r["source_code"] != "om_dwd_ewam"
            or (valid_time - r["run_time"]).total_seconds() / 3600 <= DWD_EWAM_HORIZON_HOURS
        ]
        values = {r["source_code"]: r["wave_height"] for r in eligible_rows}
        combined = weighted_combine(values, weights)
        if combined is None:
            continue

        oldest_run_time = min(r["run_time"] for r in eligible_rows)
        horizon_hours = (valid_time - oldest_run_time).total_seconds() / 3600
        confidence, reason = classify_confidence(
            combined.mean, combined.sd, len(combined.sources_used), horizon_hours
        )

        # I campi diversi da wave_height (direzione, periodo, vento, SST) vengono
        # da una sola riga rappresentativa: si preferisce quality='ok' e, tra
        # quelle, la fonte con il peso più alto — non la prima per ordine di query,
        # che sarebbe arbitrario e potrebbe essere 'suspect'.
        ok_rows = [r for r in eligible_rows if r["quality"] == "ok"] or eligible_rows
        best = max(ok_rows, key=lambda r: weights.get(r["source_code"], 0))
        await session.execute(
            text(
                """
                INSERT INTO forecast_ensemble
                    (checkpoint_id, valid_time, wave_height, wave_height_sd,
                     wave_height_min, wave_height_max, wave_direction, wave_period,
                     wave_peak_period, swell_wave_height, wind_speed_10m,
                     wind_gusts_10m, wind_direction_10m, sea_surface_temperature,
                     douglas_grade, source_count, sources_used, confidence,
                     confidence_reason, oldest_run_time)
                VALUES
                    (:checkpoint_id, :valid_time, :wave_height, :wave_height_sd,
                     :wave_height_min, :wave_height_max, :wave_direction, :wave_period,
                     :wave_peak_period, :swell_wave_height, :wind_speed_10m,
                     :wind_gusts_10m, :wind_direction_10m, :sea_surface_temperature,
                     :douglas_grade, :source_count, :sources_used, :confidence,
                     :confidence_reason, :oldest_run_time)
                ON CONFLICT (checkpoint_id, valid_time) DO UPDATE SET
                    wave_height = EXCLUDED.wave_height,
                    wave_height_sd = EXCLUDED.wave_height_sd,
                    wave_height_min = EXCLUDED.wave_height_min,
                    wave_height_max = EXCLUDED.wave_height_max,
                    wave_direction = EXCLUDED.wave_direction,
                    wave_period = EXCLUDED.wave_period,
                    wave_peak_period = EXCLUDED.wave_peak_period,
                    swell_wave_height = EXCLUDED.swell_wave_height,
                    wind_speed_10m = EXCLUDED.wind_speed_10m,
                    wind_gusts_10m = EXCLUDED.wind_gusts_10m,
                    wind_direction_10m = EXCLUDED.wind_direction_10m,
                    sea_surface_temperature = EXCLUDED.sea_surface_temperature,
                    douglas_grade = EXCLUDED.douglas_grade,
                    source_count = EXCLUDED.source_count,
                    sources_used = EXCLUDED.sources_used,
                    confidence = EXCLUDED.confidence,
                    confidence_reason = EXCLUDED.confidence_reason,
                    oldest_run_time = EXCLUDED.oldest_run_time,
                    computed_at = now()
                """
            ),
            {
                "checkpoint_id": checkpoint_id,
                "valid_time": valid_time,
                "wave_height": combined.mean,
                "wave_height_sd": combined.sd,
                "wave_height_min": combined.minimum,
                "wave_height_max": combined.maximum,
                "wave_direction": best["wave_direction"],
                "wave_period": best["wave_period"],
                "wave_peak_period": best["wave_peak_period"],
                "swell_wave_height": best["swell_wave_height"],
                "wind_speed_10m": best["wind_speed_10m"],
                "wind_gusts_10m": best["wind_gusts_10m"],
                "wind_direction_10m": best["wind_direction_10m"],
                "sea_surface_temperature": best["sea_surface_temperature"],
                "douglas_grade": douglas_grade(combined.mean),
                "source_count": len(combined.sources_used),
                "sources_used": combined.sources_used,
                "confidence": confidence,
                "confidence_reason": reason,
                "oldest_run_time": oldest_run_time,
            },
        )
        written += 1
    await session.commit()
    return written


async def run_refresh(trigger: str = "cron") -> int:
    """Ritorna l'id del run. Vedi ARCHITECTURE.md §4.2 per le 9 fasi."""
    settings = get_settings()
    async with session_scope() as session:
        run_row = await session.execute(
            text("INSERT INTO refresh_run (trigger) VALUES (:trigger) RETURNING id"),
            {"trigger": trigger},
        )
        run_id = run_row.scalar_one()
        await session.commit()

        try:
            corridors = await _load_corridors(session)
            total_rows = 0
            checkpoints_total = 0
            for corridor in corridors:
                written = await _refresh_corridor(session, run_id, corridor)
                total_rows += sum(written.values())

                weights = await _load_source_weights(session, corridor["id"])
                corridor_checkpoints = await _load_checkpoints(session, corridor["id"])
                checkpoints_total += len(corridor_checkpoints)
                for checkpoint in corridor_checkpoints:
                    await _build_ensemble_for_checkpoint(session, checkpoint["id"], weights)

            # 'partial' se qualche fonte è fallita ma il run ha comunque scritto
            # qualcosa — un run che riesce solo su una fonte non è un successo
            # pieno, e la differenza deve essere visibile (ARCHITECTURE.md §4.2).
            failed_sources = await session.execute(
                text(
                    "SELECT COUNT(*) FROM refresh_source_result "
                    "WHERE run_id = :run_id AND status = 'failed'"
                ),
                {"run_id": run_id},
            )
            any_failed = failed_sources.scalar_one() > 0
            if not any_failed:
                status = "ok"
            elif total_rows > 0:
                status = "partial"
            else:
                status = "failed"

            await session.execute(
                text(
                    """
                    UPDATE refresh_run
                    SET status = :status, finished_at = now(), rows_written = :rows,
                        checkpoints_total = :checkpoints_total
                    WHERE id = :id
                    """
                ),
                {
                    "status": status,
                    "rows": total_rows,
                    "checkpoints_total": checkpoints_total,
                    "id": run_id,
                },
            )
            await session.commit()
            await ping_success(settings.healthchecks_ping_url)
        except Exception as exc:  # noqa: BLE001 - un run fallito va chiuso comunque
            await session.rollback()
            await session.execute(
                text(
                    "UPDATE refresh_run SET status = 'failed', finished_at = now(), "
                    "error = :error WHERE id = :id"
                ),
                {"error": str(exc), "id": run_id},
            )
            await session.commit()
            await ping_failure(settings.healthchecks_ping_url, str(exc))
            raise

        return run_id
