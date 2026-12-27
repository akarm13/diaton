#!/usr/bin/env python3
"""Unit tests for rekordbox.py, decisions.py, Tidal prefer_extended, and new bridge endpoints."""

from __future__ import annotations

import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

HELPER_DIR = Path(__file__).resolve().parent
if str(HELPER_DIR) not in sys.path:
    sys.path.insert(0, str(HELPER_DIR))

import bridge  # noqa: E402
import decisions  # noqa: E402
import matcher  # noqa: E402
import rekordbox  # noqa: E402


class _FakeDB:
    def __init__(self, items):
        self._items = items
        self.closed = False

    def get_content(self):
        return iter(self._items)

    def close(self):
        self.closed = True


class TestRekordbox(unittest.TestCase):
    def test_filters_sampler_and_matches_isrc_and_artist_title(self):
        items = [
            SimpleNamespace(
                FolderPath="C:/Users/dj/Music/rekordbox/Sampler/OSC_SAMPLER/PRESET ONESHOT/NOISE.wav",
                Title="NOISE",
                ArtistName="",
                BPM=0,
                KeyName="",
                Rating=0,
                GenreName="",
                ColorName="",
                Commnt="",
                ISRC="",
            ),
            SimpleNamespace(
                FolderPath="C:/Music/Will Sparks - Stay Up Till The Mornin.flac",
                Title="Stay Up Till The Mornin' (Extended Mix)",
                ArtistName="Will Sparks",
                BPM=12800,
                KeyName="2A",
                Rating=4,
                GenreName="Melbourne Bounce",
                ColorName="Green",
                Commnt="2A #PeakTime",
                ISRC="AU1234567890",
            ),
            SimpleNamespace(
                FolderPath="C:/Music/Mau P - Drugs From Amsterdam.aiff",
                Title="Drugs From Amsterdam",
                ArtistName="Mau P",
                BPM=12500,
                KeyName="2A",
                Rating=5,
                GenreName="Tech House",
                ColorName="",
                Commnt="2A",
                ISRC="",
            ),
        ]
        fake = _FakeDB(items)
        with tempfile.TemporaryDirectory() as tmp:
            lib = rekordbox.RekordboxLibrary(
                db_path=Path(tmp) / "master.db",
                xml_path=Path(tmp) / "rekordbox.xml",
                db_factory=lambda _p: fake,
            )
            st = lib.status()
            self.assertEqual(st["track_count"], 2)
            self.assertTrue(fake.closed)

            matches = lib.match_tracks(
                [
                    {"id": "t1", "isrc": "au1234567890", "artist": "Wrong", "title": "Wrong"},
                    {"id": "t2", "artist": "Mau P, Someone", "title": "Drugs From Amsterdam (Radio Edit)"},
                    {"id": "t3", "artist": "Unknown", "title": "Missing Track"},
                ]
            )
            self.assertEqual(matches["t1"]["bpm"], 128.0)
            self.assertEqual(matches["t1"]["key"], "2A")
            self.assertEqual(matches["t2"]["genre"], "Tech House")
            self.assertNotIn("t3", matches)

    def test_write_xml_atomic_and_validates(self):
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "sub" / "rekordbox.xml"
            res = rekordbox.write_xml(
                '<?xml version="1.0"?><DJ_PLAYLISTS Version="1.0.0"></DJ_PLAYLISTS>',
                target,
                allowed_dir=Path(tmp),
            )
            self.assertTrue(res["ok"])
            self.assertTrue(target.is_file())
            self.assertIn("<DJ_PLAYLISTS", target.read_text(encoding="utf-8"))

            with self.assertRaises(ValueError):
                rekordbox.write_xml("<invalid/>", target)

            with self.assertRaises(ValueError):
                rekordbox.write_xml(
                    "<DJ_PLAYLISTS/>",
                    Path(tmp).parent / "escape.xml",
                    allowed_dir=Path(tmp),
                )


