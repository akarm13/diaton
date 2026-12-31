/**
 * The whole list you are looking at, not just the rows that happen to be rendered.
 *
 * The tracklist is virtualized: at any moment the DOM holds a few dozen rows of what may be a
 * thousand-track playlist. Anything that ranks or summarises "this list" asks the client for the
 * full paginated contents, then fills in key/BPM through the coalesced batch path so it shares the
 * cache.
 */

import { getTrackInfoBatch } from './metadata.ts';
import { isTrackUri, parseTrackId } from './uri.ts';
import { buildRequestSignal, getExtendedMetadata, getSpotifyAuthHeaders } from './client.ts';
import { decodeTrackDetails } from './decoders.ts';
import { EXTENSION_KIND } from './protobuf.ts';
import {
  hasActiveNegativeMiss,
  onCacheCleared,
  onTrackUpdated,
  trackDb,
} from '../data/trackCache.ts';
import { getRowTrackMeta } from '../tracklist/rows.ts';

const CHUNK = 100;
const CONCURRENT_METADATA_CHUNKS = 3;
const PAGE_SIZE = 200;
const MAX_PAGES = 100;
// Leading tracks compared to tell a repeated first page from a track that merely recurs.
const HEAD_SAMPLE = 5;

/**
 * The most tracks loaded from a source other than the page: its 2,000 most recently added. Key data
 * is fetched for every one of them, a hundred to a request, so an uncapped library of tens of
 * thousands would be hundreds of requests for suggestions nobody scrolls to.
 */
export const SOURCE_TRACK_CAP = 2000;
/** The URI Liked Songs goes by as a source. */
export const LIKED_SONGS_URI = 'spotify:collection:tracks';
// Loaded sources kept for reuse across drawer sessions and multi-crate pools.
const MAX_CACHED_SOURCES = 10;

let cache: { key: string; tracks: any[] } | null = null;
const sourceCache = new Map<string, any[]>(); // uri -> tracks

function throwIfAborted(signal) {
  if (signal?.aborted) {
    throw signal.reason ?? new DOMException('Aborted', 'AbortError');
  }
}

export function extractCoverUrl(source: any): string {
  if (!source || typeof source !== 'object') return '';
  const normalize = (raw: unknown): string => {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('spotify:image:')) {
      const hex = trimmed.slice('spotify:image:'.length).trim();
      return hex ? `https://i.scdn.co/image/${hex}` : '';
    }
    return trimmed;
  };

  const direct =
    normalize(source.cover) ||
    normalize(source.metadata?.image_url) ||
    normalize(source.metadata?.image_small_url) ||
    normalize(source.metadata?.image_xlarge_url) ||
    normalize(source.album?.cover?.uri) ||
    normalize(source.album?.image);
  if (direct) return direct;

  const lists = [
    source.album?.images,
    source.album?.coverArt?.sources,
    source.coverArt?.sources,
    source.images,
  ];
  for (const list of lists) {
    if (!Array.isArray(list) || list.length === 0) continue;
    const valid = list
      .map((entry: any) => ({
        url: normalize(entry?.url ?? entry?.uri),
        w: Number(entry?.width) || 0,
      }))
      .filter((entry) => Boolean(entry.url));
    if (valid.length === 0) continue;
    // Prefer a compact thumbnail (64px–300px) for 36×36 row rendering, else first available.
    const medium = valid.find((entry) => entry.w >= 60 && entry.w <= 320);
    return (medium ?? valid[valid.length - 1]).url;
  }
  return '';
}

function normalise(item, fallbackAlbum: any = '', fallbackCover: any = '') {
  const track = item?.track ?? item;
  const uri = track?.uri;
  if (typeof uri !== 'string' || !uri.startsWith('spotify:track:')) return null;

  const artists = Array.isArray(track.artists)
    ? track.artists
        .map((artist) => artist?.name)
        .filter(Boolean)
        .join(', ')
    : track.artist || '';

  const durationMs =
    track.duration?.milliseconds ?? (Number.isFinite(track.duration_ms) ? track.duration_ms : null);
  const cover = extractCoverUrl(track) || extractCoverUrl(item) || String(fallbackCover || '');

  return {
    uri,
    id: uri.split(':')[2],
    title: track.name ?? track.title ?? '',
    artist: artists,
    album: track.album?.name ?? fallbackAlbum ?? '',
    cover,
    duration_ms: Number.isFinite(durationMs) && durationMs > 0 ? durationMs : null,
  };
}

