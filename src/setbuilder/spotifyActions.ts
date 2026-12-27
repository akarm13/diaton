import { CONFIG, isBridgeConfigured, saveConfig } from '../config.ts';
import { trackDb } from '../data/trackCache.ts';
import { tempoReadings } from '../music/theory.ts';
import {
  downloadedFilesByTrack,
  matchRekordboxTracks,
  syncRekordboxXml,
} from '../spotify/bridge.ts';
import { extractCoverUrl } from '../spotify/contextTracks.ts';
import { parseTrackId } from '../spotify/uri.ts';
import { getRowTrackMeta } from '../tracklist/rows.ts';
import { ICON_PLAY } from '../ui/icons.ts';
import { el } from '../utils/dom.ts';
import { countLinked, exportCSV, exportM3U8, exportRekordboxXML } from './export.ts';
import { toCandidate } from './sequencer.ts';

/**
 * Shared Spotify playback, queue, playlist-creation, hydration, and export helpers used by both
 * Set Builder and Set Planner.
 */

export function notify(message, isError: any = false) {
  if (typeof Spicetify !== 'undefined' && Spicetify?.showNotification) {
    Spicetify.showNotification(message, isError);
  }
}

const DROP_PREVIEW_RATIO = 0.35;
const OUTRO_PREVIEW_RATIO = 0.78;
const DROP_MIN_DURATION_MS = 60_000;
const DROP_SEEK_MIN_MS = 30_000;
const DROP_SEEK_MAX_MS = 150_000;
const DROP_SEEK_TIMEOUT_MS = 2500;
const DEFAULT_TRANSITION_LEAD_MS = 8_000;
const DEFAULT_TRANSITION_HOLD_MS = 12_000;
const PREVIEW_GUARD_TTL_MS = 15_000;

let cancelPendingSeek: (() => void) | null = null;
const recentPreviewUris = new Map<string, number>();

export interface TransitionPreviewState {
  active: boolean;
  phase: 'idle' | 'outro' | 'drop';
  fromUri: string | null;
  toUri: string | null;
}

let transitionState: TransitionPreviewState = {
  active: false,
  phase: 'idle',
  fromUri: null,
  toUri: null,
};
let cancelActiveTransition: (() => void) | null = null;
const transitionListeners = new Set<(state: TransitionPreviewState) => void>();

function emitTransitionState(next: TransitionPreviewState) {
  transitionState = next;
  for (const listener of transitionListeners) {
    try {
      listener(transitionState);
    } catch {}
  }
}

export function getTransitionPreviewState(): TransitionPreviewState {
  return transitionState;
}

export function subscribeTransitionPreview(
  listener: (state: TransitionPreviewState) => void,
): () => void {
  transitionListeners.add(listener);
  return () => {
    transitionListeners.delete(listener);
  };
}

export function cancelTransitionPreview() {
  if (cancelActiveTransition) {
    const stop = cancelActiveTransition;
    cancelActiveTransition = null;
    stop();
  } else if (transitionState.active) {
    emitTransitionState({ active: false, phase: 'idle', fromUri: null, toUri: null });
  }
}

/**
 * Record that `uri` was started as an audition preview inside Diaton so `Follow Now Playing`
 * does not hijack the builder's active anchor while the DJ is merely auditioning candidates.
 */
export function markPreviewPlaybackUri(uri: string, ttlMs = PREVIEW_GUARD_TTL_MS) {
  if (!uri) return;
  const now = Date.now();
  for (const [k, exp] of recentPreviewUris) {
    if (exp <= now) recentPreviewUris.delete(k);
  }
  recentPreviewUris.set(uri, now + ttlMs);
}

export function isPreviewPlaybackUri(uri: string): boolean {
  if (!uri) return false;
  const exp = recentPreviewUris.get(uri);
  if (exp == null) return false;
  if (exp <= Date.now()) {
    recentPreviewUris.delete(uri);
    return false;
  }
  return true;
}

export function clearPreviewPlaybackGuards() {
  recentPreviewUris.clear();
}

export function cancelPendingPreviewSeek() {
  if (cancelPendingSeek) {
    cancelPendingSeek();
    cancelPendingSeek = null;
  }
}

