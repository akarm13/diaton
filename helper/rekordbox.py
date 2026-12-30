#!/usr/bin/env python3
"""Read-only Rekordbox 6/7 library bridge and atomic persistent XML writer.

Reads `%APPDATA%\\Pioneer\\rekordbox\\master.db` (Windows) or `~/Library/Pioneer/rekordbox/master.db`
(macOS) strictly read-only via `pyrekordbox.masterdb.MasterDatabase`, skipping built-in sampler
oneshots. Never writes to `master.db`.
"""

from __future__ import annotations

import importlib.util
import os
import sys
import tempfile
import threading
from pathlib import Path
from typing import Any

# Importable whether run as a script, module, or installed helper.
_THIS_DIR = str(Path(__file__).resolve().parent)
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

import matcher  # noqa: E402

_SAMPLER_MARKERS = ("osc_sampler", "preset oneshot")
_CACHE_TTL_S = 30.0


def pyrekordbox_available() -> bool:
    try:
        return importlib.util.find_spec("pyrekordbox") is not None
    except (ImportError, ValueError):
        return False


def default_db_path() -> Path:
    explicit = os.environ.get("DIATON_REKORDBOX_DB", "").strip()
    if explicit:
        return Path(explicit).expanduser()
    if os.name == "nt":
        appdata = os.environ.get("APPDATA", "")
        if appdata:
            return Path(appdata) / "Pioneer" / "rekordbox" / "master.db"
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Pioneer" / "rekordbox" / "master.db"
    return Path.home() / ".local" / "share" / "Pioneer" / "rekordbox" / "master.db"


def default_xml_path(download_root: Path | None = None) -> Path:
    explicit = os.environ.get("DIATON_REKORDBOX_XML", "").strip()
    if explicit:
        return Path(explicit).expanduser()
    root = download_root or Path(
        os.environ.get("TIDDL_DOWNLOAD_ROOT", os.path.expanduser("~/Music/Diaton"))
    )
    return Path(root).expanduser() / "rekordbox.xml"


def _is_sampler_oneshot(path_str: str) -> bool:
    low = path_str.replace("\\", "/").lower()
    return any(marker in low for marker in _SAMPLER_MARKERS)


def _content_to_record(c: Any) -> dict[str, Any] | None:
    folder_path = str(getattr(c, "FolderPath", "") or "").strip()
    if not folder_path or _is_sampler_oneshot(folder_path):
        return None
    raw_bpm = getattr(c, "BPM", 0) or 0
    bpm = round(float(raw_bpm) / 100.0, 2) if raw_bpm > 0 else None
    key = str(getattr(c, "KeyName", "") or "").strip()
    isrc = str(getattr(c, "ISRC", "") or "").strip().upper()
    artist = str(getattr(c, "ArtistName", "") or "").strip()
    title = str(getattr(c, "Title", "") or "").strip()
    rating = int(getattr(c, "Rating", 0) or 0)
    genre = str(getattr(c, "GenreName", "") or "").strip()
    color = str(getattr(c, "ColorName", "") or "").strip()
    comments = str(getattr(c, "Commnt", "") or "").strip()
    return {
        "path": folder_path,
        "title": title,
        "artist": artist,
        "bpm": bpm,
        "key": key,
        "rating": rating,
        "genre": genre,
        "color": color,
        "comments": comments,
        "isrc": isrc,
    }


def _match_key(artist: str, title: str) -> tuple[str, str]:
    norm_artist = matcher.normalize_text(artist)
    norm_title = matcher.strip_version_parentheticals(title) or matcher.normalize_text(title)
    return (norm_artist, norm_title)