/**
 * Paginate any Spotify Platform list API (`getContents`, `getPlaylist`, `getTracks`) beyond its
 * default 50-item window, guarding against APIs that ignore `offset`.
 *
 * `max` caps how many items come back, and the returned array's `total` says how many the list
 * holds, so a caller can tell when the cap applied. With `fromEnd` the cap keeps the end of the
 * list, not the start, for lists whose newest tracks are last.
 */
async function paginate(fetchPage, { signal, max = Infinity, fromEnd = false }: any = {}) {
  let all: any[] = [];
  let offset = 0;
  let firstPage: { length: number; head: Array<string | null>; items: any[] } | null = null;
  let known: number | null = null;
  let skippedAhead = false;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    throwIfAborted(signal);
    const result = await fetchPage(offset, PAGE_SIZE);
    throwIfAborted(signal);

    const items = result?.items ?? [];
    if (!Array.isArray(items) || items.length === 0) break;

    // One matching track proves nothing: a playlist may hold the same track at 0 and at 200. An API
    // that ignored `offset` returns the first page whole, so its length and several leading tracks
    // must all match.
    const head = items.slice(0, HEAD_SAMPLE).map((item) => (item?.track ?? item)?.uri ?? null);
    if (page === 0) {
      firstPage = { length: items.length, head, items };
    } else if (
      firstPage &&
      items.length === firstPage.length &&
      head.some(Boolean) &&
      head.every((uri, index) => uri === firstPage!.head[index])
    ) {
      // Underlying API ignored `offset` and returned page 0 again; stop rather than looping. If
      // that was the answer to skipping ahead, the first page is all this API will ever give.
      if (skippedAhead && all.length === 0) all = firstPage.items.slice();
      break;
    }

    const total = Number.isFinite(result?.totalLength)
      ? result.totalLength
      : Number.isFinite(result?.total)
        ? result.total
        : null;
    if (total != null) known = total;

    // The newest tracks of a long list are at its end: learn the length from the first page, then
    // start again from where the last `max` begin.
    if (page === 0 && fromEnd && total != null && total > max) {
      offset = total - max;
      skippedAhead = true;
      continue;
    }

    all.push(...items);
    offset += items.length;
    if (all.length >= max) break;

    if (total != null) {
      if (offset >= total) break;
    } else if (items.length < PAGE_SIZE) {
      break;
    }
  }

  const out: any = all.length > max ? all.slice(0, max) : all;
  out.total = Math.max(known ?? 0, out.length);
  return out;
}

/** Carry `total` (how many the source holds) and whether the cap cut it, onto the mapped list. */
function withTotal(tracks, items) {
  Object.defineProperty(tracks, 'total', { value: items.total });
  Object.defineProperty(tracks, 'capped', { value: items.total > items.length });
  return tracks;
}

/** A playlist's tracks, whichever listing call this client has; null when it has neither. */
async function playlistTracks(uri, options: any = {}) {
  const api = Spicetify?.Platform?.PlaylistAPI;
  let fetchPage:
    ((offset: number, limit: number) => Promise<{ items: any[]; totalLength: any }>) | null = null;
  if (typeof api?.getContents === 'function') {
    fetchPage = async (offset, limit) => {
      const res = await api.getContents(uri, { offset, limit });
      return {
        items: res?.items ?? [],
        totalLength: res?.totalLength ?? res?.total,
      };
    };
  } else if (typeof api?.getPlaylist === 'function') {
    fetchPage = async (offset, limit) => {
      const playlist = await api.getPlaylist(uri, { offset, limit });
      const contents = playlist?.contents ?? playlist;
      return {
        items: contents?.items ?? [],
        totalLength: contents?.totalLength ?? contents?.total,
      };
    };
  }
  if (!fetchPage) return null;
  const items = await paginate(fetchPage, options);
  return withTotal(items.map((item) => normalise(item)).filter(Boolean), items);
}

/** Liked Songs, newest first as the client lists them; null when this client cannot list them. */
async function likedTracks(options: any = {}) {
  const platform = Spicetify?.Platform;
  const api = platform?.LibraryAPI ?? platform?.CollectionAPI;
  if (typeof api?.getTracks !== 'function') return null;
  const items = await paginate(async (offset, limit) => {
    const result = await api.getTracks({ offset, limit });
    if (Array.isArray(result)) return { items: result, totalLength: result.length };
    return {
      items: result?.items ?? [],
      totalLength: result?.totalLength ?? result?.total,
    };
  }, options);
  return withTotal(items.map((item) => normalise(item)).filter(Boolean), items);
}