/**
 * Target seek position for drop-point auditioning:
 * - Returns milliseconds `[30_000 .. 150_000]` when `durationMs >= 60_000`.
 * - Returns `null` for short tracks (`< 60_000` ms) so skits/intros play from `0:00`.
 * - Returns `DROP_PREVIEW_RATIO` (`0.35`, Spotify percentage seek) when duration is unknown.
 */
export function computeDropPreviewSeek(
  durationMs?: number | null,
  ratio = DROP_PREVIEW_RATIO,
): number | null {
  if (typeof durationMs === 'number' && Number.isFinite(durationMs) && durationMs > 0) {
    if (durationMs < DROP_MIN_DURATION_MS) return null;
    const raw = Math.round(durationMs * ratio);
    const ceiling = Math.max(DROP_SEEK_MIN_MS, durationMs - 20_000);
    return Math.min(ceiling, Math.min(DROP_SEEK_MAX_MS, Math.max(DROP_SEEK_MIN_MS, raw)));
  }
  return ratio;
}

/**
 * Target seek position for outgoing track outro auditioning (`Hear mix` Phase 1):
 * - Aims ~80% into the track while leaving at least `leadMs + 6s` of runway before track end.
 * - Falls back to `OUTRO_PREVIEW_RATIO` (`0.78`) when track duration is unknown.
 */
export function computeOutroPreviewSeek(
  durationMs?: number | null,
  leadMs = DEFAULT_TRANSITION_LEAD_MS,
): number | null {
  if (typeof durationMs === 'number' && Number.isFinite(durationMs) && durationMs > 0) {
    const safeLead = Math.max(2_000, leadMs);
    if (durationMs <= safeLead + 4_000) return 0;
    const maxStart = Math.max(0, durationMs - safeLead - 6_000);
    const raw = Math.round(durationMs * 0.8);
    const minStart = Math.min(maxStart, 20_000);
    return Math.max(minStart, Math.min(maxStart, raw));
  }
  return OUTRO_PREVIEW_RATIO;
}

function scheduleTargetSeek(
  uri: string,
  computeTarget: (liveDur: number | null) => number | null,
  explicitDurationMs?: number | null,
) {
  cancelPendingPreviewSeek();
  const player = (globalThis as any).Spicetify?.Player;
  if (typeof player?.seek !== 'function') return;

  let done = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pollTimer: ReturnType<typeof setTimeout> | null = null;

  const finish = () => {
    if (done) return;
    done = true;
    if (timer) clearTimeout(timer);
    if (pollTimer) clearTimeout(pollTimer);
    player.removeEventListener?.('songchange', onSongChange);
    if (cancelPendingSeek === finish) cancelPendingSeek = null;
  };

  const trySeek = () => {
    if (done) return false;
    const activeUri = player.data?.item?.uri;
    if (activeUri !== uri) return false;
    const liveDur =
      explicitDurationMs ??
      (typeof player.getDuration === 'function' ? player.getDuration() : null) ??
      player.data?.item?.duration?.milliseconds ??
      trackDb[parseTrackId(uri) || '']?.duration_ms ??
      null;
    const target = computeTarget(liveDur);
    finish();
    if (target != null) {
      try {
        player.seek(target);
      } catch {}
    }
    return true;
  };

  const onSongChange = () => {
    trySeek();
  };

  cancelPendingSeek = finish;
  player.addEventListener?.('songchange', onSongChange);

  // If the track is already active (or switches synchronously), seek on next microtask/tick.
  pollTimer = setTimeout(() => {
    if (!trySeek() && !done) {
      pollTimer = setTimeout(() => {
        trySeek();
      }, 180);
    }
  }, 30);

  timer = setTimeout(finish, DROP_SEEK_TIMEOUT_MS);
}

