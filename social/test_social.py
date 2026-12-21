import json
import os
import tempfile
import unittest
from copy import deepcopy
from datetime import UTC, datetime, timedelta
from pathlib import Path
from unittest.mock import patch

import editor
import publish

NOW = datetime(2026, 12, 21, 14, tzinfo=UTC)
ENV = {
    "GITHUB_REPOSITORY": publish.REPO,
    "GITHUB_REF": "refs/heads/main",
    "GITHUB_EVENT_NAME": "schedule",
    "GITHUB_RUN_ATTEMPT": "1",
    "IG_USERNAME": "profilo_di_prova",
    "IG_USER_ID": "123",
    "IG_ACCESS_TOKEN": "test",
    "IG_FORMAT": "carosello",
}


def fixture():
    # Valori inventati per le prove. Nessun file usato dal job di pubblicazione.
    legs = [
        {
            "name": "Punto di prova",
            "eta": (NOW + timedelta(hours=h)).isoformat(),
            "wave_height": hs,
            "wind_kn": 11,
            "confidence": "media",
        }
        for h, hs in [(5, 0.4), (8, 1.25), (14, 1)]
    ]
    trip = {
        "complete": True,
        "confidence": "media",
        "departure": legs[0]["eta"],
        "arrival": legs[-1]["eta"],
        "roughMs": 0,
        "legs": legs,
    }
    coast = {
        "land": "M0 0H120L103 64L45 80L0 145Z",
        "width": 560,
        "height": 700,
        "points": [[240, 640], [292, 334], [320, 45]],
    }
    return {
        "version": 1,
        "generated": NOW.isoformat(),
        "failed": 0,
        "routes": [
            {
                "origin": "Porto Torres",
                "destination": "Barcellona",
                "slug": "prova",
                "corridor": "prova",
                "kind": "calendar",
                "updated_at": NOW.isoformat(),
                "map": coast,
                "trips": [trip],
            }
        ],
    }


class Editorial(unittest.TestCase):
    def setUp(self):
        self.feed = fixture()
        self.route = self.feed["routes"][0]
        self.trip = self.route["trips"][0]

    def test_midnight_and_peak(self):
        (r,) = editor.select(self.feed, NOW)
        self.assertEqual(
            (r["dep"], r["arr"], r["peak"], r["wave"]), ("21 dic · 20:00", "22 dic · 05:00", 1, "1,3 m")
        )
        self.assertAlmostEqual(r["points"][1]["t"], 1 / 3)
        self.assertIn("21 dic · 23:00", editor.caption([r], NOW))

    def test_dst(self):
        a, b = [editor.timestamp(f"2027-03-28T0{t}:30:00Z") for t in (0, 1)]
        self.assertEqual((editor.local(a), editor.local(b)), ("28 mar · 01:30", "28 mar · 03:30"))

    def test_skip(self):
        for kind in ("example", "seasonal", "unknown"):
            self.assertIsNone(editor.candidate({**self.route, "kind": kind}, self.trip, NOW))
        for change in ({"complete": False}, {"confidence": "bassa"}, {"roughMs": -1}):
            self.assertIsNone(editor.candidate(self.route, {**self.trip, **change}, NOW))
        self.assertIsNone(editor.candidate(self.route, self.trip, NOW + timedelta(minutes=241)))
        self.route["updated_at"] = (NOW - timedelta(hours=11)).isoformat()
        self.assertFalse(editor.select(self.feed, NOW))

    def test_bad_values(self):
        for change in (
            {"confidence": "bassa"},
            {"wind_kn": None},
            {"wave_height": float("nan")},
            {"wave_height": -1},
            {"eta": self.trip["departure"]},
        ):
            trip = deepcopy(self.trip)
            trip["legs"][1].update(change)
            self.assertIsNone(editor.candidate(self.route, trip, NOW))
        with self.assertRaises(ValueError):
            editor.select(self.feed, NOW + timedelta(minutes=21))

    def test_different_corridors_first(self):
        for slug, corridor in [("ritorno", "prova"), ("altra", "altra"), ("terza", "terza")]:
            self.feed["routes"].append({**self.route, "slug": slug, "corridor": corridor})
        result = editor.select(self.feed, NOW)
        self.assertEqual(len(result), 3)
        self.assertEqual({r["corridor"] for r in result}, {"prova", "altra", "terza"})


class Publication(unittest.TestCase):
    def test_explicit_schedule_only(self):
        self.assertTrue(publish.enabled(ENV))
        for change in [
            {"GITHUB_REF": "refs/heads/feature"},
            {"IG_FORMAT": ""},
            {"GITHUB_RUN_ATTEMPT": "2"},
            {"GITHUB_EVENT_NAME": "workflow_dispatch"},
            {"GITHUB_EVENT_NAME": "push"},
            {"GITHUB_REPOSITORY": "user/fork"},
        ]:
            self.assertFalse(publish.enabled({**ENV, **change}))

    def test_duplicate(self):
        marker = editor.edition(NOW)
        with patch.object(publish, "graph", return_value={"data": [{"caption": "Titolo\n" + marker}]}):
            self.assertTrue(publish.duplicate("123", marker))
            self.assertFalse(publish.duplicate("123", editor.edition(NOW + timedelta(days=1))))

    def test_containers(self):
        for mode, urls in [("reel", ["v"]), ("carosello", ["a", "b", "c"])]:
            with patch.object(
                publish, "graph", return_value={"id": "container", "status_code": "FINISHED"}
            ) as api:
                self.assertEqual(publish.container_for("123", mode, urls, "c"), "container")
                posts = [c.args[1] for c in api.call_args_list if len(c.args) == 2]
                self.assertEqual(len(posts), 1 if mode == "reel" else 4)
                self.assertEqual(posts[-1]["media_type"], "REELS" if mode == "reel" else "CAROUSEL")

    def test_error_stops_polling(self):
        with patch.object(publish, "graph", return_value={"status_code": "ERROR"}) as api:
            with self.assertRaises(RuntimeError):
                publish.ready("1")
            api.assert_called_once()

    @patch.dict(os.environ, ENV, clear=True)
    def test_profile_and_single_publication(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(publish, "OUT", Path(tmp)):
            selected = {
                "files": ["a"],
                "sources": [
                    {
                        k: v
                        for k, v in editor.select(fixture(), NOW)[0].items()
                        if k in ["slug", "departure", "update"]
                    }
                ],
            }
            meta = {"date": "2026-12-21", "created": NOW.isoformat(), "edition": editor.edition(NOW)}
            (Path(tmp) / "manifest.json").write_text(json.dumps(meta))
            with (
                patch.object(publish, "validate", return_value=(selected, "ciao")),
                patch.object(publish, "utcnow", return_value=NOW),
                patch.object(publish, "load_feed", return_value=fixture()),
                patch.object(publish, "media_urls", return_value=["a"]) as upload,
                patch.object(publish, "container_for", return_value="55"),
                patch.object(publish, "graph") as api,
                patch("builtins.print"),
            ):
                api.return_value = {"user_id": "123", "username": "altro_account"}
                with self.assertRaises(SystemExit):
                    publish.main()
                upload.assert_not_called()
                api.side_effect = [
                    {"user_id": "123", "username": ENV["IG_USERNAME"]},
                    {"data": []},
                    {"data": []},
                    {"id": "77"},
                ]
                publish.main()
                self.assertEqual(api.call_args.args, ("123/media_publish", {"creation_id": "55"}))
                upload.assert_called_once()
                with self.assertRaises(ValueError):
                    publish.check_time(meta, selected, NOW + timedelta(minutes=31))