/** Tracks straight from the client for the page we are on, or [] when the page is unsupported. */
async function fromClient(pathname, { signal }: any = {}) {
  const platform = Spicetify.Platform;
  const [, kind, id] = pathname.split('/');

  if (kind === 'playlist' && id) {
    const tracks = await playlistTracks(`spotify:playlist:${id}`, { signal });
    if (tracks) return tracks;
  }

  if (kind === 'album' && id && platform.AlbumAPI?.getAlbum) {
    throwIfAborted(signal);
    const album = await platform.AlbumAPI.getAlbum(`spotify:album:${id}`);
    throwIfAborted(signal);
    const albumName = album?.name ?? '';
    const albumCover = extractCoverUrl(album);
    const items =
      album?.tracks?.items ?? album?.discs?.flatMap((disc) => disc.tracks?.items ?? []) ?? [];
    return items.map((item) => normalise(item, albumName, albumCover)).filter(Boolean);
  }

  if (pathname === '/collection/tracks') {
    const tracks = await likedTracks({ signal });
    if (tracks) return tracks;
  }

  return [];
}

function looksLikeRawUri(value: unknown): boolean {
  return typeof value !== 'string' || !value.trim() || value.trim().startsWith('spotify:track:');
}

/**
 * Fetch human-readable title/artist/album/duration for tracks whose DOM rows lacked metadata
 * (e.g., Artist Popular Tracks or virtualized views without `<a href="/track/...">` links).
 */
export async function fetchTrackDetails(uris: string[], { signal }: any = {}) {
  const result = new Map<
    string,
    { title: string; artist: string; album: string; cover?: string; duration_ms: number | null }
  >();
  const ids: string[] = [];
  const uriById = new Map<string, string>();
  for (const uri of uris || []) {
    const id = parseTrackId(uri);
    if (!id || uriById.has(id)) continue;
    uriById.set(id, uri);
    ids.push(id);
  }
  if (ids.length === 0) return result;

  // Check the currently playing item first (zero network calls).
  const playing = (globalThis as any).Spicetify?.Player?.data?.item;
  if (playing?.uri && playing?.name) {
    const pId = parseTrackId(playing.uri);
    if (pId && uriById.has(pId)) {
      const playingCover = extractCoverUrl(playing);
      result.set(uriById.get(pId)!, {
        title: playing.name,
        artist: (playing.artists || [])
          .map((a: any) => a?.name)
          .filter(Boolean)
          .join(', '),
        album: playing.album?.name || '',
        ...(playingCover ? { cover: playingCover } : {}),
        duration_ms: playing.duration?.milliseconds ?? null,
      });
    }
  }

  const remaining = ids.filter((id) => !result.has(uriById.get(id)!));
  const cosmosGet = (globalThis as any).Spicetify?.CosmosAsync?.get;
  if (remaining.length === 0) return result;

  for (let i = 0; i < remaining.length; i += 50) {
    throwIfAborted(signal);
    const batch = remaining.slice(i, i + 50);
    // Desktop can supply a full page of names in one request even when the
    // Web API's multi-track lookup is unavailable.
    if ((globalThis as any).Spicetify?.Platform?.AuthorizationAPI) {
      try {
        const data = await getExtendedMetadata(
          batch.map((id) => 'spotify:track:' + id),
          EXTENSION_KIND.TRACK_V4,
          { signal },
        );
        for (const { id, ...details } of decodeTrackDetails(data)) {
          const uri = uriById.get(id);
          if (uri && details.title) result.set(uri, details);
        }
      } catch {
        // The Web API can still resolve missing names on older clients.
      }
      throwIfAborted(signal);
    }
    const chunk = batch.filter((id) => !result.has(uriById.get(id)!));
    if (!chunk.length || typeof cosmosGet !== 'function') continue;
    try {
      const data = await cosmosGet(`https://api.spotify.com/v1/tracks?ids=${chunk.join(',')}`);
      for (const track of data?.tracks ?? []) {
        if (!track?.id || !track?.name) continue;
        const uri = uriById.get(track.id) ?? `spotify:track:${track.id}`;
        const trackCover = extractCoverUrl(track);
        result.set(uri, {
          title: track.name,
          artist: (track.artists || [])
            .map((a: any) => a?.name)
            .filter(Boolean)
            .join(', '),
          album: track.album?.name || '',
          ...(trackCover ? { cover: trackCover } : {}),
          duration_ms: Number.isFinite(track.duration_ms) ? track.duration_ms : null,
        });
      }
    } catch {
      // Non-fatal: keep whatever DOM metadata was already available.
    }
    throwIfAborted(signal);
  }
  return result;
}

