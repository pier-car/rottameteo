"""Rigenera i due MP4 del sito. Nessun dato meteo corrente nelle guide."""

import json
import math
import subprocess
import tempfile
from pathlib import Path

from editor import utcnow
from generate import REEL, WEB, render


def demo_route():
    geo = json.loads((WEB / "lib/map/coasts.json").read_text())["olbia-livorno"]
    coords = json.loads((WEB / "data/percorsi.json").read_text())["olbia-livorno"][::-1]
    points = []
    for i, (_, lat, lon) in enumerate(coords):
        x, y = geo["translate"]
        x += math.radians(lon) * geo["scale"]
        y -= math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * geo["scale"]
        points.append({"x": x, "y": y, "t": i / (len(coords) - 1), "hs": 0})
    return {"points": points, "map": geo}


if __name__ == "__main__":
    destination = WEB / "public/reel"
    destination.mkdir(exist_ok=True)
    for name in ("viaggio", "onde"):
        with tempfile.TemporaryDirectory() as tmp:
            render([demo_route()], utcnow(), Path(tmp), guide=name)
            args = ["ffmpeg", "-v", "error", "-y", "-i", str(Path(tmp) / REEL)]
            subprocess.run(
                [
                    *args,
                    "-vf",
                    "scale=720:1280:flags=lanczos",
                    "-c:v",
                    "libx264",
                    "-crf",
                    "23",
                    "-threads",
                    "4",
                    "-movflags",
                    "+faststart",
                    "-c:a",
                    "copy",
                    str(destination / (name + ".mp4")),
                ],
                check=True,
            )
            subprocess.run(
                [
                    *args,
                    "-ss",
                    "1.5",
                    "-vf",
                    "scale=396:704",
                    "-frames:v",
                    "1",
                    "-quality",
                    "88",
                    str(destination / (name + ".webp")),
                ],
                check=True,
            )