function playUriWithSeek(
  uri: string,
  computeTarget: ((liveDur: number | null) => number | null) | null,
  explicitDurationMs?: number | null,
): boolean {
  cancelPendingPreviewSeek();
  let started = false;
  let playPromise: any = null;
  if (Spicetify?.Player?.playUri) {
    playPromise = Spicetify.Player.playUri(uri);
    started = true;
  } else if (Spicetify?.Platform?.PlayerAPI?.play) {
    playPromise = Spicetify.Platform.PlayerAPI.play({ uri });
    started = true;
  }
  if (started && computeTarget && typeof Spicetify?.Player?.seek === 'function') {
    const id = parseTrackId(uri);
    const knownDur = explicitDurationMs ?? (id ? trackDb[id]?.duration_ms : null) ?? null;
    scheduleTargetSeek(uri, computeTarget, knownDur);
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          if (Spicetify?.Player?.data?.item?.uri === uri && cancelPendingSeek) {
            const target = computeTarget(
              knownDur ??
                Spicetify?.Player?.getDuration?.() ??
                Spicetify?.Player?.data?.item?.duration?.milliseconds ??
                null,
            );
            cancelPendingPreviewSeek();
            if (target != null) {
              try {
                Spicetify.Player.seek(target);
              } catch {}
            }
          }
        })
        .catch(() => {});
    }
  }
  return started;
}

export function previewButton(
  uri,
  { durationMs = null, title = '' }: { durationMs?: number | null; title?: string } = {},
) {
  const button = el('button', 'crate-btn crate-btn--ghost crate-btn--icon');
  button.type = 'button';
  button.dataset.crateFocus = `preview:${uri}`;
  button.innerHTML = ICON_PLAY;
  const dropOn = Boolean(CONFIG.previewAtDrop);
  button.title = dropOn
    ? 'Preview from drop (Shift+click for 0:00)'
    : 'Preview (Shift+click for drop)';
  button.setAttribute('aria-label', title ? `Preview ${title}` : 'Preview');
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    const useDrop = event.shiftKey ? !CONFIG.previewAtDrop : Boolean(CONFIG.previewAtDrop);
    previewTrack(uri, { atDrop: useDrop, durationMs });
  });
  return button;
}

export function previewTrack(
  uri,
  {
    atDrop = Boolean(CONFIG.previewAtDrop),
    durationMs = null,
  }: { atDrop?: boolean; durationMs?: number | null } = {},
) {
  cancelTransitionPreview();
  markPreviewPlaybackUri(uri);
  try {
    return playUriWithSeek(uri, atDrop ? (dur) => computeDropPreviewSeek(dur) : null, durationMs);
  } catch (error: any) {
    notify(`Could not preview: ${error?.message || String(error)}`, true);
  }
  return false;
}

/**
 * Audition a 2-track DJ transition seam (`Hear mix`):
 * 1. Plays the outgoing anchor track from its outro (~80%) for `leadMs` (~8 seconds).
 * 2. Automatically cuts into the incoming candidate's drop (~35%).
 * Clicking `Hear mix` on the same pair while active stops the pending transition cleanly.
 */
