/**
 * Resolves a Spotify track URI from a rendered tracklist row and formats row key labels.
 *
 * Spotify's desktop client does not expose a public Spicetify API mapping DOM rows to track URIs.
 * We inspect the row's React fiber (ancestor chain and bounded iterative props walk), then fall
 * back to DOM attributes and `/track/<id>` links when Spotify changes its internal component tree.
 *
 * Every row's outcome goes to `data/health.ts`, so that when none of this works any more the user
 * is told, instead of being left with a blank column.
 */

import { CONFIG } from '../config.ts';
import {
  claimLayoutNotice,
  LAYOUT_NOTICE,
  layoutNoticePending,
  recordRow,
  type RowMethod,
} from '../data/health.ts';
import { formatKeyLabel } from '../music/format.ts';
import { UNKNOWN } from '../music/theory.ts';

const TRACK_URI_PREFIX = 'spotify:track:';
const TRACK_HREF_RE = /\/track\/([A-Za-z0-9]{22})/;
const MAX_ANCESTOR_HOPS = 6;
const MAX_WALK_DEPTH = 15;
// Rows that hold something Diaton has no data for. They are not failures of row detection.
const NON_TRACK_URI_RE = /^spotify:(?:episode|local):/;
// What a track row looks like from the outside. Diaton also reads rows of any `role="grid"`, some
// of which are not tracklists at all, so only a row carrying one of these marks counts as a track
// that could not be read.
const TRACK_ROW_SELECTOR = '[data-testid="tracklist-row"], .main-trackList-trackListRow';
const TRACK_LIST_SELECTOR =
  '[data-testid="playlist-tracklist"], [data-testid="track-list"], .main-trackList-indexable';
// Long enough for the pass over a page's rows to finish before the page is judged.
const LAYOUT_CHECK_DELAY_MS = 1500;

type UriReader = (value: unknown) => string | null;

function readTrackUri(value: unknown): string | null {
  return typeof value === 'string' && value.includes(TRACK_URI_PREFIX) ? value : null;
}

function readNonTrackUri(value: unknown): string | null {
  return typeof value === 'string' && NON_TRACK_URI_RE.test(value) ? value : null;
}

let cachedFiberKey: string | null = null;

function findFiberNode(element: Record<string, any>): Record<string, any> | null {
  if (cachedFiberKey) {
    const fast = element[cachedFiberKey];
    if (fast && typeof fast === 'object') return fast;
  }
  for (const key in element) {
    if (key.startsWith('__reactFiber') && element[key] && typeof element[key] === 'object') {
      cachedFiberKey = key;
      return element[key];
    }
  }
  for (const key of Object.keys(element)) {
    const candidate = element[key];
    if (
      candidate &&
      typeof candidate === 'object' &&
      ('pendingProps' in candidate || 'memoizedProps' in candidate)
    ) {
      return candidate as Record<string, any>;
    }
  }
  return null;
}

function searchPropsIteratively(root: Record<string, any>, read: UriReader): string | null {
  const seen = new WeakSet<object>();
  const stack: Array<{ node: Record<string, any>; depth: number }> = [{ node: root, depth: 0 }];

  while (stack.length > 0) {
    const { node, depth } = stack.pop()!;
    if (depth > MAX_WALK_DEPTH || seen.has(node)) continue;
    seen.add(node);

    const direct = read(node.uri) ?? read(node.item?.uri) ?? read(node.value?.item?.uri);
    if (direct) return direct;

    const nextDepth = depth + 1;
    if (node.props && typeof node.props === 'object' && node.props !== node) {
      stack.push({ node: node.props, depth: nextDepth });
    }

    const branch = node.children ?? node.props?.children;
    if (Array.isArray(branch)) {
      for (let idx = branch.length - 1; idx >= 0; idx -= 1) {
        const entry = branch[idx];
        if (entry && typeof entry === 'object') {
          stack.push({
            node: entry.props && typeof entry.props === 'object' ? entry.props : entry,
            depth: nextDepth,
          });
        }
      }
    } else if (branch && typeof branch === 'object') {
      stack.push({ node: branch, depth: nextDepth });
    }
  }

  return null;
}

function findFiberUri(row: any, read: UriReader): string | null {
  if (!row || typeof row !== 'object') return null;

  const fiber = findFiberNode(row);
  if (!fiber) return null;

  // Check nearby parent fibers first (modern Spotify passes track URI on an ancestor wrapper).
  let ancestor = fiber.return;
  for (let hop = 0; ancestor && hop < MAX_ANCESTOR_HOPS; hop += 1, ancestor = ancestor.return) {
    const p = ancestor.memoizedProps;
    const found = read(p?.uri) ?? read(p?.item?.uri) ?? read(p?.children?.props?.uri);
    if (found) return found;
  }

  const rootProps = fiber.pendingProps ?? fiber.memoizedProps;
  return rootProps && typeof rootProps === 'object'
    ? searchPropsIteratively(rootProps, read)
    : null;
}

