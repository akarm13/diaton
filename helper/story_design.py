#!/usr/bin/env python3
"""Diaton 9:16 Story Card Design System.

Single source of truth for layout tokens, exact Mixed In Key Camelot palette parity with
`src/ui/tokens.ts`, Diaton's 10-segment wheel mark from `img/icon.svg`, and `textbbox`-based
optical-centering primitives.
"""

from __future__ import annotations

import io
import ipaddress
import math
import os
import re
import socket
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

# --- Grid & Layout Tokens (strict 8px / 4px rhythm, 2x outer-vs-inner gaps) --
STORY_W = 1080
STORY_H = 1920

MARGIN_X = 48
CONTENT_W = STORY_W - MARGIN_X * 2  # 984px shared rail (x = 48..1032)

S1 = 8
S2 = 16
S3 = 24
S4 = 32
S5 = 40
S6 = 48
S8 = 64

# Concentric radii: R_CARD = R_ART + CARD_PAD = 14 + 20 = 34
CARD_PAD = 20
ART_SIZE = 136
R_SM = 8
R_ART = 14
R_MD = 16
R_CARD = R_ART + CARD_PAD  # 34
R_PILL = 999

HEADER_CY = 176
CARD_A_Y = 264
CARD_H = 176  # 20 + 136 + 20
# 40px outer gap above and below waveform (exact 2x the 20px internal card padding)
WAVE_X = 0
WAVE_Y = 480
WAVE_W = 1080
WAVE_H = 584
WAVE_RADIUS = 0
CARD_B_Y = 1104

# --- Type Scale Tokens -------------------------------------------------------
TYPE: dict[str, int] = {
    "brand": 44,
    "title": 40,
    "bpm_num": 30,
    "bpm_unit": 21,
    "subtitle": 28,
    "pill": 26,
    "meta": 26,
    "chip": 23,
    "badge": 23,
    "ts": 25,
    "footer": 26,
}

# --- Color Tokens (exact parity with src/ui/tokens.ts & img/icon.svg) --------
KEY_COLORS: dict[str, str] = {
    "1A": "#7beed1",
    "2A": "#97f1a2",
    "3A": "#b2f288",
    "4A": "#e4e4aa",
    "5A": "#fac6b0",
    "6A": "#f9b2be",
    "7A": "#f8b2cf",
    "8A": "#efb4ee",
    "9A": "#e4b6fa",
    "10A": "#c6d1fb",
    "11A": "#a4e6f8",
    "12A": "#5eeeed",
    "1B": "#1aeac5",
    "2B": "#3dec83",
    "3B": "#87f04e",
    "4B": "#dfca75",
    "5B": "#f6a081",
    "6B": "#f68997",
    "7B": "#f582b3",
    "8B": "#ea82d8",
    "9B": "#cd90f4",
    "10B": "#9fb7f4",
    "11B": "#54d8f2",
    "12B": "#1ce7e5",
}

DIATON_WHEEL_COLORS: list[str] = [
    "#1aeac5",
    "#3dec83",
    "#87f04e",
    "#dfca75",
    "#f6a081",
    "#f68997",
    "#f582b3",
    "#ea82d8",
    "#cd90f4",
    "#9fb7f4",
]

BG = (14, 14, 18, 255)
CARD_FILL = (20, 20, 25, 206)
CARD_SPECULAR = (255, 255, 255, 20)
CARD_TOP_EDGE = (255, 255, 255, 36)
BADGE_FILL = (18, 18, 24, 152)
BADGE_EDGE = (255, 255, 255, 18)
IMAGE_HAIRLINE = (255, 255, 255, 28)  # ~10% pure white inset outline on covers
TEXT = (255, 255, 255, 255)
TEXT_STAT = (236, 236, 242, 255)
TEXT_META = (212, 212, 222, 245)
TEXT_MUTED = (168, 168, 178, 245)
TEXT_UNIT = (158, 158, 170, 235)
INK_DARK = (10, 10, 12, 255)
ACCENT_GREEN = (30, 215, 96, 255)
BRAND_INDIGO = (59, 42, 107)