export function previewTransition(
  fromTrack: string | { uri: string; duration_ms?: number | null },
  toTrack: string | { uri: string; duration_ms?: number | null },
  {
    leadMs = DEFAULT_TRANSITION_LEAD_MS,
    holdMs = DEFAULT_TRANSITION_HOLD_MS,
    signal,
  }: { leadMs?: number; holdMs?: number; signal?: AbortSignal } = {},
): boolean {
  const fromUri = typeof fromTrack === 'string' ? fromTrack : fromTrack?.uri;
  const toUri = typeof toTrack === 'string' ? toTrack : toTrack?.uri;
  const fromDur = typeof fromTrack === 'object' ? (fromTrack?.duration_ms ?? null) : null;
  const toDur = typeof toTrack === 'object' ? (toTrack?.duration_ms ?? null) : null;
  if (!fromUri || !toUri) return false;

  if (
    transitionState.active &&
    transitionState.fromUri === fromUri &&
    transitionState.toUri === toUri
  ) {
    cancelTransitionPreview();
    return false;
  }

  cancelTransitionPreview();
  const safeLead = Math.max(25, leadMs);
  const safeHold = Math.max(25, holdMs);
  markPreviewPlaybackUri(fromUri, safeLead + PREVIEW_GUARD_TTL_MS);
  markPreviewPlaybackUri(toUri, safeLead + safeHold + PREVIEW_GUARD_TTL_MS);

  let cutTimer: ReturnType<typeof setTimeout> | null = null;
  let endTimer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;

  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    if (cutTimer) clearTimeout(cutTimer);
    if (endTimer) clearTimeout(endTimer);
    signal?.removeEventListener?.('abort', cleanup);
    cancelPendingPreviewSeek();
    if (cancelActiveTransition === cleanup) cancelActiveTransition = null;
    emitTransitionState({ active: false, phase: 'idle', fromUri: null, toUri: null });
  };

  cancelActiveTransition = cleanup;
  signal?.addEventListener?.('abort', cleanup, { once: true });

  try {
    const started = playUriWithSeek(
      fromUri,
      (dur) => computeOutroPreviewSeek(dur, safeLead),
      fromDur,
    );
    if (!started) {
      cleanup();
      return false;
    }
    emitTransitionState({ active: true, phase: 'outro', fromUri, toUri });

    cutTimer = setTimeout(() => {
      if (stopped) return;
      cutTimer = null;
      markPreviewPlaybackUri(toUri, safeHold + PREVIEW_GUARD_TTL_MS);
      try {
        playUriWithSeek(toUri, (dur) => computeDropPreviewSeek(dur), toDur);
      } catch (err: any) {
        notify(`Could not preview incoming track: ${err?.message || String(err)}`, true);
        cleanup();
        return;
      }
      emitTransitionState({ active: true, phase: 'drop', fromUri, toUri });
      endTimer = setTimeout(() => {
        cleanup();
      }, safeHold);
    }, safeLead);

    return true;
  } catch (error: any) {
    cleanup();
    notify(`Could not preview mix: ${error?.message || String(error)}`, true);
    return false;
  }
}

/** Skip backward or forward in the currently auditioned track (`deltaMs`, e.g. `-15000` or `+30000`). */
export function nudgePreview(deltaMs: number): boolean {
  if (!Number.isFinite(deltaMs) || deltaMs === 0) return false;
  const player = (globalThis as any).Spicetify?.Player;
  if (!player) return false;
  try {
    if (deltaMs > 0 && typeof player.skipForward === 'function') {
      player.skipForward(deltaMs);
      return true;
    }
    if (deltaMs < 0 && typeof player.skipBack === 'function') {
      player.skipBack(Math.abs(deltaMs));
      return true;
    }
    if (typeof player.getProgress === 'function' && typeof player.seek === 'function') {
      const current = Number(player.getProgress()) || 0;
      const dur =
        typeof player.getDuration === 'function' ? Number(player.getDuration()) : Infinity;
      const next = Math.max(
        0,
        Number.isFinite(dur) && dur > 0
          ? Math.min(dur - 1000, current + deltaMs)
          : current + deltaMs,
      );
      player.seek(next);
      return true;
    }
  } catch {}
  return false;
}

/** Compact audition transport bar (`Drop` mode toggle + `−15s` / `+30s` scrub buttons). */
export function buildAuditionBar(onToggleDrop?: () => void) {
  const bar = el('div', 'crate-audition');

  const dropPill = el('button', 'crate-btn crate-btn--small crate-btn--toggle', 'Preview @ drop');
  dropPill.type = 'button';
  dropPill.dataset.crateFocus = 'audition:drop';
  dropPill.setAttribute('aria-pressed', String(Boolean(CONFIG.previewAtDrop)));
  dropPill.title = 'Skip ~35% into tracks when previewing to hear harmonic content right away';
  dropPill.addEventListener('click', () => {
    CONFIG.previewAtDrop = !CONFIG.previewAtDrop;
    saveConfig();
    document.dispatchEvent(new CustomEvent('crate-config-changed'));
    dropPill.setAttribute('aria-pressed', String(CONFIG.previewAtDrop));
    onToggleDrop?.();
  });

  const backBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', '−15s');
  backBtn.type = 'button';
  backBtn.dataset.crateFocus = 'audition:back15';
  backBtn.title = 'Rewind 15 seconds';
  backBtn.setAttribute('aria-label', 'Rewind 15 seconds');
  backBtn.addEventListener('click', () => {
    nudgePreview(-15_000);
  });

  const fwdBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', '+30s');
  fwdBtn.type = 'button';
  fwdBtn.dataset.crateFocus = 'audition:fwd30';
  fwdBtn.title = 'Jump forward 30 seconds';
  fwdBtn.setAttribute('aria-label', 'Jump forward 30 seconds');
  fwdBtn.addEventListener('click', () => {
    nudgePreview(30_000);
  });

  bar.append(dropPill, backBtn, fwdBtn);
  return bar;
}

