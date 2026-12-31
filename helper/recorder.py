#!/usr/bin/env python3
"""Transition video+audio recorder and 9:16 Story Card compositor for Diaton.

Uses:
- `ffmpeg` `gdigrab` + `h264_nvenc` (GPU-first, libx264 fallback) to capture the live
  `Edit transition` waveform or panel directly from the desktop.
- `pyaudiowpatch` WASAPI loopback on Windows to record the exact live transition audio.
- `Pillow` to render a crisp 1080x1920 9:16 Story Card (ambient blurred album-art glow,
  glassmorphic Track A/B cards, Camelot key pills, rounded waveform cutout, preset & timestamp bar).
"""

from __future__ import annotations

import importlib.util
import io
import json
import os
import queue as queue_mod
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import wave
from pathlib import Path
from typing import Any

# Importable whether run as a script, module, or installed helper.
_THIS_DIR = str(Path(__file__).resolve().parent)
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

import matcher  # noqa: E402

from story_design import (  # noqa: E402
    DIATON_WHEEL_COLORS,
    KEY_COLORS,
    STORY_H,
    STORY_W,
    WAVE_H,
    WAVE_RADIUS,
    WAVE_W,
    WAVE_X,
    WAVE_Y,
    draw_diaton_icon as _draw_diaton_icon,
    extract_camelot as _extract_camelot,
    fetch_cover_image as _fetch_cover_image,
    fmt_ms as _fmt_ms,
    harmonic_fit_badge as _harmonic_fit_badge,
    hex_to_rgb as _hex_to_rgb,
    load_font as _load_font,
    render_story_card_assets,
    rounded_mask as _rounded_mask,
    truncate as _truncate,
)


def pillow_available() -> bool:
    try:
        return importlib.util.find_spec("PIL") is not None
    except (ImportError, ValueError):
        return False


def pyaudiowpatch_available() -> bool:
    if os.name != "nt":
        return False
    try:
        return importlib.util.find_spec("pyaudiowpatch") is not None
    except (ImportError, ValueError):
        return False


def recorder_available() -> bool:
    return bool(os.name == "nt" and matcher.find_ffmpeg() and pyaudiowpatch_available())


def clips_dir(download_root: Path | None = None) -> Path:
    root = download_root or Path(
        os.environ.get("TIDDL_DOWNLOAD_ROOT", os.path.expanduser("~/Music/Diaton"))
    )
    out = Path(root).expanduser().resolve() / "Clips"
    out.mkdir(parents=True, exist_ok=True)
    return out


_DPI_INIT_DONE = False


def _ensure_dpi_aware() -> None:
    global _DPI_INIT_DONE
    if _DPI_INIT_DONE or os.name != "nt":
        return
    _DPI_INIT_DONE = True
    try:
        import ctypes

        user32 = ctypes.windll.user32
        # Per-Monitor DPI Aware v2 (-4) so Win32 returns true physical pixels.
        if hasattr(user32, "SetProcessDpiAwarenessContext"):
            user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
        else:
            user32.SetProcessDPIAware()
    except Exception:
        pass


def _virtual_screen_bounds() -> tuple[int, int, int, int] | None:
    """Return Windows virtual desktop `(x, y, width, height)` for safe multi-monitor gdigrab."""
    if os.name != "nt":
        return None
    _ensure_dpi_aware()
    try:
        import ctypes

        user32 = ctypes.windll.user32
        vx = int(user32.GetSystemMetrics(76))  # SM_XVIRTUALSCREEN
        vy = int(user32.GetSystemMetrics(77))  # SM_YVIRTUALSCREEN
        vw = int(user32.GetSystemMetrics(78))  # SM_CXVIRTUALSCREEN
        vh = int(user32.GetSystemMetrics(79))  # SM_CYVIRTUALSCREEN
        if vw >= 64 and vh >= 64:
            return (vx, vy, vw, vh)
    except Exception:
        pass
    return None


def _find_spotify_client_rect() -> tuple[int, int, int, int] | None:
    """Find the largest visible Spotify.exe top-level window's physical client rect `(x, y, w, h)`."""
    if os.name != "nt":
        return None
    _ensure_dpi_aware()
    try:
        import ctypes
        from ctypes import wintypes

        user32 = ctypes.windll.user32
        kernel32 = ctypes.windll.kernel32
        candidates: list[tuple[int, int, int, int, int]] = []

        PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
        EnumWindowsProc = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)

        def _proc_name(pid: int) -> str:
            hproc = kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, pid)
            if not hproc:
                return ""
            try:
                buf = ctypes.create_unicode_buffer(512)
                size = wintypes.DWORD(512)
                if kernel32.QueryFullProcessImageNameW(hproc, 0, buf, ctypes.byref(size)):
                    return os.path.basename(buf.value).lower()
            finally:
                kernel32.CloseHandle(hproc)
            return ""

        def _cb(hwnd: int, _lparam: int) -> bool:
            if not user32.IsWindowVisible(hwnd) or user32.IsIconic(hwnd):
                return True
            pid = wintypes.DWORD(0)
            user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
            if not pid.value or _proc_name(pid.value) != "spotify.exe":
                return True
            crect = wintypes.RECT()
            if not user32.GetClientRect(hwnd, ctypes.byref(crect)):
                return True
            cw = int(crect.right - crect.left)
            ch = int(crect.bottom - crect.top)
            if cw < 300 or ch < 200:
                return True
            pt = wintypes.POINT(0, 0)
            if not user32.ClientToScreen(hwnd, ctypes.byref(pt)):
                return True
            candidates.append((cw * ch, int(pt.x), int(pt.y), cw, ch))
            return True

        user32.EnumWindows(EnumWindowsProc(_cb), 0)
        if not candidates:
            return None
        candidates.sort(key=lambda t: t[0], reverse=True)
        _, cx, cy, cw, ch = candidates[0]
        return (cx, cy, cw, ch)
    except Exception:
        return None