class RekordboxLibrary:
    """Cached read-only index over Rekordbox 6/7 `master.db`."""

    def __init__(
        self,
        db_path: Path | None = None,
        xml_path: Path | None = None,
        *,
        cache_ttl_s: float = _CACHE_TTL_S,
        db_factory: Any | None = None,
    ) -> None:
        self._db_path = Path(db_path) if db_path is not None else default_db_path()
        self._xml_path = Path(xml_path) if xml_path is not None else default_xml_path()
        self._cache_ttl_s = cache_ttl_s
        self._db_factory = db_factory
        self._lock = threading.Lock()
        self._loaded_at: float = 0.0
        self._records: list[dict[str, Any]] = []
        self._by_isrc: dict[str, dict[str, Any]] = {}
        self._by_artist_title: dict[tuple[str, str], dict[str, Any]] = {}
        self._by_path: dict[str, dict[str, Any]] = {}
        self._resolved_paths: set[str] | None = None

    @property
    def db_path(self) -> Path:
        return self._db_path

    @property
    def xml_path(self) -> Path:
        return self._xml_path

    def _open_db(self) -> Any:
        if self._db_factory is not None:
            return self._db_factory(self._db_path)
        from pyrekordbox.masterdb import MasterDatabase  # type: ignore[import-not-found]

        return MasterDatabase(path=self._db_path)

    def _load_locked(self, *, force: bool = False) -> None:
        import time

        now = time.monotonic()
        if not force and self._loaded_at > 0 and (now - self._loaded_at) < self._cache_ttl_s:
            return
        if self._db_factory is None and (not pyrekordbox_available() or not self._db_path.exists()):
            self._records = []
            self._by_isrc = {}
            self._by_artist_title = {}
            self._by_path = {}
            self._resolved_paths = None
            self._loaded_at = now
            return

        db = None
        records: list[dict[str, Any]] = []
        by_isrc: dict[str, dict[str, Any]] = {}
        by_artist_title: dict[tuple[str, str], dict[str, Any]] = {}
        by_path: dict[str, dict[str, Any]] = {}
        try:
            db = self._open_db()
            for item in db.get_content():
                rec = _content_to_record(item)
                if rec is None:
                    continue
                records.append(rec)
                if rec["isrc"] and rec["isrc"] not in by_isrc:
                    by_isrc[rec["isrc"]] = rec
                key = _match_key(rec["artist"], rec["title"])
                if key[1] and key not in by_artist_title:
                    by_artist_title[key] = rec
                norm_path = rec["path"].replace("\\", "/").lower()
                if norm_path not in by_path:
                    by_path[norm_path] = rec
        finally:
            if db is not None and hasattr(db, "close"):
                try:
                    db.close()
                except Exception:
                    pass

        self._records = records
        self._by_isrc = by_isrc
        self._by_artist_title = by_artist_title
        self._by_path = by_path
        self._resolved_paths = None
        self._loaded_at = now

    def resolve_library_path(self, raw_path: str | Path) -> Path | None:
        """Return canonical `Path` only if `raw_path` matches a track indexed in Rekordbox."""
        if not raw_path:
            return None
        try:
            candidate = Path(raw_path).expanduser().resolve()
        except OSError:
            return None
        if not candidate.is_file():
            return None
        norm_candidate = str(candidate).replace("\\", "/").lower()
        norm_raw = str(raw_path).replace("\\", "/").lower()
        with self._lock:
            self._load_locked()
            if norm_candidate in self._by_path or norm_raw in self._by_path:
                return candidate
            if self._resolved_paths is None:
                resolved_set: set[str] = set()
                for rec in self._records:
                    try:
                        rp = Path(rec["path"]).expanduser().resolve()
                        resolved_set.add(str(rp).replace("\\", "/").lower())
                    except OSError:
                        continue
                self._resolved_paths = resolved_set
            if norm_candidate in self._resolved_paths:
                return candidate
        return None

    def status(self, *, refresh: bool = False) -> dict[str, Any]:
        available = self._db_factory is not None or pyrekordbox_available()
        db_found = self._db_path.exists()
        error = None
        count = 0
        if available and (db_found or self._db_factory is not None):
            with self._lock:
                try:
                    self._load_locked(force=refresh)
                    count = len(self._records)
                except Exception as exc:
                    error = str(exc)
        out: dict[str, Any] = {
            "available": available,
            "db_found": db_found,
            "track_count": count,
            "xml_path": str(self._xml_path),
            "db_path": str(self._db_path),
        }
        if error:
            out["error"] = error
        return out

    def match_tracks(self, tracks: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
        matches: dict[str, dict[str, Any]] = {}
        if not tracks:
            return matches
        with self._lock:
            self._load_locked()
            for track in tracks:
                if not isinstance(track, dict):
                    continue
                tid = str(track.get("id") or track.get("uri") or "").strip()
                if not tid:
                    continue
                found: dict[str, Any] | None = None
                isrc = str(track.get("isrc") or "").strip().upper()
                if isrc:
                    found = self._by_isrc.get(isrc)
                if found is None:
                    artist = str(track.get("artist") or "")
                    title = str(track.get("title") or track.get("name") or "")
                    if title:
                        key = _match_key(artist, title)
                        found = self._by_artist_title.get(key)
                        if found is None and key[0]:
                            # Try primary artist (before comma / feat.) if full artist string didn't match.
                            primary = matcher.normalize_text(artist.split(",")[0])
                            if primary and primary != key[0]:
                                found = self._by_artist_title.get((primary, key[1]))
                if found is not None:
                    matches[tid] = {
                        "path": found["path"],
                        "bpm": found["bpm"],
                        "key": found["key"],
                        "rating": found["rating"],
                        "genre": found["genre"],
                        "color": found["color"],
                        "comments": found["comments"],
                    }
        return matches


def write_xml(
    xml_text: str,
    xml_path: Path | None = None,
    *,
    allowed_dir: Path | None = None,
) -> dict[str, Any]:
    """Atomically write UTF-8 Rekordbox XML to `xml_path`."""
    if not isinstance(xml_text, str) or "<DJ_PLAYLISTS" not in xml_text:
        raise ValueError("Invalid Rekordbox XML payload: missing <DJ_PLAYLISTS root element")
    target = Path(xml_path).expanduser().resolve() if xml_path is not None else default_xml_path().resolve()
    if target.suffix.lower() != ".xml":
        raise ValueError("Rekordbox XML target path must end with .xml")
    if allowed_dir is not None:
        root = Path(allowed_dir).expanduser().resolve()
        try:
            target.relative_to(root)
        except ValueError as exc:
            raise ValueError(f"Refusing to write XML outside allowed directory: {root}") from exc

    target.parent.mkdir(parents=True, exist_ok=True)
    data = xml_text.encode("utf-8")
    fd, tmp_name = tempfile.mkstemp(prefix=".rekordbox-", suffix=".xml.tmp", dir=str(target.parent))
    try:
        with os.fdopen(fd, "wb") as fh:
            fh.write(data)
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(tmp_name, target)
    except Exception:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise
    return {"ok": True, "path": str(target), "bytes": len(data)}


_default_library: RekordboxLibrary | None = None
_lib_lock = threading.Lock()


def get_library(download_root: Path | None = None) -> RekordboxLibrary:
    global _default_library
    expected_db = default_db_path()
    expected_xml = default_xml_path(download_root)
    with _lib_lock:
        if (
            _default_library is None
            or _default_library.db_path != expected_db
            or _default_library.xml_path != expected_xml
        ):
            _default_library = RekordboxLibrary(
                db_path=expected_db,
                xml_path=expected_xml,
            )
        return _default_library


def status(download_root: Path | None = None, *, refresh: bool = False) -> dict[str, Any]:
    return get_library(download_root).status(refresh=refresh)


def match_tracks(
    tracks: list[dict[str, Any]],
    download_root: Path | None = None,
) -> dict[str, dict[str, Any]]:
    return get_library(download_root).match_tracks(tracks)


def resolve_library_path(
    raw_path: str | Path,
    download_root: Path | None = None,
) -> Path | None:
    return get_library(download_root).resolve_library_path(raw_path)
