import { CONFIG } from '../config.ts';
import { trackDb } from '../data/trackCache.ts';
import { tempoReadings } from '../music/theory.ts';
import {
  downloadedFilesByTrack,
  downloadedTrackData,
  matchRekordboxTracks,
} from '../spotify/bridge.ts';
import { extractCoverUrl, fetchTrackDetails, withTrackInfo } from '../spotify/contextTracks.ts';
import {
  isNativePreview,
  MixUnavailable,
  runMixPreview,
  type MixPhase,
} from '../spotify/mixPreview.ts';
import { isTrackUri, parseTrackId } from '../spotify/uri.ts';
import { getRowTrackMeta } from '../tracklist/rows.ts';
import { el } from '../utils/dom.ts';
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
const DROP_MIN_DURATION_MS = 60_000;
const DROP_SEEK_MIN_MS = 30_000;
const DROP_SEEK_MAX_MS = 150_000;
const DROP_SEEK_TIMEOUT_MS = 2500;
const PREVIEW_GUARD_TTL_MS = 15_000;

let cancelPendingSeek: (() => void) | null = null;
const recentPreviewUris = new Map<string, number>();

export interface TransitionPreviewState {
  active: boolean;
  phase: 'idle' | MixPhase;
  fromUri: string | null;
  toUri: string | null;
}

let transitionState: TransitionPreviewState = {
  active: false,
  phase: 'idle',
  fromUri: null,
  toUri: null,
};
let activeMix: AbortController | null = null;
let pendingMix: Promise<void> | null = null;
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

export function transitionPreviewLabel({ phase }: TransitionPreviewState): string {
  switch (phase) {
    case 'loading':
      return 'Preparing Spotify Mix…';
    case 'beatmatched':
      return 'Spotify Mix · Beatmatched';
    case 'crossfade':
      return 'Spotify Mix · Crossfade only';
    case 'returning':
      return 'Returning to your music…';
    case 'idle':
      return '';
  }
}

function resetTransition() {
  activeMix = null;
  emitTransitionState({ active: false, phase: 'idle', fromUri: null, toUri: null });
}

export function cancelTransitionPreview() {
  if (activeMix) {
    activeMix.abort();
    resetTransition();
  }
  cancelPendingPreviewSeek();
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
  const item = (globalThis as any).Spicetify?.Player?.data?.item;
  if (item?.uri === uri && isNativePreview(item)) return true;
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
    // A single-track preview can receive an intermediate event before Spotify activates it.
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
  onRejected?: (err: any) => void,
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
    const ownSeek = cancelPendingSeek;
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          if (
            Spicetify?.Player?.data?.item?.uri === uri &&
            ownSeek &&
            cancelPendingSeek === ownSeek
          ) {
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
        .catch((err) => {
          if (cancelPendingSeek === ownSeek) cancelPendingPreviewSeek();
          onRejected?.(err);
        });
    }
  } else if (playPromise && typeof playPromise.catch === 'function') {
    playPromise.catch((err) => onRejected?.(err));
  }
  return started;
}

export function previewTrack(
  uri,
  {
    atDrop = Boolean(CONFIG.previewAtDrop),
    durationMs = null,
  }: { atDrop?: boolean; durationMs?: number | null } = {},
) {
  cancelTransitionPreview();
  const play = () => {
    markPreviewPlaybackUri(uri);
    try {
      return playUriWithSeek(uri, atDrop ? (dur) => computeDropPreviewSeek(dur) : null, durationMs);
    } catch (error: any) {
      notify(`Could not preview: ${error?.message || String(error)}`, true);
      return false;
    }
  };
  if (!pendingMix) return play();
  // Let native playback return first. Another click or drawer close cancels the queued preview.
  const cancel = () => {
    cancelPendingSeek = null;
  };
  cancelPendingSeek = cancel;
  void pendingMix.then(() => {
    if (cancelPendingSeek === cancel) play();
  });
  return true;
}

