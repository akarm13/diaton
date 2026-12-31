#!/usr/bin/env python3
"""Self-contained Tidal track matcher, downloader, verifier, DJ tagger, and transcoder.

Decouples Diaton's bridge from any external personal script while keeping backwards
compatibility when TIDDL_MUSIC_PY / MUSIC_PY is explicitly configured and exists.
"""

from __future__ import annotations

import base64
import concurrent.futures
import importlib.util
import json
import math
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any, Callable

# Importable whether this runs as a script, a module or an installed helper.
_THIS_DIR = str(Path(__file__).resolve().parent)
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

import tidal_auth  # noqa: E402

AUDIO_EXTENSIONS = {".flac", ".aiff", ".aif", ".wav", ".m4a", ".mp3"}
AIFF_EXTENSIONS = {".aiff", ".aif"}
SUPPORTED_FORMATS = ("flac", "flac16", "aiff", "wav", "mp3", "m4a")
TRANSCODE_FORMATS = {"aiff", "wav", "mp3"}
LOSSY_FORMATS = {"mp3", "m4a"}
FORMAT_EXTENSIONS = {
    "flac": ".flac",
    "flac16": ".flac",
    "aiff": ".aiff",
    "wav": ".wav",
    "mp3": ".mp3",
    "m4a": ".m4a",
}
FORMAT_TIDDL_QUALITY = {
    "flac": "max",
    "flac16": "high",
    # AIFF and WAV output 16-bit/44.1 kHz PCM and MP3 outputs 320 kbps lossy: fetching 16-bit/44.1 kHz
    # lossless ("high") avoids downloading 150+ MB 24-bit/192 kHz DASH segments just to downsample them.
    "aiff": "high",
    "wav": "high",
    "mp3": "high",
    "m4a": "normal",
}
QUALITY_TO_TIDAL_API = {
    "max": "HI_RES_LOSSLESS",
    "high": "LOSSLESS",
    "normal": "HIGH",
    "low": "LOW",
}
PARALLEL_RANGE_CONNECTIONS = 16
MIN_PARALLEL_RANGE_BYTES = 512 * 1024
MIN_RANGE_PART_BYTES = 1024 * 1024
STREAM_CHUNK_BYTES = 256 * 1024
MAX_STREAM_PART_RETRIES = 3
COVER_ART_SIZE = 640
DURATION_DRIFT_THRESHOLD_S = 5.0

TIDAL_TRACK_ID_RE = re.compile(
    r"^https://(?:www\.|listen\.)?tidal\.com/(?:browse/)?track/(\d+)\Z"
)
SPOTIFY_TRACK_ID_RE = re.compile(
    r"^https://open\.spotify\.com/(?:intl-[a-z-]+/)?track/([A-Za-z0-9]{22})\Z"
)

VERSION_KEYWORDS = (
    "remix",
    "extended",
    "club mix",
    "radio edit",
    "edit",
    "live",
    "acoustic",
    "instrumental",
    "remaster",
    "vip",
    "dub",
    "sped up",
    "slowed",
    "rework",
    "bootleg",
    "mix",
)

QUALITY_RANK = {
    "HI_RES_LOSSLESS": 4,
    "HI_RES": 4,
    "LOSSLESS": 3,
    "HIGH": 2,
    "LOW": 1,
}


def find_tiddl() -> str | None:
    explicit = os.environ.get("TIDDL_BIN", "").strip()
    if explicit:
        return explicit if os.path.exists(explicit) else None
    # Installed as the helper's dependency, tiddl sits next to this interpreter rather than on PATH.
    scripts = Path(sys.executable).parent
    for name in ("tiddl", "tiddl.exe"):
        candidate = scripts / name
        if candidate.is_file():
            return str(candidate)
    return shutil.which("tiddl")


def find_ffmpeg() -> str | None:
    explicit = os.environ.get("FFMPEG_BIN", "").strip()
    if explicit:
        return explicit if os.path.exists(explicit) else None
    return shutil.which("ffmpeg")


def find_ffprobe() -> str | None:
    explicit = os.environ.get("FFPROBE_BIN", "").strip()
    if explicit:
        return explicit if os.path.exists(explicit) else None
    return shutil.which("ffprobe")


def mutagen_available() -> bool:
    try:
        return importlib.util.find_spec("mutagen") is not None
    except (ImportError, ValueError):
        return False


def capabilities() -> dict[str, bool]:
    return {
        "tiddl_available": find_tiddl() is not None,
        "tidal_signed_in": tidal_auth.signed_in(),
        "ffmpeg_available": find_ffmpeg() is not None,
        "ffprobe_available": find_ffprobe() is not None,
        "mutagen_available": mutagen_available(),
    }


def _kill_process_group(proc: subprocess.Popen[str]) -> None:
    """Terminate the whole child process group on POSIX so grandchildren do not survive."""
    if os.name == "posix":
        try:
            pgid = os.getpgid(proc.pid)
        except ProcessLookupError:
            return
        try:
            os.killpg(pgid, signal.SIGTERM)
        except ProcessLookupError:
            return
        try:
            proc.wait(timeout=2)
            return
        except subprocess.TimeoutExpired:
            pass
        try:
            os.killpg(pgid, signal.SIGKILL)
        except ProcessLookupError:
            pass
    else:
        try:
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
                capture_output=True,
                timeout=5,
                check=False,
            )
        except Exception:
            pass
        try:
            proc.kill()
        except OSError:
            pass
    try:
        proc.wait(timeout=2)
    except subprocess.TimeoutExpired:
        pass


def run_subprocess(
    cmd: list[str],
    *,
    timeout: int = 300,
    cwd: str | Path | None = None,
    env: dict[str, str] | None = None,
) -> subprocess.CompletedProcess[str]:
    """Run a subprocess in its own session and kill its entire process group on timeout."""
    kwargs: dict[str, Any] = {
        "stdout": subprocess.PIPE,
        "stderr": subprocess.PIPE,
        "text": True,
        "cwd": str(cwd) if cwd is not None else None,
        "env": env,
    }
    if os.name == "posix":
        kwargs["start_new_session"] = True

    proc = subprocess.Popen(cmd, **kwargs)
    try:
        stdout, stderr = proc.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        _kill_process_group(proc)
        try:
            stdout, stderr = proc.communicate(timeout=2)
        except subprocess.TimeoutExpired:
            stdout, stderr = "", ""
        raise subprocess.TimeoutExpired(cmd, timeout, output=stdout, stderr=stderr)
    return subprocess.CompletedProcess(cmd, proc.returncode, stdout, stderr)