/** Last resort: whatever the virtualization has rendered. */
function fromDom() {
  if (typeof document === 'undefined') return [];
  const seen = new Set();
  const out: any[] = [];
  for (const row of document.querySelectorAll<HTMLElement>('[data-crate-uri]')) {
    const uri = row.dataset.crateUri;
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    const meta = getRowTrackMeta(row);
    out.push({
      uri,
      id: uri.split(':')[2],
      title: meta?.title || '',
      artist: meta?.artist || '',
      album: meta?.album || '',
      cover: meta?.cover || '',
      duration_ms: meta?.duration_ms ?? null,
    });
  }
  return out;
}

/**
 * Everything on the current page, each track carrying its key/tempo record as `info`, or `null`
 * when Spotify has none. The array's `renderedOnly` is true when the page could not be listed and
 * the result is just the rows on screen. Every track is returned, analysed or not, so a caller can say how many it
 * had to leave out. Results are cached per pathname so reopening the set builder is instant.
 *
 * The records are held on the tracks themselves, not read back from `trackDb`: that cache is a
 * bounded LRU, and on a list longer than it holds the first tracks would be evicted, and silently
 * dropped, while the last ones were still loading.
 */
export async function loadContextTracks({ onProgress, signal }: any = {}) {
  throwIfAborted(signal);
  const pathname = Spicetify.Platform.History.location.pathname;
  if (cache && cache.key === pathname) return cache.tracks;

  let tracks: any[] = [];
  try {
    tracks = await fromClient(pathname, { signal });
  } catch (error: any) {
    if (error?.name === 'AbortError' || signal?.aborted) throw error;
    console.warn('Diaton: could not read the full list, using rendered rows', error);
  }
  throwIfAborted(signal);

  // The client could not list this page, so all there is to go on is what it has rendered.
  const renderedOnly = tracks.length === 0;
  if (renderedOnly) {
    tracks = fromDom();
    const unnamed = tracks.filter((t) => looksLikeRawUri(t.title)).map((t) => t.uri);
    if (unnamed.length > 0) {
      const details = await fetchTrackDetails(unnamed, { signal });
      for (const track of tracks) {
        const fetched = details.get(track.uri);
        if (fetched) {
          if (looksLikeRawUri(track.title)) track.title = fetched.title;
          if (!track.artist && fetched.artist) track.artist = fetched.artist;
          if (!track.album && fetched.album) track.album = fetched.album;
          if (!track.cover && fetched.cover) track.cover = fetched.cover;
          if (!track.duration_ms && fetched.duration_ms) track.duration_ms = fetched.duration_ms;
        }
        if (looksLikeRawUri(track.title)) {
          track.title = 'Untitled track';
        }
      }
    }
  }

  const { enriched, settled } = await withTrackInfo(tracks, { onProgress, signal });
  // Said outright, so a caller that needs the whole list (a count, say) never has to guess from the
  // shape of the tracks whether it got one. Not enumerable: the array still spreads and maps as-is.
  Object.defineProperty(enriched, 'renderedOnly', { value: renderedOnly });
  Object.defineProperty(enriched, 'capped', { value: Boolean((tracks as any).capped) });
  Object.defineProperty(enriched, 'total', { value: (tracks as any).total ?? tracks.length });

  // Rendered rows change as the user scrolls. Never let a failed listing pin one viewport.
  if (settled && !renderedOnly && !(tracks as any).capped)
    cache = { key: pathname, tracks: enriched };
  return enriched;
}

/**
 * De-duplicate a track list and give each track its key/tempo record as `info` (null when Spotify
 * has none), fetching what the cache lacks in batches. `settled` is false when a batch failed or a
 * track came back with neither a record nor a "Spotify has nothing" marker: caching the list then
 * would keep it missing until the page changes, so only a settled list should be kept.
 */