class TestDecisions(unittest.TestCase):
    def test_parse_profile_answers_builds_tags_and_stars(self):
        answers = {
            "club_energy": {"score": 3.6, "confidence": 0.88},
            "vocal_density": {"score": 0.3, "confidence": 0.91},
            "subgenre": {"choice": "tech_house", "confidence": 0.84},
            "set_role": {"choice": "peak_time", "confidence": 0.79},
            "clean_dj_intro": {"noul": 0.92, "confidence": 0.92},
            "drop_swap_friendly": {"noul": 0.71, "confidence": 0.71},
            "dark_mood": {"noul": 0.25, "confidence": 0.75},
        }
        profile = decisions.parse_profile_answers(answers)
        self.assertEqual(profile["club_energy_stars"], 5)
        self.assertEqual(profile["club_energy_pct"], 90)
        self.assertEqual(profile["subgenre"], "tech_house")
        self.assertTrue(profile["clean_dj_intro"])
        self.assertTrue(profile["drop_swap_friendly"])
        self.assertFalse(profile["dark_mood"])
        self.assertIn("#PeakTime", profile["my_tags"])
        self.assertIn("#TechHouse", profile["my_tags"])
        self.assertIn("#Instrumental", profile["my_tags"])
        self.assertIn("#CleanIntro", profile["my_tags"])
        self.assertIn("#DropSwap", profile["my_tags"])
        self.assertNotIn("#Dark", profile["my_tags"])

    def test_disambiguate_respects_confidence_threshold(self):
        cands = [
            {"id": 1, "title": "Track", "version": "Radio Edit", "artist": "DJ", "duration_s": 180},
            {"id": 2, "title": "Track", "version": "Extended Mix", "artist": "DJ", "duration_s": 330},
        ]
        meta = {"title": "Track", "artist": "DJ", "duration_ms": 180000}

        # High confidence -> auto-pick
        with mock.patch.object(decisions, "is_configured", return_value=True), mock.patch.object(
            decisions,
            "call_decisions",
            return_value={"answers": {"selected": {"choice": "cand_1", "confidence": 0.86}}},
        ):
            picked = decisions.disambiguate_tidal_candidates(meta, cands, prefer_extended=True)
            self.assertIsNotNone(picked)
            self.assertEqual(picked["id"], 2)

        # Low confidence -> return None (escalate to user)
        with mock.patch.object(decisions, "is_configured", return_value=True), mock.patch.object(
            decisions,
            "call_decisions",
            return_value={"answers": {"selected": {"choice": "cand_1", "confidence": 0.65}}},
        ):
            picked = decisions.disambiguate_tidal_candidates(meta, cands, prefer_extended=True)
            self.assertIsNone(picked)

        # ask_user -> return None
        with mock.patch.object(decisions, "is_configured", return_value=True), mock.patch.object(
            decisions,
            "call_decisions",
            return_value={"answers": {"selected": {"choice": "ask_user", "confidence": 0.99}}},
        ):
            self.assertIsNone(decisions.disambiguate_tidal_candidates(meta, cands))

    def test_rerank_transitions_parses_batched_response(self):
        anchor = {"id": "a", "title": "Anchor", "artist": "Artist A", "camelot": "2A", "tempo": 128}
        cands = [
            {"id": "c1", "title": "Cand 1", "artist": "Artist B", "camelot": "2A", "tempo": 128},
            {"id": "c2", "title": "Cand 2", "artist": "Artist C", "camelot": "3A", "tempo": 126},
        ]
        fake_resp = {
            "answers": {
                "fit_0": {"score": 3.2, "confidence": 0.8},
                "drop_swap_0": {"noul": 0.85, "confidence": 0.85},
                "fit_1": {"score": 1.6, "confidence": 0.7},
                "drop_swap_1": {"noul": 0.2, "confidence": 0.8},
            }
        }
        with mock.patch.object(decisions, "call_decisions", return_value=fake_resp):
            scores = decisions.rerank_transitions(anchor, cands, api_key="test-key")
        self.assertEqual(scores["c1"]["vibe_score"], 0.8)
        self.assertEqual(scores["c1"]["drop_swap_prob"], 0.85)
        self.assertEqual(scores["c2"]["vibe_score"], 0.4)


