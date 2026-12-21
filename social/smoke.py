"""Prova il rendering su una rotta di test, esclusivamente in una cartella temporanea."""

import json
import subprocess
import tempfile
from pathlib import Path
from unittest.mock import patch

import publish
from editor import select
from generate import REEL, render
from test_social import NOW, fixture


def probe(path):
    info = subprocess.check_output(
        ["ffprobe", "-loglevel", "error", "-show_streams", "-of", "json", str(path)]
    )
    return json.loads(info)["streams"]


with tempfile.TemporaryDirectory() as tmp:
    out = Path(tmp)
    render(select(fixture(), NOW), NOW, out)
    video, audio = probe(out / REEL)
    assert (video["codec_name"], video["pix_fmt"], video["width"], video["height"]) == (
        "h264",
        "yuv420p",
        1080,
        1920,
    )
    assert (video["nb_frames"], video["duration"], audio["codec_name"]) == ("480", "16.000000", "aac")
    meta = json.loads((out / "manifest.json").read_text())
    with patch.object(publish, "OUT", out):
        publish.validate(meta, "reel", NOW)
        carousel, _ = publish.validate(meta, "carosello", NOW)
        for name in carousel["files"]:
            (img,) = probe(out / name)
            assert (img["codec_name"], img["width"], img["height"]) == ("mjpeg", 1080, 1350)
        (out / REEL).write_bytes(b"test")
        try:
            publish.validate(meta, "reel", NOW)
        except ValueError:
            pass
        else:
            raise AssertionError("Il video alterato deve essere bloccato")
    print("OK JPEG 1080x1350, MP4 1080x1920, AAC, sottotitoli grafici e controllo integrità.")