/** Audition a pair with Spotify's own Mix engine, keeping the listening queue intact. */
export function previewTransition(
  fromTrack: string | { uri: string },
  toTrack: string | { uri: string },
  { signal }: { signal?: AbortSignal } = {},
): boolean {
  const fromUri = typeof fromTrack === 'string' ? fromTrack : fromTrack?.uri;
  const toUri = typeof toTrack === 'string' ? toTrack : toTrack?.uri;
  if (signal?.aborted) return false;
  if (!isTrackUri(fromUri) || !isTrackUri(toUri) || fromUri === toUri) {
    notify('Choose two different Spotify tracks to hear a mix.', true);
    return false;
  }

  const samePair = transitionState.fromUri === fromUri && transitionState.toUri === toUri;
  cancelTransitionPreview();
  if (samePair) return false;

  const controller = new AbortController();
  activeMix = controller;
  const cancel = () => {
    if (activeMix === controller) cancelTransitionPreview();
  };
  signal?.addEventListener('abort', cancel, { once: true });
  const update = (phase: MixPhase) => {
    if (activeMix === controller) emitTransitionState({ active: true, phase, fromUri, toUri });
  };
  // An old preview must finish native cleanup before a new one captures its starting point.
  const start = () => runMixPreview(fromUri, toUri, controller.signal, update);
  const task = (pendingMix ? pendingMix.then(start) : start())
    .catch((error) => {
      if (controller.signal.aborted) return;
      notify(
        error instanceof MixUnavailable
          ? error.message
          : 'Spotify couldn’t preview this mix. Try playing on this computer.',
        true,
      );
    })
    .finally(() => {
      signal?.removeEventListener('abort', cancel);
      if (pendingMix === task) pendingMix = null;
      if (activeMix === controller) resetTransition();
    });
  pendingMix = task;
  update('loading');
  return true;
}

