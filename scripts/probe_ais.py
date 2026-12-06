"""Prova temporanea: scarica dati reali di Open Waters AIS per i test in locale."""
import json, urllib.request, urllib.parse
from datetime import datetime, timedelta, UTC

BASE = "https://ais.openwaters.io"

def get(path, **params):
    url = f"{BASE}{path}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={"User-Agent": "rotta-probe/1"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)

now = datetime.now(UTC)
corridor = get("/v1/vessels", bbox="40.55,7.95,44.7,9.25", type="60-69", max_age="6h", max_age_moving="20m")
print("FIXTURE corridor " + json.dumps(corridor, separators=(",", ":")))
frm = (now - timedelta(hours=19)).strftime("%Y-%m-%dT%H:%M:%SZ")
for mmsi in (247186700, 247132400):
    t = get(f"/v1/vessels/{mmsi}/track", **{"from": frm, "interval": "5m"})
    print(f"FIXTURE track{mmsi} " + json.dumps(t, separators=(",", ":")))
