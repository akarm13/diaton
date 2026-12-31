"""Check the existing Story crop offline. No audio, desktop capture, network or output files kept.

Run with the helper's Python environment, Pillow and ffmpeg/ffprobe on PATH.
"""

import json
from pathlib import Path
import subprocess
import sys
import tempfile
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "helper"))
import recorder  # noqa: E402


def check(directory: Path, color: str, with_pillow: bool) -> None:
    source = directory / "input.mkv"
    result = directory / "story.mp4"
    ffmpeg = recorder.matcher.find_ffmpeg()
    if not ffmpeg:
        raise RuntimeError("ffmpeg is required")
    # A 10 px marker moving across the same 1400 x 320 strip, with only its color changed.
    subprocess.run([
        ffmpeg, "-v", "error", "-y",
        "-f", "lavfi", "-i", "color=c=#151417:s=1400x320:r=30:d=5",
        "-f", "lavfi", "-i", f"color=c={color}:s=10x320:r=30:d=5",
        "-filter_complex", "[0:v][1:v]overlay=x=140+220*t:y=0:shortest=1",
        "-an", "-c:v", "libx264", "-crf", "16", str(source),
    ], check=True)
    meta = {
        "trackA": {"title": "Glasshouse", "artist": "Mira Sol", "bpm": "124", "key": "8A"},
        "trackB": {"title": "Tidal Lock", "artist": "Okafor & Wren", "bpm": "125", "key": "9A"},
        "bars_cropped_clean": True,
    }
    with patch.object(recorder, "pillow_available", return_value=with_pillow):
        recorder._finalize_clip(source, None, result, "story", meta, directory)
    stream, = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries",
        "stream=codec_name,width,height,pix_fmt,r_frame_rate,nb_frames",
        "-of", "json", str(result),
    ]))["streams"]
    report = {"marker": color, "pillow": with_pillow, **stream}
    if (stream["width"], stream["height"]) == (1080, 1920):
        # Sample a row inside the waveform. Both lime and white have a bright green channel.
        rows = subprocess.check_output([
            ffmpeg, "-v", "error", "-i", str(result),
            "-vf", "crop=1080:2:0:750,format=rgb24", "-f", "rawvideo", "pipe:1",
        ])
        stride = 1080 * 2 * 3
        assert len(rows) == int(stream["nb_frames"]) * stride
        report["visible_frames"] = sum(
            max(rows[i + 1:i + 1080 * 3:3]) > 155 for i in range(0, len(rows), stride)
        )
    print(json.dumps(report))


if __name__ == "__main__":
    if not recorder.pillow_available():
        raise SystemExit("Run this probe with Pillow installed in the helper environment.")
    with tempfile.TemporaryDirectory(prefix="diaton-story-probe-") as tmp:
        for marker, enabled in [("lime", True), ("white", True), ("white", False)]:
            check(Path(tmp), marker, enabled)