/** Skip backward or forward in the currently auditioned track (`deltaMs`, e.g. `-15000` or `+30000`). */
export function nudgePreview(deltaMs: number): boolean {
  if (pendingMix || !Number.isFinite(deltaMs) || deltaMs === 0) return false;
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

/**
 * Serialize edits made by this drawer. Only a successful tail Add gives us a queue
 * entry to replace. Branch picks, followed tracks and restored drafts own no entries.
 */
export function createBuilderQueue() {
  const owned: string[] = [];
  let pending = Promise.resolve();
  function enqueue(task: () => Promise<void>) {
    pending = pending.then(task);
    return pending;
  }
  return {
    add(uri: string) {
      return enqueue(async () => {
        if (await queueTracks([uri])) owned.push(uri);
      });
    },
    replace(uri: string, replacement?: string) {
      return enqueue(async () => {
        const at = owned.indexOf(uri);
        if (at < 0) return;
        // The public queue API can append and remove. Rebuild just our suffix on
        // a swap, skipping tracks that have already played.
        const upcoming = (globalThis as any).Spicetify?.Queue?.nextTracks;
        const live = Array.isArray(upcoming)
          ? upcoming.map((t) => (t.contextTrack ?? t)?.uri)
          : null;
        const suffix = owned.slice(at, replacement ? undefined : at + 1);
        if (live && !live.includes(uri)) {
          owned.splice(at, 1);
          return;
        }
        const queued = live ? suffix.filter((u) => live.includes(u)) : suffix;
        if (live && queued.some((u) => live.indexOf(u) !== live.lastIndexOf(u))) {
          notify('Duplicate queue entries. Check the Spotify queue before continuing.', true);
          return;
        }
        if (replacement && live && queued.some((u, i) => live[live.indexOf(uri) + i] !== u)) {
          notify('The queue changed. Check the order in Spotify before swapping.', true);
          return;
        }
        if (!(await unqueueTracks(queued))) return;
        owned.splice(at, suffix.length);
        if (replacement) {
          const updated = [replacement, ...queued.slice(1)];
          if (await queueTracks(updated)) owned.push(...updated);
          else if (await queueTracks(queued)) owned.push(...queued);
        }
      });
    },
  };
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

/** Resolve a selection independently of the page, including tracks evicted from memory. */
export async function loadMixTracks(
  uris: string[],
  signal?: AbortSignal,
  onProgress?: (progress: { done: number; total: number }) => void,
) {
  const unique = new Set(uris);
  const details = visibleDetails(unique);
  const tracks: any[] = [];
  const unnamed: string[] = [];
  for (const uri of unique) {
    const id = parseTrackId(uri);
    if (!id) continue;
    const meta = details.get(uri);
    if (!meta?.title || meta.title.startsWith('spotify:track:')) unnamed.push(uri);
    tracks.push({ uri, id, ...meta });
  }
  const [{ enriched }, names] = await Promise.all([
    withTrackInfo(tracks, { signal, onProgress }),
    fetchTrackDetails(unnamed, { signal }),
  ]);
  if (signal?.aborted) throw signal.reason;
  const result = new Map<string, any>();
  for (const track of enriched) {
    Object.assign(track, names.get(track.uri));
    if (!track.title || track.title.startsWith('spotify:track:')) track.title = 'Untitled track';
    result.set(track.uri, track);
  }
  return result;
}

export function hydrateCandidate(track) {
  const info = (track?.id ? trackDb[track.id] : null) ?? track?.info ?? null;
  const candidate = toCandidate(track, info ?? track);
  if (!candidate) return null;
  return {
    ...candidate,
    altKey: info?.altKey,
    altMode: info?.altMode,
    keySource: info?.keySource,
    tempoSource: info?.tempoSource,
    altTempo: info?.altTempo,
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
  return visibleDetails(new Set([uri])).get(uri) ?? null;
}

// Index the viewport and queue once, even for a multi-selection or a long saved draft.
function visibleDetails(wanted: Set<string>) {
  const details = new Map<string, any>();
  if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
    for (const row of document.querySelectorAll<HTMLElement>('[data-crate-uri]')) {
      const uri = row?.dataset?.crateUri;
      if (!uri || !wanted.has(uri)) continue;
      const meta = getRowTrackMeta(row);
      if (meta?.title) details.set(uri, meta);
      if (details.size === wanted.size) return details;
    }
  }
  const playing = (globalThis as any).Spicetify?.Player?.data?.item;
  if (playing?.name && wanted.has(playing.uri) && !details.has(playing.uri)) {
    details.set(playing.uri, {
      title: playing.name,
      artist: (playing.artists || [])
        .map((a) => a?.name)
        .filter(Boolean)
        .join(', '),
      album: playing.album?.name || '',
      cover: extractCoverUrl(playing),
      duration_ms: playing.duration?.milliseconds ?? null,
    });
  }
  const queued = (globalThis as any).Spicetify?.Queue?.nextTracks;
  if (details.size < wanted.size && Array.isArray(queued)) {
    for (const entry of queued) {
      const item = entry?.contextTrack ?? entry;
      if (!wanted.has(item?.uri) || details.has(item?.uri)) continue;
      const title = item?.metadata?.title || item?.name || '';
      if (!title) continue;
      details.set(item.uri, {
        title,
        artist: item?.metadata?.artist_name || '',
        album: item?.metadata?.album_title || '',
        cover: extractCoverUrl(item),
        duration_ms: Number(item?.metadata?.duration) || null,
      });
    }
  }
  return details;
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

function extractHashtags(raw: string): string[] {
  const tags: string[] = [];
  for (const m of String(raw || '').matchAll(/#[A-Za-z0-9_-]+/g)) {
    if (!tags.includes(m[0])) tags.push(m[0]);
  }
  return tags;
}

/** Merge downloaded local files with read-only Rekordbox 6/7 `master.db` library paths. */
export async function resolveExportLocations(order, { signal }: { signal?: AbortSignal } = {}) {
  const [locations, rbMatches] = await Promise.all([
    downloadedFilesByTrack({ signal }),
    matchRekordboxTracks(order, { signal }).catch(() => ({})),
  ]);
  for (const [key, rec] of Object.entries(rbMatches || {})) {
    if (rec && typeof rec === 'object' && (rec as any).path && !locations.has(key)) {
      locations.set(key, String((rec as any).path));
    }
  }
  return locations;
}

/**
 * Merge local file paths, cached Gemini DJ profiles, and Rekordbox 6/7 `master.db` metadata
 * (`genre`, `rating`, `#MyTag` comments) for M3U8 and Rekordbox XML export.
 */
export async function resolveExportData(order, { signal }: { signal?: AbortSignal } = {}) {
  const [{ files, profiles }, rbMatches] = await Promise.all([
    downloadedTrackData({ signal, includeProfiles: true }),
    matchRekordboxTracks(order, { signal }).catch(() => ({})),
  ]);
  const locations = new Map<string, string>(files);
  const mergedProfiles = new Map<string, any>(profiles);

  const trackByKey = new Map<string, any>();
  for (const track of Array.isArray(order) ? order : []) {
    if (track?.id) trackByKey.set(track.id, track);
    if (track?.uri) trackByKey.set(track.uri, track);
  }

  for (const [key, rec] of Object.entries(rbMatches || {})) {
    if (!rec || typeof rec !== 'object') continue;
    const rb = rec as any;
    const track = trackByKey.get(key);
    if (rb.path && !locations.has(key)) {
      locations.set(key, String(rb.path));
    }
    const existing =
      mergedProfiles.get(key) ||
      (track?.id ? mergedProfiles.get(track.id) : null) ||
      (track?.uri ? mergedProfiles.get(track.uri) : null) ||
      null;
    const rbTags = extractHashtags(rb.comments);
    const hasRbMeta = Boolean(rb.genre || Number(rb.rating) > 0 || rbTags.length > 0);
    if (hasRbMeta) {
      const existingTags = Array.isArray(existing?.my_tags) ? existing.my_tags : [];
      const combinedTags = Array.from(new Set([...existingTags, ...rbTags]));
      const merged: Record<string, any> = {
        ...(existing || {}),
      };
      if (rb.genre && !merged.genre) merged.genre = String(rb.genre);
      if (Number(rb.rating) > 0 && merged.rating == null) merged.rating = Number(rb.rating);
      if (combinedTags.length > 0) merged.my_tags = combinedTags;
      mergedProfiles.set(key, merged);
      if (track?.id) mergedProfiles.set(track.id, merged);
      if (track?.uri) mergedProfiles.set(track.uri, merged);
    }
  }

  return { locations, profiles: mergedProfiles };
}
