"""Prova temporanea: le navi passeggeri tra Sardegna e Liguria si vedono su Open Waters AIS?"""
import json, urllib.request, urllib.parse
from datetime import datetime, timedelta, UTC

BASE = "https://ais.openwaters.io"

def get(path, **params):
    url = f"{BASE}{path}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={"User-Agent": "rotta-probe/1"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)

now = datetime.now(UTC)
corridor = get("/v1/vessels", bbox="40.7,7.9,44.6,9.4", type="60-69", max_age="48h", max_age_moving="12h")
print("attribution:", corridor.get("attribution"))
ships = []
for f in corridor["features"]:
    p = f["properties"]; lon, lat = f["geometry"]["coordinates"]
    ships.append(p)
    print(f'{p["mmsi"]} {p.get("name","?"):<22} t={p.get("type")} sog={p.get("sog")} cog={p.get("cog")} '
          f'dest={p.get("destination")!r} eta={p.get("eta")} seen={p["seen"]} pos={lat:.3f},{lon:.3f} src={p["source"].split(":")[0]}')
print("passeggeri nel corridoio:", len(ships))

fast = get("/v1/vessels", bbox="40.7,7.9,44.6,9.4", min_sog="14", max_age_moving="30m")
print("ora in moto >14 kn:", [(f["properties"].get("name"), f["properties"].get("type"), f["properties"].get("sog")) for f in fast["features"]])

frm = (now - timedelta(hours=18)).strftime("%Y-%m-%dT%H:%M:%SZ")
for p in ships[:12]:
    t = get(f'/v1/vessels/{p["mmsi"]}/track', **{"from": frm, "interval": "5m"})
    g = t.get("geometry"); times = t["properties"].get("times") or []
    if not g or g["type"] != "LineString":
        print(p.get("name"), "traccia: nessun movimento"); continue
    coords = g["coordinates"]
    ts = [datetime.fromisoformat(x.replace("Z", "+00:00")) for x in times]
    gaps = sorted(((b - a).total_seconds() / 60, coords[i][1]) for i, (a, b) in enumerate(zip(ts, ts[1:])))
    lats = [c[1] for c in coords]
    print(f'{p.get("name")}: {len(coords)} punti {ts[0]:%H:%M}-{ts[-1]:%H:%M}Z lat {min(lats):.2f}-{max(lats):.2f} '
          f'buchi>30min: {[(round(m), round(la,2)) for m, la in gaps if m > 30]}')
