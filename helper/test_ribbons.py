"""Exercise the offline exporter with generated stills and a single calibration pulse."""

from __future__ import annotations

import io
import json
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from PIL import Image

HELPER_DIR = Path(__file__).resolve().parent
if str(HELPER_DIR) not in sys.path:
    sys.path.insert(0, str(HELPER_DIR))

import recorder
from test_bridge import SPOTIFY_ORIGIN, TEST_TOKEN, BridgeServerFixture


def packet(audio=False, width=1080):
    buf = io.BytesIO()
    Image.new("RGB", (width, 1920), (64, 22, 116)).save(buf, "JPEG")
    jpg = buf.getvalue()
    data = {
        "format": "ribbons-1",
        "from": "Blue",
        "to": "Gold",
        "audio": audio,
        "sizes": [len(jpg)] * 240,
    }
    pcm = bytearray(4 * 48000 * 4 if audio else 0)
    if audio:
        struct.pack_into("<hh", pcm, 2 * 48000 * 4, 26000, 26000)
    return json.dumps(data).encode() + b"\n" + pcm + jpg * 240


def batch(total, offset, session="", *, with_audio=False):
    header, frames = packet().split(b"\n", 1)
    info = json.loads(header)
    info.update(format="ribbons-2", total=total, offset=offset, session=session)
    info["sizes"] = info["sizes"][: total - offset]
    audio = bytearray()
    if with_audio and offset == 0:
        info["audio"] = True
        audio = bytearray(total * 800 * 4)
        struct.pack_into("<hh", audio, (4 * 48000 + 32) * 4, 26000, 26000)
    data = json.dumps(info).encode() + b"\n" + audio + frames[: sum(info["sizes"])]
    return io.BytesIO(data), len(data)


class RibbonTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def test_local_only_and_bounded(self):
        for local in [True, False]:
            fixture = BridgeServerFixture(
                self.root, token="" if local else TEST_TOKEN, local=local, start_worker=False
            )
            try:

                def post(headers, fixture=fixture, local=local):
                    return fixture.request(
                        "POST", "/record/ribbons", headers=headers, body=b"{}", auth=not local
                    )[0]

                headers = {"Content-Type": "application/octet-stream", "Origin": SPOTIFY_ORIGIN}
                if local:
                    self.assertEqual(post({**headers, "Origin": "https://untrusted.invalid"}), 401)
                    self.assertEqual(post({**headers, "Content-Type": "text/plain"}), 415)
                    self.assertEqual(
                        post({**headers, "Content-Length": str(recorder.MAX_STORY_BYTES + 1)}), 413
                    )
                    self.assertEqual(post(headers), 400)
                else:
                    self.assertEqual(post(headers), 404)
            finally:
                fixture.close()

    @patch("recorder.matcher.find_ffmpeg", return_value="ffmpeg")
    def test_batches_are_ordered_bounded_and_released_on_cancel(self, _find):
        with self.assertRaises(ValueError):
            recorder.export_ribbons(*batch(7201, 0), self.root)
        with patch("recorder._encode_story") as encode:
            part = recorder.export_ribbons(*batch(7200, 0), self.root)
            token = part["session"]
            self.addCleanup(recorder.cancel_story, token)
            self.assertEqual(part["received"], 240)
            with self.assertRaises(ValueError):
                recorder.export_ribbons(*batch(7200, 480, token), self.root)
            self.assertFalse(recorder.cancel_story("wrong"))
            next_part = recorder.export_ribbons(*batch(7200, 240, token), self.root)
            self.assertEqual(next_part["received"], 480)
            self.assertFalse(recorder.cancel_story(token, 240))
            self.assertTrue(recorder.cancel_story(token))
            self.assertEqual(encode.call_count, 2)
        self.assertEqual(list((self.root / "Clips").iterdir()), [])

    @unittest.skipUnless(
        shutil.which("ffmpeg") and shutil.which("ffprobe"), "requires FFmpeg and FFprobe"
    )
    def test_real_segments_have_continuous_video_and_audio_at_join(self):
        first = recorder.export_ribbons(*batch(300, 0, with_audio=True), self.root)
        self.addCleanup(recorder.cancel_story, first["session"])
        last = recorder.export_ribbons(*batch(300, 240, first["session"]), self.root)
        output = last["file"]
        self.assertTrue(last["audio"])
        self.assertEqual(last["frames"], 300)
        packets = json.loads(
            subprocess.check_output(
                [
                    "ffprobe",
                    "-v",
                    "error",
                    "-select_streams",
                    "v:0",
                    "-show_entries",
                    "packet=pts_time",
                    "-of",
                    "json",
                    output,
                ]
            )
        )["packets"]
        times = sorted(float(item["pts_time"]) for item in packets)
        self.assertEqual(len(times), 300)
        self.assertTrue(all(abs(t - i / 60) < 0.000001 for i, t in enumerate(times)))
        samples = subprocess.check_output(
            ["ffmpeg", "-v", "error", "-i", output, "-map", "0:a:0", "-ac", "1", "-f", "s16le", "-"]
        )
        peak = max(enumerate(struct.iter_unpack("<h", samples)), key=lambda item: abs(item[1][0]))
        self.assertLess(abs(peak[0] - (4 * 48000 + 32)), 800)
        self.assertGreater(abs(peak[1][0]), 1000)
        self.assertEqual(list((self.root / "Clips").iterdir()), [Path(output)])

    @patch("recorder.matcher.find_ffmpeg", return_value="ffmpeg")
    def test_story_uses_existing_clips_and_reveal_without_capture(self, _find):
        revealed = []
        fixture = BridgeServerFixture(
            self.root,
            token="",
            local=True,
            start_worker=False,
            reveal_fn=lambda path: revealed.append(path) or True,
        )
        self.addCleanup(fixture.close)
        origin = {"Origin": SPOTIFY_ORIGIN}

        def encode(args, **_kwargs):
            Path(args[-1]).write_bytes(b"test MP4")
            return (0, "")

        with (
            patch("recorder.get_recorder", side_effect=AssertionError("capture not needed")),
            patch("recorder._run_ffmpeg_encode", side_effect=encode),
        ):
            code, _, body = fixture.request(
                "POST",
                "/record/ribbons",
                body=packet(audio=True),
                auth=False,
                headers={**origin, "Content-Type": "application/octet-stream"},
            )
            self.assertEqual(code, 200, body)
            result = json.loads(body)
            target = Path(result["file"])
            self.assertTrue(result["audio"])
            self.assertEqual(result["frames"], 240)
            self.assertEqual(target.parent, (fixture.download_root / "Clips").resolve())
            self.assertEqual(target.read_bytes(), b"test MP4")
            code, _, body = fixture.request(
                "POST", "/record/reveal", headers=origin, auth=False, body={"file": str(target)}
            )
            self.assertEqual(code, 200)
            self.assertTrue(json.loads(body)["revealed"])
            self.assertEqual(revealed, [target])

    @patch("recorder.matcher.find_ffmpeg", return_value="ffmpeg")
    def test_refuses_bad_frames_and_cleans_temp_files(self, _find):
        bad = packet(width=80)
        with self.assertRaises(ValueError):
            recorder.export_ribbons(io.BytesIO(bad), len(bad), self.root)
        good = packet()
        with recorder._STORY_LOCK, self.assertRaisesRegex(RuntimeError, "already exporting"):
            recorder.export_ribbons(io.BytesIO(good), len(good), self.root)
        with self.assertRaises(ValueError):
            recorder.export_ribbons(io.BytesIO(good[:-1]), len(good), self.root)
        with (
            patch("recorder._run_ffmpeg_encode", return_value=(1, "encode failed")),
            self.assertRaises(RuntimeError),
        ):
            recorder.export_ribbons(io.BytesIO(good), len(good), self.root)
        self.assertEqual(list((self.root / "Clips").iterdir()), [])

    @unittest.skipUnless(
        shutil.which("ffmpeg") and shutil.which("ffprobe"), "requires FFmpeg and FFprobe"
    )
    def test_real_mp4_streams_and_pulse_timing(self):
        for audio in [False, True]:
            data = packet(audio)
            result = recorder.export_ribbons(io.BytesIO(data), len(data), self.root)
            output = result["file"]
            streams = json.loads(
                subprocess.check_output(
                    ["ffprobe", "-v", "error", "-show_streams", "-of", "json", output]
                )
            )["streams"]
            video = streams[0]
            self.assertEqual(
                (video["width"], video["height"], video["r_frame_rate"], video["nb_frames"]),
                (1080, 1920, "60/1", "240"),
            )
            self.assertEqual(
                [s["codec_name"] for s in streams], ["h264", "aac"] if audio else ["h264"]
            )
            if audio:
                pcm = subprocess.check_output(
                    [
                        "ffmpeg",
                        "-v",
                        "error",
                        "-i",
                        output,
                        "-map",
                        "0:a:0",
                        "-ac",
                        "1",
                        "-f",
                        "s16le",
                        "-",
                    ]
                )
                peak = max(
                    enumerate(struct.iter_unpack("<h", pcm)), key=lambda item: abs(item[1][0])
                )
                self.assertLess(abs(peak[0] - 96000), 800)
                self.assertGreater(abs(peak[1][0]), 1000)