/** Append one or more track URIs to Spotify's playback queue without interrupting playback. */
export async function queueTracks(uris) {
  const list = (Array.isArray(uris) ? uris : [uris]).filter(Boolean);
  if (list.length === 0) return false;
  const payload = list.map((uri) => ({ uri }));
  try {
    if (typeof Spicetify?.Platform?.PlayerAPI?.addToQueue === 'function') {
      await Spicetify.Platform.PlayerAPI.addToQueue(payload);
      return true;
    }
    if (typeof Spicetify?.addToQueue === 'function') {
      await Spicetify.addToQueue(payload);
      return true;
    }
    notify('Queue API is not available in this Spotify client', true);
    return false;
  } catch (error: any) {
    notify(`Could not queue tracks: ${error?.message || String(error)}`, true);
    return false;
  }
}

/** Take tracks back out of Spotify's playback queue, for undoing an add. */
export async function unqueueTracks(uris) {
  const list = (Array.isArray(uris) ? uris : [uris]).filter(Boolean);
  if (list.length === 0) return false;
  try {
    if (typeof Spicetify?.removeFromQueue === 'function') {
      await Spicetify.removeFromQueue(list.map((uri) => ({ uri })));
      return true;
    }
    notify('This Spotify client cannot remove tracks from the queue; it is still queued', true);
    return false;
  } catch (error: any) {
    notify(`Could not remove from the queue: ${error?.message || String(error)}`, true);
    return false;
  }
}

/** Create a brand-new Spotify playlist with `uris`. Never mutates an existing playlist. */
export async function saveAsNewPlaylist(name, uris) {
  const list = (Array.isArray(uris) ? uris : []).filter(Boolean);
  if (list.length === 0) return null;

  const platform = Spicetify?.Platform;
  try {
    if (
      typeof platform?.RootlistAPI?.createPlaylist === 'function' &&
      typeof platform?.PlaylistAPI?.add === 'function'
    ) {
      const created = await platform.RootlistAPI.createPlaylist(name, { before: 'start' });
      const playlistUri = typeof created === 'string' ? created : created?.uri;
      if (!playlistUri) throw new Error('Spotify did not return a playlist URI');
      await platform.PlaylistAPI.add(playlistUri, list, { after: 'end' });
      notify(`Saved new playlist "${name}" (${list.length} tracks)`);
      return playlistUri;
    }

    if (typeof Spicetify?.CosmosAsync?.post === 'function') {
      const created = await Spicetify.CosmosAsync.post('https://api.spotify.com/v1/me/playlists', {
        name,
        public: false,
      });
      const playlistId = created?.id;
      const playlistUri = created?.uri || (playlistId ? `spotify:playlist:${playlistId}` : null);
      if (!playlistId) throw new Error('Spotify did not return a playlist ID');

      for (let i = 0; i < list.length; i += 100) {
        await Spicetify.CosmosAsync.post(
          `https://api.spotify.com/v1/playlists/${playlistId}/tracks`,
          { uris: list.slice(i, i + 100) },
        );
      }
      notify(`Saved new playlist "${name}" (${list.length} tracks)`);
      return playlistUri;
    }

    notify('Playlist creation is not available in this Spotify client', true);
    return null;
  } catch (error: any) {
    notify(`Could not save playlist: ${error?.message || String(error)}`, true);
    return null;
  }
}