export function getTracklistTrackUri(row: any): string | null {
  return findFiberUri(row, readTrackUri);
}

export interface RowTrackMeta {
  title: string;
  artist: string;
  album: string;
  cover?: string;
  duration_ms: number | null;
}

function normalizeRowCover(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const s = raw.trim();
  if (!s) return '';
  if (s.startsWith('spotify:image:')) {
    const hex = s.slice('spotify:image:'.length).trim();
    return hex ? `https://i.scdn.co/image/${hex}` : '';
  }
  return s;
}

function extractMetaFromObject(candidate: any): RowTrackMeta | null {
  if (!candidate || typeof candidate !== 'object') return null;
  const obj = candidate.track && typeof candidate.track === 'object' ? candidate.track : candidate;
  if (typeof obj.uri !== 'string' || !obj.uri.startsWith(TRACK_URI_PREFIX)) return null;
  const rawTitle =
    typeof obj.name === 'string' ? obj.name : typeof obj.title === 'string' ? obj.title : '';
  const title = rawTitle.trim();
  if (!title) return null;
  const artist = Array.isArray(obj.artists)
    ? obj.artists
        .map((a: any) => (typeof a === 'string' ? a : a?.name))
        .filter(Boolean)
        .join(', ')
    : typeof obj.artist === 'string'
      ? obj.artist.trim()
      : '';
  const album =
    typeof obj.album === 'string'
      ? obj.album.trim()
      : typeof obj.album?.name === 'string'
        ? obj.album.name.trim()
        : '';
  const rawDur = obj.duration?.milliseconds ?? obj.duration_ms ?? null;
  const duration_ms = Number.isFinite(rawDur) && rawDur > 0 ? Number(rawDur) : null;
  const images = obj.album?.images ?? obj.album?.coverArt?.sources ?? obj.images ?? [];
  const imgEntry = Array.isArray(images) && images.length > 0 ? images[images.length - 1] : null;
  const cover =
    normalizeRowCover(obj.cover) ||
    normalizeRowCover(imgEntry?.url ?? imgEntry?.uri) ||
    normalizeRowCover(obj.album?.cover?.uri) ||
    '';
  return { title, artist, album, ...(cover ? { cover } : {}), duration_ms };
}

function searchFiberForMeta(root: Record<string, any>): RowTrackMeta | null {
  const seen = new WeakSet<object>();
  const stack: Array<{ node: Record<string, any>; depth: number }> = [{ node: root, depth: 0 }];

  while (stack.length > 0) {
    const { node, depth } = stack.pop()!;
    if (depth > MAX_WALK_DEPTH || seen.has(node)) continue;
    seen.add(node);

    const direct =
      extractMetaFromObject(node) ??
      extractMetaFromObject(node.item) ??
      extractMetaFromObject(node.value?.item) ??
      extractMetaFromObject(node.track);
    if (direct) return direct;

    const nextDepth = depth + 1;
    if (node.props && typeof node.props === 'object' && node.props !== node) {
      stack.push({ node: node.props, depth: nextDepth });
    }
    const branch = node.children ?? node.props?.children;
    if (Array.isArray(branch)) {
      for (let idx = branch.length - 1; idx >= 0; idx -= 1) {
        const entry = branch[idx];
        if (entry && typeof entry === 'object') {
          stack.push({
            node: entry.props && typeof entry.props === 'object' ? entry.props : entry,
            depth: nextDepth,
          });
        }
      }
    } else if (branch && typeof branch === 'object') {
      stack.push({ node: branch, depth: nextDepth });
    }
  }
  return null;
}

/**
 * Extract human-readable track metadata (title, artist, album, duration) from a rendered Spotify
 * tracklist row via React fiber first, then multiple resilient DOM selectors.
 */
