"""Solo dal job programmato abilitato. Una pubblicazione per edizione, nessun acquisto."""

import hashlib
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import timedelta
from pathlib import Path

from editor import (
    ROME,
    SITE,
    edition,
    load_feed,
    select,
    timestamp,
    username_valid,
    utcnow,
)

OUT = Path(__file__).parent.resolve() / "output"
REPO = "pier-car/rottameteo"
HOST = "https://graph.instagram.com/v25.0/"


def enabled(env):
    return (
        env.get("GITHUB_REPOSITORY") == REPO
        and env.get("GITHUB_REF") == "refs/heads/main"
        and env.get("GITHUB_EVENT_NAME") == "schedule"
        and env.get("GITHUB_RUN_ATTEMPT") == "1"
        and env.get("IG_FORMAT") in ("reel", "carosello")
    )


def check_time(meta, selected, now):
    if (
        meta["date"] != now.astimezone(ROME).date().isoformat()
        or meta["edition"] != edition(now)
        or not timedelta(0) <= now - timestamp(meta["created"]) < timedelta(minutes=30)
    ):
        raise ValueError("Edizione scaduta")
    if not selected["sources"] or any(
        timestamp(s["departure"]) - now < timedelta(minutes=45)
        or now - timestamp(s["update"]) > timedelta(hours=10)
        for s in selected["sources"]
    ):
        raise ValueError("Previsione scaduta o partenza troppo vicina")


def validate(meta, mode, now):
    selected = meta["formats"][mode]
    check_time(meta, selected, now)
    files = selected["files"]
    if mode == "carosello":
        if not (3 <= len(files) <= 5 and files == [f"Rotta_{i + 1:02d}.jpg" for i in range(len(files))]):
            raise ValueError("Carosello non valido")
    elif files != ["Bollettino_di_Rotta.mp4"]:
        raise ValueError("Video non valido")
    name = f"Didascalia_{mode}.txt"
    for filename in files + [name]:
        data = (OUT / filename).read_bytes()
        if not data or hashlib.sha256(data).hexdigest() != selected["checksums"][filename]:
            raise ValueError("File diverso dall'anteprima")
    message = (OUT / name).read_text(encoding="utf-8").strip()
    if message.splitlines()[0] != meta["edition"]:
        raise ValueError("Didascalia di un'altra edizione")
    return selected, message


def graph(path, form=None, **query):
    url = HOST + path + ("?" + urllib.parse.urlencode(query) if query else "")
    req = urllib.request.Request(
        url,
        data=urllib.parse.urlencode(form).encode() if form else None,
        headers={"Authorization": "Bearer " + os.environ["IG_ACCESS_TOKEN"]},
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as response:
            result = json.load(response)
    except urllib.error.HTTPError as error:
        raise RuntimeError(
            f"Instagram HTTP {error.code}. Controlla token, account e autorizzazioni."
        ) from None
    if not isinstance(result, dict) or "error" in result:
        raise RuntimeError("Risposta Instagram non valida")
    return result


def ready(container):
    for _ in range(24):
        status = graph(container, fields="status_code")["status_code"]
        if status == "FINISHED":
            return container
        if status != "IN_PROGRESS":
            raise RuntimeError("Elaborazione del contenuto interrotta")
        time.sleep(8)
    raise TimeoutError("Contenuto non ancora elaborato da Instagram")


def duplicate(user, marker):
    recent = graph(user + "/media", fields="caption,timestamp", limit=25)["data"]
    return any(marker in (item.get("caption") or "").splitlines()[:3] for item in recent)


def container_for(user, mode, urls, message):
    endpoint = user + "/media"
    if mode == "reel":
        payload = {"media_type": "REELS", "video_url": urls[0], "share_to_feed": "true", "caption": message}
    else:
        children = [
            ready(graph(endpoint, {"image_url": u, "is_carousel_item": "true"})["id"]) for u in urls
        ]
        payload = {"media_type": "CAROUSEL", "children": ",".join(children), "caption": message}
    return ready(graph(endpoint, payload)["id"])


def media_urls(meta, selected):
    """I file dell'edizione sono già disponibili sullo stesso dominio del sito."""
    video = "Bollettino_di_Rotta.mp4"
    ident = meta["formats"]["reel"]["checksums"][video][:24]
    urls = []
    for name in selected["files"]:
        url = f"{SITE}/api/reel/{ident}/{name}"
        with urllib.request.urlopen(url, timeout=45) as res:
            if hashlib.sha256(res.read()).hexdigest() != selected["checksums"][name]:
                raise ValueError("Il file online è diverso dall'anteprima")
        urls.append(url)
    return urls


def main():
    if not enabled(os.environ):
        print("Pubblicazione disattivata.")
        return
    user = os.getenv("IG_USER_ID", "").strip()
    name = os.getenv("IG_USERNAME", "").lower().strip().lstrip("@")
    if not (user.isdigit() and username_valid(name) and os.getenv("IG_ACCESS_TOKEN", "").strip()):
        raise SystemExit("Configurazione Instagram incompleta. Nessun invio.")
    mode = os.environ["IG_FORMAT"]
    meta = json.loads((OUT / "manifest.json").read_text())
    selected, message = validate(meta, mode, utcnow())
    profile = graph("me", fields="user_id,username")
    if str(profile["user_id"]) != user or profile["username"].lower() != name:
        raise SystemExit("Account inatteso. Verifica IG_USERNAME e IG_USER_ID.")
    if duplicate(user, meta["edition"]):
        print("Edizione già pubblicata.")
        return
    available = {(r["slug"], r["departure"], r["update"]) for r in select(load_feed(), utcnow())}
    if not all((s["slug"], s["departure"], s["update"]) in available for s in selected["sources"]):
        raise SystemExit("Dati cambiati durante la preparazione. Invio annullato.")
    urls = media_urls(meta, selected)
    container = container_for(user, mode, urls, message)
    if duplicate(user, meta["edition"]):
        return
    check_time(meta, selected, utcnow())
    # Mai ritentare automaticamente questa richiesta, anche dopo un timeout.
    graph(user + "/media_publish", {"creation_id": container})["id"]
    print("Pubblicata", meta["edition"])


if __name__ == "__main__":
    main()
