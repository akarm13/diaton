#!/usr/bin/env python3
"""Regression tests for all v2.3.1 code review security, functional, and performance fixes."""

from __future__ import annotations

import argparse
import base64
import http.client
import json
import os
import subprocess
import sys
import tempfile
import threading
import typing
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

HELPER_DIR = Path(__file__).resolve().parent
if str(HELPER_DIR) not in sys.path:
    sys.path.insert(0, str(HELPER_DIR))

import bridge  # noqa: E402
import decisions  # noqa: E402
import diaton_helper  # noqa: E402
import matcher  # noqa: E402
import recorder  # noqa: E402
import rekordbox  # noqa: E402
import story_design  # noqa: E402


def _http_request(
    port: int,
    method: str,
    path: str,
    *,
    body: dict | None = None,
    headers: dict[str, str] | None = None,
) -> tuple[int, dict]:
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    req_headers = {"Host": f"127.0.0.1:{port}"}
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        req_headers["Content-Type"] = "application/json"
        req_headers["Content-Length"] = str(len(data))
    if headers:
        req_headers.update(headers)
    conn.request(method, path, body=data, headers=req_headers)
    resp = conn.getresponse()
    raw = resp.read().decode("utf-8")
    conn.close()
    return resp.status, json.loads(raw)


class TestSecurityFixes(unittest.TestCase):
    def test_decisions_profile_confines_paths_on_local_and_remote_bridges(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            downloads = root / "downloads"
            downloads.mkdir()
            in_root_audio = downloads / "track.flac"
            in_root_audio.write_bytes(b"fLaC")
            in_root_xml = downloads / "rekordbox.xml"
            in_root_xml.write_text("<DJ_PLAYLISTS/>", encoding="utf-8")

            rb_dir = root / "rekordbox_tracks"
            rb_dir.mkdir()
            rb_audio = rb_dir / "club.aiff"
            rb_audio.write_bytes(b"FORM")

            secret_outside = root / "secret.flac"
            secret_outside.write_bytes(b"SECRET")

            # Local bridge: allows download_root audio and Rekordbox-indexed audio, rejects outside & non-audio.
            local_cfg = bridge.BridgeConfig(
                token="",
                local=True,
                port=0,
                download_root=downloads,
                db_path=root / "local.db",
                allowed_origin="https://xpui.app.spotify.com",
            )
            local_app = bridge.BridgeApp(local_cfg, start_worker=False)
            local_srv = bridge.ThreadingHTTPServer(("127.0.0.1", 0), bridge.make_handler(local_app))
            t_local = threading.Thread(target=local_srv.serve_forever, daemon=True)
            t_local.start()
            local_port = local_srv.server_address[1]

            # Remote bridge: allows ONLY download_root audio; rejects Rekordbox paths and outside paths.
            remote_cfg = bridge.BridgeConfig(
                token="secret-tok",
                local=False,
                port=0,
                download_root=downloads,
                db_path=root / "remote.db",
                allowed_origin="https://xpui.app.spotify.com",
            )
            remote_app = bridge.BridgeApp(remote_cfg, start_worker=False)
            remote_srv = bridge.ThreadingHTTPServer(("127.0.0.1", 0), bridge.make_handler(remote_app))
            t_remote = threading.Thread(target=remote_srv.serve_forever, daemon=True)
            t_remote.start()
            remote_port = remote_srv.server_address[1]

            fake_profile = {"subgenre": "tech_house", "club_energy_stars": 4}
            fake_rb_lib = rekordbox.RekordboxLibrary(
                db_path=root / "master.db",
                xml_path=downloads / "rekordbox.xml",
                db_factory=lambda _p: SimpleNamespace(
                    get_content=lambda: [
                        SimpleNamespace(
                            FolderPath=str(rb_audio),
                            Title="Club Track",
                            ArtistName="DJ",
                            BPM=12800,
                            KeyName="8A",
                            Rating=4,
                            GenreName="Tech House",
                            ColorName="",
                            Commnt="#PeakTime",
                            ISRC="",
                        )
                    ],
                    close=lambda: None,
                ),
            )

            try:
                origin_hdr = {"Origin": "https://xpui.app.spotify.com"}
                auth_hdr = {"Authorization": "Bearer secret-tok", "Origin": "https://xpui.app.spotify.com"}
                with mock.patch.object(decisions, "is_configured", return_value=True), \
                        mock.patch.object(decisions, "profile_audio", return_value=fake_profile) as prof_mock, \
                        mock.patch.object(rekordbox, "get_library", return_value=fake_rb_lib):
                    # 1. Arbitrary outside file rejected on local AND remote.
                    st, _ = _http_request(
                        local_port, "POST", "/decisions/profile",
                        body={"path": str(secret_outside)}, headers=origin_hdr,
                    )
                    self.assertEqual(st, 404)
                    st, _ = _http_request(
                        remote_port, "POST", "/decisions/profile",
                        body={"path": str(secret_outside)}, headers=auth_hdr,
                    )
                    self.assertEqual(st, 404)

                    # 2. Non-audio file inside download_root rejected.
                    st, _ = _http_request(
                        local_port, "POST", "/decisions/profile",
                        body={"path": str(in_root_xml)}, headers=origin_hdr,
                    )
                    self.assertEqual(st, 404)
                    self.assertEqual(prof_mock.call_count, 0)

                    # 3. Rekordbox-indexed audio allowed on local bridge, rejected on remote bridge.
                    st, body = _http_request(
                        local_port, "POST", "/decisions/profile",
                        body={"path": str(rb_audio)}, headers=origin_hdr,
                    )
                    self.assertEqual(st, 200)
                    self.assertEqual(body["profile"]["subgenre"], "tech_house")

                    st, _ = _http_request(
                        remote_port, "POST", "/decisions/profile",
                        body={"path": str(rb_audio)}, headers=auth_hdr,
                    )
                    self.assertEqual(st, 404)

                    # 4. Audio inside download_root allowed on remote bridge.
                    st, body = _http_request(
                        remote_port, "POST", "/decisions/profile",
                        body={"path": str(in_root_audio)}, headers=auth_hdr,
                    )
                    self.assertEqual(st, 200)
                    self.assertEqual(body["profile"]["club_energy_stars"], 4)

                    # 5. Remote bridge blocks /rekordbox/* routes with 404.
                    st, _ = _http_request(remote_port, "GET", "/rekordbox/status", headers=auth_hdr)
                    self.assertEqual(st, 404)
                    st, _ = _http_request(
                        remote_port, "POST", "/rekordbox/match",
                        body={"tracks": []}, headers=auth_hdr,
                    )
                    self.assertEqual(st, 404)
                    st, _ = _http_request(
                        remote_port, "POST", "/rekordbox/xml",
                        body={"xml": "<DJ_PLAYLISTS/>"}, headers=auth_hdr,
                    )
                    self.assertEqual(st, 404)
            finally:
                local_srv.shutdown()
                local_srv.server_close()
                local_app.close()
                remote_srv.shutdown()
                remote_srv.server_close()
                remote_app.close()

    def test_ipv6_host_validation_rejects_trailing_garbage(self) -> None:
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
            srv = bridge.ThreadingHTTPServer(("127.0.0.1", 0), bridge.make_handler(app))
            t = threading.Thread(target=srv.serve_forever, daemon=True)
            t.start()
            port = srv.server_address[1]
            try:
                for bad_host in ("[::1]evil.test", "[::1]:abc", "127.0.0.1:evil", "[::2]:8787"):
                    st, _ = _http_request(port, "GET", "/health", headers={"Host": bad_host})
                    self.assertEqual(st, 401, f"expected 401 for Host={bad_host!r}")
                for good_host in ("[::1]", "[::1]:8787", "127.0.0.1:8787", "localhost"):
                    st, _ = _http_request(port, "GET", "/health", headers={"Host": good_host})
                    self.assertEqual(st, 200, f"expected 200 for Host={good_host!r}")
            finally:
                srv.shutdown()
                srv.server_close()
                app.close()

    def test_cover_url_allowlist_blocks_ssrf_and_unsafe_schemes(self) -> None:
        self.assertTrue(story_design._is_allowed_cover_url("https://i.scdn.co/image/abc123"))
        self.assertTrue(story_design._is_allowed_cover_url("https://mosaic.scdn.co/640/abc"))
        self.assertTrue(story_design._is_allowed_cover_url("https://image-cdn-ak.spotifycdn.com/image/abc"))
        self.assertTrue(story_design._is_allowed_cover_url("https://resources.tidal.com/images/a/b/640x640.jpg"))

        for bad in (
            "http://i.scdn.co/image/abc",
            "https://127.0.0.1/secret",
            "https://169.254.169.254/latest/meta-data",
            "https://evil.com/i.scdn.co",
            "https://i.scdn.co.evil.com/image/abc",
            "https://user:pass@i.scdn.co/image/abc",
            "https://i.scdn.co:8443/image/abc",
            "file:///etc/passwd",
        ):
            self.assertFalse(story_design._is_allowed_cover_url(bad), f"must reject {bad}")

        # Malformed spotify:image hash rejected without issuing any network call.
        with mock.patch.object(story_design.urllib.request, "build_opener") as opener_mock:
            self.assertIsNone(story_design.fetch_cover_image("spotify:image:../../etc/passwd"))
            self.assertIsNone(story_design.fetch_cover_image("http://127.0.0.1:8787/health"))
            self.assertEqual(opener_mock.call_count, 0)

    def test_windows_startup_script_escapes_quotes_and_rejects_newlines(self) -> None:
        script = diaton_helper.windows_startup_script(
            [r'C:\Python\pythonw.exe', "-m", "diaton_helper", "run", "--dir", r'C:\Music\DJ "A"']
        )
        self.assertIn(r'""C:\Music\DJ \""A\""""', script)
        # Ensure the VBS line still has balanced quotes and a single statement line.
        self.assertEqual(len(script.strip().splitlines()), 1)

        with self.assertRaises(ValueError):
            diaton_helper.windows_startup_script(["pythonw.exe", "bad\r\nMsgBox 1"])
        with self.assertRaises(ValueError):
            diaton_helper.windows_startup_script(["pythonw.exe", "bad\x00arg"])


class TestFunctionalAndPerformanceFixes(unittest.TestCase):
    def test_local_cmd_run_disables_job_ttl_so_history_persists(self) -> None:
        captured: list[bridge.BridgeConfig] = []

        class _DummyServer:
            def serve_forever(self):
                raise KeyboardInterrupt()

            def server_close(self):
                pass

        class _DummyApp:
            def close(self):
                pass

        def fake_create_server(cfg, host="127.0.0.1"):
            captured.append(cfg)
            return _DummyServer(), _DummyApp()

        with tempfile.TemporaryDirectory() as tmp:
            args = argparse.Namespace(dir=tmp, port=8787)
            with mock.patch.object(diaton_helper, "data_dir", return_value=Path(tmp)), \
                    mock.patch.object(bridge, "create_server", side_effect=fake_create_server):
                rc = diaton_helper.cmd_run(args)
        self.assertEqual(rc, 0)
        self.assertEqual(len(captured), 1)
        self.assertEqual(captured[0].job_ttl_seconds, 0)
        self.assertEqual(captured[0].max_disk_gb, 0)
        self.assertEqual(captured[0].file_ttl_hours, 0)

    def test_prefer_extended_upgrades_even_when_isrc_matches_radio_edit(self) -> None:
        radio_raw = {
            "id": 1001,
            "title": "Miracle",
            "version": None,
            "artist": {"name": "Calvin Harris"},
            "artists": [{"name": "Calvin Harris"}],
            "album": {"title": "Miracle"},
            "duration": 186,
            "isrc": "GBARL2300123",
            "audioQuality": "LOSSLESS",
        }
        extended_raw = {
            "id": 2002,
            "title": "Miracle",
            "version": "Extended Mix",
            "artist": {"name": "Calvin Harris"},
            "artists": [{"name": "Calvin Harris"}],
            "album": {"title": "Miracle (Extended Mix)"},
            "duration": 330,
            "isrc": "GBARL2300999",
            "audioQuality": "LOSSLESS",
        }
        unrelated_remix = {
            "id": 3003,
            "title": "Miracle",
            "version": "Someone Else Extended Remix",
            "artist": {"name": "Calvin Harris"},
            "artists": [{"name": "Calvin Harris"}],
            "album": {"title": "Miracle Remixes"},
            "duration": 340,
            "isrc": "GBARL2300888",
            "audioQuality": "LOSSLESS",
        }

        class _FakeClient:
            def __init__(self, search_results):
                self.search_calls: list[str] = []
                self._search_results = search_results

            def search_by_isrc(self, isrc: str):
                return [radio_raw]

            def search_tracks(self, query: str):
                self.search_calls.append(query)
                return list(self._search_results)

        meta = {
            "title": "Miracle (Radio Edit)",
            "artist": "Calvin Harris",
            "duration_ms": 186_000,
            "isrc": "GBARL2300123",
            "prefer_extended": True,
        }

        with tempfile.TemporaryDirectory() as tmp:
            fake_out = Path(tmp) / "Calvin Harris - Miracle (Extended Mix) [2002].flac"
            fake_out.write_bytes(b"fLaC")

            # 1. With Extended Mix available -> upgrades past ISRC Radio Edit.
            client = _FakeClient([radio_raw, extended_raw, unrelated_remix])
            with mock.patch.object(matcher, "download_with_tiddl", return_value=(fake_out, False)) as dl_mock, \
                    mock.patch.object(matcher, "probe_audio", return_value={}), \
                    mock.patch.object(matcher, "tag_audio_file", return_value={"tagged": True}):
                res = matcher.process_download(
                    "https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT",
                    metadata=meta,
                    download_root=Path(tmp),
                    tidal_client=client,
                )
            self.assertEqual(res["status"], "downloaded")
            self.assertEqual(res["match_method"], "extended_upgrade")
            self.assertEqual(dl_mock.call_args.args[0], 2002)
            self.assertEqual(len(client.search_calls), 1)

            # 2. When only a remix exists (no Extended Mix of original) -> falls back safely to ISRC Radio Edit.
            client2 = _FakeClient([radio_raw, unrelated_remix])
            with mock.patch.object(matcher, "download_with_tiddl", return_value=(fake_out, False)) as dl_mock2, \
                    mock.patch.object(matcher, "probe_audio", return_value={}), \
                    mock.patch.object(matcher, "tag_audio_file", return_value={"tagged": True}):
                res2 = matcher.process_download(
                    "https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT",
                    metadata=meta,
                    download_root=Path(tmp),
                    tidal_client=client2,
                )
            self.assertEqual(res2["status"], "downloaded")
            self.assertEqual(res2["match_method"], "isrc")
            self.assertEqual(dl_mock2.call_args.args[0], 1001)

    def test_jobs_list_batches_profile_queries_and_supports_include_profiles_zero(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            cfg = bridge.BridgeConfig(
                token="",
                local=True,
                port=0,
                download_root=root,
                db_path=root / "jobs.db",
                allowed_origin="https://xpui.app.spotify.com",
            )
            app = bridge.BridgeApp(cfg, start_worker=False)
            for i in range(5):
                url = f"https://open.spotify.com/track/{i:022d}"
                f = root / f"track_{i}.flac"
                f.write_bytes(b"fLaC")
                job, _, _ = app.store.create_or_reuse(url)
                assert job is not None
                app.store.update(job["id"], status="downloaded", file=str(f))
                app.store.set_profile(str(f), {"subgenre": f"genre_{i}"})

            srv = bridge.ThreadingHTTPServer(("127.0.0.1", 0), bridge.make_handler(app))
            t = threading.Thread(target=srv.serve_forever, daemon=True)
            t.start()
            port = srv.server_address[1]
            try:
                with mock.patch.object(app.store, "get_profile", side_effect=AssertionError("N+1 get_profile called!")), \
                        mock.patch.object(app.store, "get_profiles_batch", wraps=app.store.get_profiles_batch) as batch_mock:
                    st, payload = _http_request(port, "GET", "/jobs?limit=50")
                    self.assertEqual(st, 200)
                    self.assertEqual(batch_mock.call_count, 1)
                    self.assertTrue(all("profile" in j for j in payload["jobs"]))

                    batch_mock.reset_mock()
                    st2, payload2 = _http_request(port, "GET", "/jobs?limit=50&include_profiles=0")
                    self.assertEqual(st2, 200)
                    self.assertEqual(batch_mock.call_count, 0)
                    self.assertTrue(all("profile" not in j for j in payload2["jobs"]))
            finally:
                srv.shutdown()
                srv.server_close()
                app.close()

    def test_delete_rejects_running_job_with_409_and_store_close_is_safe(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            cfg = bridge.BridgeConfig(
                token="",
                local=True,
                port=0,
                download_root=root,
                db_path=root / "jobs.db",
                allowed_origin="https://xpui.app.spotify.com",
            )
            app = bridge.BridgeApp(cfg, start_worker=False)
            job, _, _ = app.store.create_or_reuse("https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT")
            assert job is not None
            app.store.update(job["id"], status="running")

            srv = bridge.ThreadingHTTPServer(("127.0.0.1", 0), bridge.make_handler(app))
            t = threading.Thread(target=srv.serve_forever, daemon=True)
            t.start()
            port = srv.server_address[1]
            try:
                st, body = _http_request(
                    port, "DELETE", f"/jobs/{job['id']}",
                    headers={"Origin": "https://xpui.app.spotify.com"},
                )
                self.assertEqual(st, 409)
                self.assertIn("running", body["error"])
            finally:
                srv.shutdown()
                srv.server_close()
                app.close()

            # Operations after store.close() do not raise ProgrammingError.
            self.assertIsNone(app.store.get(job["id"]))
            self.assertIsNone(app.store.update(job["id"], status="error"))
            self.assertEqual(app.store.prune_finished_jobs(10), 0)

    def test_matcher_type_hints_filename_cap_and_dash_repeat_limits(self) -> None:
        # Callable import resolves cleanly under get_type_hints.
        hints = typing.get_type_hints(matcher._download_urls_stdlib)
        self.assertIn("on_bytes", hints)

        # Filename stem bounded to MAX_FILENAME_STEM_LEN.
        long_stem = matcher._sanitize_filename_stem("Artist " * 80)
        self.assertLessEqual(len(long_stem), matcher.MAX_FILENAME_STEM_LEN)

        # Negative and excessive DASH repeat counts rejected.
        def _dash_info(repeat_attr: str) -> dict:
            xml = (
                '<MPD xmlns="urn:mpeg:dash:schema:mpd:2011">'
                "<Period><AdaptationSet><Representation id='1' codecs='flac'>"
                "<SegmentTemplate media='seg_$Number$.m4s' initialization='init.m4s' startNumber='1'>"
                f"<SegmentTimeline><S d='1000' r='{repeat_attr}'/></SegmentTimeline>"
                "</SegmentTemplate></Representation></AdaptationSet></Period></MPD>"
            )
            return {
                "manifestMimeType": "application/dash+xml",
                "manifest": base64.b64encode(xml.encode("utf-8")).decode("ascii"),
                "audioQuality": "HI_RES_LOSSLESS",
            }

        with self.assertRaises(RuntimeError):
            matcher.parse_stream_manifest(_dash_info("-1"))
        with self.assertRaises(RuntimeError):
            matcher.parse_stream_manifest(_dash_info("99999999"))

    def test_recorder_status_recovers_dead_ffmpeg_and_singletons_update_download_root(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root1 = Path(tmp) / "r1"
            root2 = Path(tmp) / "r2"
            root1.mkdir()
            root2.mkdir()

            rec = recorder.TransitionRecorder(download_root=root1)
            work = Path(tempfile.mkdtemp(prefix="diaton-dead-"))
            err_log = work / "stderr.log"
            err_log.write_text("gdigrab failed", encoding="utf-8")
            fake_proc = mock.MagicMock()
            fake_proc.poll.return_value = 1
            fake_audio = mock.MagicMock()

            rec._state = "recording"
            rec._proc = fake_proc
            rec._audio = fake_audio
            rec._work_dir = work
            rec._stderr_log = err_log

            st = rec.status()
            self.assertEqual(st["state"], "idle")
            self.assertIn("exited unexpectedly", st["error"])
            self.assertIn("gdigrab failed", st["error"])
            fake_audio.stop.assert_called_once()
            self.assertFalse(work.exists())

            # Singletons respect updated download_root.
            r_one = recorder.get_recorder(root1)
            r_two = recorder.get_recorder(root2)
            self.assertIs(r_one, r_two)
            self.assertEqual(r_two._download_root, root2.resolve())

            lib1 = rekordbox.get_library(root1)
            lib2 = rekordbox.get_library(root2)
            self.assertEqual(lib1.xml_path, root1 / "rekordbox.xml")
            self.assertEqual(lib2.xml_path, root2 / "rekordbox.xml")

    def test_windows_autostart_off_stops_helper_process(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            vbs = Path(tmp) / "diaton-helper.vbs"
            vbs.write_text("autostart", encoding="utf-8")
            ran: list[list[str]] = []

            def fake_run(cmd, **_):
                ran.append(list(cmd))
                return subprocess.CompletedProcess(cmd, 0)

            with mock.patch.object(diaton_helper, "_platform", return_value="win32"), \
                    mock.patch.object(diaton_helper, "autostart_paths", return_value={"win32": vbs}), \
                    mock.patch.object(diaton_helper.subprocess, "run", side_effect=fake_run):
                removed = diaton_helper.autostart_off(port=8787)

            self.assertEqual(removed, vbs)
            self.assertFalse(vbs.exists())
            self.assertEqual(len(ran), 1)
            self.assertEqual(ran[0][0], "powershell")
            self.assertIn("8787", ran[0][-1])


if __name__ == "__main__":
    unittest.main()