class TestMatcherExtendedPreference(unittest.TestCase):
    def test_prefer_extended_avoids_duration_penalty(self):
        radio = {"title": "Miracle", "version": "", "artist": "Calvin Harris", "duration_s": 186, "quality": "LOSSLESS"}
        ext = {"title": "Miracle", "version": "Extended Mix", "artist": "Calvin Harris", "duration_s": 330, "quality": "LOSSLESS"}
        meta_default = {"title": "Miracle", "artist": "Calvin Harris", "duration_ms": 186000, "prefer_extended": False}
        meta_ext = {"title": "Miracle", "artist": "Calvin Harris", "duration_ms": 186000, "prefer_extended": True}

        self.assertGreater(
            matcher.score_candidate(radio, meta_default),
            matcher.score_candidate(ext, meta_default),
        )
        self.assertGreater(
            matcher.score_candidate(ext, meta_ext),
            matcher.score_candidate(ext, meta_default),
        )


class TestBridgeNewEndpoints(unittest.TestCase):
    def _make_server(self, tmpdir: str):
        cfg = bridge.BridgeConfig(
            token="",
            local=True,
            port=0,
            download_root=Path(tmpdir),
            db_path=Path(tmpdir) / "jobs.db",
            allowed_origin="https://xpui.app.spotify.com",
        )
        app = bridge.BridgeApp(cfg, start_worker=False)
        server = bridge.ThreadingHTTPServer(("127.0.0.1", 0), bridge.make_handler(app))
        return app, server

    def _request(self, port: int, method: str, path: str, body: dict | None = None):
        import http.client

        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
        headers = {"Host": f"127.0.0.1:{port}"}
        data = None
        if body is not None:
            data = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
            headers["Content-Length"] = str(len(data))
            headers["Origin"] = "https://xpui.app.spotify.com"
        conn.request(method, path, body=data, headers=headers)
        resp = conn.getresponse()
        raw = resp.read().decode("utf-8")
        conn.close()
        return resp.status, json.loads(raw)

    def test_rekordbox_and_decisions_endpoints(self):
        import threading

        with tempfile.TemporaryDirectory() as tmp:
            app, server = self._make_server(tmp)
            t = threading.Thread(target=server.serve_forever, daemon=True)
            t.start()
            port = server.server_address[1]
            try:
                st, health = self._request(port, "GET", "/health")
                self.assertEqual(st, 200)
                self.assertIn("rekordbox_available", health)
                self.assertIn("decisions_available", health)

                st, rb = self._request(port, "GET", "/rekordbox/status")
                self.assertEqual(st, 200)
                self.assertIn("track_count", rb)

                xml = '<?xml version="1.0"?><DJ_PLAYLISTS Version="1.0.0"></DJ_PLAYLISTS>'
                st, wres = self._request(port, "POST", "/rekordbox/xml", {"xml": xml})
                self.assertEqual(st, 200)
                self.assertTrue(wres["ok"])
                self.assertTrue(Path(wres["path"]).is_file())

                with mock.patch.object(decisions, "is_configured", return_value=False):
                    st, err = self._request(
                        port, "POST", "/decisions/rerank", {"anchor": {}, "candidates": []}
                    )
                    self.assertEqual(st, 503)

                with mock.patch.object(decisions, "is_configured", return_value=True), mock.patch.object(
                    decisions,
                    "rerank_transitions",
                    return_value={"c1": {"vibe_score": 0.9, "drop_swap_prob": 0.8, "confidence": 0.85}},
                ):
                    st, res = self._request(
                        port,
                        "POST",
                        "/decisions/rerank",
                        {"anchor": {"id": "a"}, "candidates": [{"id": "c1"}]},
                    )
                    self.assertEqual(st, 200)
                    self.assertEqual(res["scores"]["c1"]["vibe_score"], 0.9)
            finally:
                server.shutdown()
                server.server_close()
                app.close()


if __name__ == "__main__":
    unittest.main()