export function getRowTrackMeta(row: any): RowTrackMeta | null {
  if (!row || typeof row !== 'object') return null;

  const fiber = findFiberNode(row);
  if (fiber) {
    let ancestor = fiber.return;
    for (let hop = 0; ancestor && hop < MAX_ANCESTOR_HOPS; hop += 1, ancestor = ancestor.return) {
      const p = ancestor.memoizedProps;
      const found =
        extractMetaFromObject(p) ??
        extractMetaFromObject(p?.item) ??
        extractMetaFromObject(p?.track) ??
        extractMetaFromObject(p?.children?.props);
      if (found) return found;
    }
    const rootProps = fiber.pendingProps ?? fiber.memoizedProps;
    if (rootProps && typeof rootProps === 'object') {
      const walked = searchFiberForMeta(rootProps);
      if (walked) return walked;
    }
  }

  const titleNode =
    row.querySelector?.('a[href*="/track/"]') ??
    row.querySelector?.('[data-testid="internal-track-link"]') ??
    row.querySelector?.('.main-trackList-rowTitle') ??
    row.querySelector?.('.standalone-ellipsis-one-line');
  const title = titleNode?.textContent?.trim() || '';
  const artist = Array.from(row.querySelectorAll?.('a[href*="/artist/"]') ?? [])
    .map((node: any) => node?.textContent?.trim())
    .filter(Boolean)
    .join(', ');
  const album = row.querySelector?.('a[href*="/album/"]')?.textContent?.trim() || '';
  const imgEl = row.querySelector?.('img');
  const cover = normalizeRowCover(imgEl?.currentSrc || imgEl?.src || imgEl?.getAttribute?.('src'));

  if (!title && !artist && !album) return null;
  return { title, artist, album, ...(cover ? { cover } : {}), duration_ms: null };
}

function rowDataUri(row: any): string | null {
  const value = row.getAttribute?.('data-uri') || row.getAttribute?.('data-context-item-uri');
  return typeof value === 'string' ? value : null;
}

function locateTrackUri(row: any): { uri: string; method: RowMethod } | null {
  const fiberUri = getTracklistTrackUri(row);
  if (fiberUri) return { uri: fiberUri, method: 'fiber' };

  const dataUri = rowDataUri(row);
  if (dataUri?.startsWith(TRACK_URI_PREFIX)) return { uri: dataUri, method: 'attribute' };

  const anchors = row.querySelectorAll?.('a[href*="/track/"]') ?? [];
  for (const anchor of anchors) {
    const match = anchor.getAttribute?.('href')?.match(TRACK_HREF_RE);
    if (match) return { uri: `${TRACK_URI_PREFIX}${match[1]}`, method: 'link' };
  }

  return null;
}

/**
 * Why a row gave no track: `other` when it is an episode, a local file or not a track row at all,
 * `none` when it looks like a track and nothing could be read from it.
 */
function unreadRowKind(row: any): RowMethod {
  const holdsSomethingElse =
    findFiberUri(row, readNonTrackUri) !== null ||
    readNonTrackUri(rowDataUri(row)) !== null ||
    Boolean(row.querySelector?.('a[href*="/episode/"]'));
  if (holdsSomethingElse) return 'other';

  const looksLikeTrack =
    Boolean(row.matches?.(TRACK_ROW_SELECTOR)) || Boolean(row.closest?.(TRACK_LIST_SELECTOR));
  return looksLikeTrack ? 'none' : 'other';
}

function currentPage(): string {
  const spicetify = (globalThis as any).Spicetify;
  return String(spicetify?.Platform?.History?.location?.pathname ?? '');
}

let layoutCheck: ReturnType<typeof setTimeout> | null = null;

/**
 * Tell the user, once per session, that a whole page of tracks could not be read. The check waits
 * a moment and looks again, so one unreadable row at the top of a page that then fills in says
 * nothing, and neither does a page the user has already left.
 */
function scheduleLayoutCheck(pageKey: string) {
  if (layoutCheck !== null || !layoutNoticePending()) return;
  layoutCheck = setTimeout(() => {
    layoutCheck = null;
    if (!claimLayoutNotice(pageKey)) return;
    (globalThis as any).Spicetify?.showNotification?.(LAYOUT_NOTICE, true, 8000);
  }, LAYOUT_CHECK_DELAY_MS);
  // Nothing should wait on this: it is a courtesy, not work.
  (layoutCheck as any)?.unref?.();
}

export function getRowTrackUri(row: any): string | null {
  if (!row) return null;

  const found = locateTrackUri(row);
  // Health is bookkeeping: it must never be the reason a row fails to render.
  try {
    const pageKey = currentPage();
    recordRow(row, found ? found.method : unreadRowKind(row), pageKey);
    if (!found) scheduleLayoutCheck(pageKey);
  } catch {}
  return found ? found.uri : null;
}

/**
 * Formats the row's key label using active notation settings, keeping a non-breaking space
 * between the written key and its bracketed Camelot code (`E\u00a0(12B)`).
 */
export function getKeyInNotation(key: number, mode: number): string {
  const formatted = formatKeyLabel(key, mode, {
    showKey: CONFIG.key,
    showCamelot: CONFIG.camelot,
    fallback: UNKNOWN,
  });
  return formatted ? formatted.replace(' (', '\u00a0(') : UNKNOWN;
}