/** Trigger a client-side file download for text exports (M3U8, Rekordbox XML, CSV). */
export function triggerFileDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = el('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function buildTrackMetaMap(tracks) {
  const map = new Map();
  for (const track of tracks || []) {
    if (!track?.uri) continue;
    map.set(track.uri, track);
  }
  return map;
}

export function hydrateCandidate(track) {
  const info = (track?.id ? trackDb[track.id] : null) ?? track?.info ?? null;
  const candidate = toCandidate(track, info ?? track);
  if (!candidate) return null;
  return {
    ...candidate,
    album: track.album || '',
    cover: track.cover || candidate.cover || '',
    duration_ms: track.duration_ms ?? info?.duration_ms ?? null,
    isrc: track.isrc ?? info?.isrc ?? null,
    year: info?.release_date || track.year || '',
  };
}

function formatLine(index, track) {
  const tempo = tempoReadings(track.tempo);
  return `${index + 1}. ${track.artist ? `${track.artist} — ` : ''}${track.title} · ${track.camelot || '?'} · ${tempo.bpm} BPM`;
}

/** The order as plain text: the thing people actually want to hand to another tool. */
export function setlistText(order) {
  return order.map((track, index) => formatLine(index, track)).join('\n');
}

/** Title, artist and album for a track, from its row on the page (fiber or DOM) or the player/queue. */
export function readDomTrackDetails(uri) {
  if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
    for (const row of document.querySelectorAll<HTMLElement>('[data-crate-uri]')) {
      if (row?.dataset?.crateUri !== uri) continue;
      const meta = getRowTrackMeta(row);
      if (meta && meta.title) return meta;
    }
  }
  const playing = (globalThis as any).Spicetify?.Player?.data?.item;
  if (playing?.uri === uri && playing?.name) {
    const artist = (playing.artists || [])
      .map((a) => a?.name)
      .filter(Boolean)
      .join(', ');
    return {
      title: playing.name,
      artist,
      album: playing.album?.name || '',
      cover: extractCoverUrl(playing),
      duration_ms: playing.duration?.milliseconds ?? null,
    };
  }
  const queued = (globalThis as any).Spicetify?.Queue?.nextTracks;
  if (Array.isArray(queued)) {
    for (const entry of queued) {
      const item = entry?.contextTrack ?? entry;
      if (item?.uri !== uri) continue;
      const title = item?.metadata?.title || item?.name || '';
      if (!title) continue;
      return {
        title,
        artist: item?.metadata?.artist_name || '',
        album: item?.metadata?.album_title || '',
        cover: extractCoverUrl(item),
        duration_ms: Number(item?.metadata?.duration) || null,
      };
    }
  }
  return null;
}

