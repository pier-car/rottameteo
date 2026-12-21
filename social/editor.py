"""Selezione editoriale, indipendente da Instagram e dal rendering."""

import json
import math
import re
import urllib.request
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

ROME = ZoneInfo("Europe/Rome")
SITE = "https://bollettinodirotta.it"
DOMAIN = SITE.split("//")[1]
MONTH = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"]
KINDS = {"ais": "Orario abituale", "calendar": "In calendario", "direct": "Corsa diretta"}
HOUR = timedelta(hours=1)


def utcnow():
    return datetime.now(UTC)


def timestamp(value):
    dt = datetime.fromisoformat(value)
    if dt.tzinfo is None:
        raise ValueError("Manca il fuso orario")
    return dt.astimezone(UTC)


def day(dt):
    d = dt.astimezone(ROME)
    return f"{d.day} {MONTH[d.month - 1]}"


def local(dt):
    return day(dt) + " · " + dt.astimezone(ROME).strftime("%H:%M")


def meters(v):
    return f"{math.floor(v * 10 + 0.5000001) / 10:.1f}".replace(".", ",") + " m"


def load_feed():
    request = urllib.request.Request(SITE + "/api/bollettino", headers={"User-Agent": "BollettinoSocial/1"})
    with urllib.request.urlopen(request, timeout=50) as resp:
        return json.load(resp)


def valid_number(x, limit):
    return type(x) in (float, int) and 0 <= x <= limit


def candidate(route, trip, now):
    if route["kind"] not in KINDS or not trip["complete"] or trip["confidence"] not in ("media", "alta"):
        return
    dep, arr, update = map(timestamp, [trip["departure"], trip["arrival"], route["updated_at"]])
    if not (timedelta(minutes=-5) <= now - update <= 10 * HOUR and HOUR <= dep - now <= 24 * HOUR):
        return
    if not (dep < arr <= dep + 24 * HOUR) or not valid_number(
        trip["roughMs"], (arr - dep).total_seconds() * 1000
    ):
        return
    legs, geo = trip["legs"], route["map"]
    if len(legs) < 3 or len(legs) != len(geo["points"]) or not geo["land"]:
        return
    points = []
    previous = None
    for leg, (x, y) in zip(legs, geo["points"]):
        t = timestamp(leg["eta"])
        if previous is not None and t <= previous:
            return
        if not valid_number(x, geo["width"]) or not valid_number(y, geo["height"]):
            return
        if not valid_number(leg["wave_height"], 30) or not valid_number(leg["wind_kn"], 200):
            return
        if leg["confidence"] not in ("media", "alta"):
            return
        points.append(
            {
                "t": (t - dep) / (arr - dep),
                "label": local(t),
                "name": leg["name"],
                "hs": leg["wave_height"],
                "wind": leg["wind_kn"],
                "x": x,
                "y": y,
            }
        )
        previous = t
    if points[0]["t"] != 0 or points[-1]["t"] != 1:
        return
    peak = max(range(len(points)), key=lambda i: points[i]["hs"])
    minutes = round(trip["roughMs"] / 60000)
    duration = f"{minutes // 60} h {minutes % 60:02d} min" if minutes >= 60 else f"{minutes} min"
    if 0 < trip["roughMs"] < 60_000:
        duration = "< 1 min"
    return {
        "slug": route["slug"],
        "corridor": route["corridor"],
        "kind": route["kind"],
        "origin": route["origin"],
        "destination": route["destination"],
        "timeType": KINDS[route["kind"]],
        "departure": trip["departure"],
        "update": route["updated_at"],
        "confidence": trip["confidence"],
        "dep": local(dep),
        "arr": local(arr),
        "updated": local(update),
        "rough": duration,
        "peak": peak,
        "wave": meters(points[peak]["hs"]),
        "wind": max(p["wind"] for p in points),
        "points": points,
        "map": geo,
    }


def select(feed, now):
    age = now - timestamp(feed["generated"])
    if feed["version"] != 1 or not timedelta(minutes=-5) <= age <= timedelta(minutes=20):
        raise ValueError("Bollettino scaduto o formato inatteso")
    choices = []
    for route in feed["routes"]:
        for trip in route["trips"]:
            item = candidate(route, trip, now)
            if item:
                choices.append(item)

    def priority(item):
        # Prima le partenze nelle prossime 12 ore, poi il massimo Hs tra i punti campionati.
        return (
            timestamp(item["departure"]) - now > 12 * HOUR,
            -item["points"][item["peak"]]["hs"],
            item["departure"],
            item["slug"],
        )

    choices.sort(key=priority)
    chosen = []
    for field in ("corridor", "slug"):
        for item in choices:
            if len(chosen) < 3 and not any(item[field] == x[field] for x in chosen):
                chosen.append(item)
    return chosen


def edition(now):
    return "Bollettino di Rotta · " + now.astimezone(ROME).strftime("%d/%m/%Y")


def caption(routes, now):
    blocks = [edition(now), "Che mare troverai in traghetto?"]
    for r in routes:
        p = r["points"][r["peak"]]
        blocks.append(
            f"{r['origin']} → {r['destination']}\n{r['dep']} · {r['timeType'].lower()}\n"
            f"Onda significativa fino a {r['wave']} · {p['name']} ({p['label']}).\n"
            f"Vento fino a {r['wind']} nodi. Fiducia {r['confidence']}. Dati del {r['updated']}."
        )
    blocks += [
        f"Inserisci gli orari del biglietto su {DOMAIN}. Link in bio.",
        (
            "Massimi previsti nei punti di passaggio, ora italiana. Percorso indicativo. "
            "Le singole onde possono essere più alte. Per partenze e variazioni verifica con la compagnia. "
            "Previsioni per i passeggeri, non per la navigazione."
        ),
        "Elaborazione su dati Open-Meteo (CC BY 4.0). Carta Natural Earth.",
    ]
    if any(r["kind"] == "ais" for r in routes):
        blocks.append("Generated using E.U. Copernicus Marine Service Information.")
    blocks.append("#Sardegna #Traghetti #MeteoMare")
    result = "\n\n".join(blocks)
    if len(result) > 2200:
        raise ValueError("Didascalia troppo lunga")
    return result


def username_valid(name):
    return bool(re.fullmatch(r"[a-z0-9._]{1,30}", name))
