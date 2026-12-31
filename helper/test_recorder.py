#!/usr/bin/env python3
"""Unit tests for helper/recorder.py and /record/* endpoints in helper/bridge.py."""

from __future__ import annotations

import json
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

HELPER_DIR = Path(__file__).resolve().parent
if str(HELPER_DIR) not in sys.path:
    sys.path.insert(0, str(HELPER_DIR))

import bridge  # noqa: E402
import recorder  # noqa: E402


class TestRecorderHelpers(unittest.TestCase):
    def test_clamp_even_rect(self):
        r = recorder.clamp_even_rect({"x": -10, "y": 15.6, "width": 1001, "height": 503})
        self.assertEqual(r["x"], 0)
        self.assertEqual(r["y"], 16)
        self.assertEqual(r["width"], 1000)
        self.assertEqual(r["height"], 502)

    def test_recorder_available_requires_windows_capture_and_loopback(self):
        with mock.patch.object(recorder.matcher, "find_ffmpeg", return_value="/usr/bin/ffmpeg"):
            with mock.patch.object(recorder.os, "name", "posix"):
                self.assertFalse(recorder.recorder_available())
            with mock.patch.object(recorder.os, "name", "nt"), \
                    mock.patch.object(recorder, "pyaudiowpatch_available", return_value=False):
                self.assertFalse(recorder.recorder_available())
            with mock.patch.object(recorder.os, "name", "nt"), \
                    mock.patch.object(recorder, "pyaudiowpatch_available", return_value=True):
                self.assertTrue(recorder.recorder_available())

    @unittest.skipUnless(recorder.pillow_available(), "Pillow is an optional recorder dependency")
    def test_render_story_card_assets_has_transparent_waveform_cutout(self):
        from PIL import Image

        meta = {
            "trackA": {"title": "Stay up till the Mornin'", "artist": "Will Sparks, Luciana", "bpm": "128", "key": "5B"},
            "trackB": {"title": "Drugs From Amsterdam", "artist": "Mau P", "bpm": "125", "key": "5B"},
            "preset": "Slam",
            "bars": "8 bars",
            "details": "Volume: Center cut · Beatmatching ON",
            "start_ms": 65000,
            "end_ms": 81000,
        }
        with tempfile.TemporaryDirectory() as tmp:
            bg_p = Path(tmp) / "bg.png"
            ov_p = Path(tmp) / "ov.png"
            recorder.render_story_card_assets(meta, bg_p, ov_p)
            self.assertTrue(bg_p.is_file())
            self.assertTrue(ov_p.is_file())

            with Image.open(bg_p) as bg:
                self.assertEqual(bg.size, (1080, 1920))
            with Image.open(ov_p) as ov:
                self.assertEqual(ov.size, (1080, 1920))
                self.assertEqual(ov.mode, "RGBA")
                # Center of waveform window MUST be fully transparent.
                cx = recorder.WAVE_X + recorder.WAVE_W // 2
                cy = recorder.WAVE_Y + recorder.WAVE_H // 2
                self.assertEqual(ov.getpixel((cx, cy))[3], 0)
                # Track A artwork region must be opaque.
                self.assertGreater(ov.getpixel((100, 436))[3], 150)

    @unittest.skipUnless(recorder.pillow_available(), "Pillow is an optional recorder dependency")
    def test_render_story_card_skips_bars_pill_when_native_captured(self):
        from PIL import Image

        meta = {
            "trackA": {"title": "Track A", "artist": "Artist A", "bpm": "128", "key": "5B"},
            "trackB": {"title": "Track B", "artist": "Artist B", "bpm": "125", "key": "5B"},
            "preset": "Slam",
            "bars": "8 bars",
            "details": "Volume: Center cut",
            "native_bars_captured": True,
            "start_ms": 65000,
            "end_ms": 12000,
        }
        with tempfile.TemporaryDirectory() as tmp:
            bg_p = Path(tmp) / "bg.png"
            ov_p = Path(tmp) / "ov.png"
            recorder.render_story_card_assets(meta, bg_p, ov_p)
            with Image.open(ov_p) as ov:
                center_bottom_a = ov.getpixel((recorder.STORY_W // 2, recorder.WAVE_Y + recorder.WAVE_H - 1))[3]
                self.assertLessEqual(center_bottom_a, 240)
                below_a = ov.getpixel((recorder.STORY_W // 2, recorder.WAVE_Y + recorder.WAVE_H + 10))[3]
                self.assertLessEqual(below_a, 24)

    def test_silence_gap_padding_and_fit_playhead_line(self):
        self.assertEqual(recorder._compute_silence_gap_frames(1.01, 0.0, 47000, 1024, 48000), 0)
        gap = recorder._compute_silence_gap_frames(2.0, 0.0, 48000, 1024, 48000)
        self.assertEqual(gap, 48000 - 1024)

        pts = [(float(i), 0.10 + 0.08 * i) for i in range(11)]
        fit = recorder._fit_playhead_line(pts)
        self.assertIsNotNone(fit)
        a, b = fit  # type: ignore[misc]
        self.assertAlmostEqual(a, 0.10, places=4)
        self.assertAlmostEqual(b, 0.08, places=4)

        self.assertIsNone(recorder._fit_playhead_line([(0.0, 0.2), (1.0, 0.4)]))
        self.assertIsNone(recorder._fit_playhead_line([(float(i), 0.5) for i in range(5)]))

        with tempfile.TemporaryDirectory() as tmp:
            cap = recorder._WasapiLoopbackCapture(Path(tmp) / "a.wav")
            cap._frames_written = 1234
            cap.arm(42.5)
            self.assertEqual(cap._sync_t0, 42.5)
            self.assertEqual(cap._frames_written, 0)

    def test_harmonic_fit_badge(self):
        self.assertEqual(recorder._harmonic_fit_badge("5B", "5B"), ("5B → 5B · Same key", True))
        self.assertEqual(recorder._harmonic_fit_badge("5B", "6B"), ("5B → 6B · +1 Energy", True))
        self.assertEqual(recorder._harmonic_fit_badge("5B", "5A"), ("5B → 5A · Relative key", True))
        self.assertEqual(recorder._harmonic_fit_badge("5B", "7B"), ("5B → 7B · +2 Boost", True))
        self.assertEqual(recorder._harmonic_fit_badge("", "5B"), ("", False))

    @unittest.skipUnless(recorder.pillow_available(), "Pillow is an optional recorder dependency")
    def test_draw_diaton_icon(self):
        icon = recorder._draw_diaton_icon(72)
        self.assertEqual(icon.size, (72, 72))
        self.assertEqual(icon.mode, "RGBA")
        px = icon.getpixel((15, 28))
        self.assertGreater(px[3], 200)
        self.assertGreater(max(px[0], px[1], px[2]), 150)

    def test_key_colors_match_ts_tokens(self):
        import re
        import story_design

        tokens_ts = (HELPER_DIR.parent / "src" / "ui" / "tokens.ts").read_text(encoding="utf-8")
        pairs = dict(re.findall(r"'(\d+[AB])':\s*'(#(?:[0-9a-fA-F]{6}))'", tokens_ts))
        self.assertEqual(len(pairs), 24)
        for code, hx in pairs.items():
            self.assertEqual(
                story_design.KEY_COLORS.get(code, "").lower(),
                hx.lower(),
                f"Camelot color mismatch for {code}",
            )

    @unittest.skipUnless(recorder.pillow_available(), "Pillow is an optional recorder dependency")
    def test_optical_pill_centering(self):
        from PIL import Image, ImageDraw
        import story_design

        # The fallback font on Linux makes this label wider than a 400px crop.
        img = Image.new("RGBA", (recorder.STORY_W, 120), (0, 0, 0, 0))
        draw = ImageDraw.Draw(img)
        font = story_design.load_font(28, bold=True)
        cy = 60
        box = story_design.draw_pill(
            draw,
            40,
            cy,
            60,
            "5B → 5B · Same key",
            font,
            fill=(255, 255, 255, 255),
            text_fill=(10, 10, 12, 255),
            dot_color=(30, 215, 96, 255),
            dot_size=10,
            dot_gap=12,
            pad_x=24,
        )
        self.assertLess(box[2], img.width)
        self.assertLess(box[3], img.height)
        green_ys = [
            y
            for y in range(box[1], box[3])
            for x in range(box[0], box[2])
            if img.getpixel((x, y))[1] > 180 and img.getpixel((x, y))[0] < 80
        ]
        dark_ys = [
            y
            for y in range(box[1], box[3])
            for x in range(box[0], box[2])
            if img.getpixel((x, y))[3] > 200 and max(img.getpixel((x, y))[:3]) < 60
        ]
        self.assertTrue(green_ys and dark_ys)
        dot_mid = (min(green_ys) + max(green_ys)) / 2.0
        text_mid = (min(dark_ys) + max(dark_ys)) / 2.0
        self.assertLessEqual(abs(dot_mid - cy), 1.5)
        self.assertLessEqual(abs(text_mid - cy), 1.5)


class TestRecordBridgeRoutes(unittest.TestCase):
    def _req(self, port: int, method: str, path: str, body: dict | None = None):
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

    def test_record_status_start_stop(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg = bridge.BridgeConfig(
                token="",
                local=True,
                port=0,
                download_root=Path(tmp),
                db_path=Path(tmp) / "jobs.db",
                allowed_origin="https://xpui.app.spotify.com",
            )
            app = bridge.BridgeApp(cfg, start_worker=False)
            server = bridge.ThreadingHTTPServer(("127.0.0.1", 0), bridge.make_handler(app))
            t = threading.Thread(target=server.serve_forever, daemon=True)
            t.start()
            port = server.server_address[1]
            fake_rec = recorder.TransitionRecorder(download_root=Path(tmp))
            try:
                with mock.patch.object(recorder, "get_recorder", return_value=fake_rec):
                    st, h = self._req(port, "GET", "/health")
                    self.assertEqual(st, 200)
                    self.assertIn("recorder_available", h)

                    st, s = self._req(port, "GET", "/record/status")
                    self.assertEqual(st, 200)
                    self.assertEqual(s["state"], "idle")

                    with mock.patch.object(fake_rec, "start", return_value={"state": "recording", "layout": "story"}):
                        st, started = self._req(port, "POST", "/record/start", {"layout": "story", "rect": {"x": 0, "y": 0, "width": 800, "height": 400}})
                        self.assertEqual(st, 200)
                        self.assertEqual(started["state"], "recording")

                    with mock.patch.object(fake_rec, "stop", return_value={"state": "idle", "file": str(Path(tmp) / "Clips" / "x.mp4"), "layout": "story"}):
                        st, stopped = self._req(port, "POST", "/record/stop", {"end_ms": 80000})
                        self.assertEqual(st, 200)
                        self.assertEqual(stopped["state"], "idle")
            finally:
                server.shutdown()
                server.server_close()
                app.close()

    def test_live_job_progress_and_none_stderr_safety(self):
        started_evt = threading.Event()
        release_evt = threading.Event()

        def slow_proc(url: str, *, progress_cb=None, **kwargs):
            if progress_cb is not None:
                progress_cb(
                    {
                        "stage": "downloading",
                        "progress": 42,
                        "bytes_done": 14_680_064,
                        "bytes_total": 34_603_008,
                    }
                )
            started_evt.set()
            release_evt.wait(timeout=3.0)
            out_file = Path(kwargs["download_root"]) / "Test [1].flac"
            out_file.write_bytes(b"fLaC")
            return {"status": "downloaded", "file": str(out_file), "format": "flac"}

        with tempfile.TemporaryDirectory() as tmp:
            cfg = bridge.BridgeConfig(
                token="",
                local=True,
                port=0,
                download_root=Path(tmp),
                db_path=Path(tmp) / "jobs.db",
                allowed_origin="https://xpui.app.spotify.com",
            )
            app = bridge.BridgeApp(cfg, processor=slow_proc, start_worker=True)
            handler_cls = bridge.make_handler(app)
            server = bridge.ThreadingHTTPServer(("127.0.0.1", 0), handler_cls)
            t = threading.Thread(target=server.serve_forever, daemon=True)
            t.start()
            port = server.server_address[1]
            try:
                # Verify pythonw.exe safety when sys.stderr is None on a logged POST route.
                with mock.patch.object(bridge.sys, "stderr", None):
                    st, queued = self._req(
                        port,
                        "POST",
                        "/jobs",
                        {"url": "https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT"},
                    )
                self.assertEqual(st, 202)
                job_id = queued["id"]
                self.assertTrue(started_evt.wait(timeout=2.0))

                st, running = self._req(port, "GET", f"/jobs/{job_id}")
                self.assertEqual(st, 200)
                self.assertEqual(running["status"], "running")
                self.assertEqual(running["stage"], "downloading")
                self.assertEqual(running["progress"], 42)
                self.assertEqual(running["bytes_done"], 14_680_064)
                self.assertEqual(running["bytes_total"], 34_603_008)

                release_evt.set()
                for _ in range(40):
                    _, done = self._req(port, "GET", f"/jobs/{job_id}")
                    if done["status"] == "downloaded":
                        break
                    threading.Event().wait(0.02)
                self.assertEqual(done["status"], "downloaded")
                self.assertEqual(done["progress"], 100)
                self.assertNotIn("bytes_done", done)
            finally:
                release_evt.set()
                server.shutdown()
                server.server_close()
                app.close()


if __name__ == "__main__":
    unittest.main()
