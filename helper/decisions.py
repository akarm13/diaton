#!/usr/bin/env python3
"""Gemini Decision 1 (`gemini-decision-1`) client for DJ audio profiling, Tidal disambiguation,
and transition re-ranking.

Uses Python stdlib `urllib.request` so `helper/` requires no extra SDK dependency.
"""

from __future__ import annotations

import base64
import json
import os
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

# Importable whether run as a script, module, or installed helper.
_THIS_DIR = str(Path(__file__).resolve().parent)
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

import matcher  # noqa: E402

DECISIONS_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/decisions"
DECISIONS_MODEL = "gemini-decision-1"
MAX_INLINE_BYTES = 10 * 1024 * 1024
SLICE_DURATION_S = 45
SLICE_START_FRACTION = 0.35
AUTO_DISAMBIGUATE_CONFIDENCE = 0.80
MAX_CANDIDATES_DISAMBIGUATE = 8
MAX_CANDIDATES_RERANK = 20

_MIME_BY_EXT = {
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".aiff": "audio/aiff",
    ".aif": "audio/aiff",
    ".flac": "audio/flac",
    ".m4a": "audio/m4a",
    ".aac": "audio/aac",
    ".ogg": "audio/ogg",
    ".opus": "audio/opus",
    ".webm": "audio/webm",
}

SUBGENRE_OPTIONS: dict[str, str] = {
    "afro_house": "Afro house with organic/tribal percussion and warm groove.",
    "bass_house": "Bass house with heavy modulated/wobble basslines at ~124-130 BPM.",
    "big_room": "Big room EDM with massive anthem synths and stadium drops.",
    "dnb": "Drum and bass / jungle at ~160-180 BPM with fast breakbeats.",
    "hip_hop_rnb": "Hip-hop, rap, trap, or R&B groove.",
    "melbourne_bounce": "Melbourne bounce with rubbery offbeat synth bass at ~126-130 BPM.",
    "melodic_techno": "Melodic techno with emotive arps, long builds, and driving kick.",
    "other": "Genre outside the listed club categories.",
    "peak_time_techno": "Driving peak-time, raw, or industrial techno at ~130-145+ BPM.",
    "pop_dance": "Commercial dance-pop, radio EDM, or vocal house anthem.",
    "tech_house": "Groove-driven tech house with crisp percussion and rolling bassline.",
    "ukg": "UK garage / speed garage with shuffled 2-step swing percussion.",
}

SET_ROLE_OPTIONS: dict[str, str] = {
    "cooldown": "Closing, atmospheric, or wind-down track for the end of a set.",
    "groove_builder": "Steady rhythmic groove to bridge energy between tracks.",
    "peak_time": "High-impact club weapon designed for the peak of the night.",
    "singalong_anthem": "Well-known vocal hook or crowd-pleaser singalong moment.",
    "warmup": "Low-to-mid intensity opener suitable for early-night energy.",
}

_SUBGENRE_TAG = {
    "afro_house": "#AfroHouse",
    "bass_house": "#BassHouse",
    "big_room": "#BigRoom",
    "dnb": "#DnB",
    "hip_hop_rnb": "#HipHopRnB",
    "melbourne_bounce": "#MelbourneBounce",
    "melodic_techno": "#MelodicTechno",
    "peak_time_techno": "#PeakTimeTechno",
    "pop_dance": "#PopDance",
    "tech_house": "#TechHouse",
    "ukg": "#UKG",
}

_ROLE_TAG = {
    "cooldown": "#Cooldown",
    "groove_builder": "#Groove",
    "peak_time": "#PeakTime",
    "singalong_anthem": "#Singalong",
    "warmup": "#Warmup",
}

CLUB_ENERGY_CRITERIA = [
    "Ambient, beatless, or very low energy (1/5).",
    "Laid-back warm-up groove, minimal drive (2/5).",
    "Mid-energy rolling dancefloor groove (3/5).",
    "High-energy driving club track with strong punch (4/5).",
    "Explosive peak-time weapon, maximum intensity (5/5).",
]