def fmt_ms(ms: Any) -> str:
    if ms is None:
        return ""
    try:
        total_s = max(0, int(round(float(ms) / 1000.0)))
    except (TypeError, ValueError):
        return ""
    m, s = divmod(total_s, 60)
    return f"{m}:{s:02d}"


def extract_camelot(raw: str) -> str:
    m = re.search(r"\b(1[0-2]|[1-9])[AB]\b", str(raw or "").upper())
    return m.group(0) if m else ""


def hex_to_rgb(hx: str, fallback: tuple[int, int, int] = (40, 48, 66)) -> tuple[int, int, int]:
    s = str(hx or "").strip().lstrip("#")
    if len(s) != 6:
        return fallback
    try:
        return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16))
    except ValueError:
        return fallback


def typographic_punct(text: str) -> str:
    """Replace straight ASCII apostrophes in display copy with curly apostrophes."""
    return str(text or "").replace("'", "\u2019")


def load_font(size: int, bold: bool = False) -> Any:
    from PIL import ImageFont  # type: ignore[import-not-found]

    candidates = (
        [
            r"C:\Windows\Fonts\segoeuib.ttf",
            r"C:\Windows\Fonts\arialbd.ttf",
            "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        ]
        if bold
        else [
            r"C:\Windows\Fonts\segoeui.ttf",
            r"C:\Windows\Fonts\arial.ttf",
            "/System/Library/Fonts/Supplemental/Arial.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        ]
    )
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size=size)
            except OSError:
                continue
    return ImageFont.load_default()


def rounded_mask(size: tuple[int, int], radius: int) -> Any:
    from PIL import Image, ImageDraw  # type: ignore[import-not-found]

    mask = Image.new("L", size, 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle([0, 0, size[0], size[1]], radius=radius, fill=255)
    return mask


_ALLOWED_COVER_HOSTS = frozenset({"i.scdn.co", "mosaic.scdn.co", "resources.tidal.com"})
_ALLOWED_COVER_SUFFIXES = (".spotifycdn.com",)
_SPOTIFY_IMAGE_HASH_RE = re.compile(r"^[A-Za-z0-9_-]{1,128}\Z")


def _is_allowed_cover_url(url: str) -> bool:
    """Allow only HTTPS cover URLs hosted on Spotify or Tidal image CDNs."""
    try:
        parsed = urllib.parse.urlparse(url)
    except ValueError:
        return False
    if parsed.scheme.lower() != "https":
        return False
    if parsed.username is not None or parsed.password is not None:
        return False
    if parsed.port not in (None, 443):
        return False
    host = (parsed.hostname or "").lower().rstrip(".")
    if not host:
        return False
    if host in _ALLOWED_COVER_HOSTS:
        return True
    return any(host.endswith(suffix) and len(host) > len(suffix) for suffix in _ALLOWED_COVER_SUFFIXES)


def _host_resolves_to_public_ips(host: str) -> bool:
    try:
        infos = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    except OSError:
        return False
    if not infos:
        return False
    for _, _, _, _, sockaddr in infos:
        try:
            ip = ipaddress.ip_address(sockaddr[0])
        except ValueError:
            return False
        if not ip.is_global:
            return False
    return True


class _SafeCoverRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req: Any, fp: Any, code: int, msg: str, headers: Any, newurl: str) -> Any:
        resolved = urllib.parse.urljoin(req.full_url, newurl)
        if not _is_allowed_cover_url(resolved):
            raise urllib.error.URLError(f"blocked cover redirect to untrusted host: {resolved}")
        host = (urllib.parse.urlparse(resolved).hostname or "").lower().rstrip(".")
        if not _host_resolves_to_public_ips(host):
            raise urllib.error.URLError(f"blocked cover redirect to non-public IP: {host}")
        return super().redirect_request(req, fp, code, msg, headers, resolved)


def fetch_cover_image(url: str) -> Any | None:
    u = str(url or "").strip()
    if u.startswith("spotify:image:"):
        h = u[len("spotify:image:") :].strip()
        if not _SPOTIFY_IMAGE_HASH_RE.match(h):
            return None
        u = f"https://i.scdn.co/image/{h}"
    if not _is_allowed_cover_url(u):
        return None
    host = (urllib.parse.urlparse(u).hostname or "").lower().rstrip(".")
    if not _host_resolves_to_public_ips(host):
        return None
    try:
        from PIL import Image  # type: ignore[import-not-found]

        opener = urllib.request.build_opener(_SafeCoverRedirectHandler)
        req = urllib.request.Request(u, headers={"User-Agent": "Diaton/2.1"})
        with opener.open(req, timeout=5) as resp:
            raw = resp.read(5 * 1024 * 1024)
        return Image.open(io.BytesIO(raw)).convert("RGBA")
    except Exception:
        return None


# --- Shadow / Elevation Helper -----------------------------------------------
def _paste_shadow(
    canvas: Any,
    box: tuple[int, int, int, int],
    *,
    radius: int,
    blur: int = 20,
    offset_y: int = 10,
    alpha: int = 110,
) -> None:
    from PIL import Image, ImageDraw, ImageFilter  # type: ignore[import-not-found]

    pad = blur * 2 + 4
    sw = (box[2] - box[0]) + pad * 2
    sh = (box[3] - box[1]) + pad * 2
    layer = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    ld.rounded_rectangle(
        [pad, pad, pad + (box[2] - box[0]), pad + (box[3] - box[1])],
        radius=radius,
        fill=(0, 0, 0, alpha),
    )
    layer = layer.filter(ImageFilter.GaussianBlur(radius=blur))
    canvas.alpha_composite(layer, (box[0] - pad, box[1] - pad + offset_y))


# --- Optical-Alignment & Tracked-Typography Primitives -----------------------
def measure_ink(draw: Any, text: str, font: Any, *, tracking: float = 0.0) -> tuple[int, int, int, int]:
    """Return inked `(width, height, left_bearing, top_bearing)` respecting optional tracking."""
    if not text:
        return (0, 0, 0, 0)
    if abs(tracking) < 1e-4 or len(text) == 1:
        left, top, right, bottom = draw.textbbox((0, 0), text, font=font)
        return (int(right - left), int(bottom - top), int(left), int(top))
    cursor = 0.0
    min_l: float | None = None
    max_r: float | None = None
    min_t: float | None = None
    max_b: float | None = None
    for idx, ch in enumerate(text):
        l, t, r, b = draw.textbbox((cursor, 0), ch, font=font)
        if ch.strip():
            min_l = l if min_l is None else min(min_l, l)
            max_r = r if max_r is None else max(max_r, r)
            min_t = t if min_t is None else min(min_t, t)
            max_b = b if max_b is None else max(max_b, b)
        adv = draw.textlength(ch, font=font)
        cursor += adv + (tracking if idx < len(text) - 1 else 0.0)
    if min_l is None or max_r is None or min_t is None or max_b is None:
        return (int(round(cursor)), 0, 0, 0)
    return (int(round(max_r - min_l)), int(round(max_b - min_t)), int(round(min_l)), int(round(min_t)))


def truncate(draw: Any, text: str, font: Any, max_width: int, *, tracking: float = 0.0) -> str:
    s = str(text or "").strip()
    if not s:
        return ""
    w, _, _, _ = measure_ink(draw, s, font, tracking=tracking)
    if w <= max_width:
        return s
    ell = "\u2026"
    while s:
        cand = s.rstrip() + ell
        cw, _, _, _ = measure_ink(draw, cand, font, tracking=tracking)
        if cw <= max_width:
            return cand
        s = s[:-1]
    return ell


def draw_text_at_midline(
    draw: Any,
    x: float,
    cy: float,
    text: str,
    font: Any,
    fill: tuple[int, int, int, int],
    *,
    align: str = "left",
    tracking: float = 0.0,
) -> tuple[float, float]:
    """Lock inked vertical center of `text` to `cy` with optional per-glyph tracking."""
    w, h, l, t = measure_ink(draw, text, font, tracking=tracking)
    draw_x = (x - w - l) if align == "right" else (x - l)
    draw_y = cy - h / 2.0 - t
    if abs(tracking) < 1e-4 or len(text) == 1:
        draw.text((draw_x, draw_y), text, font=font, fill=fill)
        return (draw_x, draw_y)
    cursor = draw_x
    for idx, ch in enumerate(text):
        draw.text((cursor, draw_y), ch, font=font, fill=fill)
        cursor += draw.textlength(ch, font=font) + (tracking if idx < len(text) - 1 else 0.0)
    return (draw_x, draw_y)


def measure_pill_width(
    draw: Any,
    text: str,
    font: Any,
    *,
    pad_x: int = 24,
    dot_size: int = 0,
    dot_gap: int = 10,
    min_w: int = 0,
    tracking: float = 0.0,
) -> int:
    tw, _, _, _ = measure_ink(draw, text, font, tracking=tracking)
    inner = tw + (dot_size + dot_gap if dot_size > 0 else 0)
    return max(min_w, inner + pad_x * 2)


def draw_pill(
    draw: Any,
    x0: int,
    cy: int,
    h: int,
    text: str,
    font: Any,
    *,
    fill: tuple[int, int, int, int],
    text_fill: tuple[int, int, int, int],
    border: tuple[int, int, int, int] | None = None,
    radius: int | None = None,
    pad_x: int = 24,
    dot_color: tuple[int, int, int, int] | None = None,
    dot_size: int = 10,
    dot_gap: int = 10,
    min_w: int = 0,
    tracking: float = 0.0,
) -> tuple[int, int, int, int]:
    """Draw a rounded pill centered vertically on `cy` with optically centered dot + tracked text."""
    eff_dot = dot_size if dot_color is not None else 0
    pw = measure_pill_width(
        draw, text, font, pad_x=pad_x, dot_size=eff_dot, dot_gap=dot_gap, min_w=min_w, tracking=tracking
    )
    y0 = int(round(cy - h / 2.0))
    x1 = x0 + pw
    y1 = y0 + h
    rad = (h // 2) if radius is None else radius
    draw.rounded_rectangle(
        [x0, y0, x1, y1],
        radius=rad,
        fill=fill,
        outline=border,
        width=1 if border is not None else 0,
    )

    tw, _, _, _ = measure_ink(draw, text, font, tracking=tracking)
    content_w = tw + (eff_dot + dot_gap if eff_dot > 0 else 0)
    cx_start = x0 + (pw - content_w) / 2.0
    if dot_color is not None and eff_dot > 0:
        dr = eff_dot / 2.0
        draw.ellipse([cx_start, cy - dr, cx_start + eff_dot, cy + dr], fill=dot_color)
        cx_start += eff_dot + dot_gap
    draw_text_at_midline(draw, cx_start, cy, text, font, text_fill, align="left", tracking=tracking)
    return (x0, y0, x1, y1)


# --- Brand Mark & Harmonic Move Logic ----------------------------------------
def draw_diaton_icon(size: int) -> Any:
    """Render Diaton's 10-segment open Camelot wheel icon (mirroring img/icon.svg) at 4x supersampling."""
    from PIL import Image, ImageDraw  # type: ignore[import-not-found]

    scale = 4
    s = max(16, int(size) * scale)
    r_bg = int(round(s * 0.22))

    c0 = BRAND_INDIGO
    c1 = (21, 19, 24)
    gs = 64
    gsmall = Image.new("RGBA", (gs, gs))
    gsp = gsmall.load()
    for y in range(gs):
        for x in range(gs):
            t = min(1.0, ((x + y) / max(1, 2 * (gs - 1))) / 0.70)
            r = int(round(c0[0] + (c1[0] - c0[0]) * t))
            g = int(round(c0[1] + (c1[1] - c0[1]) * t))
            b = int(round(c0[2] + (c1[2] - c0[2]) * t))
            gsp[x, y] = (r, g, b, 255)
    grad = gsmall.resize((s, s), Image.Resampling.BILINEAR)

    icon = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    icon.paste(grad, (0, 0), rounded_mask((s, s), r_bg))

    draw = ImageDraw.Draw(icon)
    draw.rounded_rectangle([1, 1, s - 2, s - 2], radius=r_bg, outline=(255, 255, 255, 34), width=scale)

    cx = s / 2.0
    cy = s / 2.0
    outer_r = s * 0.355
    inner_r = s * 0.215
    start_deg = 44.0
    end_deg = 316.0
    span = (end_deg - start_deg) / len(DIATON_WHEEL_COLORS)
    gap_deg = 2.6

    for idx, hx in enumerate(DIATON_WHEEL_COLORS):
        a0 = start_deg + idx * span + gap_deg / 2.0
        a1 = start_deg + (idx + 1) * span - gap_deg / 2.0
        steps = 16
        pts: list[tuple[float, float]] = []
        for k in range(steps + 1):
            ang = math.radians(a0 + (a1 - a0) * (k / steps))
            pts.append((cx + outer_r * math.cos(ang), cy + outer_r * math.sin(ang)))
        for k in range(steps, -1, -1):
            ang = math.radians(a0 + (a1 - a0) * (k / steps))
            pts.append((cx + inner_r * math.cos(ang), cy + inner_r * math.sin(ang)))
        rgb = hex_to_rgb(hx)
        draw.polygon(pts, fill=(*rgb, 255))

    return icon.resize((size, size), Image.Resampling.LANCZOS)


def harmonic_fit_badge(code_a: str, code_b: str) -> tuple[str, bool]:
    """Return `(badge_text, is_harmonic)` describing the Camelot transition move."""
    ca = extract_camelot(code_a)
    cb = extract_camelot(code_b)
    if not ca or not cb:
        return ("", False)
    na, la = int(ca[:-1]), ca[-1]
    nb, lb = int(cb[:-1]), cb[-1]
    if ca == cb:
        return (f"{ca} → {cb} · Same key", True)
    if na == nb and la != lb:
        return (f"{ca} → {cb} · Relative key", True)
    if la == lb:
        diff = (nb - na) % 12
        if diff == 1:
            return (f"{ca} → {cb} · +1 Energy", True)
        if diff == 11:
            return (f"{ca} → {cb} · -1 Smooth", True)
        if diff == 2:
            return (f"{ca} → {cb} · +2 Boost", True)
        if diff == 7:
            return (f"{ca} → {cb} · Dominant lift", True)
    return (f"{ca} → {cb}", False)


# --- Main Story Card Compositor ----------------------------------------------
def render_story_card_assets(
    meta: dict[str, Any],
    bg_out: Path,
    overlay_out: Path,
    *,
    cover_a_img: Any | None = None,
    cover_b_img: Any | None = None,
) -> tuple[Path, Path]:
    """Render 1080x1920 branded Diaton Story Card background PNG and RGBA overlay PNG."""
    from PIL import Image, ImageDraw, ImageEnhance, ImageFilter  # type: ignore[import-not-found]

    track_a = meta.get("trackA") or {}
    track_b = meta.get("trackB") or {}
    preset = str(meta.get("preset") or "").strip()
    bars = str(meta.get("bars") or "").strip()
    details = str(meta.get("details") or "").strip()
    start_label = fmt_ms(meta.get("start_ms"))
    end_label = fmt_ms(meta.get("end_ms"))

    if cover_a_img is None:
        cover_a_img = fetch_cover_image(str(track_a.get("cover") or ""))
    if cover_b_img is None:
        cover_b_img = fetch_cover_image(str(track_b.get("cover") or ""))

    code_a = extract_camelot(str(track_a.get("key") or ""))
    code_b = extract_camelot(str(track_b.get("key") or ""))
    accent_a = hex_to_rgb(KEY_COLORS.get(code_a, "#f6a081"))
    accent_b = hex_to_rgb(KEY_COLORS.get(code_b, "#9fb7f4"))

    # --- 1. Pure two-track organic ambient backdrop (NO generic purple wash) ---
    bg = Image.new("RGBA", (STORY_W, STORY_H), BG)

    def _paste_artwork_glow(
        img_src: Any | None,
        fallback_rgb: tuple[int, int, int],
        box_y: int,
        height: int,
        *,
        fade_top: bool,
        fade_bottom: bool,
        peak_alpha: int = 115,
    ) -> None:
        if img_src is not None:
            glow = img_src.copy().resize((STORY_W, height), Image.Resampling.LANCZOS)
            glow = glow.filter(ImageFilter.GaussianBlur(radius=110))
            glow = ImageEnhance.Brightness(glow).enhance(0.46)
            glow = ImageEnhance.Color(glow).enhance(1.35)
        else:
            glow = Image.new("RGBA", (STORY_W, height), (*fallback_rgb, 180))
            glow = glow.filter(ImageFilter.GaussianBlur(radius=96))
        alpha_grad = Image.new("L", glow.size, 0)
        gd = ImageDraw.Draw(alpha_grad)
        gw, gh = glow.size
        for row in range(gh):
            f_top = min(1.0, row / 260.0) if fade_top else 1.0
            f_bot = min(1.0, (gh - 1 - row) / 300.0) if fade_bottom else 1.0
            a = int(peak_alpha * min(f_top, f_bot))
            gd.line([(0, row), (gw, row)], fill=a)
        bg.paste(glow, (0, box_y), alpha_grad)

    _paste_artwork_glow(cover_a_img, accent_a, 0, 760, fade_top=False, fade_bottom=True, peak_alpha=112)
    _paste_artwork_glow(cover_b_img, accent_b, 980, STORY_H - 980, fade_top=True, fade_bottom=False, peak_alpha=112)
    bg.convert("RGB").save(bg_out, "PNG")

    # --- 2. Branded RGBA Overlay (shadows for depth, concentric radii, tight tracking) ---
    overlay = Image.new("RGBA", (STORY_W, STORY_H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    font_brand = load_font(TYPE["brand"], bold=True)
    font_title = load_font(TYPE["title"], bold=True)
    font_bpm_num = load_font(TYPE["bpm_num"], bold=True)
    font_bpm_unit = load_font(TYPE["bpm_unit"], bold=False)
    font_sub = load_font(TYPE["subtitle"], bold=False)
    font_pill = load_font(TYPE["pill"], bold=True)
    font_meta = load_font(TYPE["meta"], bold=False)
    font_chip = load_font(TYPE["chip"], bold=True)
    font_badge = load_font(TYPE["badge"], bold=True)
    font_ts = load_font(TYPE["ts"], bold=False)
    font_footer_reg = load_font(TYPE["footer"], bold=False)
    font_footer_bold = load_font(TYPE["footer"], bold=True)

    # Header (shared midline cy = 176, outer rail x = 48..1032)
    icon_size = 64
    icon_img = draw_diaton_icon(icon_size)
    overlay.paste(icon_img, (MARGIN_X, HEADER_CY - icon_size // 2), icon_img)
    draw_text_at_midline(
        draw, MARGIN_X + icon_size + S2, HEADER_CY, "Diaton", font_brand, TEXT, align="left", tracking=-1.0
    )

    fit_text, is_harmonic = harmonic_fit_badge(code_a, code_b)
    badge_text = fit_text or "Transition"
    badge_w = measure_pill_width(
        draw,
        badge_text,
        font_badge,
        pad_x=22,
        dot_size=9 if is_harmonic else 0,
        dot_gap=10,
        tracking=0.4,
    )
    draw_pill(
        draw,
        STORY_W - MARGIN_X - badge_w,
        HEADER_CY,
        46,
        badge_text,
        font_badge,
        fill=BADGE_FILL,
        text_fill=(242, 242, 248, 255),
        border=BADGE_EDGE,
        radius=23,
        pad_x=22,
        dot_color=ACCENT_GREEN if is_harmonic else None,
        dot_size=9,
        dot_gap=10,
        tracking=0.4,
    )

    # Recessed Hero Waveform Stage (soft dark vignette top/bottom, NO hard white lines)
    fade_h = 36
    for dy in range(fade_h):
        a = int(225 * (1.0 - dy / float(fade_h)) ** 2.0)
        draw.line([(0, WAVE_Y + dy), (STORY_W, WAVE_Y + dy)], fill=(BG[0], BG[1], BG[2], a))
        draw.line([(0, WAVE_Y + WAVE_H - 1 - dy), (STORY_W, WAVE_Y + WAVE_H - 1 - dy)], fill=(BG[0], BG[1], BG[2], a))

    # Track Cards (elevation shadow, concentric radii 14+20=34, 1px white inset cover hairline)
    def _draw_track_card(
        y_card: int,
        track: dict[str, Any],
        cover_img: Any | None,
        accent_rgb: tuple[int, int, int],
        ts_hint: str = "",
    ) -> None:
        card_x0 = MARGIN_X
        card_x1 = STORY_W - MARGIN_X
        card_box = (card_x0, y_card, card_x1, y_card + CARD_H)

        # Soft dark drop shadow underneath card for real elevation.
        _paste_shadow(overlay, card_box, radius=R_CARD, blur=22, offset_y=12, alpha=110)

        # Semi-translucent dark card material with subtle specular top edge.
        draw.rounded_rectangle(
            card_box,
            radius=R_CARD,
            fill=CARD_FILL,
            outline=CARD_SPECULAR,
            width=1,
        )
        draw.line(
            [(card_x0 + R_CARD, y_card + 1), (card_x1 - R_CARD, y_card + 1)],
            fill=CARD_TOP_EDGE,
            width=1,
        )

        # Grounded shadow + rounded album sleeve + 1px pure-white 10% inset hairline.
        ax = card_x0 + CARD_PAD
        ay = y_card + CARD_PAD
        _paste_shadow(overlay, (ax, ay, ax + ART_SIZE, ay + ART_SIZE), radius=R_ART, blur=10, offset_y=6, alpha=95)
        if cover_img is not None:
            art = cover_img.copy().resize((ART_SIZE, ART_SIZE), Image.Resampling.LANCZOS)
        else:
            art = Image.new("RGBA", (ART_SIZE, ART_SIZE), (*accent_rgb, 235))
            ad = ImageDraw.Draw(art)
            ad.ellipse([28, 28, ART_SIZE - 28, ART_SIZE - 28], fill=(BG[0], BG[1], BG[2], 235))
        overlay.paste(art, (ax, ay), rounded_mask((ART_SIZE, ART_SIZE), R_ART))
        if cover_img is not None:
            draw.rounded_rectangle(
                [ax + 1, ay + 1, ax + ART_SIZE - 2, ay + ART_SIZE - 2],
                radius=R_ART - 1,
                outline=IMAGE_HAIRLINE,
                width=1,
            )

        right_edge = card_x1 - CARD_PAD  # 1012
        row1_cy = y_card + 62
        row2_cy = y_card + 120

        bpm_raw = str(track.get("bpm") or "").strip()
        bpm_num = re.sub(r"\s*bpm\s*$", "", bpm_raw, flags=re.I).strip()
        key_code = extract_camelot(str(track.get("key") or ""))

        # Subdued BPM hierarchy: crisp number + lighter unit so Track Title leads.
        right_block_w = 0
        if bpm_num:
            uw, _, _, _ = measure_ink(draw, "BPM", font_bpm_unit, tracking=0.6)
            draw_text_at_midline(
                draw, right_edge, row1_cy + 1, "BPM", font_bpm_unit, TEXT_UNIT, align="right", tracking=0.6
            )
            num_right = right_edge - uw - 7
            nw, _, _, _ = measure_ink(draw, bpm_num, font_bpm_num)
            draw_text_at_midline(draw, num_right, row1_cy, bpm_num, font_bpm_num, TEXT_STAT, align="right")
            right_block_w = max(right_block_w, uw + 7 + nw)

        line2_right = right_edge
        if ts_hint:
            ts_w, _, _, _ = measure_ink(draw, ts_hint, font_ts)
            draw_text_at_midline(draw, line2_right, row2_cy, ts_hint, font_ts, TEXT_MUTED, align="right")
            line2_right -= ts_w + 14

        if key_code:
            kw = measure_pill_width(draw, key_code, font_chip, pad_x=15, min_w=64, tracking=0.5)
            kx0 = line2_right - kw
            k_rgb = hex_to_rgb(KEY_COLORS.get(key_code, "#e2e8f0"))
            draw_pill(
                draw,
                kx0,
                row2_cy,
                38,
                key_code,
                font_chip,
                fill=(*k_rgb, 255),
                text_fill=INK_DARK,
                radius=R_SM,
                pad_x=15,
                min_w=64,
                tracking=0.5,
            )
            right_block_w = max(right_block_w, right_edge - kx0)

        tx = ax + ART_SIZE + 24  # 228
        text_max_w = max(140, right_edge - right_block_w - tx - 24)
        title_str = truncate(draw, typographic_punct(str(track.get("title") or "Untitled")), font_title, text_max_w, tracking=-1.0)
        draw_text_at_midline(draw, tx, row1_cy, title_str, font_title, TEXT, align="left", tracking=-1.0)
        artist_str = truncate(draw, typographic_punct(str(track.get("artist") or "")), font_sub, text_max_w)
        if artist_str:
            draw_text_at_midline(draw, tx, row2_cy, artist_str, font_sub, TEXT_MUTED, align="left")

    _draw_track_card(CARD_A_Y, track_a, cover_a_img, accent_a, ts_hint=start_label)
    _draw_track_card(CARD_B_Y, track_b, cover_b_img, accent_b, ts_hint=end_label)

    # Single Focal Preset Pill + calm borderless inline metadata (zero competing pill boxes)
    meta_parts = [p.strip() for p in details.split("·") if p.strip()]
    if bars:
        meta_parts.append(bars)
    meta_line = "  ·  ".join(meta_parts)

    pill_h = 56
    gap_after_pill = 24
    pw = measure_pill_width(draw, preset, font_pill, pad_x=26, min_w=112) if preset else 0
    mw, _, _, _ = measure_ink(draw, meta_line, font_meta) if meta_line else (0, 0, 0, 0)

    if preset and meta_line:
        if pw + gap_after_pill + mw <= CONTENT_W:
            row_w = pw + gap_after_pill + mw
            rx0 = (STORY_W - row_w) // 2
            draw_pill(
                draw,
                rx0,
                1364,
                pill_h,
                preset,
                font_pill,
                fill=(255, 255, 255, 255),
                text_fill=INK_DARK,
                radius=R_MD,
                pad_x=26,
                min_w=112,
            )
            draw_text_at_midline(draw, rx0 + pw + gap_after_pill, 1364, meta_line, font_meta, TEXT_META, align="left")
        else:
            draw_pill(
                draw,
                (STORY_W - pw) // 2,
                1344,
                pill_h,
                preset,
                font_pill,
                fill=(255, 255, 255, 255),
                text_fill=INK_DARK,
                radius=R_MD,
                pad_x=26,
                min_w=112,
            )
            m_trunc = truncate(draw, meta_line, font_meta, CONTENT_W)
            mtw, _, _, _ = measure_ink(draw, m_trunc, font_meta)
            draw_text_at_midline(draw, (STORY_W - mtw) / 2.0, 1412, m_trunc, font_meta, TEXT_META, align="left")
    elif preset:
        draw_pill(
            draw,
            (STORY_W - pw) // 2,
            1364,
            pill_h,
            preset,
            font_pill,
            fill=(255, 255, 255, 255),
            text_fill=INK_DARK,
            radius=R_MD,
            pad_x=26,
            min_w=112,
        )
    elif meta_line:
        m_trunc = truncate(draw, meta_line, font_meta, CONTENT_W)
        mtw, _, _, _ = measure_ink(draw, m_trunc, font_meta)
        draw_text_at_midline(draw, (STORY_W - mtw) / 2.0, 1364, m_trunc, font_meta, TEXT_META, align="left")

    # Minimal Confident Brand Footer (no marketing slogan)
    seg_w, seg_h, seg_gap = 18, 5, 6
    bar_w = len(DIATON_WHEEL_COLORS) * seg_w + (len(DIATON_WHEEL_COLORS) - 1) * seg_gap
    bx = (STORY_W - bar_w) // 2
    by = 1564
    for i, hx in enumerate(DIATON_WHEEL_COLORS):
        sx0 = bx + i * (seg_w + seg_gap)
        rgb = hex_to_rgb(hx)
        draw.rounded_rectangle([sx0, by, sx0 + seg_w, by + seg_h], radius=3, fill=(*rgb, 240))

    prefix = "Mixed with "
    brand = "Diaton"
    pw_f = draw.textlength(prefix, font=font_footer_reg)
    bw_f, _, _, _ = measure_ink(draw, brand, font_footer_bold, tracking=-0.5)
    lx = (STORY_W - (pw_f + bw_f)) / 2.0
    draw_text_at_midline(draw, lx, 1606, prefix, font_footer_reg, TEXT_MUTED, align="left")
    draw_text_at_midline(draw, lx + pw_f, 1606, brand, font_footer_bold, TEXT, align="left", tracking=-0.5)

    overlay.save(overlay_out, "PNG")
    return bg_out, overlay_out
