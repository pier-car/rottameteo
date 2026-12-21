"""Crea i file da scaricare. Non conosce credenziali né effettua pubblicazioni."""

import base64
import hashlib
import json
import os
import subprocess
import tempfile
from pathlib import Path

from editor import (
    DOMAIN,
    ROME,
    caption,
    day,
    edition,
    load_feed,
    select,
    timestamp,
    utcnow,
)
from music import write_music
from playwright.sync_api import sync_playwright

HERE = Path(__file__).parent.resolve()
WEB = HERE.parent / "apps/web"
OUT = HERE / "output"
REEL = "Bollettino_di_Rotta.mp4"
FPS = 30


def data(path):
    return base64.b64encode(path.read_bytes()).decode()


def draw(page, routes, now, out, draft=False, guide=""):
    fonts = WEB / "node_modules/@fontsource-variable"
    if guide:
        page.add_script_tag(path=str(HERE / "guide.js"))
    page.add_script_tag(path=str(HERE / "draw.js"))
    page.evaluate(
        "d => window.start(d)",
        {
            "domain": DOMAIN,
            "routes": routes,
            "date": "Edizione del " + day(now),
            "fonts": {
                k: data(fonts / v / "files" / f"{v}-latin-wght-normal.woff2")
                for k, v in [("DM", "dm-sans"), ("Manrope", "manrope")]
            },
            "logo": data(WEB / "public/icons/icon-512.png"),
        },
    )

    def frame(index, seconds=0):
        return base64.b64decode(page.evaluate("args => window.frame(...args)", [index, seconds, guide]))

    images = []
    for i in range(0 if guide else len(routes) + 2):
        name = f"Rotta_{i + 1:02d}.jpg"
        (out / name).write_bytes(frame(i))
        images.append(name)
    if draft:
        for i in [1, 6, 10, 14]:
            (out / f"preview-{i}.jpg").write_bytes(frame(-1, i))
        return
    with tempfile.TemporaryDirectory() as tmp:
        audio = Path(tmp) / "music.wav"
        write_music(audio)
        args = [
            "ffmpeg",
            "-loglevel",
            "error",
            "-y",
            "-framerate",
            str(FPS),
            "-f",
            "image2pipe",
            "-vcodec",
            "mjpeg",
            "-i",
            "-",
            "-i",
            str(audio),
            "-c:v",
            "libx264",
            "-vf",
            "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p",
            "-colorspace",
            "bt709",
            "-color_range",
            "tv",
            "-threads",
            "4",
            "-pix_fmt",
            "yuv420p",
            "-preset",
            "veryfast",
            "-crf",
            "17",
            "-maxrate",
            "8M",
            "-bufsize",
            "12M",
            "-c:a",
            "aac",
            "-b:a",
            "128k",
            "-ar",
            "48000",
            "-movflags",
            "+faststart",
            str(out / REEL),
        ]
        with subprocess.Popen(args, stdin=subprocess.PIPE) as encoder:
            for i in range(16 * FPS):
                encoder.stdin.write(frame(-1, i / FPS))
            encoder.stdin.close()
            if encoder.wait():
                raise RuntimeError("Esportazione MP4 non riuscita")

    if guide:
        return
    meta = {
        "date": now.astimezone(ROME).date().isoformat(),
        "created": now.isoformat(),
        "edition": edition(now),
        "formats": {},
    }
    for mode, items, files in [("carosello", routes, images), ("reel", routes[:1], [REEL])]:
        name = "Didascalia_" + mode + ".txt"
        (out / name).write_text(caption(items, now) + "\n", encoding="utf-8")
        meta["formats"][mode] = {
            "files": files,
            "caption": name,
            "sources": [{key: r[key] for key in ["slug", "departure", "update"]} for r in items],
            "checksums": {f: hashlib.sha256((out / f).read_bytes()).hexdigest() for f in files + [name]},
        }
    (out / "manifest.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")


def render(routes, now, out, draft=False, guide=""):
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), args=["--disable-gpu"])
        page = browser.new_page()
        page.route("**/*", lambda route: route.abort())
        draw(page, routes, now, out, draft, guide)
        browser.close()


def main():
    if OUT.exists() and any(OUT.iterdir()):
        raise SystemExit("La cartella social/output deve essere vuota per una nuova edizione.")
    feed = load_feed()
    now = utcnow()
    print("Bollettino del", timestamp(feed["generated"]), "Rotte non disponibili:", feed["failed"])
    routes = select(feed, now)
    if not routes:
        print("Nessuna corsa idonea. Nessun contenuto generato.")
        return
    print(caption(routes, now))
    with tempfile.TemporaryDirectory(dir=HERE) as tmp:
        render(routes, now, Path(tmp))
        Path(tmp).replace(OUT)
    if os.getenv("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as output:
            print("ready=true", file=output)


if __name__ == "__main__":
    main()