VOCAL_DENSITY_CRITERIA = [
    "Instrumental only or virtually no vocals.",
    "Sparse vocal chops, stabs, or occasional one-word samples.",
    "Distinct vocal hook or short chorus with long instrumental sections.",
    "Continuous lead vocal throughout verses and chorus.",
]

TRANSITION_FIT_CRITERIA = [
    "Poor clash: completely incompatible genre, groove, or vibe.",
    "Awkward jump: requires a hard cut or heavy FX to bridge.",
    "Workable transition: acceptable with careful EQ and phrasing.",
    "Strong flow: complementary pocket, mood, and energy curve.",
    "Seamless match: sounds built to mix directly together.",
]


def _get_api_key(api_key: str | None = None) -> str:
    return (api_key if api_key is not None else os.environ.get("GEMINI_API_KEY", "")).strip()


def is_configured(api_key: str | None = None) -> bool:
    return bool(_get_api_key(api_key))


def call_decisions(
    input_blocks: Any,
    questions: dict[str, Any],
    *,
    api_key: str | None = None,
    timeout: float = 30.0,
) -> dict[str, Any]:
    """Call `POST /v1beta/decisions` on `gemini-decision-1` using stdlib `urllib.request`."""
    key = _get_api_key(api_key)
    if not key:
        raise RuntimeError("GEMINI_API_KEY is not configured")

    payload = {
        "model": DECISIONS_MODEL,
        "input": input_blocks,
        "questions": questions,
    }
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        DECISIONS_ENDPOINT,
        data=body,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": key,
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw)
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:400]
        raise RuntimeError(f"Decisions API HTTP {exc.code}: {detail}") from exc