def clamp_even_rect(
    rect: dict[str, Any] | None,
    *,
    bounds: tuple[int, int, int, int] | None = None,
) -> dict[str, int]:
    """Clamp desktop capture rectangle to positive even integers (and virtual screen bounds when given)."""
    r = rect or {}
    x = int(round(float(r.get("x", 0) or 0)))
    y = int(round(float(r.get("y", 0) or 0)))
    w = max(64, int(round(float(r.get("width", 640) or 640))))
    h = max(64, int(round(float(r.get("height", 360) or 360))))
    if bounds is not None:
        vx, vy, vw, vh = bounds
        max_x = vx + vw - 64
        max_y = vy + vh - 64
        x = max(vx, min(x, max_x))
        y = max(vy, min(y, max_y))
        w = max(64, min(w, vx + vw - x))
        h = max(64, min(h, vy + vh - y))
    else:
        x = max(0, x)
        y = max(0, y)
    if w % 2:
        w -= 1
    if h % 2:
        h -= 1
    return {"x": x, "y": y, "width": w, "height": h}


def _slug(value: str, fallback: str = "track") -> str:
    cleaned = re.sub(r"[^A-Za-z0-9]+", "-", str(value or "").strip()).strip("-").lower()
    return cleaned[:28] or fallback


def _compute_silence_gap_frames(
    now_s: float,
    sync_t0: float,
    frames_written: int,
    frame_count: int,
    rate: int,
    *,
    min_gap_s: float = 0.020,
) -> int:
    """Return number of zero-silence frames to prepend so WASAPI loopback stays wall-clock locked."""
    expected_start = int(round((now_s - sync_t0) * rate)) - frame_count
    gap = expected_start - frames_written
    if gap > int(min_gap_s * rate):
        return gap
    return 0


