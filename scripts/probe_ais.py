"""Prova temporanea: dove passano davvero i traghetti Porto Torres-Genova (ultimi 7 giorni)."""
import json, urllib.request, urllib.parse
from datetime import datetime, timedelta, UTC

BASE = "https://ais.openwaters.io"
LATS = [41.15, 41.6, 42.15, 42.65, 43.15, 43.6, 44.05, 44.3]

def get(path, **params):
    url = f"{BASE}{path}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={"User-Agent": "rotta-probe/1"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)

now = datetime.now(UTC)
frm = (now - timedelta(days=7)).strftime("%Y-%m-%dT%H:%M:%SZ")
for mmsi, name in ((247186700, "MOBY TOMMY"), (247132400, "MOBY AKI")):
    t = get(f"/v1/vessels/{mmsi}/track", **{"from": frm, "interval": "10m", "limit": "1000"})
    c = t["geometry"]["coordinates"]; ts = t["properties"]["times"]
    print(name, len(c), "punti", ts[0], ts[-1])
    # spezza in traversate: tratti in cui la latitudine passa da <41.0 a >44.3 o viceversa
    i = 0
    while i < len(c) - 1:
        if 41.0 < c[i][1] < 44.3:
            j = i
            while j < len(c) - 1 and 40.9 < c[j + 1][1] < 44.4: j += 1
            seg = list(zip(ts[i:j + 1], c[i:j + 1]))
            if abs(seg[-1][1][1] - seg[0][1][1]) > 2.5:
                row = []
                for la in LATS:
                    lon = None
                    for (t0, a), (t1, b) in zip(seg, seg[1:]):
                        if (a[1] - la) * (b[1] - la) <= 0 and a[1] != b[1]:
                            lon = a[0] + (b[0] - a[0]) * (la - a[1]) / (b[1] - a[1]); break
                    row.append(None if lon is None else round(lon, 3))
                print(f"  {seg[0][0][:16]} -> {seg[-1][0][:16]} {'N' if seg[-1][1][1] > seg[0][1][1] else 'S'} lon@lat:", row)
            i = j + 1
        else:
            i += 1