export async function withTrackInfo(list, { onProgress, signal }: any = {}) {
  // De-duplicate: the same track can appear twice in a playlist.
  const seen = new Set();
  const tracks = list.filter((track) => (seen.has(track.uri) ? false : seen.add(track.uri)));

  const infoById = new Map();
  for (const track of tracks) {
    const info = trackDb[track.id];
    if (info) infoById.set(track.id, info);
  }

  const missing = tracks.map((track) => track.id).filter((id) => !infoById.has(id));
  let hadBatchError = false;

  throwIfAborted(signal);
  if (missing.length > 0) {
    onProgress?.({ done: 0, total: missing.length });
    throwIfAborted(signal);

    let nextOffset = 0;
    let completed = 0;
    const workerCount = Math.min(CONCURRENT_METADATA_CHUNKS, Math.ceil(missing.length / CHUNK));

    const runWorker = async () => {
      while (nextOffset < missing.length) {
        throwIfAborted(signal);
        const start = nextOffset;
        nextOffset += CHUNK;
        const chunk = missing.slice(start, start + CHUNK);
        try {
          const infos = await getTrackInfoBatch(chunk, { signal });
          chunk.forEach((id, index) => {
            if (infos[index]) infoById.set(id, infos[index]);
          });
        } catch (error: any) {
          if (error?.name === 'AbortError' || signal?.aborted) throw error;
          hadBatchError = true;
          console.warn('Diaton: metadata batch failed', error);
        }
        throwIfAborted(signal);
        completed += chunk.length;
        if (completed < missing.length) {
          onProgress?.({ done: completed, total: missing.length });
          throwIfAborted(signal);
        }
      }
    };

    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  }
  throwIfAborted(signal);
  onProgress?.({ done: missing.length, total: missing.length });

  const enriched: any = tracks.map((track) => ({ ...track, info: infoById.get(track.id) ?? null }));
  const settled =
    !hadBatchError &&
    infoById.size > 0 &&
    enriched.every((track) => track.info || hasActiveNegativeMiss(track.id));
  return { enriched, settled };
}

/** Playlists out of the rootlist tree, folders opened up, in the order the sidebar shows them. */
function flattenRootlist(items, out: Array<{ uri: string; name: string }> = [], depth = 0) {
  if (!Array.isArray(items) || depth > 8) return out;
  for (const item of items) {
    if (Array.isArray(item?.items)) {
      flattenRootlist(item.items, out, depth + 1);
    } else if (typeof item?.uri === 'string' && item.uri.startsWith('spotify:playlist:')) {
      out.push({ uri: item.uri, name: String(item.name || 'Untitled playlist') });
    }
  }
  return out;
}

/**
 * The places other than the page that tracks can be loaded from: Liked Songs and the user's
 * playlists. Never throws. `liked` and `playlists` say whether this client can list each at all,
 * so the caller can tell "you have no playlists" from "this client cannot say".
 */
export async function listTrackSources({ signal }: any = {}) {
  const platform = (globalThis as any).Spicetify?.Platform;
  const liked = typeof (platform?.LibraryAPI ?? platform?.CollectionAPI)?.getTracks === 'function';
  const canLoadPlaylists =
    typeof platform?.PlaylistAPI?.getContents === 'function' ||
    typeof platform?.PlaylistAPI?.getPlaylist === 'function';

  const sources: Array<{ uri: string; name: string }> = [];
  if (liked) sources.push({ uri: LIKED_SONGS_URI, name: 'Liked Songs' });

  let playlists = false;
  if (canLoadPlaylists && typeof platform?.RootlistAPI?.getContents === 'function') {
    try {
      const root = await platform.RootlistAPI.getContents();
      if (!signal?.aborted) {
        const seen = new Set();
        for (const playlist of flattenRootlist(root?.items ?? root)) {
          if (seen.has(playlist.uri)) continue;
          seen.add(playlist.uri);
          sources.push(playlist);
        }
        playlists = true;
      }
    } catch (error) {
      console.warn('Diaton: could not list playlists', error);
    }
  }
  return { sources, liked, playlists };
}

/**
 * Every track of one source, by URI: Liked Songs (`LIKED_SONGS_URI`) or a playlist, each track
 * carrying its key/tempo record as `info` like `loadContextTracks`. At most `cap` tracks are
 * loaded, the most recently added ones; the array's `total` is how many the source holds and
 * `capped` is true when that is more than came back.
 *
 * Throws when the client has no API for the source (say so and stay on the current list), and an
 * AbortError when `signal` aborts, between any two requests. A settled result is cached per source,
 * so going back to it is instant.
 */
