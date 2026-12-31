import { readAnalyzedTracks, trackDb } from '../data/trackCache.ts';
import {
  loadContextTracks,
  loadSongRadioTracks,
  loadSourceTracks,
} from '../spotify/contextTracks.ts';
import { isTrackUri, parseTrackId } from '../spotify/uri.ts';
import {
  hydrateCandidate,
  loadMixTracks,
  readDomTrackDetails,
} from '../setbuilder/spotifyActions.ts';
import { camelotFromKey } from '../music/theory.ts';

export const CURRENT = 'current';
export const ANALYZED = 'analyzed';
export const RADIO = 'radio';

export function playingTrackUri() {
  const uri = (globalThis as any).Spicetify?.Player?.data?.item?.uri;
  return isTrackUri(uri) ? uri : null;
}

// The pair at the top can still be shown when analysis is incomplete.
export function radioTrack(uri: string, raw?: any) {
  const id = parseTrackId(uri)!;
  const info = trackDb[id] ?? (raw && 'info' in raw ? raw.info : raw);
  const details = raw ?? readDomTrackDetails(uri);
  return {
    ...details,
    ...info,
    uri,
    id,
    title: details?.title || 'Untitled track',
    key: info?.key,
    mode: info?.mode,
    tempo: info?.tempo,
    camelot: info?.camelot ?? camelotFromKey(info?.key, info?.mode),
    duration_ms: details?.duration_ms ?? info?.duration_ms ?? null,
  };
}

export async function resolveTrack(uri: string, signal: AbortSignal) {
  const raw = (await loadMixTracks([uri], signal)).get(uri);
  return radioTrack(uri, raw);
}

export async function loadRadioPool(source: string, seed: string, signal: AbortSignal) {
  const raw: any =
    source === CURRENT
      ? await loadContextTracks({ signal })
      : source === ANALYZED
        ? await readAnalyzedTracks(signal)
        : source === RADIO
          ? await loadSongRadioTracks(seed, signal)
          : await loadSourceTracks(source, { signal });
  signal.throwIfAborted();
  const tracks = raw
    .filter((t) => isTrackUri(t.uri))
    .map(hydrateCandidate)
    .filter(Boolean);
  if (source === ANALYZED) for (const track of tracks) track.title = '';
  const note = raw.renderedOnly
    ? 'Visible rows only'
    : raw.capped
      ? `Loaded ${raw.length} of ${raw.total ?? 'a larger list'}`
      : '';
  return { tracks, note };
}