/** File name for an exported set: derived from the set's own name. */
export function setFileName(playlistName, ext) {
  const slug = String(playlistName || 'Diaton Set')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${slug || 'diaton-set'}.${ext}`;
}

export function exportLinkNote(format, linked, total) {
  if (total === 0) return '';
  const app = format === 'xml' ? 'Rekordbox' : 'A player';
  if (linked === total) {
    if (total === 1) {
      return 'Exported 1 track, linked to your downloaded file.';
    }
    return `Exported ${total} tracks, all linked to your downloaded files.`;
  }
  if (total === 1 && linked === 0) {
    const singleRest =
      format === 'xml'
        ? 'it carries name, key and BPM only'
        : 'it is a Spotify link, which most players cannot open';
    return `This track is not downloaded. ${app} can only load files on this computer, so ${singleRest}.`;
  }
  const rest =
    format === 'xml'
      ? 'the rest carry name, key and BPM only'
      : 'the rest are Spotify links, which most players cannot open';
  if (linked === 0) {
    return `None of these ${total} tracks are downloaded. ${app} can only load files on this computer, so ${rest.replace('the rest', 'they')}.`;
  }
  return `Linked ${linked} of ${total} tracks to your downloaded files; ${rest}.`;
}

/** Merge downloaded local files with read-only Rekordbox 6/7 `master.db` library paths. */
export async function resolveExportLocations(order) {
  const locations = await downloadedFilesByTrack();
  try {
    const rbMatches = await matchRekordboxTracks(order);
    for (const [key, rec] of Object.entries(rbMatches || {})) {
      if (rec && typeof rec === 'object' && (rec as any).path && !locations.has(key)) {
        locations.set(key, (rec as any).path);
      }
    }
  } catch {
    // Optional helper lookup; export still proceeds with downloaded files only.
  }
  return locations;
}

/** M3U8, Rekordbox XML, CSV and Copy text, shared by Set Builder and Set Planner. */
export function buildExportButtons(getOrder, playlistName) {
  const actions = el('div', 'crate-drawer__actions');
  const resolveName = () => (typeof playlistName === 'function' ? playlistName() : playlistName);

  const exportWithFiles = (button, format, build, mimeType) => {
    button.addEventListener('click', async () => {
      if (button.disabled) return;
      button.disabled = true;
      try {
        const order = getOrder();
        const name = resolveName();
        const locations = await resolveExportLocations(order);
        triggerFileDownload(build(order, locations, name), setFileName(name, format), mimeType);
        const note = exportLinkNote(format, countLinked(order, locations), order.length);
        if (note) notify(note);
      } finally {
        button.disabled = false;
      }
    });
  };

  const m3uBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'M3U8');
  m3uBtn.type = 'button';
  m3uBtn.dataset.crateFocus = 'export:m3u8';
  exportWithFiles(
    m3uBtn,
    'm3u8',
    (order, locations, name) => exportM3U8(order, { title: name, locations }),
    'audio/x-mpegurl;charset=utf-8',
  );

  const xmlBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'Rekordbox XML');
  xmlBtn.type = 'button';
  xmlBtn.dataset.crateFocus = 'export:xml';
  exportWithFiles(
    xmlBtn,
    'xml',
    (order, locations, name) => exportRekordboxXML(order, { playlistName: name, locations }),
    'application/xml;charset=utf-8',
  );

  const csvBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'CSV');
  csvBtn.type = 'button';
  csvBtn.dataset.crateFocus = 'export:csv';
  csvBtn.addEventListener('click', () => {
    triggerFileDownload(
      exportCSV(getOrder()),
      setFileName(resolveName(), 'csv'),
      'text/csv;charset=utf-8',
    );
  });

  const copyBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'Copy text');
  copyBtn.type = 'button';
  copyBtn.dataset.crateFocus = 'export:text';
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(setlistText(getOrder()));
      copyBtn.textContent = 'Copied';
      copyBtn.setAttribute?.('aria-label', 'Copied');
      const timer = setTimeout(() => {
        copyBtn.textContent = 'Copy text';
        copyBtn.removeAttribute?.('aria-label');
      }, 1500);
      (timer as any)?.unref?.();
    } catch {
      copyBtn.textContent = 'Copy failed';
      copyBtn.setAttribute?.('aria-label', 'Copy failed');
      const timer = setTimeout(() => {
        copyBtn.textContent = 'Copy text';
        copyBtn.removeAttribute?.('aria-label');
      }, 2000);
      (timer as any)?.unref?.();
    }
  });

  actions.append(m3uBtn, xmlBtn, csvBtn, copyBtn);

  if (isBridgeConfigured()) {
    const syncBtn = el(
      'button',
      'crate-btn crate-btn--ghost crate-btn--small',
      'Sync to Rekordbox',
    );
    syncBtn.type = 'button';
    syncBtn.dataset.crateFocus = 'export:rb-sync';
    syncBtn.addEventListener('click', async () => {
      if (syncBtn.disabled) return;
      syncBtn.disabled = true;
      try {
        const order = getOrder();
        const name = resolveName();
        const locations = await resolveExportLocations(order);
        const xml = exportRekordboxXML(order, { playlistName: name, locations });
        const res = await syncRekordboxXml(xml, name);
        const linked = countLinked(order, locations);
        notify(
          `Synced ${order.length} tracks (${linked} linked) to ${res?.path || 'rekordbox.xml'}`,
        );
      } catch (err: any) {
        notify(`Could not sync to Rekordbox: ${err?.message || err}`, true);
      } finally {
        syncBtn.disabled = false;
      }
    });
    actions.appendChild(syncBtn);
  }

  return actions;
}