export async function loadSourceTracks(
  uri,
  { onProgress, signal, cap = SOURCE_TRACK_CAP }: any = {},
) {
  throwIfAborted(signal);
  const cached = sourceCache.get(uri);
  if (cached) return cached;

  let tracks: any = null;
  if (uri === LIKED_SONGS_URI) {
    tracks = await likedTracks({ signal, max: cap });
  } else if (typeof uri === 'string' && uri.startsWith('spotify:playlist:')) {
    // A playlist is listed oldest first unless the user re-sorted it, so the newest are its end.
    tracks = await playlistTracks(uri, { signal, max: cap, fromEnd: true });
  }
  if (!tracks) throw new Error('This Spotify client cannot list that source');
  throwIfAborted(signal);

  const { enriched, settled } = await withTrackInfo(tracks, { onProgress, signal });
  Object.defineProperty(enriched, 'total', { value: tracks.total });
  Object.defineProperty(enriched, 'capped', { value: tracks.capped });

  if (settled && (!tracks.capped || tracks.length >= cap)) {
    sourceCache.set(uri, enriched);
    // Oldest out first: a Map keeps insertion order.
    while (sourceCache.size > MAX_CACHED_SOURCES) {
      sourceCache.delete(sourceCache.keys().next().value);
    }
  }
  return enriched;
}

/** Optional Spotify Song Radio metadata. Only requested after selecting this source. */
export async function loadSongRadioTracks(uri: string, signal: AbortSignal) {
  if (!isTrackUri(uri)) throw new Error('Choose a Spotify track');
  throwIfAborted(signal);
  const request = buildRequestSignal(signal);
  let playlist: string;
  try {
    const url =
      'https://spclient.wg.spotify.com/inspiredby-mix/v2/seed_to_playlist/' +
      uri +
      '?response-format=json';
    const response = await fetch(url, { headers: getSpotifyAuthHeaders(), signal: request.signal });
    if (!response.ok) throw new Error('Song Radio unavailable');
    const data = await response.json();
    // Desktop returns {total, mediaItems: [{uri}]}. Keep legacy direct playlist
    // fields as a fallback and never treat a track, station or URL as a playlist.
    const items = Array.isArray(data?.mediaItems) ? data.mediaItems : [];
    playlist = [
      ...items.map((item) => item?.uri),
      data?.playlist_uri,
      data?.playlistUri,
      data?.playlist?.uri,
      data?.uri,
    ].find((value) => typeof value === 'string' && /^spotify:playlist:[a-zA-Z0-9]+$/.test(value));
    if (!playlist) {
      throw new Error('No Song Radio playlist for this track');
    }
  } finally {
    request.cleanup();
  }
  return loadSourceTracks(playlist, { signal });
}

/** Return already-cached tracks for `uri` if loaded in this session, or `null` if not yet loaded. */
export function getCachedSourceTracks(uri: string): any[] | null {
  return sourceCache.get(uri) ?? null;
}

/** Called when the page changes, cache is cleared, or the user asks for fresh data. */
export function clearContextCache({ keepSources = false }: { keepSources?: boolean } = {}) {
  cache = null;
  if (!keepSources) {
    sourceCache.clear();
  }
}

/** Update any cached track snapshots in-place when a manual Key/BPM override changes. */
export function patchContextTrackInfo(trackId: string, record: any | null) {
  if (!trackId) return;
  const patchList = (tracks: any[] | null | undefined) => {
    if (!Array.isArray(tracks)) return;
    for (const track of tracks) {
      if (track && track.id === trackId) {
        track.info = record ? { ...record } : null;
      }
    }
  };
  patchList(cache?.tracks);
  for (const tracks of sourceCache.values()) {
    patchList(tracks);
  }
}

function classifyPlaylistItemKind(uri: string): 'track' | 'episode' | 'local' | 'other' {
  if (uri.startsWith('spotify:track:')) return 'track';
  if (uri.startsWith('spotify:episode:')) return 'episode';
  if (uri.startsWith('spotify:local:')) return 'local';
  return 'other';
}

/**
 * Raw, un-deduplicated snapshot of a Spotify playlist with per-row `uid`, `uri`, `kind`,
 * editability flags, and `snapshotId`. Never falls back to rendered DOM rows.
 */
