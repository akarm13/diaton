import { CONFIG, saveConfig } from '../config.ts';
import {
  recordStatus,
  revealRecording,
  startTransitionRecord,
  stopTransitionRecord,
} from '../spotify/bridge.ts';
import { el } from '../utils/dom.ts';
import { mountRibbons } from './ribbons.ts';

/**
 * Injects a one-click `● Record` control + `9:16` / `Wide` layout toggle into Spotify's
 * native `Edit transition` dialog. Captures the live waveform + desktop audio via `diaton-helper`
 * into a shareable H.264/AAC MP4 (with a polished 1080x1920 9:16 Story Card as default).
 */

const CONTROLS_CLASS = 'crate-rec';
const RECORD_BTN_CLASS = 'crate-rec__btn';
const TOGGLE_CLASS = 'crate-rec__toggle';

export interface ScreenRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Convert a CSS-pixel DOMRect into non-negative even physical screen pixels for gdigrab/H.264. */
export function computePhysicalRect(
  rect: { left: number; top: number; width: number; height: number },
  win: { screenX?: number; screenY?: number; devicePixelRatio?: number } = globalThis as any,
): ScreenRect {
  const dpr =
    Number.isFinite(win?.devicePixelRatio) && (win.devicePixelRatio as number) > 0
      ? (win.devicePixelRatio as number)
      : 1;
  const sx = Number.isFinite(win?.screenX) ? (win.screenX as number) : 0;
  const sy = Number.isFinite(win?.screenY) ? (win.screenY as number) : 0;

  const x = Math.round((sx + rect.left) * dpr);
  const y = Math.round((sy + rect.top) * dpr);
  let width = Math.max(64, Math.round(rect.width * dpr));
  let height = Math.max(64, Math.round(rect.height * dpr));
  if (width % 2) width -= 1;
  if (height % 2) height -= 1;
  return { x, y, width, height };
}