class _WasapiLoopbackCapture:
    """Wall-clock-locked WASAPI loopback audio recorder writing 16-bit PCM WAV via pyaudiowpatch."""

    def __init__(self, out_wav: Path) -> None:
        self.out_wav = out_wav
        self._stop = threading.Event()
        self._ready = threading.Event()
        self._lock = threading.Lock()
        self._audio_queue: queue_mod.SimpleQueue[tuple[float, bytes, int]] = queue_mod.SimpleQueue()
        self._sync_t0: float | None = None
        self._frames_written = 0
        self._rate = 48000
        self._channels = 2
        self._thread: threading.Thread | None = None
        self.error: str | None = None
        self.has_audio = False

    def start(self) -> None:
        self._thread = threading.Thread(target=self._run, daemon=True)
        self._thread.start()

    def wait_ready(self, timeout: float = 2.0) -> bool:
        return self._ready.wait(timeout=timeout)

    def arm(self, t0: float | None = None) -> None:
        with self._lock:
            self._sync_t0 = time.monotonic() if t0 is None else t0
            self._frames_written = 0

    def stop(self) -> None:
        self._stop.set()
        if self._thread is not None:
            self._thread.join(timeout=5)

    def _run(self) -> None:
        try:
            import pyaudiowpatch as pyaudio  # type: ignore[import-not-found]
        except Exception as exc:
            self.error = f"pyaudiowpatch unavailable: {exc}"
            self._ready.set()
            return

        p = None
        stream = None
        wf = None
        try:
            p = pyaudio.PyAudio()
            lb = p.get_default_wasapi_loopback()
            channels = int(lb.get("maxInputChannels") or 2)
            rate = int(lb.get("defaultSampleRate") or 48000)
            sample_width = p.get_sample_size(pyaudio.paInt16)
            chunk = 1024

            self._channels = channels
            self._rate = rate

            wf = wave.open(str(self.out_wav), "wb")
            wf.setnchannels(channels)
            wf.setsampwidth(sample_width)
            wf.setframerate(rate)

            def _write_silence(frames: int) -> None:
                if wf is None or frames <= 0:
                    return
                max_chunk = rate
                remaining = frames
                while remaining > 0:
                    n = min(remaining, max_chunk)
                    wf.writeframes(bytes(n * channels * sample_width))
                    self._frames_written += n
                    remaining -= n

            def _drain_chunk(ts: float, in_data: bytes, frame_count: int) -> None:
                with self._lock:
                    t0 = self._sync_t0
                if t0 is None or wf is None or ts < t0:
                    return
                gap = _compute_silence_gap_frames(
                    ts, t0, self._frames_written, frame_count, rate, min_gap_s=0.020
                )
                if gap > 0:
                    _write_silence(gap)
                if in_data:
                    wf.writeframes(in_data)
                    self._frames_written += frame_count
                    self.has_audio = True

            def _cb(in_data: bytes, frame_count: int, time_info: Any, status: int) -> tuple[None, int]:
                # Keep the PortAudio callback lock-free and free of disk I/O to avoid underruns.
                self._audio_queue.put((time.monotonic(), in_data, frame_count))
                return (None, pyaudio.paContinue if not self._stop.is_set() else pyaudio.paComplete)

            stream = p.open(
                format=pyaudio.paInt16,
                channels=channels,
                rate=rate,
                frames_per_buffer=chunk,
                input=True,
                input_device_index=lb["index"],
                stream_callback=_cb,
            )
            stream.start_stream()
            self._ready.set()
            while not self._stop.is_set():
                try:
                    ts, in_data, frame_count = self._audio_queue.get(timeout=0.05)
                    _drain_chunk(ts, in_data, frame_count)
                    while True:
                        try:
                            ts, in_data, frame_count = self._audio_queue.get_nowait()
                        except queue_mod.Empty:
                            break
                        _drain_chunk(ts, in_data, frame_count)
                except queue_mod.Empty:
                    pass
                with self._lock:
                    t0 = self._sync_t0
                if t0 is not None and wf is not None:
                    now = time.monotonic()
                    lag = int(round((now - t0) * rate)) - self._frames_written
                    if lag > int(0.25 * rate):
                        target = int(round((now - 0.05 - t0) * rate))
                        _write_silence(target - self._frames_written)

            # Stop PortAudio before draining remaining queued buffers so no new callbacks arrive.
            try:
                stream.stop_stream()
                stream.close()
                stream = None
            except Exception:
                pass
            while True:
                try:
                    ts, in_data, frame_count = self._audio_queue.get_nowait()
                except queue_mod.Empty:
                    break
                _drain_chunk(ts, in_data, frame_count)
            with self._lock:
                t0 = self._sync_t0
            if t0 is not None and wf is not None:
                now = time.monotonic()
                target = int(round((now - t0) * rate))
                if target > self._frames_written:
                    _write_silence(target - self._frames_written)
        except Exception as exc:
            self.error = str(exc)
            self._ready.set()
        finally:
            try:
                if stream is not None:
                    stream.stop_stream()
                    stream.close()
            except Exception:
                pass
            try:
                if wf is not None:
                    wf.close()
            except Exception:
                pass
            try:
                if p is not None:
                    p.terminate()
            except Exception:
                pass