def normalize_text(value: str | None) -> str:
    if not value:
        return ""
    cleaned = re.sub(r"[^\w\s]", " ", str(value).lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def extract_version_tags(title: str | None, version: str | None = None) -> set[str]:
    combined = f"{title or ''} {version or ''}".lower()
    tags: set[str] = set()
    for kw in VERSION_KEYWORDS:
        if re.search(rf"\b{re.escape(kw)}\b", combined):
            tags.add(kw)
    # "club mix" and "extended" imply "mix"; remove generic "mix" when more specific tag exists.
    if "mix" in tags and any(t in tags for t in ("club mix", "extended", "remix")):
        tags.discard("mix")
    if "edit" in tags and "radio edit" in tags:
        tags.discard("edit")
    return tags


# Descriptors that name the same recording as the bare title, and guest credits, which say who is
# on the track and nothing about which version it is.
_NEUTRAL_VERSIONS = {"", "original", "album"}
# Filler that services word differently for the same thing: "Extended Mix" / "Extended Version".
_VERSION_FILLER = re.compile(r"\b(mix|version|digital)\b")
_GUEST_CREDIT = re.compile(r"^(feat|ft|featuring|with)\b")


def extract_version_descriptors(title: str | None, version: str | None = None) -> set[str]:
    """The words that say which version a title is: "(Bicep Remix)", "- Acapella", a version field.

    ``extract_version_tags`` only knows a fixed keyword list, so to it "(A Remix)" and "(B Remix)"
    are the same thing and "(Acapella)" or "(Taylor's Version)" are nothing at all. Comparing the
    descriptor text itself tells them apart. Years are dropped, so "2011 Remaster" and "Remastered
    2011" still agree with a plain "Remaster".
    """
    raw = str(title or "")
    parts = re.findall(r"[\(\[]([^\)\]]*)[\)\]]", raw)
    outside = re.sub(r"\s*[\(\[][^\)\]]*[\)\]]", "", raw)
    suffix = re.search(r"\s+-\s+(.*)$", outside)
    if suffix:
        parts.append(suffix.group(1))
    if version:
        parts.append(str(version))

    descriptors: set[str] = set()
    for part in parts:
        text = normalize_text(part)
        text = re.sub(r"\b(19|20)\d{2}\b", " ", text)
        text = re.sub(r"\bremastered\b", "remaster", text)
        text = _VERSION_FILLER.sub(" ", text)
        text = re.sub(r"\s+", " ", text).strip()
        if text in _NEUTRAL_VERSIONS or _GUEST_CREDIT.match(text):
            continue
        descriptors.add(text)
    return descriptors


def strip_version_parentheticals(title: str | None) -> str:
    if not title:
        return ""
    stripped = re.sub(r"\s*[\(\[][^\)\]]*[\)\]]", "", title)
    stripped = re.sub(r"\s+-\s+.*$", "", stripped)
    return normalize_text(stripped)


def _infer_tidal_audio_meta(item: dict[str, Any]) -> tuple[str | None, int | None, int | None]:
    """Infer codec, bit_depth, sample_rate from Tidal track metadata."""
    media_tags = set((item.get("mediaMetadata") or {}).get("tags") or [])
    quality = str(item.get("audioQuality") or "").upper()
    if "HIRES_LOSSLESS" in media_tags or quality in {"HI_RES_LOSSLESS", "HI_RES"}:
        return ("FLAC", 24, 96000)
    if "LOSSLESS" in media_tags or quality == "LOSSLESS":
        return ("FLAC", 16, 44100)
    if "DOLBY_ATMOS" in media_tags:
        return ("ATMOS", None, 48000)
    if quality in {"HIGH", "LOW"}:
        return ("AAC", None, 44100)
    return (None, None, None)


def _extract_year(value: Any) -> int | None:
    if value is None:
        return None
    if isinstance(value, int) and 1900 <= value <= 2100:
        return value
    match = re.match(r"^(\d{4})", str(value).strip())
    return int(match.group(1)) if match else None


def format_candidate(item: dict[str, Any]) -> dict[str, Any]:
    """Normalize a Tidal API track dict into the enriched candidate contract."""
    tidal_id = item.get("id")
    artists_list = item.get("artists") or []
    if isinstance(artists_list, list) and artists_list:
        artist_names = [
            str(a.get("name") if isinstance(a, dict) else a).strip()
            for a in artists_list
            if a
        ]
        artist = ", ".join(n for n in artist_names if n)
    else:
        raw_artist = item.get("artist")
        if isinstance(raw_artist, dict):
            artist = str(raw_artist.get("name") or "").strip()
        else:
            artist = str(raw_artist or "").strip()

    album_obj = item.get("album")
    if isinstance(album_obj, dict):
        album = str(album_obj.get("title") or "").strip() or None
        year = _extract_year(album_obj.get("releaseDate")) or _extract_year(
            item.get("streamStartDate")
        )
    else:
        album = str(album_obj).strip() if album_obj else None
        year = _extract_year(item.get("year") or item.get("streamStartDate"))

    raw_duration = item.get("duration")
    duration_s: int | None = None
    if raw_duration is not None:
        try:
            duration_s = int(round(float(raw_duration)))
        except (TypeError, ValueError):
            duration_s = None

    codec, bit_depth, sample_rate = _infer_tidal_audio_meta(item)
    if item.get("codec"):
        codec = str(item["codec"])
    if item.get("bit_depth") is not None:
        bit_depth = item["bit_depth"]
    if item.get("sample_rate") is not None:
        sample_rate = item["sample_rate"]

    return {
        "id": tidal_id,
        "title": str(item.get("title") or "").strip(),
        "version": item.get("version") or None,
        "artist": artist,
        "album": album,
        "year": year,
        "duration_s": duration_s,
        "duration_seconds": duration_s,
        "codec": codec,
        "bit_depth": bit_depth,
        "sample_rate": sample_rate,
        "explicit": bool(item.get("explicit", False)),
        "isrc": item.get("isrc") or None,
        "url": f"https://tidal.com/track/{tidal_id}" if tidal_id is not None else None,
    }


def _quality_rank_for_candidate(item: dict[str, Any]) -> int:
    media_tags = set((item.get("mediaMetadata") or {}).get("tags") or [])
    if "HIRES_LOSSLESS" in media_tags:
        return 4
    if "LOSSLESS" in media_tags:
        return 3
    q = str(item.get("audioQuality") or "").upper()
    if q in QUALITY_RANK:
        return QUALITY_RANK[q]
    if item.get("bit_depth") == 24:
        return 4
    if str(item.get("codec") or "").upper() == "FLAC":
        return 3
    return 1


def compute_duration_drift(
    expected_duration_ms: Any, actual_duration_s: Any
) -> tuple[float | None, str | None]:
    """Return (drift_seconds, warning_message) if duration differs by more than threshold."""
    if expected_duration_ms is None or actual_duration_s is None:
        return (None, None)
    try:
        expected_s = float(expected_duration_ms) / 1000.0
        actual_s = float(actual_duration_s)
    except (TypeError, ValueError):
        return (None, None)
    if not (math.isfinite(expected_s) and math.isfinite(actual_s)) or expected_s <= 0 or actual_s <= 0:
        return (None, None)
    drift = round(actual_s - expected_s, 1)
    if abs(drift) > DURATION_DRIFT_THRESHOLD_S:
        warning = (
            f"Duration differs by {drift:+.1f}s "
            f"(Spotify {int(round(expected_s))}s vs Tidal {int(round(actual_s))}s) "
            "— verify Radio Edit vs Extended Mix"
        )
        return (drift, warning)
    return (drift, None)


_EXTENDED_TAGS = frozenset({"extended", "club mix"})
_CONFLICTING_VERSION_TAGS = frozenset(
    {
        "remix",
        "live",
        "acoustic",
        "instrumental",
        "vip",
        "dub",
        "sped up",
        "slowed",
        "rework",
        "bootleg",
        "remaster",
    }
)


def _same_base_artist_and_title(candidate: dict[str, Any], metadata: dict[str, Any]) -> bool:
    target_title = str(metadata.get("title") or "")
    target_artist = str(metadata.get("artist") or "")
    if not target_artist and isinstance(metadata.get("artists"), list):
        target_artist = ", ".join(str(a) for a in metadata["artists"] if a)
    base_target = strip_version_parentheticals(target_title)
    base_cand = strip_version_parentheticals(candidate.get("title"))
    if not (base_target and base_cand and base_target == base_cand):
        return False
    norm_target_artist = normalize_text(target_artist)
    norm_cand_artist = normalize_text(candidate.get("artist"))
    return bool(
        norm_target_artist
        and norm_cand_artist
        and (
            norm_target_artist == norm_cand_artist
            or norm_target_artist in norm_cand_artist
            or norm_cand_artist in norm_target_artist
        )
    )


def _is_extended_upgrade(candidate: dict[str, Any], metadata: dict[str, Any]) -> bool:
    """True when candidate is an Extended/Club Mix of the same artist and base track."""
    cand_tags = extract_version_tags(candidate.get("title"), candidate.get("version"))
    if not (cand_tags & _EXTENDED_TAGS):
        return False
    if not _same_base_artist_and_title(candidate, metadata):
        return False
    target_title = str(metadata.get("title") or "")
    target_tags = extract_version_tags(target_title)
    if (cand_tags & _CONFLICTING_VERSION_TAGS) != (target_tags & _CONFLICTING_VERSION_TAGS):
        return False
    duration_ms = metadata.get("duration_ms")
    cand_dur = candidate.get("duration_s")
    if duration_ms is not None and cand_dur is not None:
        try:
            wanted_s = float(duration_ms) / 1000.0
            found_s = float(cand_dur)
            if found_s < wanted_s - DURATION_DRIFT_THRESHOLD_S:
                return False
            if found_s > wanted_s * 3.0 + 60.0:
                return False
        except (TypeError, ValueError):
            pass
    return True


def score_candidate(candidate: dict[str, Any], metadata: dict[str, Any]) -> float:
    """Score how closely a Tidal candidate matches Spotify metadata."""
    target_isrc = str(metadata.get("isrc") or "").strip().upper()
    cand_isrc = str(candidate.get("isrc") or "").strip().upper()
    prefer_extended = bool(metadata.get("prefer_extended"))
    if target_isrc and cand_isrc and target_isrc == cand_isrc and not prefer_extended:
        return 1000.0 + _quality_rank_for_candidate(candidate)

    score = 0.0
    target_title = str(metadata.get("title") or "")
    target_artist = str(metadata.get("artist") or "")
    if not target_artist and isinstance(metadata.get("artists"), list):
        target_artist = ", ".join(str(a) for a in metadata["artists"] if a)

    cand_title_full = (
        f"{candidate.get('title', '')} {candidate.get('version') or ''}".strip()
    )
    norm_target_title = normalize_text(target_title)
    norm_cand_full = normalize_text(cand_title_full)
    base_target = strip_version_parentheticals(target_title)
    base_cand = strip_version_parentheticals(candidate.get("title"))

    if norm_target_title and norm_target_title == norm_cand_full:
        score += 50.0
    elif base_target and base_target == base_cand:
        score += 35.0
    elif base_target and base_cand and (base_target in base_cand or base_cand in base_target):
        score += 18.0
    else:
        t_tokens = set(base_target.split())
        c_tokens = set(base_cand.split())
        if t_tokens and c_tokens:
            overlap = len(t_tokens & c_tokens) / max(len(t_tokens), len(c_tokens))
            score += 25.0 * overlap

    extended_same_track = prefer_extended and _is_extended_upgrade(candidate, metadata)

    # Version tag alignment prevents silently substituting Remix/Radio Edit/Live.
    target_tags = extract_version_tags(target_title)
    cand_tags = extract_version_tags(candidate.get("title"), candidate.get("version"))
    target_versions = extract_version_descriptors(target_title)
    cand_versions = extract_version_descriptors(candidate.get("title"), candidate.get("version"))
    if extended_same_track:
        score += 20.0
    elif target_tags == cand_tags and target_versions != cand_versions:
        # Same kind of version, different one: another remixer, or a variant no keyword covers.
        # One side merely saying more ("Live" / "Live at Wembley") is the milder case.
        target_words = {word for text in target_versions for word in text.split()}
        cand_words = {word for text in cand_versions for word in text.split()}
        nested = bool(target_words and cand_words) and (
            target_words <= cand_words or cand_words <= target_words
        )
        score -= 18.0 if nested else 30.0
    elif target_tags == cand_tags:
        score += 20.0
    elif target_tags.issubset(cand_tags) or cand_tags.issubset(target_tags):
        score -= 18.0
    else:
        score -= 30.0

    # Artist overlap.
    norm_target_artist = normalize_text(target_artist)
    norm_cand_artist = normalize_text(candidate.get("artist"))
    if norm_target_artist and norm_cand_artist:
        if norm_target_artist == norm_cand_artist:
            score += 30.0
        elif norm_target_artist in norm_cand_artist or norm_cand_artist in norm_target_artist:
            score += 22.0
        else:
            t_art = set(norm_target_artist.split())
            c_art = set(norm_cand_artist.split())
            if t_art and c_art:
                score += 25.0 * (len(t_art & c_art) / max(len(t_art), len(c_art)))

    # Duration proximity.
    if extended_same_track:
        score += 35.0

    duration_ms = metadata.get("duration_ms")
    cand_dur = candidate.get("duration_s")
    if duration_ms is not None and cand_dur is not None:
        try:
            diff = abs(float(cand_dur) - float(duration_ms) / 1000.0)
            if diff <= 2.0:
                score += 20.0
            elif diff <= 5.0:
                score += 12.0
            elif extended_same_track and float(cand_dur) >= float(duration_ms) / 1000.0:
                # DJ Extended/Club Mixes are intentionally longer than Spotify Radio Edits.
                score += 20.0
            elif diff <= 15.0:
                score -= 10.0
            else:
                score -= 25.0
        except (TypeError, ValueError):
            pass

    score += _quality_rank_for_candidate(candidate) * 1.5
    return score


def _duration_disagrees(candidate: dict[str, Any], metadata: dict[str, Any]) -> bool:
    """True when both lengths are known and differ by more than the drift threshold."""
    try:
        wanted = float(metadata.get("duration_ms")) / 1000.0
        found = float(candidate.get("duration_s"))
    except (TypeError, ValueError):
        return False
    return abs(found - wanted) > DURATION_DRIFT_THRESHOLD_S


def select_best_candidate(
    raw_items: list[dict[str, Any]], metadata: dict[str, Any]
) -> tuple[dict[str, Any] | None, list[dict[str, Any]], str]:
    """Pick a deterministic Tidal match or return enriched candidates for user selection.

    Returns (chosen_candidate_or_None, formatted_candidates, match_method).
    """
    candidates = [format_candidate(item) for item in raw_items if item.get("id") is not None]
    if not candidates:
        return (None, [], "none")

    prefer_extended = bool(metadata.get("prefer_extended"))

    # 1. Exact ISRC match first (upgrading to Extended/Club Mix when requested).
    target_isrc = str(metadata.get("isrc") or "").strip().upper()
    if target_isrc:
        isrc_matches = [
            c for c in candidates if str(c.get("isrc") or "").strip().upper() == target_isrc
        ]
        if isrc_matches:
            isrc_matches.sort(
                key=lambda c: (
                    _quality_rank_for_candidate(c),
                    c.get("bit_depth") or 0,
                    c.get("sample_rate") or 0,
                ),
                reverse=True,
            )
            top = isrc_matches[0]
            top_is_extended = bool(
                extract_version_tags(top.get("title"), top.get("version")) & _EXTENDED_TAGS
            )
            if prefer_extended and not top_is_extended:
                extended_upgrades = [c for c in candidates if _is_extended_upgrade(c, metadata)]
                if extended_upgrades:
                    extended_upgrades.sort(
                        key=lambda c: (
                            score_candidate(c, metadata),
                            _quality_rank_for_candidate(c),
                            c.get("bit_depth") or 0,
                            c.get("sample_rate") or 0,
                        ),
                        reverse=True,
                    )
                    ext_ids = {c["id"] for c in extended_upgrades}
                    ordered_ext = extended_upgrades + [
                        c for c in isrc_matches if c["id"] not in ext_ids
                    ]
                    return (extended_upgrades[0], ordered_ext[:10], "extended_upgrade")
            # If all ISRC matches represent the same recording (similar duration & version),
            # pick the highest lossless quality tier automatically.
            distinct = [
                c
                for c in isrc_matches
                if (c.get("version") or "").lower() != (top.get("version") or "").lower()
                or (
                    c.get("duration_s") is not None
                    and top.get("duration_s") is not None
                    and abs(c["duration_s"] - top["duration_s"]) > DURATION_DRIFT_THRESHOLD_S
                )
            ]
            if not distinct:
                return (top, isrc_matches, "isrc")
            return (None, isrc_matches[:10], "isrc_ambiguous")

    # 2. Score artist + title + duration fallback.
    scored = [(score_candidate(c, metadata), c) for c in candidates]
    scored.sort(key=lambda pair: pair[0], reverse=True)
    ordered = [c for _, c in scored[:10]]

    if len(scored) == 1:
        top_score, top_cand = scored[0]
        # With nothing to compare it against, a lone result is taken only if its length agrees
        # too: a different length is the one sign left that it is another version.
        if top_score >= 60.0 and not _duration_disagrees(top_cand, metadata):
            return (top_cand, ordered, "search")
        return (None, ordered, "ambiguous")

    top_score, top_cand = scored[0]
    second_score, second_cand = scored[1]

    # Clear winner with high score and margin, or identical recording at higher quality.
    same_recording = (
        normalize_text(top_cand.get("title")) == normalize_text(second_cand.get("title"))
        and (top_cand.get("version") or "").lower() == (second_cand.get("version") or "").lower()
        and normalize_text(top_cand.get("artist")) == normalize_text(second_cand.get("artist"))
        and top_cand.get("duration_s") is not None
        and second_cand.get("duration_s") is not None
        and abs(top_cand["duration_s"] - second_cand["duration_s"]) <= 2
    )
    if top_score >= 85.0 and (top_score - second_score >= 15.0 or same_recording):
        return (top_cand, ordered, "search")

    # Optional Gemini Decision 1 disambiguation for ambiguous candidates.
    try:
        import decisions as _decisions

        if _decisions.is_configured():
            picked = _decisions.disambiguate_tidal_candidates(
                metadata,
                ordered,
                prefer_extended=bool(metadata.get("prefer_extended")),
            )
            if picked is not None:
                return (picked, ordered, "decision_ai")
    except Exception:
        pass

    return (None, ordered, "ambiguous")


class TidalClient:
    """Minimal stdlib HTTP client for Tidal catalog lookup using tiddl's local auth.json."""

    API_BASE = "https://api.tidal.com/v1"

    def __init__(
        self,
        auth_path: str | Path | None = None,
        *,
        timeout: int = 15,
    ) -> None:
        self.auth_path = Path(
            auth_path
            or os.environ.get("TIDDL_AUTH_FILE")
            or tidal_auth.auth_file()
        )
        self.timeout = timeout

    def load_auth(self, *, allow_refresh: bool = True) -> tuple[str, str]:
        if not self.auth_path.is_file():
            raise RuntimeError(
                f"Tidal auth file not found at {self.auth_path}; run `tiddl auth login` first"
            )
        try:
            data = json.loads(self.auth_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise RuntimeError(f"Could not read Tidal auth file: {exc}") from exc

        token = (
            data.get("token")
            or data.get("access_token")
            or data.get("accessToken")
            or (data.get("auth") or {}).get("token")
            or (data.get("auth") or {}).get("access_token")
        )
        country = (
            data.get("country_code")
            or data.get("countryCode")
            or (data.get("auth") or {}).get("country_code")
            or "US"
        )
        if not token:
            raise RuntimeError("Tidal auth file is missing an access token")
        expires_at = data.get("expires_at")
        expired = isinstance(expires_at, (int, float)) and expires_at < time.time() + 60
        if expired and allow_refresh and self._refresh():
            return self.load_auth(allow_refresh=False)
        return (str(token), str(country))

    def _refresh(self) -> bool:
        """Tidal tokens last about a day; tiddl knows how to renew its own."""
        tiddl = find_tiddl()
        if not tiddl:
            return False
        try:
            completed = run_subprocess([tiddl, "auth", "refresh"], timeout=30)
        except (subprocess.TimeoutExpired, OSError):
            return False
        return completed.returncode == 0

    def _get_json(
        self, path: str, params: dict[str, Any], *, _retried_auth: bool = False
    ) -> dict[str, Any]:
        token, country = self.load_auth()
        merged = dict(params)
        merged.setdefault("countryCode", country)
        url = f"{self.API_BASE}{path}?{urllib.parse.urlencode(merged)}"
        req = urllib.request.Request(
            url,
            headers={
                "Authorization": f"Bearer {token}",
                "Accept": "application/json",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code == 401 and not _retried_auth and self._refresh():
                return self._get_json(path, params, _retried_auth=True)
            raise RuntimeError(f"Tidal API returned HTTP {exc.code}") from exc
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
            raise RuntimeError(f"Tidal API request failed: {exc}") from exc

    def get_playback_info(
        self, tidal_id: str | int, audio_quality: str = "HI_RES_LOSSLESS"
    ) -> dict[str, Any]:
        return self._get_json(
            f"/tracks/{tidal_id}/playbackinfopostpaywall",
            {
                "audioquality": audio_quality,
                "playbackmode": "STREAM",
                "assetpresentation": "FULL",
            },
        )

    def search_by_isrc(self, isrc: str) -> list[dict[str, Any]]:
        cleaned = str(isrc).strip().upper()
        if not cleaned:
            return []
        try:
            payload = self._get_json("/tracks", {"isrc": cleaned, "limit": 20})
            items = payload.get("items")
            if isinstance(items, list) and items:
                return items
        except RuntimeError:
            pass
        # Fallback to search endpoint filtered by ISRC.
        payload = self._get_json("/search/tracks", {"query": cleaned, "limit": 15})
        items = payload.get("items")
        return items if isinstance(items, list) else []

    def search_tracks(self, query: str, limit: int = 15) -> list[dict[str, Any]]:
        cleaned = str(query).strip()
        if not cleaned:
            return []
        payload = self._get_json("/search/tracks", {"query": cleaned, "limit": limit})
        items = payload.get("items")
        return items if isinstance(items, list) else []

    def get_track(self, tidal_id: str | int) -> dict[str, Any]:
        return self._get_json(f"/tracks/{tidal_id}", {})


def fetch_spotify_oembed(url: str, timeout: int = 10) -> dict[str, Any]:
    """Lightweight fallback to recover track title when a caller omits Spotify metadata."""
    oembed_url = f"https://open.spotify.com/oembed?{urllib.parse.urlencode({'url': url})}"
    req = urllib.request.Request(oembed_url, headers={"Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            if isinstance(data, dict) and data.get("title"):
                return {"title": str(data["title"])}
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError):
        pass
    return {}


def probe_audio(file_path: str | Path, *, timeout: int = 30) -> dict[str, Any]:
    """Inspect audio file metadata using ffprobe."""
    path = Path(file_path)
    info: dict[str, Any] = {
        "size_bytes": path.stat().st_size if path.is_file() else None,
        "codec": path.suffix.lstrip(".").upper() or None,
    }
    if not path.is_file():
        return info
    ffprobe = find_ffprobe()
    if not ffprobe:
        return _probe_with_mutagen(path, info)

    try:
        completed = run_subprocess(
            [
                ffprobe,
                "-v",
                "quiet",
                "-print_format",
                "json",
                "-show_format",
                "-show_streams",
                str(path),
            ],
            timeout=timeout,
        )
    except (subprocess.TimeoutExpired, OSError):
        return info

    if completed.returncode != 0 or not completed.stdout.strip():
        return info

    try:
        data = json.loads(completed.stdout)
    except json.JSONDecodeError:
        return info

    streams = data.get("streams") or []
    audio_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)
    fmt = data.get("format") or {}

    if audio_stream:
        codec_name = audio_stream.get("codec_name")
        if codec_name:
            info["codec"] = str(codec_name).upper()
        sample_rate = audio_stream.get("sample_rate")
        if sample_rate is not None:
            try:
                sr_int = int(sample_rate)
                info["sample_rate_hz"] = sr_int
                info["sample_rate"] = sr_int
            except (TypeError, ValueError):
                pass
        bits = audio_stream.get("bits_per_raw_sample") or audio_stream.get("bits_per_sample")
        if bits is not None:
            try:
                bits_int = int(bits)
                if bits_int > 0:
                    info["bit_depth"] = bits_int
                    info["bits_per_sample"] = bits_int
            except (TypeError, ValueError):
                pass
        channels = audio_stream.get("channels")
        if channels is not None:
            try:
                info["channels"] = int(channels)
            except (TypeError, ValueError):
                pass

    duration = (audio_stream or {}).get("duration") or fmt.get("duration")
    if duration is not None:
        try:
            info["duration_s"] = round(float(duration), 2)
        except (TypeError, ValueError):
            pass

    bit_rate = (audio_stream or {}).get("bit_rate") or fmt.get("bit_rate")
    if bit_rate is not None:
        try:
            info["bitrate"] = int(bit_rate)
        except (TypeError, ValueError):
            pass

    return info


def _probe_with_mutagen(path: Path, info: dict[str, Any]) -> dict[str, Any]:
    """The same fields as the ffprobe path, read by mutagen, so FLAC downloads need no ffmpeg."""
    try:
        import mutagen  # type: ignore[import-not-found]

        audio = mutagen.File(str(path))
    except Exception:
        return info
    stream = getattr(audio, "info", None)
    if stream is None:
        return info

    sample_rate = getattr(stream, "sample_rate", None)
    if isinstance(sample_rate, int) and sample_rate > 0:
        info["sample_rate_hz"] = sample_rate
        info["sample_rate"] = sample_rate
    bits = getattr(stream, "bits_per_sample", None)
    if isinstance(bits, int) and bits > 0:
        info["bit_depth"] = bits
        info["bits_per_sample"] = bits
    channels = getattr(stream, "channels", None)
    if isinstance(channels, int) and channels > 0:
        info["channels"] = channels
    length = getattr(stream, "length", None)
    if isinstance(length, (int, float)) and length > 0:
        info["duration_s"] = round(float(length), 2)
    bitrate = getattr(stream, "bitrate", None)
    if isinstance(bitrate, int) and bitrate > 0:
        info["bitrate"] = bitrate
    return info


def transcode_audio(
    source_path: str | Path,
    target_format: str,
    *,
    download_root: Path,
    timeout: int = 180,
) -> Path:
    """Transcode a lossless audio file to AIFF (16/44.1), WAV (16/44.1), or MP3 (320 kbps)."""
    fmt = target_format.strip().lower()
    if fmt not in TRANSCODE_FORMATS:
        raise ValueError(f"unsupported transcode format: {target_format!r}")

    src = Path(source_path).resolve()
    root = Path(download_root).resolve()
    src.relative_to(root)  # raises ValueError if outside root

    target_ext = FORMAT_EXTENSIONS[fmt]
    already_ext = AIFF_EXTENSIONS if fmt == "aiff" else {target_ext}
    if src.suffix.lower() in already_ext:
        return src

    ffmpeg = find_ffmpeg()
    if not ffmpeg:
        raise RuntimeError(
            f"ffmpeg is required for {fmt.upper()} transcoding but was not found on PATH"
        )

    dest = src.with_suffix(target_ext)
    fd, tmp_name = tempfile.mkstemp(prefix=".crate-", suffix=target_ext, dir=str(dest.parent))
    os.close(fd)
    tmp_path = Path(tmp_name)

    if fmt == "aiff":
        codec_args = [
            "-map",
            "0:a:0",
            "-map",
            "0:v?",
            "-c:a",
            "pcm_s16be",
            "-ar",
            "44100",
            "-c:v",
            "copy",
            "-write_id3v2",
            "1",
            "-id3v2_version",
            "3",
        ]
    elif fmt == "wav":
        codec_args = [
            "-map",
            "0:a:0",
            "-c:a",
            "pcm_s16le",
            "-ar",
            "44100",
        ]
    else:  # mp3
        codec_args = [
            "-map",
            "0:a:0",
            "-map",
            "0:v?",
            "-c:a",
            "libmp3lame",
            "-b:a",
            "320k",
            "-c:v",
            "copy",
            "-id3v2_version",
            "3",
        ]

    cmd = [ffmpeg, "-y", "-i", str(src), *codec_args, str(tmp_path)]
    try:
        completed = run_subprocess(cmd, timeout=timeout)
        if completed.returncode != 0 or not tmp_path.is_file() or tmp_path.stat().st_size == 0:
            err_line = (completed.stderr or "").strip().splitlines()
            detail = err_line[-1] if err_line else f"ffmpeg exited {completed.returncode}"
            raise RuntimeError(f"{fmt.upper()} transcode failed: {detail}")
        os.replace(tmp_path, dest)
        return dest
    except Exception:
        try:
            tmp_path.unlink(missing_ok=True)
        except OSError:
            pass
        raise


def transcode_to_aiff(
    source_path: str | Path,
    *,
    download_root: Path,
    timeout: int = 180,
) -> Path:
    """Transcode an audio file to CDJ-safe 16-bit/44.1kHz AIFF, preserving cover art."""
    return transcode_audio(source_path, "aiff", download_root=download_root, timeout=timeout)


def build_dj_comment(metadata: dict[str, Any]) -> str:
    """Build a compact DJ comment line (Camelot, key, energy, custom note)."""
    parts: list[str] = []
    camelot = str(metadata.get("camelot") or "").strip()
    key = str(metadata.get("key") or "").strip()
    if camelot:
        parts.append(camelot)
    if key and key.lower() != camelot.lower():
        parts.append(key)

    energy = metadata.get("energy")
    if energy is not None:
        try:
            val = float(energy)
            if math.isfinite(val):
                pct = int(round(val * 100)) if 0.0 <= val <= 1.0 else int(round(val))
                parts.append(f"Energy {pct}%")
        except (TypeError, ValueError):
            pass

    custom = str(metadata.get("comment") or "").strip()
    if custom:
        parts.append(custom)
    return " · ".join(parts)


# UTF-16 with a byte-order mark: the Unicode text encoding ID3v2.3 has. UTF-8 (3) is v2.4 only.
ID3V23_ENCODING = 1


def tag_audio_file(
    file_path: str | Path, metadata: dict[str, Any] | None, *, overwrite: bool = True
) -> dict[str, Any]:
    """Write DJ metadata tags (BPM, INITIALKEY, COMMENT, ISRC) via mutagen, preserving cover art.

    With ``overwrite=False`` only empty fields are filled. That is for a file that was already on
    disk: its comment, key or BPM may have been edited by hand since, and a repeat request must
    not undo that.

    Non-fatal when mutagen is unavailable or metadata has no DJ fields.
    """
    if not metadata or not isinstance(metadata, dict):
        return {"tagged": False, "reason": "no metadata"}

    bpm_str: str | None = None
    raw_bpm = metadata.get("bpm")
    if raw_bpm is not None:
        try:
            bpm_val = float(raw_bpm)
            if math.isfinite(bpm_val) and bpm_val > 0:
                bpm_str = str(int(round(bpm_val)))
        except (TypeError, ValueError):
            pass

    initial_key = str(metadata.get("camelot") or metadata.get("key") or "").strip() or None
    comment = build_dj_comment(metadata) or None
    isrc = str(metadata.get("isrc") or "").strip().upper() or None

    if not any((bpm_str, initial_key, comment, isrc)):
        return {"tagged": False, "reason": "no taggable fields"}

    try:
        from mutagen.aiff import AIFF
        from mutagen.flac import FLAC
        from mutagen.id3 import COMM, TBPM, TKEY, TSRC
    except ImportError:
        return {"tagged": False, "warning": "mutagen is not installed; skipped DJ metadata tagging"}

    path = Path(file_path)
    suffix = path.suffix.lower()

    try:
        if suffix == ".flac":
            audio = FLAC(str(path))
            # FLAC.save() preserves embedded Picture blocks automatically.
            if bpm_str and (overwrite or not audio.get("BPM")):
                audio["BPM"] = [bpm_str]
            if initial_key and (overwrite or not audio.get("INITIALKEY")):
                audio["INITIALKEY"] = [initial_key]
            if comment and (overwrite or not audio.get("COMMENT")):
                audio["COMMENT"] = [comment]
            if isrc and not audio.get("ISRC"):
                audio["ISRC"] = [isrc]
            audio.save()
            return {"tagged": True, "format": "flac"}

        if suffix in AIFF_EXTENSIONS:
            audio = AIFF(str(path))
            _write_id3_tags(audio, bpm_str, initial_key, comment, isrc, overwrite=overwrite)
            return {"tagged": True, "format": "aiff"}

        if suffix == ".wav":
            from mutagen.wave import WAVE

            audio = WAVE(str(path))
            _write_id3_tags(audio, bpm_str, initial_key, comment, isrc, overwrite=overwrite)
            return {"tagged": True, "format": "wav"}

        if suffix == ".mp3":
            from mutagen.mp3 import MP3

            audio = MP3(str(path))
            _write_id3_tags(audio, bpm_str, initial_key, comment, isrc, overwrite=overwrite)
            return {"tagged": True, "format": "mp3"}

        if suffix == ".m4a":
            from mutagen.mp4 import MP4, MP4FreeForm

            audio = MP4(str(path))
            if audio.tags is None:
                audio.add_tags()
            if bpm_str and (overwrite or not audio.tags.get("tmpo")):
                audio.tags["tmpo"] = [int(bpm_str)]
            if initial_key and (overwrite or not audio.tags.get("----:com.apple.iTunes:initialkey")):
                audio.tags["----:com.apple.iTunes:initialkey"] = [
                    MP4FreeForm(initial_key.encode("utf-8"))
                ]
            if comment and (overwrite or not audio.tags.get("\xa9cmt")):
                audio.tags["\xa9cmt"] = [comment]
            if isrc and not audio.tags.get("----:com.apple.iTunes:ISRC"):
                audio.tags["----:com.apple.iTunes:ISRC"] = [MP4FreeForm(isrc.encode("utf-8"))]
            audio.save()
            return {"tagged": True, "format": "m4a"}
    except Exception as exc:
        return {"tagged": False, "warning": f"DJ metadata tagging failed: {exc}"}

    return {"tagged": False, "reason": f"unsupported tag format {suffix}"}


def _write_id3_tags(
    audio: Any,
    bpm_str: str | None,
    initial_key: str | None,
    comment: str | None,
    isrc: str | None,
    *,
    overwrite: bool,
) -> None:
    """Write ID3v2.3 DJ frames (TBPM, TKEY, COMM, TSRC) onto an AIFF, WAV, or MP3 mutagen object."""
    from mutagen.id3 import COMM, TBPM, TKEY, TSRC

    if audio.tags is None:
        audio.add_tags()
    # Existing APIC cover art frames remain untouched when setting individual frames.
    if bpm_str and (overwrite or not audio.tags.getall("TBPM")):
        audio.tags.delall("TBPM")
        audio.tags.add(TBPM(encoding=ID3V23_ENCODING, text=[bpm_str]))
    if initial_key and (overwrite or not audio.tags.getall("TKEY")):
        audio.tags.delall("TKEY")
        audio.tags.add(TKEY(encoding=ID3V23_ENCODING, text=[initial_key]))
    if comment and (overwrite or not audio.tags.getall("COMM")):
        audio.tags.delall("COMM")
        audio.tags.add(COMM(encoding=ID3V23_ENCODING, lang="eng", desc="", text=[comment]))
    if isrc and not audio.tags.getall("TSRC"):
        audio.tags.add(TSRC(encoding=ID3V23_ENCODING, text=[isrc]))
    # mutagen saves ID3v2.4 unless told otherwise; v2.3 is what Rekordbox and CDJs read reliably.
    audio.save(v2_version=3)


def _snapshot_audio_files(download_root: Path) -> dict[Path, float]:
    snapshot: dict[Path, float] = {}
    if not download_root.exists():
        return snapshot
    for path in download_root.rglob("*"):
        if path.is_file() and path.suffix.lower() in AUDIO_EXTENSIONS and not path.name.startswith("."):
            try:
                snapshot[path.resolve()] = path.stat().st_mtime
            except OSError:
                continue
    return snapshot


def _existing_file_for_id(
    files: dict[Path, float], tidal_id: str | int, output_format: str = "flac"
) -> Path | None:
    """An earlier download of this Tidal ID that suits the format asked for, newest first.

    The ID is matched as the whole `[<id>]` token the output template writes: as a bare substring
    123456 would also match "[1234567]". For transcoded formats (AIFF/WAV/MP3), an existing file
    in that exact format wins and a lossless source is second best to transcode from. For M4A only
    an existing `.m4a` matches. For FLAC/FLAC16 only a lossless source (or tiddl's `.m4a` fallback
    when no `.flac` exists) matches.
    """
    token = f"[{tidal_id}]"
    named = [(mtime, path) for path, mtime in files.items() if token in path.name]
    if not named:
        return None

    transcoded_exts = AIFF_EXTENSIONS | {".wav", ".mp3"}
    sources = [item for item in named if item[1].suffix.lower() not in transcoded_exts]
    flac_sources = [item for item in sources if item[1].suffix.lower() == ".flac"]

    if output_format in TRANSCODE_FORMATS:
        target_exts = AIFF_EXTENSIONS if output_format == "aiff" else {FORMAT_EXTENSIONS[output_format]}
        exact = [item for item in named if item[1].suffix.lower() in target_exts]
        wanted = exact or flac_sources or sources
    elif output_format == "m4a":
        wanted = [item for item in named if item[1].suffix.lower() == ".m4a"]
    else:
        # tiddl writes .m4a for tracks Tidal has no lossless stream of; a .flac beside it wins.
        wanted = flac_sources or sources

    return max(wanted)[1] if wanted else None


def _find_downloaded_file(
    download_root: Path,
    before: dict[Path, float],
    stdout: str,
    tidal_id: str | int,
    output_format: str = "flac",
) -> tuple[Path | None, bool]:
    """Locate the file written or matched by tiddl inside download_root.

    Returns (path, already_existed).
    """
    root = download_root.resolve()
    after = _snapshot_audio_files(root)

    # Prefer newly created or updated files.
    changed = [
        (mtime, path)
        for path, mtime in after.items()
        if path not in before or mtime > before[path] + 1e-6
    ]
    if changed:
        changed.sort(reverse=True)
        return (changed[0][1], False)

    # Parse any explicit file path printed by tiddl stdout.
    for line in reversed(stdout.splitlines()):
        cleaned = line.strip().strip("\"'")
        if not cleaned:
            continue
        candidate = Path(cleaned)
        if not candidate.is_absolute():
            candidate = root / candidate
        try:
            resolved = candidate.resolve()
            resolved.relative_to(root)
            if resolved.is_file() and resolved.suffix.lower() in AUDIO_EXTENSIONS:
                return (resolved, True)
        except (OSError, ValueError):
            continue

    # Check if an existing file already carries the Tidal ID in its filename.
    existing = _existing_file_for_id(after, tidal_id, output_format)
    return (existing, existing is not None)


# One flat file per track, named so an earlier download of the same Tidal ID is recognised.
TIDDL_OUTPUT_TEMPLATE = "{item.artist} - {item.title} [{item.id}]"
_ILLEGAL_FILENAME_RE = re.compile(r'[<>:"/\\|?*\x00-\x1f\x7f]')
_CONTENT_RANGE_TOTAL_RE = re.compile(r"bytes\s+\d+-\d+/(\d+)", re.IGNORECASE)


MAX_FILENAME_STEM_LEN = 140
MAX_DASH_SEGMENTS = 5000


def _sanitize_filename_stem(value: str, max_len: int = MAX_FILENAME_STEM_LEN) -> str:
    cleaned = _ILLEGAL_FILENAME_RE.sub("_", value)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" .")
    if max_len > 0 and len(cleaned) > max_len:
        cleaned = cleaned[:max_len].rstrip(" .-_")
    return cleaned or "Track"


def format_direct_track_stem(raw_track: dict[str, Any] | None, tidal_id: str | int) -> str:
    """Build `<Artist> - <Title> [<id>]` matching TIDDL_OUTPUT_TEMPLATE and `[<id>]` lookup."""
    track = raw_track or {}
    artist = ""
    raw_artist = track.get("artist")
    if isinstance(raw_artist, dict):
        artist = str(raw_artist.get("name") or "").strip()
    elif isinstance(raw_artist, str):
        artist = raw_artist.strip()
    if not artist and isinstance(track.get("artists"), list):
        names = [
            str(a.get("name") if isinstance(a, dict) else a).strip()
            for a in track["artists"]
            if a
        ]
        artist = ", ".join(n for n in names if n)

    title = str(track.get("title") or "").strip()
    version = str(track.get("version") or "").strip()
    if version and version.lower() not in title.lower():
        title = f"{title} ({version})" if title else version

    head = f"{artist} - {title}".strip(" -") if (artist or title) else f"Track {tidal_id}"
    return f"{_sanitize_filename_stem(head)} [{tidal_id}]"


def parse_stream_manifest(playback_info: dict[str, Any]) -> tuple[list[str], str, str]:
    """Decode Tidal BTS or MPEG-DASH stream manifest into `(urls, codecs, default_ext)`."""
    raw_manifest = playback_info.get("manifest")
    if not raw_manifest or not isinstance(raw_manifest, str):
        raise RuntimeError("Tidal stream response did not include a manifest")
    mime = str(playback_info.get("manifestMimeType") or "").strip().lower()
    audio_quality = str(playback_info.get("audioQuality") or "").strip().upper()
    decoded = base64.b64decode(raw_manifest).decode("utf-8")

    if mime == "application/vnd.tidal.bts":
        data = json.loads(decoded)
        encryption = str(data.get("encryptionType") or "NONE").strip().upper()
        if encryption not in {"", "NONE"}:
            raise RuntimeError(f"Encrypted Tidal stream ({encryption}) requires fallback")
        urls = [str(u) for u in (data.get("urls") or []) if u]
        codecs = str(data.get("codecs") or "").strip().lower()
    elif mime == "application/dash+xml":
        ns = "{urn:mpeg:dash:schema:mpd:2011}"
        tree = ET.fromstring(decoded)
        rep = tree.find(f"{ns}Period/{ns}AdaptationSet/{ns}Representation")
        if rep is None:
            raise RuntimeError("DASH manifest missing Representation element")
        codecs = str(rep.get("codecs") or "").strip().lower()
        rep_id = str(rep.get("id") or "")
        seg_tpl = rep.find(f"{ns}SegmentTemplate")
        if seg_tpl is None:
            raise RuntimeError("DASH manifest missing SegmentTemplate")
        media_tpl = seg_tpl.get("media")
        if not media_tpl:
            raise RuntimeError("DASH SegmentTemplate missing media URL template")
        timeline = seg_tpl.findall(f"{ns}SegmentTimeline/{ns}S")
        if not timeline:
            raise RuntimeError("DASH SegmentTemplate missing SegmentTimeline")
        total_segments = 0
        for elem in timeline:
            total_segments += 1
            repeat = elem.get("r")
            if repeat is not None:
                try:
                    repeat_val = int(repeat)
                except ValueError as exc:
                    raise RuntimeError(f"Invalid DASH SegmentTimeline repeat count: {repeat!r}") from exc
                if repeat_val < 0:
                    raise RuntimeError(f"Unsupported negative DASH repeat count: {repeat_val}")
                total_segments += repeat_val
            if total_segments > MAX_DASH_SEGMENTS:
                raise RuntimeError(
                    f"DASH manifest segment count exceeds safety limit ({MAX_DASH_SEGMENTS})"
                )
        init_tpl = seg_tpl.get("initialization")
        start_num = int(seg_tpl.get("startNumber") or "1")
        media_Expanded = media_tpl.replace("$RepresentationID$", rep_id)
        if init_tpl:
            urls = [init_tpl.replace("$RepresentationID$", rep_id)] + [
                media_Expanded.replace("$Number$", str(i))
                for i in range(start_num, start_num + total_segments)
            ]
        else:
            urls = [
                media_Expanded.replace("$Number$", str(i))
                for i in range(0, total_segments + 1)
            ]
    else:
        raise RuntimeError(f"Unsupported Tidal manifest MIME type: {mime!r}")

    if not urls:
        raise RuntimeError("Tidal stream manifest contained no download URLs")

    if codecs == "flac":
        ext = ".m4a" if audio_quality == "HI_RES_LOSSLESS" else ".flac"
    elif codecs.startswith("mp4") or codecs in {"eac3", "ac4", "aac"}:
        ext = ".m4a"
    else:
        raise RuntimeError(f"Unsupported Tidal stream codec: {codecs!r}")

    return (urls, codecs, ext)


# Windows text-mode descriptors expand LF to CRLF, invalidating byte offsets.
_BINARY_OUTPUT_FLAGS = os.O_CREAT | os.O_RDWR | os.O_TRUNC | getattr(os, "O_BINARY", 0)


def _pwrite_all(fd: int, data: bytes, offset: int, lock: threading.Lock) -> None:
    """Write `data` at exact file `offset` without moving shared state across workers."""
    pwrite = getattr(os, "pwrite", None)
    if pwrite is not None:
        view = memoryview(data)
        written = 0
        while written < len(view):
            n = pwrite(fd, view[written:], offset + written)
            if n <= 0:
                raise OSError("short pwrite while saving audio stream")
            written += n
        return
    with lock:
        os.lseek(fd, offset, os.SEEK_SET)
        view = memoryview(data)
        written = 0
        while written < len(view):
            n = os.write(fd, view[written:])
            if n <= 0:
                raise OSError("short write while saving audio stream")
            written += n


def _cover_art_url(raw_track: dict[str, Any] | None, size: int = COVER_ART_SIZE) -> str | None:
    album = (raw_track or {}).get("album")
    cover_uid = album.get("cover") if isinstance(album, dict) else None
    if not cover_uid or not isinstance(cover_uid, str):
        return None
    clean_uid = cover_uid.strip().replace("-", "/")
    if not clean_uid:
        return None
    return f"https://resources.tidal.com/images/{clean_uid}/{size}x{size}.jpg"


async def _download_urls_aiohttp(
    urls: list[str],
    dest_path: Path,
    *,
    cover_url: str | None = None,
    timeout: int = 300,
    connections: int = PARALLEL_RANGE_CONNECTIONS,
    on_bytes: Callable[[int, int], None] | None = None,
) -> bytes | None:
    """Download a single stream via parallel HTTP Range requests or multi-URL DASH concurrently."""
    import aiohttp  # type: ignore[import-not-found]
    import asyncio

    write_lock = threading.Lock()
    bytes_written = 0
    last_emit = 0.0

    def record_chunk(n_bytes: int, total: int) -> None:
        nonlocal bytes_written, last_emit
        if n_bytes <= 0 or on_bytes is None:
            return
        bytes_written += n_bytes
        now_t = time.monotonic()
        if (total > 0 and bytes_written >= total) or (now_t - last_emit >= 0.10):
            last_emit = now_t
            try:
                on_bytes(bytes_written, total)
            except Exception:
                pass

    connector = aiohttp.TCPConnector(limit=max(4, connections + 4), ttl_dns_cache=300)
    client_timeout = aiohttp.ClientTimeout(
        total=max(30, timeout),
        connect=15,
        sock_read=max(30, min(90, timeout)),
    )

    fd = os.open(str(dest_path), _BINARY_OUTPUT_FLAGS, 0o644)
    try:
        async with aiohttp.ClientSession(
            connector=connector, timeout=client_timeout, trust_env=True
        ) as session:

            async def fetch_cover() -> bytes | None:
                if not cover_url:
                    return None
                try:
                    c_timeout = aiohttp.ClientTimeout(total=6)
                    async with session.get(cover_url, timeout=c_timeout) as c_resp:
                        if c_resp.status == 200:
                            data = await c_resp.read()
                            return data if data else None
                except Exception:
                    return None
                return None

            cover_task = asyncio.create_task(fetch_cover())

            try:
                if len(urls) == 1:
                    single_url = urls[0]
                    total_bytes = 0
                    probed_full = False
                    async with session.get(
                        single_url, headers={"Range": "bytes=0-0"}
                    ) as probe:
                        if probe.status == 206:
                            cr = probe.headers.get("Content-Range") or ""
                            m = _CONTENT_RANGE_TOTAL_RE.search(cr)
                            if m:
                                total_bytes = int(m.group(1))
                        elif probe.status == 200:
                            probed_full = True
                            cl_raw = probe.headers.get("Content-Length") or ""
                            cl_total = int(cl_raw) if cl_raw.isdigit() else 0
                            pos = 0
                            async for chunk in probe.content.iter_chunked(STREAM_CHUNK_BYTES):
                                _pwrite_all(fd, chunk, pos, write_lock)
                                pos += len(chunk)
                                record_chunk(len(chunk), cl_total)
                        else:
                            raise RuntimeError(f"Tidal CDN returned HTTP {probe.status}")

                    if not probed_full:
                        if total_bytes > MIN_PARALLEL_RANGE_BYTES:
                            os.ftruncate(fd, total_bytes)
                            parts = min(
                                max(1, connections),
                                max(2, math.ceil(total_bytes / MIN_RANGE_PART_BYTES)),
                            )
                            part_size = (total_bytes + parts - 1) // parts

                            async def download_range(idx: int) -> None:
                                lo = idx * part_size
                                hi = min(total_bytes - 1, lo + part_size - 1)
                                if lo > hi:
                                    return
                                cur = lo
                                last_err: Exception | None = None
                                for attempt in range(1, MAX_STREAM_PART_RETRIES + 1):
                                    try:
                                        async with session.get(
                                            single_url,
                                            headers={"Range": f"bytes={cur}-{hi}"},
                                        ) as resp:
                                            if resp.status != 206:
                                                raise RuntimeError(
                                                    f"Expected HTTP 206 for byte range, got {resp.status}"
                                                )
                                            async for chunk in resp.content.iter_chunked(
                                                STREAM_CHUNK_BYTES
                                            ):
                                                if not chunk:
                                                    continue
                                                end_pos = cur + len(chunk)
                                                if end_pos > hi + 1:
                                                    chunk = chunk[: (hi + 1 - cur)]
                                                _pwrite_all(fd, chunk, cur, write_lock)
                                                cur += len(chunk)
                                                record_chunk(len(chunk), total_bytes)
                                        if cur == hi + 1:
                                            return
                                        last_err = RuntimeError(
                                            f"Incomplete range {lo}-{hi} (stopped at {cur})"
                                        )
                                    except Exception as exc:
                                        last_err = exc
                                    if cur == hi + 1:
                                        return
                                    if attempt < MAX_STREAM_PART_RETRIES:
                                        await asyncio.sleep(0.25 * attempt)
                                raise RuntimeError(
                                    f"Failed downloading byte range {lo}-{hi}: {last_err}"
                                )

                            await asyncio.gather(*(download_range(i) for i in range(parts)))
                            actual_size = os.fstat(fd).st_size
                            if actual_size != total_bytes:
                                raise RuntimeError(
                                    f"Size mismatch after parallel download ({actual_size} != {total_bytes})"
                                )
                        else:
                            async with session.get(single_url) as resp:
                                if resp.status != 200:
                                    raise RuntimeError(
                                        f"Tidal CDN returned HTTP {resp.status}"
                                    )
                                pos = 0
                                cl_raw = resp.headers.get("Content-Length") or ""
                                cl_total = int(cl_raw) if cl_raw.isdigit() else total_bytes
                                async for chunk in resp.content.iter_chunked(
                                    STREAM_CHUNK_BYTES
                                ):
                                    _pwrite_all(fd, chunk, pos, write_lock)
                                    pos += len(chunk)
                                    record_chunk(len(chunk), cl_total)
                else:
                    # Multi-URL MPEG-DASH stream: fetch up to `connections` segments concurrently
                    # while writing strictly in segment index order with bounded in-flight RAM.
                    net_sem = asyncio.Semaphore(max(1, connections))
                    slot_sem = asyncio.Semaphore(max(2, connections * 2))
                    flush_lock = asyncio.Lock()
                    ready_segments: dict[int, bytes] = {}
                    next_index = 0
                    file_pos = 0
                    total_segs = len(urls)
                    done_segs = 0
                    fetched_bytes = 0

                    async def fetch_segment(idx: int, seg_url: str) -> None:
                        nonlocal next_index, file_pos, done_segs, fetched_bytes, last_emit
                        await slot_sem.acquire()
                        data: bytes | None = None
                        last_err: Exception | None = None
                        async with net_sem:
                            for attempt in range(1, MAX_STREAM_PART_RETRIES + 1):
                                try:
                                    async with session.get(seg_url) as resp:
                                        if resp.status != 200:
                                            raise RuntimeError(
                                                f"DASH segment {idx} returned HTTP {resp.status}"
                                            )
                                        data = await resp.read()
                                        break
                                except Exception as exc:
                                    last_err = exc
                                    if attempt < MAX_STREAM_PART_RETRIES:
                                        await asyncio.sleep(0.25 * attempt)
                        if data is None:
                            slot_sem.release()
                            raise RuntimeError(
                                f"Failed downloading DASH segment {idx}: {last_err}"
                            )
                        done_segs += 1
                        fetched_bytes += len(data)
                        if on_bytes is not None:
                            now_t = time.monotonic()
                            if done_segs >= total_segs or (now_t - last_emit >= 0.10):
                                last_emit = now_t
                                est_total = (
                                    int(round(fetched_bytes * (total_segs / float(done_segs))))
                                    if done_segs > 0
                                    else 0
                                )
                                try:
                                    on_bytes(fetched_bytes, max(fetched_bytes, est_total))
                                except Exception:
                                    pass
                        async with flush_lock:
                            ready_segments[idx] = data
                            while next_index in ready_segments:
                                seg_bytes = ready_segments.pop(next_index)
                                _pwrite_all(fd, seg_bytes, file_pos, write_lock)
                                file_pos += len(seg_bytes)
                                next_index += 1
                                slot_sem.release()

                    await asyncio.gather(
                        *(fetch_segment(i, u) for i, u in enumerate(urls))
                    )
            except Exception:
                cover_task.cancel()
                raise

            return await cover_task
    finally:
        os.close(fd)


def _download_urls_stdlib(
    urls: list[str],
    dest_path: Path,
    *,
    cover_url: str | None = None,
    timeout: int = 300,
    connections: int = PARALLEL_RANGE_CONNECTIONS,
    on_bytes: Callable[[int, int], None] | None = None,
) -> bytes | None:
    """Stdlib ThreadPoolExecutor parallel Range / DASH fallback when aiohttp is unavailable."""
    per_req_timeout = max(15, min(60, timeout))
    write_lock = threading.Lock()
    prog_lock = threading.Lock()
    bytes_written = 0
    last_emit = 0.0

    def record_chunk(n_bytes: int, total: int) -> None:
        nonlocal bytes_written, last_emit
        if n_bytes <= 0 or on_bytes is None:
            return
        emit_args: tuple[int, int] | None = None
        with prog_lock:
            bytes_written += n_bytes
            now_t = time.monotonic()
            if (total > 0 and bytes_written >= total) or (now_t - last_emit >= 0.10):
                last_emit = now_t
                emit_args = (bytes_written, total)
        if emit_args is not None:
            try:
                on_bytes(*emit_args)
            except Exception:
                pass

    fd = os.open(str(dest_path), _BINARY_OUTPUT_FLAGS, 0o644)
    try:
        with concurrent.futures.ThreadPoolExecutor(
            max_workers=max(2, connections + 1)
        ) as pool:
            cover_future = None
            if cover_url:
                def _get_cover() -> bytes | None:
                    try:
                        with urllib.request.urlopen(cover_url, timeout=6) as r:
                            return r.read() if r.status == 200 else None
                    except Exception:
                        return None
                cover_future = pool.submit(_get_cover)

            if len(urls) == 1:
                single_url = urls[0]
                probe_req = urllib.request.Request(
                    single_url, headers={"Range": "bytes=0-0"}
                )
                total_bytes = 0
                streamed = False
                with urllib.request.urlopen(probe_req, timeout=per_req_timeout) as probe:
                    if probe.status == 206:
                        cr = probe.headers.get("Content-Range") or ""
                        m = _CONTENT_RANGE_TOTAL_RE.search(cr)
                        if m:
                            total_bytes = int(m.group(1))
                    elif probe.status == 200:
                        streamed = True
                        cl_raw = probe.headers.get("Content-Length") or ""
                        cl_total = int(cl_raw) if cl_raw.isdigit() else 0
                        pos = 0
                        while True:
                            chunk = probe.read(STREAM_CHUNK_BYTES)
                            if not chunk:
                                break
                            _pwrite_all(fd, chunk, pos, write_lock)
                            pos += len(chunk)
                            record_chunk(len(chunk), cl_total)

                if not streamed:
                    if total_bytes > MIN_PARALLEL_RANGE_BYTES:
                        os.ftruncate(fd, total_bytes)
                        parts = min(
                            max(1, connections),
                            max(2, math.ceil(total_bytes / MIN_RANGE_PART_BYTES)),
                        )
                        part_size = (total_bytes + parts - 1) // parts

                        def _fetch_part(idx: int) -> None:
                            lo = idx * part_size
                            hi = min(total_bytes - 1, lo + part_size - 1)
                            if lo > hi:
                                return
                            cur = lo
                            last_err: Exception | None = None
                            for attempt in range(1, MAX_STREAM_PART_RETRIES + 1):
                                try:
                                    req = urllib.request.Request(
                                        single_url,
                                        headers={"Range": f"bytes={cur}-{hi}"},
                                    )
                                    with urllib.request.urlopen(
                                        req, timeout=per_req_timeout
                                    ) as resp:
                                        if resp.status != 206:
                                            raise RuntimeError(
                                                f"Expected HTTP 206, got {resp.status}"
                                            )
                                        while True:
                                            chunk = resp.read(STREAM_CHUNK_BYTES)
                                            if not chunk:
                                                break
                                            if cur + len(chunk) > hi + 1:
                                                chunk = chunk[: (hi + 1 - cur)]
                                            _pwrite_all(fd, chunk, cur, write_lock)
                                            cur += len(chunk)
                                            record_chunk(len(chunk), total_bytes)
                                    if cur == hi + 1:
                                        return
                                except Exception as exc:
                                    last_err = exc
                                if attempt < MAX_STREAM_PART_RETRIES:
                                    time.sleep(0.25 * attempt)
                            raise RuntimeError(
                                f"Failed downloading byte range {lo}-{hi}: {last_err}"
                            )

                        futures = [pool.submit(_fetch_part, i) for i in range(parts)]
                        for fut in futures:
                            fut.result()
                        actual_size = os.fstat(fd).st_size
                        if actual_size != total_bytes:
                            raise RuntimeError(
                                f"Size mismatch after parallel download ({actual_size} != {total_bytes})"
                            )
                    else:
                        with urllib.request.urlopen(
                            single_url, timeout=per_req_timeout
                        ) as resp:
                            cl_raw = resp.headers.get("Content-Length") or ""
                            cl_total = int(cl_raw) if cl_raw.isdigit() else total_bytes
                            pos = 0
                            while True:
                                chunk = resp.read(STREAM_CHUNK_BYTES)
                                if not chunk:
                                    break
                                _pwrite_all(fd, chunk, pos, write_lock)
                                pos += len(chunk)
                                record_chunk(len(chunk), cl_total)
            else:
                def _fetch_seg(seg_url: str) -> bytes:
                    last_err: Exception | None = None
                    for attempt in range(1, MAX_STREAM_PART_RETRIES + 1):
                        try:
                            with urllib.request.urlopen(
                                seg_url, timeout=per_req_timeout
                            ) as resp:
                                return resp.read()
                        except Exception as exc:
                            last_err = exc
                            if attempt < MAX_STREAM_PART_RETRIES:
                                time.sleep(0.25 * attempt)
                    raise RuntimeError(f"Failed DASH segment download: {last_err}")

                pos = 0
                total_segs = len(urls)
                for seg_idx, seg_bytes in enumerate(pool.map(_fetch_seg, urls), start=1):
                    _pwrite_all(fd, seg_bytes, pos, write_lock)
                    pos += len(seg_bytes)
                    est_total = int(round(pos * (total_segs / float(seg_idx))))
                    record_chunk(len(seg_bytes), max(pos, est_total))

            return cover_future.result() if cover_future is not None else None
    finally:
        os.close(fd)


def _write_catalog_metadata(
    file_path: Path, raw_track: dict[str, Any] | None, cover_data: bytes | None
) -> None:
    """Write standard Tidal catalog tags and cover art onto a freshly fetched FLAC or M4A."""
    if not raw_track:
        return
    title = str(raw_track.get("title") or "").strip()
    version = str(raw_track.get("version") or "").strip()
    if version and version.lower() not in title.lower():
        title = f"{title} ({version})" if title else version

    artists: list[str] = []
    if isinstance(raw_track.get("artists"), list):
        artists = [
            str(a.get("name") if isinstance(a, dict) else a).strip()
            for a in raw_track["artists"]
            if a
        ]
        artists = [a for a in artists if a]
    if not artists:
        raw_artist = raw_track.get("artist")
        name = (
            str(raw_artist.get("name") or "").strip()
            if isinstance(raw_artist, dict)
            else str(raw_artist or "").strip()
        )
        if name:
            artists = [name]

    album_obj = raw_track.get("album") if isinstance(raw_track.get("album"), dict) else {}
    album_title = str(album_obj.get("title") or "").strip()
    release_date = str(
        album_obj.get("releaseDate") or raw_track.get("streamStartDate") or ""
    ).strip()
    if "T" in release_date:
        release_date = release_date.split("T", 1)[0]
    year = release_date[:4] if len(release_date) >= 4 and release_date[:4].isdigit() else ""
    track_num = str(raw_track.get("trackNumber") or "").strip()
    disc_num = str(raw_track.get("volumeNumber") or "").strip()
    isrc = str(raw_track.get("isrc") or "").strip().upper()
    copyright_str = str(raw_track.get("copyright") or "").strip()
    bpm_raw = raw_track.get("bpm")
    bpm_str = str(int(round(float(bpm_raw)))) if isinstance(bpm_raw, (int, float)) and bpm_raw > 0 else ""

    suffix = file_path.suffix.lower()
    try:
        if suffix == ".flac":
            from mutagen.flac import FLAC, Picture

            audio = FLAC(str(file_path))
            if cover_data:
                pic = Picture()
                pic.data = cover_data
                pic.mime = "image/jpeg"
                pic.type = 3
                audio.clear_pictures()
                audio.add_picture(pic)
            if title:
                audio["TITLE"] = [title]
            if artists:
                audio["ARTIST"] = artists
                audio["ALBUMARTIST"] = [artists[0]]
            if album_title:
                audio["ALBUM"] = [album_title]
            if track_num:
                audio["TRACKNUMBER"] = [track_num]
            if disc_num:
                audio["DISCNUMBER"] = [disc_num]
            if release_date:
                audio["DATE"] = [release_date]
            if year:
                audio["YEAR"] = [year]
            if copyright_str:
                audio["COPYRIGHT"] = [copyright_str]
            if isrc:
                audio["ISRC"] = [isrc]
            if bpm_str:
                audio["BPM"] = [bpm_str]
            audio.save()
        elif suffix == ".m4a":
            from mutagen.mp4 import MP4, MP4Cover, MP4FreeForm

            audio = MP4(str(file_path))
            if audio.tags is None:
                audio.add_tags()
            if cover_data:
                audio.tags["covr"] = [
                    MP4Cover(cover_data, imageformat=MP4Cover.FORMAT_JPEG)
                ]
            if title:
                audio.tags["\xa9nam"] = [title]
            if artists:
                audio.tags["\xa9ART"] = ["; ".join(artists)]
                audio.tags["aART"] = [artists[0]]
            if album_title:
                audio.tags["\xa9alb"] = [album_title]
            if release_date:
                audio.tags["\xa9day"] = [release_date]
            if copyright_str:
                audio.tags["cprt"] = [copyright_str]
            if track_num.isdigit():
                audio.tags["trkn"] = [(int(track_num), 0)]
            if disc_num.isdigit():
                audio.tags["disk"] = [(int(disc_num), 0)]
            if isrc:
                audio.tags["----:com.apple.iTunes:ISRC"] = [
                    MP4FreeForm(isrc.encode("utf-8"))
                ]
            if bpm_str.isdigit():
                audio.tags["tmpo"] = [int(bpm_str)]
            audio.save()
    except Exception:
        # Non-fatal: DJ tags and audio integrity checks still run in _postprocess_result.
        pass


def _remux_mp4_to_flac(source_mp4: Path, dest_flac: Path, *, timeout: int = 120) -> Path:
    """Extract lossless FLAC stream from a Hi-Res DASH fMP4 container via ffmpeg -c:a copy."""
    ffmpeg = find_ffmpeg()
    if not ffmpeg:
        # Without ffmpeg, keep as .m4a container rather than failing the download.
        fallback = dest_flac.with_suffix(".m4a")
        os.replace(source_mp4, fallback)
        return fallback

    probed = probe_audio(source_mp4, timeout=min(30, timeout))
    codec = str(probed.get("codec") or "").upper()
    if codec and codec != "FLAC":
        fallback = dest_flac.with_suffix(".m4a")
        os.replace(source_mp4, fallback)
        return fallback

    fd, tmp_name = tempfile.mkstemp(
        prefix=".crate-remux-", suffix=".flac", dir=str(dest_flac.parent)
    )
    os.close(fd)
    tmp_flac = Path(tmp_name)
    try:
        completed = run_subprocess(
            [ffmpeg, "-y", "-i", str(source_mp4), "-vn", "-c:a", "copy", str(tmp_flac)],
            timeout=min(120, max(30, timeout)),
        )
        if completed.returncode != 0 or not tmp_flac.is_file() or tmp_flac.stat().st_size == 0:
            detail = (completed.stderr or "").strip().splitlines()
            msg = detail[-1] if detail else f"ffmpeg exited {completed.returncode}"
            raise RuntimeError(f"FLAC container extraction failed: {msg}")
        os.replace(tmp_flac, dest_flac)
        source_mp4.unlink(missing_ok=True)
        return dest_flac
    except Exception:
        tmp_flac.unlink(missing_ok=True)
        raise


def download_stream_direct(
    tidal_id: str | int,
    *,
    download_root: Path,
    timeout: int = 300,
    output_format: str = "flac",
    tidal_client: TidalClient | None = None,
    raw_track: dict[str, Any] | None = None,
    connections: int = PARALLEL_RANGE_CONNECTIONS,
    progress_cb: Callable[[dict[str, Any]], None] | None = None,
) -> Path:
    """Download a Tidal track directly using parallel HTTP Range / concurrent DASH requests."""
    import asyncio

    root = Path(download_root).resolve()
    root.mkdir(parents=True, exist_ok=True)
    client = tidal_client or TidalClient()

    track_quality = FORMAT_TIDDL_QUALITY.get(output_format, "max")
    api_quality = QUALITY_TO_TIDAL_API.get(track_quality, "HI_RES_LOSSLESS")

    # Fetch playback manifest and (only when missing) catalog metadata concurrently.
    if raw_track is None:
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            fut_stream = pool.submit(client.get_playback_info, tidal_id, api_quality)
            fut_track = pool.submit(client.get_track, tidal_id)
            playback_info = fut_stream.result()
            try:
                raw_track = fut_track.result()
            except Exception:
                raw_track = {"id": tidal_id}
    else:
        playback_info = client.get_playback_info(tidal_id, api_quality)

    urls, _codecs, default_ext = parse_stream_manifest(playback_info)
    stem = format_direct_track_stem(raw_track, tidal_id)
    cover_url = _cover_art_url(raw_track)
    needs_transcode = output_format in TRANSCODE_FORMATS
    dl_span = 76.0 if needs_transcode else 86.0
    if progress_cb is not None:
        progress_cb({"stage": "downloading", "progress": 8})

    def _on_bytes(done: int, total: int) -> None:
        if progress_cb is None:
            return
        payload: dict[str, Any] = {"stage": "downloading", "bytes_done": done}
        if total > 0:
            ratio = max(0.0, min(1.0, float(done) / float(total)))
            payload["bytes_total"] = total
            payload["progress"] = int(round(8.0 + ratio * dl_span))
        progress_cb(payload)

    fd, tmp_name = tempfile.mkstemp(prefix=".crate-dl-", suffix=".part", dir=str(root))
    os.close(fd)
    tmp_path = Path(tmp_name)
    try:
        try:
            import aiohttp as _aiohttp  # noqa: F401
            has_aiohttp = True
        except ImportError:
            has_aiohttp = False

        if has_aiohttp:
            cover_bytes = asyncio.run(
                _download_urls_aiohttp(
                    urls,
                    tmp_path,
                    cover_url=cover_url,
                    timeout=timeout,
                    connections=connections,
                    on_bytes=_on_bytes,
                )
            )
        else:
            cover_bytes = _download_urls_stdlib(
                urls,
                tmp_path,
                cover_url=cover_url,
                timeout=timeout,
                connections=connections,
                on_bytes=_on_bytes,
            )

        if not tmp_path.is_file() or tmp_path.stat().st_size == 0:
            raise RuntimeError("Downloaded audio stream was empty")

        with tmp_path.open("rb") as fh:
            magic = fh.read(12)

        if magic[:4] == b"fLaC":
            final_path = root / f"{stem}.flac"
            os.replace(tmp_path, final_path)
        elif magic[4:8] == b"ftyp" or default_ext == ".m4a":
            if output_format in {"flac", "flac16"}:
                final_path = _remux_mp4_to_flac(
                    tmp_path, root / f"{stem}.flac", timeout=timeout
                )
            else:
                final_path = root / f"{stem}.m4a"
                os.replace(tmp_path, final_path)
        else:
            final_path = root / f"{stem}{default_ext}"
            os.replace(tmp_path, final_path)

        _write_catalog_metadata(final_path, raw_track, cover_bytes)
        return final_path
    except Exception:
        tmp_path.unlink(missing_ok=True)
        raise


def tiddl_download_command(
    tiddl_bin: str, tidal_url: str, root: Path, *, track_quality: str = "max"
) -> list[str]:
    """The tiddl 3 command line for one track into `root`."""
    return [
        tiddl_bin,
        "download",
        "--track-quality",
        track_quality,
        "--path",
        str(root),
        "--scan-path",
        str(root),
        "--output",
        TIDDL_OUTPUT_TEMPLATE,
        "url",
        tidal_url,
    ]


def download_with_tiddl(
    tidal_id: str | int,
    *,
    download_root: Path,
    timeout: int = 300,
    output_format: str = "flac",
    tidal_client: TidalClient | None = None,
    raw_track: dict[str, Any] | None = None,
    progress_cb: Callable[[dict[str, Any]], None] | None = None,
) -> tuple[Path, bool]:
    """Download a Tidal track into download_root (16-way parallel direct stream, tiddl CLI fallback)."""
    root = Path(download_root).resolve()
    root.mkdir(parents=True, exist_ok=True)
    before = _snapshot_audio_files(root)

    # Reuse an existing file in the requested format (or an existing lossless FLAC source for
    # AIFF/WAV/MP3 transcoding) without hitting the network or overwriting user-edited tags.
    existing = _existing_file_for_id(before, tidal_id, output_format)
    if existing is not None:
        if output_format in TRANSCODE_FORMATS:
            target_exts = (
                AIFF_EXTENSIONS
                if output_format == "aiff"
                else {FORMAT_EXTENSIONS[output_format]}
            )
            if existing.suffix.lower() in (target_exts | {".flac"}):
                return (existing, True)
        elif output_format == "m4a":
            if existing.suffix.lower() == ".m4a":
                return (existing, True)
        elif existing.suffix.lower() == ".flac":
            return (existing, True)

    # Primary path: direct in-process 16-connection parallel HTTP Range / concurrent DASH fetcher.
    # Bypasses Tidal's ~0.4 MB/s per-socket playback pacing and avoids spawning a tiddl subprocess.
    can_direct = tidal_client is not None and hasattr(tidal_client, "get_playback_info")
    if not can_direct and tidal_client is None:
        default_client = TidalClient()
        if default_client.auth_path.is_file():
            tidal_client = default_client
            can_direct = True

    direct_error: Exception | None = None
    if can_direct and tidal_client is not None:
        try:
            direct_path = download_stream_direct(
                tidal_id,
                download_root=root,
                timeout=timeout,
                output_format=output_format,
                tidal_client=tidal_client,
                raw_track=raw_track,
                progress_cb=progress_cb,
            )
            return (direct_path, False)
        except Exception as exc:
            direct_error = exc
            if sys.stderr is not None:
                sys.stderr.write(
                    f"diaton-helper: direct parallel stream failed for {tidal_id} ({exc}); falling back to tiddl CLI\n"
                )

    tiddl_bin = find_tiddl()
    if not tiddl_bin:
        if direct_error is not None:
            raise RuntimeError(f"Direct stream download failed: {direct_error}") from direct_error
        raise RuntimeError("tiddl binary was not found on PATH; install tiddl or set TIDDL_MUSIC_PY")

    tidal_url = f"https://tidal.com/track/{tidal_id}"
    track_quality = FORMAT_TIDDL_QUALITY.get(output_format, "max")
    cmd = tiddl_download_command(tiddl_bin, tidal_url, root, track_quality=track_quality)
    completed = run_subprocess(cmd, timeout=timeout, cwd=root)
    if completed.returncode != 0:
        detail = (completed.stderr or completed.stdout or "").strip().splitlines()
        msg = detail[-1] if detail else f"tiddl exited {completed.returncode}"
        raise RuntimeError(f"tiddl failed: {msg}")

    found, existed = _find_downloaded_file(
        root, before, completed.stdout or "", tidal_id, output_format
    )
    if found is None:
        raise RuntimeError(f"tiddl completed but no audio file was found in {root}")
    return (found, existed)


def run_music_py(music_py: str, url: str, *, timeout: int = 300) -> dict[str, Any]:
    """Run an explicitly configured external music.py script with process-group timeout handling."""
    try:
        completed = run_subprocess([music_py, "download", url], timeout=timeout)
    except subprocess.TimeoutExpired:
        return {"status": "error", "error": f"download timed out after {timeout}s"}
    except OSError as error:
        return {"status": "error", "error": f"could not run music.py: {error}"}

    try:
        payload = json.loads(completed.stdout)
    except json.JSONDecodeError:
        detail = (completed.stderr or completed.stdout or "").strip().splitlines()
        return {
            "status": "error",
            "error": detail[-1] if detail else f"music.py exited {completed.returncode}",
        }

    status = payload.get("status")
    if status in {"downloaded", "exists", "needs_selection", "error"}:
        return payload
    if status == "matched":
        return {"status": "error", "error": "music.py matched but did not download"}
    return {"status": "error", "error": f"unexpected status {status!r}"}


def _postprocess_result(
    result: dict[str, Any],
    *,
    metadata: dict[str, Any] | None,
    output_format: str,
    download_root: Path,
    timeout: int,
    progress_cb: Callable[[dict[str, Any]], None] | None = None,
) -> dict[str, Any]:
    """Apply optional AIFF transcode, ffprobe verification, duration-drift check, and DJ tagging."""
    if result.get("status") not in {"downloaded", "exists"} or not result.get("file"):
        return result

    warnings: list[str] = list(result.get("warnings") or [])
    file_path = Path(result["file"]).resolve()
    root = Path(download_root).resolve()

    try:
        file_path.relative_to(root)
    except ValueError:
        return {"status": "error", "error": "downloaded file is outside download root"}

    if output_format in TRANSCODE_FORMATS:
        if progress_cb is not None:
            progress_cb({"stage": "converting", "progress": 88})
        source_path = file_path
        try:
            file_path = transcode_audio(
                file_path, output_format, download_root=root, timeout=min(timeout, 180)
            )
            result["file"] = str(file_path)
            result["format"] = output_format
        except Exception as exc:
            return {"status": "error", "error": str(exc)}
        # The FLAC this job fetched only to make the transcoded file would sit beside it and import
        # as a duplicate. A FLAC that was already there ("exists") was asked for in its own right
        # earlier, and stays. source_path was checked above to be inside the download root.
        if result.get("status") == "downloaded" and file_path != source_path:
            try:
                source_path.unlink()
            except OSError as exc:
                warnings.append(
                    f"Could not remove the FLAC the {output_format.upper()} was made from: {exc}"
                )
    else:
        result["format"] = output_format

    # A file that was already there keeps whatever its owner has written into it since.
    if progress_cb is not None:
        progress_cb({"stage": "tagging", "progress": 96})
    tag_outcome = tag_audio_file(
        file_path, metadata, overwrite=result.get("status") != "exists"
    )
    if tag_outcome.get("warning"):
        warnings.append(str(tag_outcome["warning"]))
    result["tagged"] = bool(tag_outcome.get("tagged"))

    probed = probe_audio(file_path)
    existing_audio = dict(result.get("audio") or {})
    if output_format in LOSSY_FORMATS:
        # Lossy outputs have bitrate rather than lossless bit depth; drop any FLAC hint from Tidal.
        existing_audio.pop("bit_depth", None)
        existing_audio.pop("bits_per_sample", None)
        existing_audio["codec"] = "MP3" if output_format == "mp3" else "AAC"
    elif output_format in TRANSCODE_FORMATS:
        existing_audio["codec"] = output_format.upper()
    existing_audio.update({k: v for k, v in probed.items() if v is not None})
    result["audio"] = existing_audio

    expected_ms = (metadata or {}).get("duration_ms")
    actual_s = existing_audio.get("duration_s") or (result.get("track") or {}).get("duration_s")
    drift, drift_warning = compute_duration_drift(expected_ms, actual_s)
    if drift is not None:
        result["duration_drift_s"] = drift
    if drift_warning and drift_warning not in warnings:
        warnings.append(drift_warning)

    if warnings:
        result["warnings"] = warnings
    return result


def process_download(
    url: str,
    *,
    metadata: dict[str, Any] | None = None,
    output_format: str = "flac",
    download_root: Path,
    music_py: str = "",
    timeout: int = 300,
    tidal_client: TidalClient | None = None,
    progress_cb: Callable[[dict[str, Any]], None] | None = None,
) -> dict[str, Any]:
    """Match, download, verify, optionally transcode, and DJ-tag a Spotify or Tidal track."""
    fmt = (output_format or "flac").strip().lower()
    if fmt not in SUPPORTED_FORMATS:
        return {"status": "error", "error": f"unsupported format {fmt!r}"}

    meta = dict(metadata) if isinstance(metadata, dict) else {}

    # 1. Compatibility mode when TIDDL_MUSIC_PY / MUSIC_PY is explicitly configured and exists.
    if music_py and os.path.exists(music_py):
        if progress_cb is not None:
            progress_cb({"stage": "downloading", "progress": 10})
        result = run_music_py(music_py, url, timeout=timeout)
        if result.get("status") == "needs_selection" and isinstance(result.get("candidates"), list):
            result["candidates"] = [format_candidate(c) for c in result["candidates"]]
        return _postprocess_result(
            result,
            metadata=meta,
            output_format=fmt,
            download_root=download_root,
            timeout=timeout,
            progress_cb=progress_cb,
        )

    # 2. Built-in self-contained matcher & tiddl downloader.
    if progress_cb is not None:
        progress_cb({"stage": "matching", "progress": 4})
    client = tidal_client or TidalClient()
    tidal_match = TIDAL_TRACK_ID_RE.match(url)
    chosen: dict[str, Any] | None = None
    chosen_raw: dict[str, Any] | None = None
    match_method = "direct"

    if tidal_match:
        tidal_id = tidal_match.group(1)
        try:
            chosen_raw = client.get_track(tidal_id)
            chosen = format_candidate(chosen_raw)
        except RuntimeError:
            chosen = {
                "id": int(tidal_id),
                "title": meta.get("title") or f"Track {tidal_id}",
                "artist": meta.get("artist") or "",
                "url": f"https://tidal.com/track/{tidal_id}",
            }
    elif SPOTIFY_TRACK_ID_RE.match(url):
        if not meta.get("isrc") and not meta.get("title"):
            meta.update(fetch_spotify_oembed(url))

        raw_items: list[dict[str, Any]] = []
        try:
            if meta.get("isrc"):
                raw_items = client.search_by_isrc(str(meta["isrc"]))
            want_extended_search = bool(meta.get("prefer_extended")) and not any(
                bool(
                    extract_version_tags(item.get("title"), item.get("version")) & _EXTENDED_TAGS
                )
                for item in raw_items
            )
            if not raw_items or want_extended_search:
                artist = str(meta.get("artist") or "")
                if not artist and isinstance(meta.get("artists"), list):
                    artist = " ".join(str(a) for a in meta["artists"] if a)
                title = str(meta.get("title") or "")
                base_title = strip_version_parentheticals(title) or title
                query = f"{artist} {base_title if want_extended_search else title}".strip()
                if query:
                    try:
                        searched = client.search_tracks(query)
                    except RuntimeError:
                        if raw_items:
                            searched = []
                        else:
                            raise
                    if searched:
                        seen_ids = {
                            item.get("id") for item in raw_items if item.get("id") is not None
                        }
                        for item in searched:
                            if item.get("id") not in seen_ids:
                                raw_items.append(item)
                                seen_ids.add(item.get("id"))
                elif not raw_items:
                    return {
                        "status": "error",
                        "error": "No track metadata (isrc/title) provided to match Spotify track on Tidal",
                    }
        except RuntimeError as exc:
            return {"status": "error", "error": str(exc)}

        chosen, candidates, match_method = select_best_candidate(raw_items, meta)
        if chosen is None:
            if not candidates:
                return {"status": "error", "error": "no matching Tidal track found"}
            return {
                "status": "needs_selection",
                "candidates": candidates,
                "track": {
                    "title": meta.get("title"),
                    "artist": meta.get("artist"),
                    "album": meta.get("album"),
                    "duration_s": round(float(meta["duration_ms"]) / 1000.0)
                    if meta.get("duration_ms")
                    else None,
                },
            }
        chosen_raw = next(
            (item for item in raw_items if item.get("id") == chosen.get("id")), None
        )
    else:
        return {"status": "error", "error": "unsupported track URL"}

    try:
        downloaded_path, existed = download_with_tiddl(
            chosen["id"],
            download_root=download_root,
            timeout=timeout,
            output_format=fmt,
            tidal_client=client,
            raw_track=chosen_raw,
            progress_cb=progress_cb,
        )
    except subprocess.TimeoutExpired:
        return {"status": "error", "error": f"download timed out after {timeout}s"}
    except RuntimeError as exc:
        return {"status": "error", "error": str(exc)}

    result: dict[str, Any] = {
        "status": "exists" if existed else "downloaded",
        "file": str(downloaded_path),
        "match_method": match_method,
        "track": {
            "id": chosen.get("id"),
            "title": chosen.get("title") or meta.get("title"),
            "version": chosen.get("version"),
            "artist": chosen.get("artist") or meta.get("artist"),
            "album": chosen.get("album") or meta.get("album"),
            "year": chosen.get("year") or meta.get("year"),
            "duration_s": chosen.get("duration_s"),
            "isrc": chosen.get("isrc") or meta.get("isrc"),
            "url": chosen.get("url"),
        },
        "audio": {
            "codec": chosen.get("codec"),
            "bit_depth": chosen.get("bit_depth"),
            "sample_rate": chosen.get("sample_rate"),
            "sample_rate_hz": chosen.get("sample_rate"),
        },
    }
    return _postprocess_result(
        result,
        metadata=meta,
        output_format=fmt,
        download_root=download_root,
        timeout=timeout,
        progress_cb=progress_cb,
    )