function formatTimer(elapsedSec: number): string {
  const s = Math.max(0, Math.floor(elapsedSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function notify(msg: string, isError = false) {
  try {
    (globalThis as any).Spicetify?.showNotification?.(msg, isError, isError ? 6000 : 4500);
  } catch {}
}

function findEditTransitionHeader(root: ParentNode = document): {
  panel: HTMLElement;
  saveBtn: HTMLButtonElement;
} | null {
  if (!root || typeof (root as any).querySelectorAll !== 'function') return null;
  const buttons = Array.from(root.querySelectorAll('button')) as HTMLButtonElement[];
  for (const saveBtn of buttons) {
    if (saveBtn.textContent?.trim() !== 'Save') continue;
    // Ignore unrelated Save buttons, even when another dialog is open.
    let cur: HTMLElement | null = saveBtn.parentElement;
    for (let depth = 0; depth < 8 && cur && cur !== document.body; depth += 1) {
      const txt = cur.textContent || '';
      if (txt.includes('Edit transition') && (txt.includes('Presets') || txt.includes('BPM'))) {
        return { panel: cur, saveBtn };
      }
      cur = cur.parentElement;
    }
  }
  return null;
}

export function normalizeCoverUrl(raw: string | null | undefined): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('spotify:image:')) {
    const hash = s.slice('spotify:image:'.length).trim();
    return hash ? `https://i.scdn.co/image/${hash}` : '';
  }
  return s;
}

export function parseRgbLuminance(color: string): number {
  const m = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([0-9.]+))?\s*\)/i.exec(color || '');
  if (!m) return -1;
  const alpha = m[4] !== undefined ? Number(m[4]) : 1;
  if (!Number.isFinite(alpha) || alpha < 0.25) return -1;
  const r = Number(m[1]) / 255;
  const g = Number(m[2]) / 255;
  const b = Number(m[3]) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function normalizeText(raw: string | null | undefined): string {
  return String(raw || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scrapeTrackFromBpmNode(bpmNode: Element): {
  title: string;
  artist: string;
  cover: string;
  bpm: string;
  key: string;
  container: HTMLElement;
} | null {
  const bpmText = normalizeText(bpmNode.textContent);
  const bpmMatch = /^(\d{2,3}(?:\.\d+)?)\s*BPM$/i.exec(bpmText);
  if (!bpmMatch) return null;

  let container: HTMLElement | null = bpmNode.parentElement;
  for (let depth = 0; depth < 6 && container; depth += 1) {
    const imgs = container.querySelectorAll('img');
    const r = container.getBoundingClientRect();
    if (imgs.length === 1 && r.height > 0 && r.height < 140) break;
    if (imgs.length > 1) {
      container = null;
      break;
    }
    container = container.parentElement;
  }
  if (!container) return null;

  const img = container.querySelector('img') as HTMLImageElement | null;
  const cover = normalizeCoverUrl(img?.src || img?.getAttribute('src') || '');

  let key = '';
  const textCandidates: string[] = [];
  const walker = Array.from(container.querySelectorAll('span, div, p, a'));
  for (const node of walker) {
    if (node.children.length > 0) continue;
    const t = normalizeText(node.textContent);
    if (!t) continue;
    if (/^\d{2,3}(?:\.\d+)?\s*BPM$/i.test(t)) continue;
    if (/^(1[0-2]|[1-9])[AB]$/i.test(t)) {
      key = t.toUpperCase();
      continue;
    }
    if (t === '•' || t === '·') continue;
    if (!textCandidates.includes(t)) textCandidates.push(t);
  }

  let title = '';
  let artist = '';
  if (textCandidates.length === 1 && /[•·]/.test(textCandidates[0])) {
    const parts = textCandidates[0]
      .split(/\s*[•·]\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    title = parts[0] || '';
    artist = parts.slice(1).join(' · ');
  } else {
    title = textCandidates[0] || '';
    artist = textCandidates.slice(1).join(' · ');
  }

  return {
    title: title || 'Track',
    artist,
    cover,
    bpm: bpmMatch[1],
    key,
    container,
  };
}

function intersectRect(
  a: { left: number; top: number; right: number; bottom: number },
  b: { left: number; top: number; right: number; bottom: number },
): DOMRect {
  const left = Math.max(a.left, b.left);
  const top = Math.max(a.top, b.top);
  const right = Math.max(left, Math.min(a.right, b.right));
  const bottom = Math.max(top, Math.min(a.bottom, b.bottom));
  const width = right - left;
  const height = bottom - top;
  return {
    left,
    top,
    right,
    bottom,
    width,
    height,
    x: left,
    y: top,
    toJSON: () => ({}),
  } as DOMRect;
}

function findWaveformRect(
  panel: HTMLElement,
  trackAContainer?: HTMLElement | null,
  trackBContainer?: HTMLElement | null,
): { rect: DOMRect; nativeBarsCaptured: boolean; barsCroppedClean: boolean } | null {
  const panelRect = panel.getBoundingClientRect();
  const winW = (globalThis as any).innerWidth || panelRect.right || 1280;
  const winH = (globalThis as any).innerHeight || panelRect.bottom || 720;
  const clipBounds = intersectRect(panelRect, { left: 0, top: 0, right: winW, bottom: winH });

  // Primary strategy: full-width band strictly between Track A row and Spotify's "8 bars" pill
  // (or trimmed above the lower margin when the pill node isn't found) so the waveform stays
  // clean and never shows a cut-off pill.
  if (trackAContainer && trackBContainer) {
    const aRect = trackAContainer.getBoundingClientRect();
    const bRect = trackBContainer.getBoundingClientRect();
    if (aRect.height > 0 && bRect.height > 0 && bRect.top - aRect.bottom >= 150) {
      let barsPillTop: number | null = null;
      const leaves = Array.from(panel.querySelectorAll('span, div, p, button'));
      for (const node of leaves) {
        if (node.children.length > 0) continue;
        const txt = normalizeText(node.textContent);
        if (!/^\d{1,2}\s+bars?$/i.test(txt)) continue;
        const r = node.getBoundingClientRect();
        const cy = r.top + r.height / 2;
        if (r.height <= 0 || cy <= aRect.bottom || cy >= bRect.top) continue;
        let boxRect = r;
        let cur: HTMLElement | null = node.parentElement;
        for (let depth = 0; depth < 2 && cur && cur !== panel; depth += 1) {
          const pr = cur.getBoundingClientRect();
          if (pr.height > 0 && pr.height <= 48 && pr.width > 0 && pr.width <= 180) {
            boxRect = pr;
          } else {
            break;
          }
          cur = cur.parentElement;
        }
        if (barsPillTop === null || boxRect.top < barsPillTop) {
          barsPillTop = boxRect.top;
        }
      }

      const waveBottom =
        barsPillTop !== null && barsPillTop - aRect.bottom >= 140
          ? barsPillTop - 6
          : bRect.top - Math.max(24, Math.round((bRect.top - aRect.bottom) * 0.13));

      const band = intersectRect(
        {
          left: panelRect.left,
          top: aRect.bottom + 4,
          right: panelRect.right,
          bottom: waveBottom,
        },
        clipBounds,
      );
      if (band.width >= 300 && band.height >= 140) {
        return { rect: band, nativeBarsCaptured: false, barsCroppedClean: true };
      }
    }
  }

  let best: { el: Element; area: number; rect: DOMRect } | null = null;
  const nodes = Array.from(panel.querySelectorAll('canvas, svg'));
  for (const node of nodes) {
    const raw = node.getBoundingClientRect();
    const vis = intersectRect(raw, clipBounds);
    if (vis.width < 180 || vis.height < 60) continue;
    if (vis.height > panelRect.height * 0.72) continue;
    const area = vis.width * vis.height;
    if (!best || area > best.area) {
      best = { el: node, area, rect: vis };
    }
  }
  if (best) {
    let chosen: DOMRect = best.rect;
    let cur: HTMLElement | null = best.el.parentElement;
    for (let depth = 0; depth < 8 && cur && cur !== panel; depth += 1) {
      const r = cur.getBoundingClientRect();
      const vis = intersectRect(r, clipBounds);
      const style =
        typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
          ? window.getComputedStyle(cur)
          : null;
      const clipsOverflow =
        style !== null && /hidden|clip|scroll|auto/.test(`${style.overflow} ${style.overflowX}`);
      if (
        vis.width >= 300 &&
        vis.width <= panelRect.width &&
        vis.height >= 160 &&
        vis.height <= 440 &&
        (clipsOverflow || (vis.width >= panelRect.width * 0.55 && vis.height >= 180))
      ) {
        chosen = vis;
        if (clipsOverflow) break;
      }
      if (vis.height > 460) break;
      cur = cur.parentElement;
    }
    const base = intersectRect(chosen, clipBounds);
    const trimmed =
      base.height >= 180
        ? intersectRect(
            {
              left: base.left,
              top: base.top,
              right: base.right,
              bottom: base.bottom - Math.round(base.height * 0.12),
            },
            clipBounds,
          )
        : base;
    return { rect: trimmed, nativeBarsCaptured: false, barsCroppedClean: false };
  }

  return {
    rect: intersectRect(
      {
        left: panelRect.left + Math.round(panelRect.width * 0.04),
        top: panelRect.top + Math.round(panelRect.height * 0.24),
        right: panelRect.right - Math.round(panelRect.width * 0.04),
        bottom: panelRect.top + Math.round(panelRect.height * 0.54),
      },
      clipBounds,
    ),
    nativeBarsCaptured: false,
    barsCroppedClean: false,
  };
}

/** Extract Track A/B metadata, active preset, bars, details, and capture rect from Edit transition. */
/** Read just the editor rows. The normal queue may describe a completely different pair. */
export function readTransitionRows(panel: HTMLElement) {
  const trackRows: Array<{
    title: string;
    artist: string;
    cover: string;
    bpm: string;
    key: string;
    container: HTMLElement | null;
  }> = [];
  const seenKeys = new Set<string>();

  for (const node of Array.from(panel.querySelectorAll('span, div, p'))) {
    if (node.children.length > 0) continue;
    const t = normalizeText(node.textContent);
    if (!/^\d{2,3}(?:\.\d+)?\s*BPM$/i.test(t)) continue;
    const parsed = scrapeTrackFromBpmNode(node);
    if (!parsed) continue;
    const sig = `${parsed.title}|${parsed.artist}|${parsed.bpm}`;
    if (seenKeys.has(sig)) continue;
    seenKeys.add(sig);
    trackRows.push(parsed);
    if (trackRows.length >= 2) break;
  }

  return trackRows;
}

export function scrapeTransitionContext(panel: HTMLElement, layout: 'story' | 'landscape') {
  const trackRows = readTransitionRows(panel);
  // Fallback to Spicetify Player / Queue if DOM scraping found fewer than 2 tracks.
  if (trackRows.length < 2) {
    try {
      const playing = (globalThis as any).Spicetify?.Player?.data?.item;
      if (trackRows.length === 0 && playing?.name) {
        trackRows.push({
          title: playing.name,
          artist: (playing.artists || [])
            .map((a: any) => a?.name)
            .filter(Boolean)
            .join(', '),
          cover: normalizeCoverUrl(playing.album?.images?.[0]?.url || ''),
          bpm: '',
          key: '',
          container: null,
        });
      }
      const next = (globalThis as any).Spicetify?.Queue?.nextTracks?.[0]?.contextTrack;
      if (trackRows.length < 2 && next?.metadata?.title) {
        trackRows.push({
          title: next.metadata.title,
          artist: next.metadata.artist_name || '',
          cover: normalizeCoverUrl(next.metadata.image_xlarge_url || next.metadata.image_url || ''),
          bpm: '',
          key: '',
          container: null,
        });
      }
    } catch {}
  }

  const presetControls = Array.from(
    panel.querySelectorAll(
      'button, [role="radio"], [role="option"], [role="tab"], [role="button"]',
    ),
  ) as HTMLElement[];
  const presetNames = new Set([
    'Auto',
    'Fade',
    'Rise',
    'Blend',
    'Wave',
    'Melt',
    'Slam',
    'Dissolve',
    'Surge',
    'Afterglow',
    'No transition',
  ]);
  let preset = '';
  let bestPresetLum = 0.5;
  for (const ctrl of presetControls) {
    const label = normalizeText(ctrl.textContent);
    if (!presetNames.has(label)) continue;
    if (
      ctrl.getAttribute('aria-pressed') === 'true' ||
      ctrl.getAttribute('aria-checked') === 'true' ||
      ctrl.getAttribute('aria-selected') === 'true' ||
      ctrl.getAttribute('data-active') === 'true'
    ) {
      preset = label;
      break;
    }
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      const descendants = [ctrl, ...Array.from(ctrl.querySelectorAll('*')).slice(0, 8)];
      let peakBg = -1;
      let foundDarkText = false;
      for (const elNode of descendants) {
        const st = window.getComputedStyle(elNode);
        const bgLum = parseRgbLuminance(st.backgroundColor);
        if (bgLum > peakBg) peakBg = bgLum;
        if (elNode.children.length === 0 && normalizeText(elNode.textContent)) {
          const textLum = parseRgbLuminance(st.color);
          if (textLum >= 0 && textLum < 0.35) {
            foundDarkText = true;
          }
        }
      }
      if (foundDarkText) {
        preset = label;
        break;
      }
      if (peakBg > bestPresetLum) {
        bestPresetLum = peakBg;
        preset = label;
      }
    }
  }

  const panelText = normalizeText((panel as any).innerText || panel.textContent);
  const barMatch = /\b(\d{1,2}\s+bars?)\b/i.exec(panelText);
  const bars = barMatch ? barMatch[1] : '';

  const detailBits: string[] = [];
  const detailKeywords = ['Volume', 'EQ', 'Filter', 'Effects', 'Looping'];
  const detailKwLower = new Set(detailKeywords.map((k) => k.toLowerCase()));
  const leafNodes = Array.from(panel.querySelectorAll('span, div, p, label, button')).filter(
    (n) => n.children.length === 0,
  );
  for (const kw of detailKeywords) {
    const kwLow = kw.toLowerCase();
    const labelNode = leafNodes.find((n) => normalizeText(n.textContent).toLowerCase() === kwLow);
    if (!labelNode) continue;
    let card: HTMLElement | null = labelNode.parentElement;
    for (let depth = 0; depth < 4 && card && card !== panel; depth += 1) {
      const r = card.getBoundingClientRect();
      if (r.height > 16 && r.height <= 96) {
        const cardLeaves = Array.from(card.querySelectorAll('span, div, p, label, button'))
          .filter((n) => n.children.length === 0)
          .map((n) => normalizeText(n.textContent))
          .filter(Boolean);
        const containsOtherKw = cardLeaves.some(
          (txt) => txt.toLowerCase() !== kwLow && detailKwLower.has(txt.toLowerCase()),
        );
        if (containsOtherKw) {
          card = null;
          break;
        }
        const values = cardLeaves.filter((txt) => txt.toLowerCase() !== kwLow && txt.length <= 32);
        if (values.length > 0) {
          const val = values[values.length - 1];
          if (val && !/^none$/i.test(val)) {
            const entry = `${kw}: ${val}`;
            if (!detailBits.includes(entry)) detailBits.push(entry);
          }
          break;
        }
      }
      card = card.parentElement;
    }
  }
  if (detailBits.length < 3) {
    const bmNode = leafNodes.find(
      (n) => normalizeText(n.textContent).toLowerCase() === 'beatmatching',
    );
    if (bmNode) {
      let bmCard: HTMLElement | null = bmNode.parentElement;
      for (let depth = 0; depth < 4 && bmCard && bmCard !== panel; depth += 1) {
        const r = bmCard.getBoundingClientRect();
        if (r.height > 16 && r.height <= 96) {
          const checked = bmCard.querySelector(
            'input[type="checkbox"]:checked, [role="switch"][aria-checked="true"]',
          );
          if (checked && !detailBits.includes('Beatmatched')) {
            detailBits.push('Beatmatched');
          }
          break;
        }
        bmCard = bmCard.parentElement;
      }
    }
  }

  const waveFound = findWaveformRect(panel, trackRows[0]?.container, trackRows[1]?.container);
  const targetRect =
    layout === 'story'
      ? waveFound?.rect || panel.getBoundingClientRect()
      : panel.getBoundingClientRect();
  const innerW = (globalThis as any).innerWidth || 1;
  const innerH = (globalThis as any).innerHeight || 1;
  const rx = Math.max(0, Math.min(0.95, targetRect.left / innerW));
  const ry = Math.max(0, Math.min(0.95, targetRect.top / innerH));
  const rw = Math.max(0.1, Math.min(1 - rx, targetRect.width / innerW));
  const rh = Math.max(0.1, Math.min(1 - ry, targetRect.height / innerH));

  const stripContainer = (row?: (typeof trackRows)[number], fallbackTitle = 'Track') =>
    row
      ? {
          title: row.title,
          artist: row.artist,
          cover: row.cover,
          bpm: row.bpm,
          key: row.key,
        }
      : { title: fallbackTitle, artist: '', cover: '', bpm: '', key: '' };

  return {
    rect: computePhysicalRect(targetRect),
    relRect: {
      x: rx,
      y: ry,
      width: rw,
      height: rh,
    },
    layout,
    meta: {
      trackA: stripContainer(trackRows[0], 'Track A'),
      trackB: stripContainer(trackRows[1], 'Track B'),
      preset,
      bars,
      details: detailBits.slice(0, 3).join(' · '),
      native_bars_captured: layout === 'story' && Boolean(waveFound?.nativeBarsCaptured),
      bars_cropped_clean: layout === 'story' && Boolean(waveFound?.barsCroppedClean),
      start_ms: null as number | null,
    },
  };
}

function findPreviewPlayButton(panel: HTMLElement): HTMLButtonElement | null {
  const waveFound = findWaveformRect(panel);
  const waveRect = waveFound?.rect;
  if (!waveRect) return null;
  const cx = waveRect.left + waveRect.width / 2;
  const cy = waveRect.top + waveRect.height / 2;
  const margin = 24;

  let best: { btn: HTMLButtonElement; dist: number } | null = null;
  for (const btn of Array.from(panel.querySelectorAll('button')) as HTMLButtonElement[]) {
    if (btn.closest(`.${CONTROLS_CLASS}`)) continue;
    const r = btn.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const bx = r.left + r.width / 2;
    const by = r.top + r.height / 2;
    if (
      bx < waveRect.left - margin ||
      bx > waveRect.right + margin ||
      by < waveRect.top - margin ||
      by > waveRect.bottom + margin
    ) {
      continue;
    }
    const dist = Math.hypot(bx - cx, by - cy);
    if (!best || dist < best.dist) {
      best = { btn, dist };
    }
  }
  return best ? best.btn : null;
}

function isMainPlayerPlaying(): boolean {
  try {
    return Boolean((globalThis as any).Spicetify?.Player?.isPlaying?.());
  } catch {
    return false;
  }
}

function isPreviewBtnActive(btn: HTMLButtonElement | null): boolean {
  if (!btn) return false;
  const label = `${btn.getAttribute('aria-label') || ''} ${btn.getAttribute('title') || ''}`.trim();
  if (/stop|pause/i.test(label)) return true;
  return false;
}

function titlesMatchLoosely(a: string, b: string): boolean {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const na = norm(a);
  const nb = norm(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

/** The optional recording helper is Windows-only. Ribbons uses Spotify's preview API. */
export function isRecorderPlatformSupported(nav: any = (globalThis as any).navigator): boolean {
  if (!nav || typeof nav !== 'object') return true;
  const raw = String(nav.userAgentData?.platform || nav.platform || nav.userAgent || '').trim();
  if (!raw) return true;
  return /win/i.test(raw);
}

export function initTransitionRecorder(): () => void {
  const canRecord = isRecorderPlatformSupported();
  const mix = (globalThis as any).Spicetify?.Platform?.PlaylistMixingAPI;
  if (!canRecord && (!mix?.getTransitionPreviewProgress || !mix?.subscribeToPreviewState)) {
    return () => {};
  }
  let ribbons: ReturnType<typeof mountRibbons> | undefined;

  let state: 'idle' | 'recording' | 'saving' = 'idle';
  let startedAt = 0;
  let timerId: ReturnType<typeof setInterval> | null = null;
  let autoStopTimeout: ReturnType<typeof setTimeout> | null = null;
  let sawPlayback = false;
  let trackAMs: number | null = null;
  let trackBMs: number | null = null;
  let recTrackATitle = '';
  let recTrackBTitle = '';
  let lastFile = '';
  let activeControls: HTMLElement | null = null;
  let activePanel: HTMLElement | null = null;
  let liveRecBtn: HTMLButtonElement | null = null;
  let disposed = false;
  let capabilityState: 'unknown' | 'checking' | 'available' | 'unavailable' = 'unknown';
  let lastCapCheckAt = 0;
  const CAP_RECHECK_TTL_MS = 30_000;

  const stopTimer = () => {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
    if (autoStopTimeout !== null) {
      clearTimeout(autoStopTimeout);
      autoStopTimeout = null;
    }
  };

  const samplePlayerTimestamps = () => {
    try {
      const player = (globalThis as any).Spicetify?.Player;
      const p = player?.getProgress?.();
      if (typeof p !== 'number' || !Number.isFinite(p)) return;
      const ms = Math.round(p);
      const name = String(player?.data?.item?.name || '');
      if (titlesMatchLoosely(name, recTrackATitle)) {
        if (trackAMs === null) trackAMs = ms;
      } else if (titlesMatchLoosely(name, recTrackBTitle)) {
        trackBMs = ms;
      }
    } catch {}
  };

  const finishRecording = async (wrap: HTMLElement, panel: HTMLElement) => {
    if (state !== 'recording') return;
    state = 'saving';
    stopTimer();
    renderControls(wrap, panel);
    try {
      const res = await stopTransitionRecord({
        start_ms: trackAMs,
        end_ms: trackBMs,
      });
      lastFile = String(res?.file || '');
      const label = lastFile.split(/[\\/]/).pop() || 'clip.mp4';
      notify(`Saved ${res?.layout === 'story' ? '9:16 Story' : 'Wide'} clip: ${label}`);
    } catch (err: any) {
      notify(`Could not save recording: ${err?.message || err}`, true);
    } finally {
      state = 'idle';
      if (!disposed && wrap.isConnected && panel.isConnected) {
        renderControls(wrap, panel);
      }
    }
  };

  const renderControls = (wrap: HTMLElement, panel: HTMLElement) => {
    wrap.textContent = '';

    const layout: 'story' | 'landscape' =
      CONFIG.recordLayout === 'landscape' ? 'landscape' : 'story';

    const toggle = el('div', TOGGLE_CLASS);
    toggle.setAttribute('role', 'group');
    toggle.setAttribute('aria-label', 'Recording layout');
    for (const opt of [
      { id: 'story' as const, label: '9:16' },
      { id: 'landscape' as const, label: 'Wide' },
    ]) {
      const b = el(
        'button',
        `crate-rec__seg${layout === opt.id ? ' crate-rec__seg--active' : ''}`,
        opt.label,
      );
      b.type = 'button';
      b.disabled = state !== 'idle';
      b.setAttribute('aria-pressed', String(layout === opt.id));
      b.title = opt.id === 'story' ? '9:16 vertical Story Card' : 'Cropped landscape clip';
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (state !== 'idle') return;
        CONFIG.recordLayout = opt.id;
        saveConfig();
        renderControls(wrap, panel);
      });
      toggle.appendChild(b);
    }

    const recBtn = el(
      'button',
      `${RECORD_BTN_CLASS}${state === 'recording' ? ' crate-rec__btn--live' : ''}`,
      state === 'recording'
        ? `■ ${formatTimer((Date.now() - startedAt) / 1000)}`
        : state === 'saving'
          ? 'Saving…'
          : '● Record',
    ) as HTMLButtonElement;
    liveRecBtn = recBtn;
    recBtn.type = 'button';
    recBtn.disabled = state === 'saving';
    recBtn.title =
      state === 'recording'
        ? 'Stop recording and render shareable MP4'
        : 'Record live transition audio + waveform to MP4';
    recBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (state === 'saving') return;

      if (state === 'idle') {
        ribbons?.close();
        const chosen: 'story' | 'landscape' =
          CONFIG.recordLayout === 'landscape' ? 'landscape' : 'story';
        const payload = scrapeTransitionContext(panel, chosen);
        try {
          await startTransitionRecord(payload);
          const previewBtn = findPreviewPlayButton(panel);
          if (previewBtn && !isMainPlayerPlaying() && !isPreviewBtnActive(previewBtn)) {
            previewBtn.click();
          }
          state = 'recording';
          startedAt = Date.now();
          trackAMs = null;
          trackBMs = null;
          recTrackATitle = payload.meta.trackA.title;
          recTrackBTitle = payload.meta.trackB.title;
          sawPlayback = isMainPlayerPlaying() || isPreviewBtnActive(previewBtn);
          if (sawPlayback) samplePlayerTimestamps();
          stopTimer();
          timerId = setInterval(() => {
            if (disposed || state !== 'recording') return;
            if (!panel.isConnected || !wrap.isConnected) {
              void finishRecording(wrap, panel);
              return;
            }
            if (liveRecBtn) {
              liveRecBtn.textContent = `■ ${formatTimer((Date.now() - startedAt) / 1000)}`;
            }
            const playingNow =
              isMainPlayerPlaying() || isPreviewBtnActive(findPreviewPlayButton(panel));
            if (playingNow) {
              sawPlayback = true;
              if (autoStopTimeout !== null) {
                clearTimeout(autoStopTimeout);
                autoStopTimeout = null;
              }
              samplePlayerTimestamps();
            } else if (sawPlayback && Date.now() - startedAt > 3000 && autoStopTimeout === null) {
              autoStopTimeout = setTimeout(() => {
                autoStopTimeout = null;
                if (!disposed && state === 'recording') {
                  void finishRecording(wrap, panel);
                }
              }, 2500);
            }
          }, 250);
          renderControls(wrap, panel);
        } catch (err: any) {
          notify(`Could not start recording: ${err?.message || err}`, true);
        }
        return;
      }

      await finishRecording(wrap, panel);
    });

    wrap.append(toggle, recBtn);

    if (lastFile && state === 'idle') {
      const showBtn = el('button', 'crate-rec__show', 'Show');
      showBtn.type = 'button';
      showBtn.title = 'Open last recorded clip in Explorer';
      showBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        revealRecording(lastFile);
      });
      wrap.appendChild(showBtn);
    }
  };

  const scan = () => {
    if (disposed) return;
    if (ribbons && !ribbons.button.isConnected) {
      ribbons.dispose();
      ribbons = undefined;
    }
    if (ribbons && (!canRecord || activeControls?.isConnected)) return;
    const found = findEditTransitionHeader(document);
    if (!found) {
      if (state === 'recording' && activeControls && activePanel) {
        void finishRecording(activeControls, activePanel);
      }
      if (activeControls && !activeControls.isConnected) activeControls = null;
      if (activePanel && !activePanel.isConnected) activePanel = null;
      return;
    }
    const { panel, saveBtn } = found;
    // The visual preview only needs Spotify. It also works without the recording helper.
    if (!ribbons) {
      ribbons = mountRibbons(
        panel,
        saveBtn,
        () => readTransitionRows(panel),
        () => state === 'idle',
      );
    }
    if (!canRecord) return;
    if (panel.querySelector(`.${CONTROLS_CLASS}`)) return;

    if (capabilityState !== 'available') {
      const now = Date.now();
      if (
        capabilityState === 'unknown' ||
        (capabilityState === 'unavailable' && now - lastCapCheckAt >= CAP_RECHECK_TTL_MS)
      ) {
        capabilityState = 'checking';
        lastCapCheckAt = now;
        void recordStatus()
          .then((res) => {
            capabilityState = res?.available ? 'available' : 'unavailable';
            if (capabilityState === 'available' && !disposed) {
              scan();
            }
          })
          .catch(() => {
            capabilityState = 'unavailable';
          });
      }
      return;
    }

    const wrap = el('div', CONTROLS_CLASS);
    activeControls = wrap;
    activePanel = panel;
    renderControls(wrap, panel);
    saveBtn.parentElement?.insertBefore(wrap, saveBtn);
  };

  let scanQueued = false;
  let scanTimer: ReturnType<typeof setTimeout> | null = null;
  const scheduleScan = () => {
    if (scanQueued || disposed) return;
    scanQueued = true;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      scanQueued = false;
      scan();
    }, 250);
  };

  const hasElementNode = (list: NodeList) => {
    for (let i = 0; i < list.length; i += 1) {
      if (list[i].nodeType === Node.ELEMENT_NODE) return true;
    }
    return false;
  };

  const onMutations = (records: MutationRecord[]) => {
    if (disposed) return;
    if (state === 'recording' && activePanel && !activePanel.isConnected) {
      if (activeControls) void finishRecording(activeControls, activePanel);
      return;
    }
    for (let i = 0; i < records.length; i += 1) {
      const rec = records[i];
      if (
        rec.target instanceof Element &&
        rec.target.closest(
          '.crate-rec, .crate-ribbons, .crate-drawer, .crate-popover, .crate-dl-pill, .crate-np',
        )
      ) {
        continue;
      }
      if (hasElementNode(rec.addedNodes) || hasElementNode(rec.removedNodes)) {
        scheduleScan();
        return;
      }
    }
  };

  const observer = new MutationObserver(onMutations);
  if (document?.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }
  scan();

  return () => {
    disposed = true;
    if (scanTimer !== null) {
      clearTimeout(scanTimer);
      scanTimer = null;
    }
    stopTimer();
    if (state === 'recording') {
      state = 'idle';
      void stopTransitionRecord({ start_ms: trackAMs, end_ms: trackBMs }).catch(() => {});
    }
    observer.disconnect();
    ribbons?.dispose();
    activeControls?.remove();
    activeControls = null;
    activePanel = null;
    liveRecBtn = null;
  };
}
