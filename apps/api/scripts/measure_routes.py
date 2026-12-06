"""Misura le rotte vere dei traghetti dalle tracce AIS di Open Waters (https://openwaters.io/ais/).

Uso: python scripts/measure_routes.py [slug ...]      (senza argomenti: tutti i corridoi)

Per ogni corridoio trova le navi passeggeri viste ai due porti, ne scarica la traccia degli
ultimi giorni e ricava dalle traversate reali (da un porto all'altro):
- il percorso medio, già ripartito nel numero di punti di `seed_data.py`;
- la durata tipica dall'ormeggio all'ormeggio;
- le partenze osservate, per direzione, in ora italiana.

Niente di tutto questo si scrive nel database: è un'misura da guardare prima di cambiare
`seed_data.py` e `orari.json`. Stdlib soltanto, nessuna chiave: accesso anonimo (limiti in
https://openwaters.io/api/ais/).
"""

from __future__ import annotations

import json
import math
import statistics
import sys
import time
import urllib.parse
import urllib.request
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

BASE = "https://ais.openwaters.io"
ROME = ZoneInfo("Europe/Rome")
DAYS = 6
PORT_RADIUS_NM = 2.5  # dentro questo raggio e quasi fermi: la nave è in porto
OUT_NM = 3.5  # il percorso comincia/finisce a questa distanza dal porto (la "rada")
MAX_SHIPS = 14

PORTS = {
    "porto-torres": ("Porto Torres", 40.8398, 8.4034),
    "genova": ("Genova", 44.4068, 8.9080),
    "olbia": ("Olbia", 40.9243, 9.5041),
    "civitavecchia": ("Civitavecchia", 42.0942, 11.7961),
    "livorno": ("Livorno", 43.5485, 10.3106),
    "cagliari": ("Cagliari", 39.2098, 9.1095),
    "napoli": ("Napoli", 40.8378, 14.2555),
    "palermo": ("Palermo", 38.1247, 13.3613),
    "barcellona": ("Barcellona", 41.3539, 2.1591),
}

# slug del corridoio → (porto A, porto B, numero di punti in seed_data.py)
CORRIDORS = {
    "porto-torres-genova": ("porto-torres", "genova", 9),
    "olbia-civitavecchia": ("olbia", "civitavecchia", 7),
    "olbia-livorno": ("olbia", "livorno", 8),
    "olbia-genova": ("olbia", "genova", 10),
    "cagliari-civitavecchia": ("cagliari", "civitavecchia", 8),
    "cagliari-napoli": ("cagliari", "napoli", 9),
    "cagliari-palermo": ("cagliari", "palermo", 8),
    "porto-torres-barcellona": ("porto-torres", "barcellona", 8),
}


def get(path: str, **params: str) -> dict:
    url = f"{BASE}{path}?{urllib.parse.urlencode(params)}"
    last: Exception | None = None
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "rotta-misura/1"})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except Exception as error:  # rete o 429: si riprova con calma
            last = error
            time.sleep(2 + attempt * 3)
    raise RuntimeError(f"{path}: {last}")