def _probe_duration_s(audio_path: Path) -> float | None:
    ffprobe = matcher.find_ffprobe()
    if not ffprobe:
        return None
    try:
        res = subprocess.run(
            [
                ffprobe,
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=noprint_wrappers=1:nokey=1",
                str(audio_path),
            ],
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
        if res.returncode == 0 and res.stdout.strip():
            val = float(res.stdout.strip())
            return val if val > 0 else None
    except Exception:
        return None
    return None


def _extract_audio_slice_b64(audio_path: Path) -> tuple[str, str]:
    """Return `(base64_data, mime_type)` for a representative slice of `audio_path`."""
    path = Path(audio_path)
    if not path.is_file():
        raise FileNotFoundError(f"Audio file not found: {path}")

    ffmpeg = matcher.find_ffmpeg()
    if ffmpeg:
        duration_s = _probe_duration_s(path)
        start_s = 0.0
        if duration_s is not None and duration_s > 60.0:
            start_s = max(0.0, min(duration_s * SLICE_START_FRACTION, duration_s - SLICE_DURATION_S))
        fd, tmp_name = tempfile.mkstemp(prefix="diaton-slice-", suffix=".mp3")
        os.close(fd)
        try:
            cmd = [
                ffmpeg,
                "-y",
                "-ss",
                f"{start_s:.2f}",
                "-t",
                str(SLICE_DURATION_S),
                "-i",
                str(path),
                "-ac",
                "1",
                "-b:a",
                "96k",
                "-vn",
                tmp_name,
            ]
            res = subprocess.run(cmd, capture_output=True, timeout=30, check=False)
            if res.returncode == 0 and os.path.getsize(tmp_name) > 0:
                raw = Path(tmp_name).read_bytes()
                return base64.b64encode(raw).decode("ascii"), "audio/mpeg"
        finally:
            try:
                os.unlink(tmp_name)
            except OSError:
                pass

    size = path.stat().st_size
    if size > MAX_INLINE_BYTES:
        raise ValueError(f"Audio file too large ({size} bytes) and ffmpeg is unavailable to slice it")
    mime = _MIME_BY_EXT.get(path.suffix.lower())
    if not mime:
        raise ValueError(f"Unsupported audio format for profiling: {path.suffix}")
    return base64.b64encode(path.read_bytes()).decode("ascii"), mime


def _build_my_tags(profile: dict[str, Any]) -> list[str]:
    tags: list[str] = []
    role_tag = _ROLE_TAG.get(str(profile.get("set_role") or ""))
    if role_tag:
        tags.append(role_tag)
    subgenre_tag = _SUBGENRE_TAG.get(str(profile.get("subgenre") or ""))
    if subgenre_tag:
        tags.append(subgenre_tag)
    vd = profile.get("vocal_density")
    if isinstance(vd, (int, float)):
        if vd < 0.75:
            tags.append("#Instrumental")
        elif vd >= 2.25:
            tags.append("#Vocal")
    if profile.get("clean_dj_intro"):
        tags.append("#CleanIntro")
    if profile.get("drop_swap_friendly"):
        tags.append("#DropSwap")
    if profile.get("dark_mood"):
        tags.append("#Dark")
    return tags


def parse_profile_answers(answers: dict[str, Any]) -> dict[str, Any]:
    """Convert raw Decisions API `answers` map into a normalized Diaton DJ profile dict."""
    energy_ans = answers.get("club_energy") or {}
    energy_score = float(energy_ans.get("score", 2.0))
    energy_score = max(0.0, min(4.0, energy_score))
    club_energy_stars = max(1, min(5, int(round(energy_score)) + 1))
    club_energy_pct = int(round((energy_score / 4.0) * 100))

    vocal_ans = answers.get("vocal_density") or {}
    vocal_density = max(0.0, min(3.0, round(float(vocal_ans.get("score", 1.0)), 2)))

    subgenre_ans = answers.get("subgenre") or {}
    subgenre = str(subgenre_ans.get("choice") or "other")

    role_ans = answers.get("set_role") or {}
    set_role = str(role_ans.get("choice") or "groove_builder")

    intro_prob = float((answers.get("clean_dj_intro") or {}).get("noul", 0.5))
    drop_prob = float((answers.get("drop_swap_friendly") or {}).get("noul", 0.5))
    dark_prob = float((answers.get("dark_mood") or {}).get("noul", 0.5))

    profile: dict[str, Any] = {
        "club_energy_score": round(energy_score, 2),
        "club_energy_stars": club_energy_stars,
        "club_energy_pct": club_energy_pct,
        "vocal_density": vocal_density,
        "subgenre": subgenre,
        "set_role": set_role,
        "clean_dj_intro": intro_prob >= 0.6,
        "drop_swap_friendly": drop_prob >= 0.6,
        "dark_mood": dark_prob >= 0.6,
        "probs": {
            "clean_dj_intro": round(intro_prob, 3),
            "drop_swap_friendly": round(drop_prob, 3),
            "dark_mood": round(dark_prob, 3),
        },
        "confidence": {
            "club_energy": round(float(energy_ans.get("confidence", 0.0)), 3),
            "vocal_density": round(float(vocal_ans.get("confidence", 0.0)), 3),
            "subgenre": round(float(subgenre_ans.get("confidence", 0.0)), 3),
            "set_role": round(float(role_ans.get("confidence", 0.0)), 3),
        },
    }
    profile["my_tags"] = _build_my_tags(profile)
    return profile


def profile_audio(
    audio_path: Path | str,
    metadata: dict[str, Any] | None = None,
    *,
    api_key: str | None = None,
    timeout: float = 45.0,
) -> dict[str, Any]:
    """Send one 45s audio slice to `gemini-decision-1` with 7 atomic DJ questions."""
    b64, mime_type = _extract_audio_slice_b64(Path(audio_path))
    meta_text = json.dumps(metadata or {}, ensure_ascii=False)
    input_blocks = [
        {"type": "audio", "data": b64, "mime_type": mime_type},
        {"type": "text", "text": f"\nTrack metadata: {meta_text}"},
    ]
    questions = {
        "club_energy": {
            "type": "score",
            "instructions": "Rate the true club dancefloor energy and intensity of this audio clip.",
            "criteria": CLUB_ENERGY_CRITERIA,
        },
        "vocal_density": {
            "type": "score",
            "instructions": "Rate how prominent and continuous the vocals are in this track.",
            "criteria": VOCAL_DENSITY_CRITERIA,
        },
        "subgenre": {
            "type": "choice",
            "instructions": "Select the closest club subgenre for this audio clip.",
            "criteria": SUBGENRE_OPTIONS,
        },
        "set_role": {
            "type": "choice",
            "instructions": "Select the best DJ set role for this track.",
            "criteria": SET_ROLE_OPTIONS,
        },
        "clean_dj_intro": {
            "type": "noul",
            "instructions": "Does this track sound like it has a mix-friendly rhythmic club arrangement rather than abrupt radio/acoustic phrasing?",
            "criteria": {
                "true_description": "Steady quantized dance beat suited to beatmatching and blending.",
                "false_description": "Beatless, rubato, abrupt radio phrasing, or non-club rhythm.",
            },
        },
        "drop_swap_friendly": {
            "type": "noul",
            "instructions": "Does this track have a punchy drop/impact well-suited for DJ drop-swaps or quick cuts?",
            "criteria": {
                "true_description": "Clear build-up/tension and hard-hitting bass or synth drop.",
                "false_description": "Flat groove, ambient progression, or no sharp drop impact.",
            },
        },
        "dark_mood": {
            "type": "noul",
            "instructions": "Is the overall mood of this track dark, moody, or nocturnal rather than bright/uplifting?",
            "criteria": {
                "true_description": "Dark, minor, tense, underground, or nocturnal vibe.",
                "false_description": "Bright, euphoric, sunny, or playful vibe.",
            },
        },
    }
    resp = call_decisions(input_blocks, questions, api_key=api_key, timeout=timeout)
    return parse_profile_answers(resp.get("answers") or {})


def disambiguate_tidal_candidates(
    metadata: dict[str, Any],
    candidates: list[dict[str, Any]],
    *,
    prefer_extended: bool = False,
    min_confidence: float = AUTO_DISAMBIGUATE_CONFIDENCE,
    api_key: str | None = None,
    timeout: float = 20.0,
) -> dict[str, Any] | None:
    """Ask `gemini-decision-1` to pick the matching Tidal candidate or escalate to `ask_user`."""
    if not candidates or not is_configured(api_key):
        return None
    shortlist = candidates[:MAX_CANDIDATES_DISAMBIGUATE]
    criteria: dict[str, str] = {
        "ask_user": "Ambiguous, wrong track, or uncertain which version the DJ wants.",
    }
    for idx, cand in enumerate(shortlist):
        dur = cand.get("duration_s")
        ver = cand.get("version") or ""
        criteria[f"cand_{idx}"] = (
            f"{cand.get('artist', '')} - {cand.get('title', '')} "
            f"{('(' + ver + ')') if ver else ''} "
            f"[{dur if dur is not None else '?'}s, ISRC={cand.get('isrc') or 'none'}]"
        ).strip()

    pref_note = (
        "When multiple valid versions exist (e.g. Radio Edit vs Extended/Club Mix), strongly prefer the Extended or Club Mix."
        if prefer_extended
        else "Prefer the version whose title, remix/version tag, and duration most closely match the Spotify target."
    )
    payload_text = json.dumps(
        {
            "target": {
                "title": metadata.get("title", ""),
                "artist": metadata.get("artist", ""),
                "album": metadata.get("album", ""),
                "duration_ms": metadata.get("duration_ms"),
                "isrc": metadata.get("isrc"),
            },
            "prefer_extended": bool(prefer_extended),
        },
        ensure_ascii=False,
    )
    questions = {
        "selected": {
            "type": "choice",
            "instructions": f"Pick the single Tidal candidate that best matches the Spotify track target. {pref_note} Choose ask_user if unsure.",
            "criteria": criteria,
        }
    }
    try:
        resp = call_decisions(payload_text, questions, api_key=api_key, timeout=timeout)
    except Exception:
        return None

    ans = (resp.get("answers") or {}).get("selected") or {}
    choice = str(ans.get("choice") or "ask_user")
    confidence = float(ans.get("confidence", 0.0))
    if choice == "ask_user" or confidence < min_confidence:
        return None
    if not choice.startswith("cand_"):
        return None
    try:
        idx = int(choice.split("_", 1)[1])
    except ValueError:
        return None
    if 0 <= idx < len(shortlist):
        return shortlist[idx]
    return None


def rerank_transitions(
    anchor: dict[str, Any],
    candidates: list[dict[str, Any]],
    *,
    api_key: str | None = None,
    timeout: float = 25.0,
) -> dict[str, dict[str, float]]:
    """Score up to 20 candidate next-tracks against `anchor` in one batched Decisions API call."""
    if not anchor or not candidates:
        return {}
    shortlist = candidates[:MAX_CANDIDATES_RERANK]
    compact_candidates = []
    questions: dict[str, Any] = {}
    id_by_idx: dict[int, str] = {}

    for idx, cand in enumerate(shortlist):
        cid = str(cand.get("id") or cand.get("uri") or idx)
        id_by_idx[idx] = cid
        compact_candidates.append(
            {
                "idx": idx,
                "title": cand.get("title", ""),
                "artist": cand.get("artist", ""),
                "camelot": cand.get("camelot", ""),
                "bpm": cand.get("tempo") or cand.get("bpm"),
                "energy": cand.get("energy") or cand.get("clubEnergy"),
                "subgenre": cand.get("subgenre") or "",
                "set_role": cand.get("setRole") or cand.get("set_role") or "",
                "vocal_density": cand.get("vocalDensity") or cand.get("vocal_density"),
            }
        )
        questions[f"fit_{idx}"] = {
            "type": "score",
            "instructions": f"Rate how well candidate idx={idx} ({cand.get('artist', '')} - {cand.get('title', '')}) transitions musically and vibe-wise after the anchor track.",
            "criteria": TRANSITION_FIT_CRITERIA,
        }
        questions[f"drop_swap_{idx}"] = {
            "type": "noul",
            "instructions": f"Would candidate idx={idx} ({cand.get('artist', '')} - {cand.get('title', '')}) work well as a sudden DJ drop-swap from the anchor track?",
            "criteria": {
                "true_description": "Compatible energy/impact and contrasting or complementary hook for a sharp drop swap.",
                "false_description": "Better blended slowly or incompatible energy/genre for a drop swap.",
            },
        }

    input_text = json.dumps(
        {
            "anchor": {
                "title": anchor.get("title", ""),
                "artist": anchor.get("artist", ""),
                "camelot": anchor.get("camelot", ""),
                "bpm": anchor.get("tempo") or anchor.get("bpm"),
                "energy": anchor.get("energy") or anchor.get("clubEnergy"),
                "subgenre": anchor.get("subgenre") or "",
                "set_role": anchor.get("setRole") or anchor.get("set_role") or "",
                "vocal_density": anchor.get("vocalDensity") or anchor.get("vocal_density"),
            },
            "candidates": compact_candidates,
        },
        ensure_ascii=False,
    )
    resp = call_decisions(input_text, questions, api_key=api_key, timeout=timeout)
    answers = resp.get("answers") or {}
    out: dict[str, dict[str, float]] = {}
    for idx, cid in id_by_idx.items():
        fit_ans = answers.get(f"fit_{idx}") or {}
        ds_ans = answers.get(f"drop_swap_{idx}") or {}
        fit_raw = float(fit_ans.get("score", 2.0))
        out[cid] = {
            "vibe_score": round(max(0.0, min(1.0, fit_raw / 4.0)), 3),
            "drop_swap_prob": round(max(0.0, min(1.0, float(ds_ans.get("noul", 0.5)))), 3),
            "confidence": round(max(0.0, min(1.0, float(fit_ans.get("confidence", 0.0)))), 3),
        }
    return out