export async function loadPlaylistRawSnapshot(playlistUri, { signal }: any = {}) {
  throwIfAborted(signal);
  if (typeof playlistUri !== 'string' || !playlistUri.startsWith('spotify:playlist:')) {
    return null;
  }

  const api = (globalThis as any).Spicetify?.Platform?.PlaylistAPI;
  const hasGetContents = typeof api?.getContents === 'function';
  const hasGetPlaylist = typeof api?.getPlaylist === 'function';
  if (!hasGetContents && !hasGetPlaylist) return null;

  let meta: any = null;
  let contentsSnapshotId: string | null = null;
  let reportedTotal: number | null = null;

  if (typeof api.getMetadata === 'function') {
    throwIfAborted(signal);
    meta = await api.getMetadata(playlistUri);
    throwIfAborted(signal);
  }

  let fetchPage:
    ((offset: number, limit: number) => Promise<{ items: any[]; totalLength: any }>) | null = null;
  if (hasGetContents) {
    fetchPage = async (offset, limit) => {
      const res = await api.getContents(playlistUri, { offset, limit });
      if (contentsSnapshotId == null && res?.snapshotId != null) {
        contentsSnapshotId = res.snapshotId;
      }
      const totalLength = res?.totalLength ?? res?.total;
      if (Number.isFinite(totalLength)) reportedTotal = totalLength;
      return {
        items: res?.items ?? [],
        totalLength,
      };
    };
  } else if (hasGetPlaylist) {
    fetchPage = async (offset, limit) => {
      const playlist = await api.getPlaylist(playlistUri, { offset, limit });
      if (meta == null) meta = playlist?.metadata ?? playlist ?? null;
      const contents = playlist?.contents ?? playlist;
      if (contentsSnapshotId == null) {
        contentsSnapshotId = contents?.snapshotId ?? playlist?.snapshotId ?? null;
      }
      const totalLength = contents?.totalLength ?? contents?.total;
      if (Number.isFinite(totalLength)) reportedTotal = totalLength;
      return {
        items: contents?.items ?? [],
        totalLength,
      };
    };
  }

  if (meta == null && hasGetContents && hasGetPlaylist) {
    throwIfAborted(signal);
    const playlist = await api.getPlaylist(playlistUri, { offset: 0, limit: 1 });
    throwIfAborted(signal);
    meta = playlist?.metadata ?? playlist ?? null;
    if (contentsSnapshotId == null) {
      contentsSnapshotId = playlist?.contents?.snapshotId ?? playlist?.snapshotId ?? null;
    }
  }

  const rawItems = await paginate(fetchPage, { signal });
  throwIfAborted(signal);

  const seenTrackUris = new Set<string>();
  let hasDuplicateTrackUris = false;
  const items = rawItems.map((item, index) => {
    const uri = String((item?.track ?? item)?.uri ?? item?.uri ?? '');
    const kind = classifyPlaylistItemKind(uri);
    if (kind === 'track') {
      if (seenTrackUris.has(uri)) hasDuplicateTrackUris = true;
      else seenTrackUris.add(uri);
    }
    return {
      index,
      uid: String(item?.uid ?? ''),
      uri,
      kind,
    };
  });

  const totalLength = Math.max(
    rawItems.total,
    Number.isFinite(reportedTotal) ? Number(reportedTotal) : 0,
    Number.isFinite(meta?.totalLength) ? Number(meta.totalLength) : 0,
  );
  const isCollaborative = Boolean(
    meta?.collaborative ||
    meta?.isCollaborative ||
    meta?.permissions?.canCancelMembership ||
    (meta?.collaborators?.count ?? 0) > 1 ||
    ((meta?.collaborators?.count ?? 0) > 0 && !meta?.isOwnedBySelf),
  );
  const canEdit =
    typeof meta?.canEditItems === 'boolean'
      ? Boolean(meta.canEditItems && (meta?.canAdd ?? true) && (meta?.canRemove ?? true))
      : Boolean(
          (meta?.canAdd ?? true) &&
          (meta?.canRemove ?? true) &&
          (meta?.isOwnedBySelf || isCollaborative),
        );
  const snapshotId = meta?.snapshotId ?? contentsSnapshotId ?? null;

  return {
    name: String(meta?.name ?? ''),
    items,
    totalLength,
    loadedCount: items.length,
    renderedOnly: false,
    canEdit,
    collaborative: isCollaborative,
    snapshotId,
    hasDuplicateTrackUris,
  };
}

onCacheCleared(() => clearContextCache());
onTrackUpdated((id, record) => patchContextTrackInfo(id, record));