def _probe_video_size(raw_video: Path, ffmpeg: str) -> tuple[int, int] | None:
    """Return `(width, height)` of the first video stream using `ffmpeg -i` stderr."""
    try:
        res = subprocess.run(
            [ffmpeg, "-hide_banner", "-i", str(raw_video)],
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
        m = re.search(r"Video:.*?(\d{2,5})x(\d{2,5})", res.stderr or "")
        if m:
            return (int(m.group(1)), int(m.group(2)))
    except Exception:
        pass
    return None


def _fit_playhead_line(points: list[tuple[float, float]]) -> tuple[float, float] | None:
    """Fit ordinary least-squares `x_norm(t) = a + b*t` for a forward-moving playhead."""
    if len(points) < 3:
        return None
    if points[-1][1] - points[0][1] <= 0.12:
        return None
    n = float(len(points))
    mean_t = sum(t for t, _ in points) / n
    mean_x = sum(x for _, x in points) / n
    denom = sum((t - mean_t) ** 2 for t, _ in points)
    if denom <= 1e-9:
        return None
    b = sum((t - mean_t) * (x - mean_x) for t, x in points) / denom
    if b <= 0.005 or b > 0.25:
        return None
    a = mean_x - b * mean_t
    return (round(a, 6), round(b, 6))


def _detect_playhead_pan(raw_video: Path, ffmpeg: str) -> tuple[float, float] | None:
    """Detect Spotify's green vertical playhead moving left-to-right at 1 fps and fit `(a, b)`."""
    w, h = 320, 100
    frame_bytes = w * h * 3
    try:
        res = subprocess.run(
            [
                ffmpeg,
                "-v", "error",
                "-i", str(raw_video),
                "-vf", f"fps=1,scale={w}:{h}",
                "-f", "rawvideo",
                "-pix_fmt", "rgb24",
                "pipe:1",
            ],
            capture_output=True,
            timeout=15,
            check=False,
        )
        raw = res.stdout or b""
    except Exception:
        return None

    points: list[tuple[float, float]] = []
    num_frames = len(raw) // frame_bytes
    for idx in range(num_frames):
        chunk = raw[idx * frame_bytes : (idx + 1) * frame_bytes]
        green_cols: list[int] = []
        for x in range(w):
            count = 0
            for y in range(18, 82, 2):
                off = (y * w + x) * 3
                r = chunk[off]
                g = chunk[off + 1]
                b = chunk[off + 2]
                if g > 135 and g > r + 30 and g > b + 15:
                    count += 1
            if count >= 8:
                green_cols.append(x)
        if green_cols and (green_cols[-1] - green_cols[0]) <= 16:
            mean_x = sum(green_cols) / len(green_cols)
            points.append((float(idx), mean_x / float(w)))

    return _fit_playhead_line(points)


def _run_ffmpeg_encode(args: list[str], timeout: float = 90.0) -> tuple[int, str]:
    res = subprocess.run(args, capture_output=True, text=True, timeout=timeout, check=False)
    return res.returncode, (res.stderr or "")[-800:]


# Ribbons is rendered offline. This path accepts only canvas frames and optional
# pre-trimmed stereo samples. It never opens a capture device or a client-supplied path.
MAX_STORY_BYTES = 384 * 1024 * 1024
MAX_STORY_SECONDS = 120
_STORY_FPS = 60
_STORY_LOCK = threading.Lock()


class _Story:
    """One local export, identified by an opaque token, never a supplied file path."""

    def __init__(self, folder: Path, info: dict, total: int):
        self.token = os.urandom(16).hex()
        self.folder = folder
        self.work = tempfile.TemporaryDirectory(dir=folder, prefix=".ribbons-")
        self.path = Path(self.work.name)
        self.pair = _slug(info.get("from"), "a") + "-to-" + _slug(info.get("to"), "b")
        self.style = info.get("style", "ribbons")
        if self.style not in ("ribbons", "eclipse", "press"):
            self.style = "ribbons"
        if type(info.get("countdown")) is bool:
            self.style += "-count" if info["countdown"] else "-cue"
        self.total = total
        self.audio = info["audio"]
        self.received = 0
        self.segments: list[str] = []
        self.timer: threading.Timer | None = None

    def renew(self):
        if self.timer:
            self.timer.cancel()
        # Also clean up if Spotify quits or the first acknowledgement is lost.
        self.timer = threading.Timer(300, cancel_story, (self.token, self.received))
        self.timer.daemon = True
        self.timer.start()

    def close(self):
        if self.timer:
            self.timer.cancel()
        self.work.cleanup()


_story: _Story | None = None


def cancel_story(session: str, received: int | None = None) -> bool:
    global _story
    with _STORY_LOCK:
        if not _story or _story.token != session:
            return False
        if received is not None and received != _story.received:
            return False  # An older timer fired while a batch was encoding.
        story, _story = _story, None
        story.close()
        return True


def _encode_story(cmd: list[str], out: Path):
    code, err = _run_ffmpeg_encode([*cmd, str(out)], timeout=180)
    if code or not out.is_file() or not out.stat().st_size:
        raise RuntimeError(f"Could not encode the Story. {err[-240:]}")


def _accept_frames(story: _Story, stream, sizes: list[int], pcm_size: int, ffmpeg: str):
    from PIL import Image

    def read_exact(size: int) -> bytes:
        data = stream.read(size)
        if len(data) != size:
            raise ValueError("incomplete story upload")
        return data

    path = story.path
    pcm = path / "mix.pcm"
    mjpeg = path / "frames.mjpg"
    if pcm_size:
        pcm.write_bytes(read_exact(pcm_size))
    with mjpeg.open("wb") as dest:
        for size in sizes:
            frame = read_exact(size)
            try:
                with Image.open(io.BytesIO(frame), formats=["JPEG"]) as image:
                    if image.size != (1080, 1920) or not frame.endswith(b"\xff\xd9"):
                        raise ValueError("expected 1080 by 1920 JPEG frames")
            except (OSError, Image.DecompressionBombError) as exc:
                raise ValueError("invalid story frame") from exc
            dest.write(frame)

    base = [ffmpeg, "-nostdin", "-hide_banner", "-v", "error", "-xerror"]
    video = ["-f", "mjpeg", "-framerate", str(_STORY_FPS), "-i", str(mjpeg)]
    encode = [
        "-vf", "scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,setsar=1",
        "-colorspace", "bt709", "-color_trc", "bt709", "-color_primaries", "bt709",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "veryfast", "-threads", "4",
        "-crf", "16", "-maxrate", "18M", "-bufsize", "36M", "-g", "120",
    ]
    story.received += len(sizes)
    if story.total != len(sizes):
        # A segment is four seconds except for the tail. Join by copying H.264 packets.
        # Keeping audio in one stream avoids AAC encoder padding at each boundary.
        segment = f"{len(story.segments):03d}.mp4"
        _encode_story([*base, *video, *encode, "-an"], path / segment)
        mjpeg.unlink()
        story.segments.append(segment)
        if story.received < story.total:
            story.renew()
            return {"session": story.token, "received": story.received}
        manifest = path / "parts.txt"
        manifest.write_text("".join(f"file '{name}'\n" for name in story.segments), encoding="ascii")
        video = ["-f", "concat", "-safe", "1", "-i", str(manifest)]
        encode = ["-c:v", "copy"]
    cmd = [*base, *video]
    if story.audio:
        cmd += ["-f", "s16le", "-ar", "48000", "-ac", "2", "-i", str(pcm)]
    cmd += ["-map", "0:v:0", *encode]
    cmd += ["-map", "1:a:0", "-c:a", "aac", "-b:a", "192k"] if story.audio else ["-an"]
    cmd += ["-t", f"{story.total / _STORY_FPS:.6f}", "-movflags", "+faststart"]
    out = path / "story.mp4"
    _encode_story(cmd, out)
    stamp = time.strftime("%Y-%m-%d_%H-%M-%S")
    final = story.folder / f"{stamp}_{story.pair}_{story.style}_{os.urandom(3).hex()}.mp4"
    out.replace(final)
    return {"file": str(final), "audio": story.audio, "frames": story.total}


def export_ribbons(stream, length: int, download_root: Path) -> dict[str, Any]:
    """Read one bounded header, optional s16le stereo, then sized JPEGs in timeline order."""
    global _story
    if not 0 < length <= MAX_STORY_BYTES:
        raise ValueError("invalid story size")
    header = stream.readline(min(length, 24 * 1024))
    if not header.endswith(b"\n"):
        raise ValueError("invalid story header")
    info = json.loads(header)
    if not isinstance(info, dict) or info.get("format") not in ("ribbons-1", "ribbons-2"):
        raise ValueError("unsupported story format")
    sizes = info.get("sizes")
    if not isinstance(sizes, list) or not sizes:
        raise ValueError("missing frame sizes")
    if any(type(n) is not int or not 100 <= n <= 2 * 1024 * 1024 for n in sizes):
        raise ValueError("invalid frame size")
    audio = info.get("audio")
    if type(audio) is not bool:
        raise ValueError("invalid audio flag")
    total, offset, session = len(sizes), 0, ""
    if info["format"] == "ribbons-2":
        total, offset, session = info.get("total"), info.get("offset"), info.get("session")
        if (type(total) is not int or type(offset) is not int or not isinstance(session, str)
                or not 0 <= offset < total or bool(session) != bool(offset)
                or len(sizes) != min(4 * _STORY_FPS, total - offset) or (offset and audio)):
            raise ValueError("invalid Story batch")
    elif total > 30 * _STORY_FPS:
        raise ValueError("use batches for long Stories")
    if not 4 * _STORY_FPS <= total <= MAX_STORY_SECONDS * _STORY_FPS:
        raise ValueError("expected 4 to 120 seconds of frames")
    pcm_size = total * (48000 // _STORY_FPS) * 4 if audio else 0
    if len(header) + pcm_size + sum(sizes) != length:
        raise ValueError("story size does not match its header")
    ffmpeg = matcher.find_ffmpeg()
    if not ffmpeg or not pillow_available():
        raise RuntimeError("Story export requires FFmpeg and Pillow.")
    if not _STORY_LOCK.acquire(blocking=False):
        raise RuntimeError("Another Story is already exporting.")
    try:
        folder = clips_dir(download_root)
        if not session:
            if _story:
                raise RuntimeError("Another Story is already exporting.")
            _story = _Story(folder, info, total)
        elif (not _story or _story.token != session or _story.total != total
                or _story.received != offset or _story.folder != folder):
            raise ValueError("unexpected Story batch")
        keep = False
        try:
            result = _accept_frames(_story, stream, sizes, pcm_size, ffmpeg)
            keep = "session" in result
            return result
        finally:
            if not keep:
                story, _story = _story, None
                story.close()
    finally:
        _STORY_LOCK.release()


def _finalize_clip(
    raw_video: Path,
    raw_audio: Path | None,
    output_mp4: Path,
    layout: str,
    meta: dict[str, Any],
    work_dir: Path,
) -> Path:
    ffmpeg = matcher.find_ffmpeg()
    if not ffmpeg:
        raise RuntimeError("ffmpeg is not available")

    has_audio = bool(raw_audio and raw_audio.is_file() and raw_audio.stat().st_size > 1024)
    video_encoders = [
        ["-c:v", "h264_nvenc", "-preset", "p4", "-cq", "20", "-pix_fmt", "yuv420p", "-r", "30"],
        ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-r", "30"],
    ]

    if layout == "story" and pillow_available():
        bg_png = work_dir / "bg.png"
        ov_png = work_dir / "overlay.png"
        render_story_card_assets(meta, bg_png, ov_png)

        src_size = _probe_video_size(raw_video, ffmpeg)
        needs_bars_trim = not bool(meta.get("bars_cropped_clean"))
        pre_crop = "crop=iw:trunc(ih*0.87/2)*2:0:0," if needs_bars_trim else ""
        eff_h = (int(src_size[1] * 0.87) if needs_bars_trim else src_size[1]) if src_size else 0
        if src_size and eff_h > 0 and (src_size[0] / float(eff_h)) > 2.35:
            pan = _detect_playhead_pan(raw_video, ffmpeg)
            if pan is not None:
                a, b = pan
                wave_filter = (
                    f"[1:v]setpts=PTS-STARTPTS,fps=30,{pre_crop}scale=-2:{WAVE_H}:flags=lanczos,"
                    f"crop={WAVE_W}:{WAVE_H}:x='max(0,min(iw-{WAVE_W},({a}+{b}*t)*iw-{WAVE_W // 2}))':y=0,"
                    f"setsar=1[wave];"
                )
            else:
                wave_filter = (
                    f"[1:v]setpts=PTS-STARTPTS,fps=30,{pre_crop}scale=-2:{WAVE_H}:flags=lanczos,"
                    f"crop={WAVE_W}:{WAVE_H}:(iw-{WAVE_W})/2:0,setsar=1[wave];"
                )
        else:
            wave_filter = (
                f"[1:v]setpts=PTS-STARTPTS,fps=30,{pre_crop}"
                f"scale={WAVE_W}:{WAVE_H}:force_original_aspect_ratio=decrease:flags=lanczos,"
                f"pad={WAVE_W}:{WAVE_H}:(ow-iw)/2:(oh-ih)/2:color=#111114,setsar=1[wave];"
            )

        fc = (
            f"{wave_filter}"
            f"[0:v][wave]overlay={WAVE_X}:{WAVE_Y}:shortest=1:eof_action=endall[tmp];"
            f"[tmp][2:v]overlay=0:0:shortest=1:eof_action=endall[vout]"
        )
        base_inputs = [
            ffmpeg,
            "-y",
            "-framerate", "30", "-loop", "1", "-i", str(bg_png),
            "-i", str(raw_video),
            "-framerate", "30", "-loop", "1", "-i", str(ov_png),
        ]
        if has_audio:
            base_inputs += ["-i", str(raw_audio)]
        last_err = ""
        for venc in video_encoders:
            cmd = list(base_inputs) + ["-filter_complex", fc, "-map", "[vout]"]
            if has_audio:
                cmd += [
                    "-map", "3:a",
                    "-af", "alimiter=limit=0.95:attack=5:release=50",
                    "-ar", "48000", "-ac", "2",
                    "-c:a", "aac", "-b:a", "192k", "-shortest",
                ]
            cmd += venc + ["-movflags", "+faststart", str(output_mp4)]
            code, err = _run_ffmpeg_encode(cmd)
            if code == 0 and output_mp4.is_file():
                return output_mp4
            last_err = err
        raise RuntimeError(f"Story card render failed: {last_err}")

    # Landscape / wide mode: keep exact recorded card at 30 fps CFR with 48 kHz AAC audio.
    base_inputs = [ffmpeg, "-y", "-i", str(raw_video)]
    if has_audio:
        base_inputs += ["-i", str(raw_audio)]
    last_err = ""
    for venc in video_encoders:
        cmd = list(base_inputs) + [
            "-vf", "setpts=PTS-STARTPTS,fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2",
            "-map", "0:v",
        ]
        if has_audio:
            cmd += [
                "-map", "1:a",
                "-af", "alimiter=limit=0.95:attack=5:release=50",
                "-ar", "48000", "-ac", "2",
                "-c:a", "aac", "-b:a", "192k", "-shortest",
            ]
        cmd += venc + ["-movflags", "+faststart", str(output_mp4)]
        code, err = _run_ffmpeg_encode(cmd)
        if code == 0 and output_mp4.is_file():
            return output_mp4
        last_err = err
    raise RuntimeError(f"Wide clip render failed: {last_err}")


class TransitionRecorder:
    """Thread-safe singleton managing live desktop+audio transition capture."""

    def __init__(self, download_root: Path | None = None) -> None:
        self._lock = threading.Lock()
        self._download_root = download_root
        self._state = "idle"  # idle | recording | rendering
        self._layout = "story"
        self._started_at: float = 0.0
        self._meta: dict[str, Any] = {}
        self._work_dir: Path | None = None
        self._raw_video: Path | None = None
        self._raw_audio: Path | None = None
        self._stderr_log: Path | None = None
        self._proc: subprocess.Popen[bytes] | None = None
        self._audio: _WasapiLoopbackCapture | None = None
        self._last_file: str | None = None
        self._last_sidecar: str | None = None
        self._error: str | None = None

    def status(self) -> dict[str, Any]:
        dead_audio: _WasapiLoopbackCapture | None = None
        dead_work_dir: Path | None = None
        with self._lock:
            if self._state == "recording" and self._proc is not None:
                rc = self._proc.poll()
                if rc is not None:
                    tail = ""
                    if self._stderr_log and self._stderr_log.is_file():
                        try:
                            tail = self._stderr_log.read_text(encoding="utf-8", errors="replace").strip()[-300:]
                        except OSError:
                            tail = ""
                    dead_audio = self._audio
                    dead_work_dir = self._work_dir
                    self._proc = None
                    self._audio = None
                    self._work_dir = None
                    self._raw_video = None
                    self._raw_audio = None
                    self._stderr_log = None
                    self._state = "idle"
                    self._error = (
                        f"ffmpeg exited unexpectedly (code {rc})"
                        + (f": {tail}" if tail else "")
                    )
            elapsed = round(time.monotonic() - self._started_at, 1) if self._state == "recording" else 0.0
            payload = {
                "available": recorder_available(),
                "story_available": pillow_available(),
                "state": self._state,
                "layout": self._layout,
                "elapsed_s": elapsed,
                "last_file": self._last_file,
                "last_sidecar": self._last_sidecar,
                "error": self._error,
            }
        if dead_audio is not None:
            dead_audio.stop()
        if dead_work_dir is not None:
            shutil.rmtree(dead_work_dir, ignore_errors=True)
        return payload

    def start(self, payload: dict[str, Any]) -> dict[str, Any]:
        ffmpeg = matcher.find_ffmpeg()
        if not ffmpeg:
            raise RuntimeError("ffmpeg is not available")
        with self._lock:
            if self._state != "idle":
                raise RuntimeError(f"recorder is currently {self._state}")

            bounds = _virtual_screen_bounds()
            rel_rect = payload.get("relRect")
            client_rect = _find_spotify_client_rect() if isinstance(rel_rect, dict) else None
            if client_rect is not None and isinstance(rel_rect, dict):
                cx, cy, cw, ch = client_rect
                rx = max(0.0, min(0.95, float(rel_rect.get("x", 0.0) or 0.0)))
                ry = max(0.0, min(0.95, float(rel_rect.get("y", 0.0) or 0.0)))
                rw = max(0.1, min(1.0 - rx, float(rel_rect.get("width", 1.0) or 1.0)))
                rh = max(0.1, min(1.0 - ry, float(rel_rect.get("height", 1.0) or 1.0)))
                mapped = {
                    "x": cx + rx * cw,
                    "y": cy + ry * ch,
                    "width": rw * cw,
                    "height": rh * ch,
                }
                rect = clamp_even_rect(mapped, bounds=client_rect)
            else:
                rect = clamp_even_rect(payload.get("rect"), bounds=bounds)
            layout = str(payload.get("layout") or "story").strip().lower()
            if layout not in {"story", "landscape"}:
                layout = "story"
            meta = payload.get("meta") if isinstance(payload.get("meta"), dict) else {}

            work_dir = Path(tempfile.mkdtemp(prefix="diaton-rec-"))
            raw_video = work_dir / "capture.mkv"
            raw_audio = work_dir / "audio.wav"
            stderr_log = work_dir / "capture_stderr.log"

            audio = _WasapiLoopbackCapture(raw_audio) if pyaudiowpatch_available() else None
            if audio is not None:
                audio.start()
                audio.wait_ready(timeout=2.0)

            base_cmd = [
                ffmpeg,
                "-y",
                "-f", "gdigrab",
                "-framerate", "30",
                "-use_wallclock_as_timestamps", "1",
                "-offset_x", str(rect["x"]),
                "-offset_y", str(rect["y"]),
                "-video_size", f"{rect['width']}x{rect['height']}",
                "-draw_mouse", "0",
                "-i", "desktop",
            ]
            encoder_attempts = [
                [
                    "-c:v", "h264_nvenc", "-preset", "p1", "-bf", "0",
                    "-cq", "18", "-pix_fmt", "yuv420p", "-flush_packets", "1",
                ],
                [
                    "-c:v", "libx264", "-preset", "ultrafast", "-tune", "zerolatency",
                    "-crf", "20", "-pix_fmt", "yuv420p", "-flush_packets", "1",
                ],
            ]
            proc: subprocess.Popen[bytes] | None = None
            sync_t0: float | None = None
            last_err = ""
            for enc_args in encoder_attempts:
                with stderr_log.open("wb") as err_fh:
                    candidate = subprocess.Popen(
                        base_cmd + enc_args + [str(raw_video)],
                        stdin=subprocess.PIPE,
                        stdout=subprocess.DEVNULL,
                        stderr=err_fh,
                    )
                poll_start = time.monotonic()
                accepted = False
                while time.monotonic() - poll_start < 1.2:
                    if candidate.poll() is not None:
                        break
                    if raw_video.is_file() and raw_video.stat().st_size > 0:
                        sync_t0 = time.monotonic()
                        if audio is not None:
                            audio.arm(sync_t0)
                        proc = candidate
                        accepted = True
                        break
                    if time.monotonic() - poll_start >= 0.5 and candidate.poll() is None:
                        sync_t0 = time.monotonic()
                        if audio is not None:
                            audio.arm(sync_t0)
                        proc = candidate
                        accepted = True
                        break
                    time.sleep(0.02)
                if accepted:
                    break
                try:
                    last_err = stderr_log.read_text(encoding="utf-8", errors="replace").strip()[-400:]
                except OSError:
                    last_err = ""
            if proc is None:
                if audio is not None:
                    audio.stop()
                shutil.rmtree(work_dir, ignore_errors=True)
                raise RuntimeError(f"ffmpeg failed to start capture: {last_err or 'unknown error'}")

            self._state = "recording"
            self._layout = layout
            self._started_at = sync_t0 if sync_t0 is not None else time.monotonic()
            self._meta = dict(meta)
            self._work_dir = work_dir
            self._raw_video = raw_video
            self._raw_audio = raw_audio
            self._stderr_log = stderr_log
            self._proc = proc
            self._audio = audio
            self._error = None

            return {
                "state": "recording",
                "layout": layout,
                "rect": rect,
                "started_at": time.time(),
            }

    def stop(self, payload: dict[str, Any] | None = None) -> dict[str, Any]:
        with self._lock:
            if self._state != "recording":
                raise RuntimeError("not currently recording")
            self._state = "rendering"
            proc = self._proc
            audio = self._audio
            work_dir = self._work_dir
            raw_video = self._raw_video
            raw_audio = self._raw_audio
            stderr_log = self._stderr_log
            layout = self._layout
            meta = dict(self._meta)
            duration_s = round(time.monotonic() - self._started_at, 2)
            self._proc = None
            self._audio = None
            self._work_dir = None
            self._raw_video = None
            self._raw_audio = None
            self._stderr_log = None

        if payload:
            if "start_ms" in payload:
                meta["start_ms"] = payload["start_ms"]
            if "end_ms" in payload:
                meta["end_ms"] = payload["end_ms"]

        try:
            if audio is not None:
                audio.stop()
            if proc is not None and proc.poll() is None:
                try:
                    if proc.stdin is not None:
                        proc.stdin.write(b"q\n")
                        proc.stdin.flush()
                    proc.wait(timeout=8)
                except Exception:
                    try:
                        proc.terminate()
                        proc.wait(timeout=3)
                    except Exception:
                        proc.kill()

            if work_dir is None or raw_video is None or not raw_video.is_file() or raw_video.stat().st_size == 0:
                tail = ""
                if stderr_log and stderr_log.is_file():
                    try:
                        tail = stderr_log.read_text(encoding="utf-8", errors="replace").strip()[-400:]
                    except OSError:
                        tail = ""
                raise RuntimeError(
                    f"captured video file is missing{(': ' + tail) if tail else ''}"
                )

            out_dir = clips_dir(self._download_root)
            stamp = time.strftime("%Y-%m-%d_%H-%M-%S")
            a_slug = _slug((meta.get("trackA") or {}).get("artist") or (meta.get("trackA") or {}).get("title") or "a", "a")
            b_slug = _slug((meta.get("trackB") or {}).get("artist") or (meta.get("trackB") or {}).get("title") or "b", "b")
            suffix = "story" if layout == "story" else "wide"
            out_mp4 = out_dir / f"{stamp}_{a_slug}-to-{b_slug}_{suffix}.mp4"
            out_json = out_mp4.with_suffix(".json")

            _finalize_clip(raw_video, raw_audio, out_mp4, layout, meta, work_dir)
            sidecar = {
                "file": str(out_mp4),
                "layout": layout,
                "duration_s": duration_s,
                "recorded_at": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
                "meta": meta,
            }
            out_json.write_text(json.dumps(sidecar, indent=2, ensure_ascii=False), encoding="utf-8")

            with self._lock:
                self._state = "idle"
                self._last_file = str(out_mp4)
                self._last_sidecar = str(out_json)
                self._error = None

            return {
                "state": "idle",
                "file": str(out_mp4),
                "sidecar": str(out_json),
                "duration_s": duration_s,
                "layout": layout,
            }
        except Exception as exc:
            with self._lock:
                self._state = "idle"
                self._error = str(exc)
            raise
        finally:
            if work_dir is not None:
                shutil.rmtree(work_dir, ignore_errors=True)


_default_recorder: TransitionRecorder | None = None
_rec_lock = threading.Lock()


def get_recorder(download_root: Path | None = None) -> TransitionRecorder:
    global _default_recorder
    resolved = Path(download_root).expanduser().resolve() if download_root is not None else None
    with _rec_lock:
        if _default_recorder is None:
            _default_recorder = TransitionRecorder(download_root=resolved)
        elif resolved is not None:
            with _default_recorder._lock:
                if _default_recorder._state == "idle":
                    _default_recorder._download_root = resolved
        return _default_recorder