def nm(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    lat0 = math.radians((lat1 + lat2) / 2)
    return math.hypot((lat2 - lat1) * 60, (lon2 - lon1) * 60 * math.cos(lat0))


def ships_near(lat: float, lon: float) -> dict[int, str]:
    r = 0.12
    data = get(
        "/v1/vessels",
        bbox=f"{lat - r:.4f},{lon - r:.4f},{lat + r:.4f},{lon + r:.4f}",
        type="60-79",
        max_age=f"{DAYS * 24}h",
        max_age_moving=f"{DAYS * 24}h",
    )
    out = {}
    for f in data["features"]:
        p = f["properties"]
        if p.get("kind", "vessel") == "vessel":
            out[p["mmsi"]] = (p.get("name") or "").strip()
    return out


def visits(track, port):
    """Intervalli [i0, i1] di indici in cui la nave è in porto (vicina e quasi ferma)."""
    _, plat, plon = port
    out, start = [], None
    for i, ((lon, lat), sog) in enumerate(zip(track["coords"], track["sog"], strict=True)):
        inside = nm(lat, lon, plat, plon) <= PORT_RADIUS_NM and (sog is None or sog < 2.0)
        if inside and start is None:
            start = i
        if not inside and start is not None:
            out.append((start, i - 1))
            start = None
    if start is not None:
        out.append((start, len(track["coords"]) - 1))
    return out


def crossings(track, a, b):
    va = [(*v, "A") for v in visits(track, a)]
    vb = [(*v, "B") for v in visits(track, b)]
    seq = sorted(va + vb)
    out = []
    for cur, nxt in zip(seq, seq[1:], strict=False):
        if cur[2] == nxt[2]:
            continue
        i0, i1 = cur[1], nxt[0]  # dall'ultimo punto in porto al primo punto nell'altro porto
        if i1 <= i0:
            continue
        t0, t1 = track["times"][i0], track["times"][i1]
        dur = (t1 - t0).total_seconds() / 60
        if not 150 <= dur <= 36 * 60:
            continue
        out.append(
            {
                "dir": "AB" if cur[2] == "A" else "BA",
                "i0": i0,
                "i1": i1,
                "t0": t0,
                "t1": t1,
                "dur": dur,
            }
        )
    return out


def load_track(mmsi: int) -> dict | None:
    frm = (datetime.now(UTC) - timedelta(days=DAYS)).strftime("%Y-%m-%dT%H:%M:%SZ")
    t = get(f"/v1/vessels/{mmsi}/track", **{"from": frm, "interval": "10m", "limit": "1000"})
    g = t.get("geometry")
    if not g or g["type"] != "LineString":
        return None
    p = t["properties"]
    return {
        "coords": g["coordinates"],
        "times": [datetime.fromisoformat(x.replace("Z", "+00:00")) for x in p["times"]],
        "sog": p.get("sog") or [None] * len(g["coordinates"]),
    }


def trimmed_path(track, c, a, b):
    """Il percorso della traversata, da OUT_NM dal porto di partenza a OUT_NM da quello d'arrivo."""
    pts = track["coords"][c["i0"] : c["i1"] + 1]
    src, dst = (a, b) if c["dir"] == "AB" else (b, a)
    start = next(
        (i for i, (lon, lat) in enumerate(pts) if nm(lat, lon, src[1], src[2]) >= OUT_NM), 0
    )
    end = next(
        (
            i
            for i in range(len(pts) - 1, -1, -1)
            if nm(pts[i][1], pts[i][0], dst[1], dst[2]) >= OUT_NM
        ),
        len(pts) - 1,
    )
    path = [(lat, lon) for lon, lat in pts[start : end + 1]]
    return path if len(path) >= 5 else None


def resample(path, n):
    cum = [0.0]
    for p, q in zip(path, path[1:], strict=False):
        cum.append(cum[-1] + nm(p[0], p[1], q[0], q[1]))
    total = cum[-1]
    out, j = [], 0
    for k in range(n):
        target = total * k / (n - 1)
        while j < len(cum) - 2 and cum[j + 1] < target:
            j += 1
        f = (target - cum[j]) / ((cum[j + 1] - cum[j]) or 1)
        out.append(
            (
                path[j][0] + (path[j + 1][0] - path[j][0]) * f,
                path[j][1] + (path[j + 1][1] - path[j][1]) * f,
            )
        )
    return out, total


def measure(slug: str) -> dict:
    ka, kb, n = CORRIDORS[slug]
    a, b = PORTS[ka], PORTS[kb]
    near_a, near_b = ships_near(a[1], a[2]), ships_near(b[1], b[2])
    names = {**near_a, **near_b}
    result = {
        "corridor": slug,
        "ships_seen": len(names),
        "near": {ka: sorted(near_a.values()), kb: sorted(near_b.values())},
        "diagnostica": [],
        "crossings": [],
    }
    paths, per_ship = [], {}
    for mmsi in list(names)[:MAX_SHIPS]:
        time.sleep(0.6)
        track = load_track(mmsi)
        if not track:
            continue
        va, vb = visits(track, a), visits(track, b)
        lats = [lat for _, lat in track["coords"]]
        result["diagnostica"].append(
            f"{names[mmsi] or mmsi}: {len(track['coords'])} punti, {len(va)} soste a {ka}, "
            f"{len(vb)} a {kb}, lat {min(lats):.1f}-{max(lats):.1f}"
        )
        for c in crossings(track, a, b):
            path = trimmed_path(track, c, a, b)
            if not path:
                continue
            if c["dir"] == "BA":
                path = path[::-1]
            rs, length = resample(path, n)
            paths.append(rs)
            per_ship.setdefault(names[mmsi] or str(mmsi), 0)
            per_ship[names[mmsi] or str(mmsi)] += 1
            dep = c["t0"].astimezone(ROME)
            result["crossings"].append(
                {
                    "dir": c["dir"],
                    "ship": names[mmsi] or str(mmsi),
                    "partenza_roma": dep.strftime("%a %d %H:%M"),
                    "ora": dep.strftime("%H:%M"),
                    "durata_min": round(c["dur"]),
                    "miglia": round(length, 1),
                }
            )
    result["ships_with_crossings"] = per_ship
    result["n_crossings"] = len(paths)
    if len(paths) < 2:
        return result

    med = [
        (statistics.median(p[k][0] for p in paths), statistics.median(p[k][1] for p in paths))
        for k in range(n)
    ]
    spread = [max(nm(p[k][0], p[k][1], *med[k]) for p in paths) for k in range(n)]
    result["waypoints"] = [[round(la, 3), round(lo, 3)] for la, lo in med]
    result["spread_nm"] = [round(s, 1) for s in spread]
    result["miglia_mediana"] = round(statistics.median(c["miglia"] for c in result["crossings"]), 1)
    for d in ("AB", "BA"):
        durs = [c["durata_min"] for c in result["crossings"] if c["dir"] == d]
        if durs:
            result[f"durata_{d}"] = {
                "mediana": round(statistics.median(durs)),
                "min": min(durs),
                "max": max(durs),
                "n": len(durs),
            }
        times = sorted(c["ora"] for c in result["crossings"] if c["dir"] == d)
        result[f"partenze_{d}"] = times
    return result


if __name__ == "__main__":
    slugs = sys.argv[1:] or list(CORRIDORS)
    for slug in slugs:
        try:
            out = measure(slug)
        except Exception as error:
            out = {"corridor": slug, "errore": str(error)}
        print("RESULT " + json.dumps(out, ensure_ascii=False, separators=(",", ":")), flush=True)
