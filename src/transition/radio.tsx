import { trackDb, onTrackUpdated } from '../data/trackCache.ts';
import { formatBpm } from '../music/format.ts';
import { fetchTrackDetails, listTrackSources } from '../spotify/contextTracks.ts';
import { isTrackUri, parseTrackId } from '../spotify/uri.ts';
import { openDrawer } from '../setbuilder/drawer.ts';
import { ReactKeyChip, TrackCoverThumb } from '../setbuilder/drawerParts.tsx';
import { findBridgeCandidates } from '../setbuilder/sequencer.ts';
import {
  cancelTransitionPreview,
  getTransitionPreviewState,
  isPreviewPlaybackUri,
  notify,
  previewTransition,
  queueTracks,
  subscribeTransitionPreview,
  transitionPreviewLabel,
} from '../setbuilder/spotifyActions.ts';
import { getReact } from '../ui/settings/controls.tsx';
import { describeTransition, rankTransitions, type Direction } from './recommendations.ts';
import {
  ANALYZED,
  CURRENT,
  RADIO,
  loadRadioPool,
  playingTrackUri,
  radioTrack,
  resolveTrack,
} from './sources.ts';

const PAGE = 10;
const small = 'crate-btn crate-btn--small';
const ghost = small + ' crate-btn--ghost';
type Drawer = ReturnType<typeof openDrawer>;

function usePlayingUri() {
  const { useState, useEffect } = getReact();
  const [uri, setUri] = useState(playingTrackUri);
  useEffect(() => {
    const player = Spicetify.Player;
    const changed = () => {
      const current = playingTrackUri();
      if (!current && getTransitionPreviewState().active) return;
      if (!current || !isPreviewPlaybackUri(current)) setUri(current);
    };
    player?.addEventListener?.('songchange', changed);
    return () => player?.removeEventListener?.('songchange', changed);
  }, []);
  return uri;
}

function useRadioTrack(uri: string | null, fallback?: any) {
  const { useState, useMemo, useEffect } = getReact();
  const [loaded, setLoaded] = useState<any>(null);
  const initial = useMemo(() => {
    if (!uri) return null;
    const track = radioTrack(uri, fallback);
    return { ...track, checking: !track.camelot || !track.tempo };
  }, [uri, fallback]);
  useEffect(() => {
    if (!uri) return;
    const controller = new AbortController();
    const { signal } = controller;
    if (!initial.camelot || !initial.tempo || initial.title === 'Untitled track') {
      resolveTrack(uri, signal)
        .then((track) => {
          if (!signal.aborted) setLoaded(track);
        })
        .catch(() => {
          if (!signal.aborted) setLoaded({ ...initial, checking: false });
        });
    } else setLoaded(initial);
    const unsubscribe = onTrackUpdated((id, record) => {
      if (id === initial.id && !signal.aborted) {
        setLoaded((previous) =>
          radioTrack(uri, { ...(previous?.uri === uri ? previous : initial), info: record }),
        );
      }
    });
    return () => {
      controller.abort();
      unsubscribe();
    };
  }, [initial]);
  return loaded?.uri === uri ? loaded : initial;
}

// Loading the chosen crate never blocks the verdict for the two tracks at the top.
function useRadioPool(source: string, seed: string) {
  const { useState, useEffect } = getReact();
  const [pool, setPool] = useState<{ tracks: any[]; note: string; error?: boolean } | null>(null);
  const [retry, setRetry] = useState(0);
  const radioSeed = source === RADIO ? seed : '';
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setPool(null);
    loadRadioPool(source, radioSeed, signal)
      .then((result) => {
        if (!signal.aborted) setPool(result);
      })
      .catch(() => {
        if (!signal.aborted)
          setPool({
            tracks: [],
            error: true,
            note:
              source === RADIO
                ? 'Spotify Song Radio is unavailable for this track. Try another source.'
                : 'Could not load this source. Try another list.',
          });
      });
    const unsubscribe = onTrackUpdated(() => setRetry((n) => n + 1));
    return () => {
      controller.abort();
      unsubscribe();
    };
  }, [source, radioSeed, retry]);
  return { pool, reload: () => setRetry((n) => n + 1) };
}

// Cached analysis records can lack names and covers. Fetch details for visible picks only.
function useTrackNames(tracks: any[]) {
  const { useEffect, useState, useRef } = getReact();
  const names = useRef(new Map<string, any>());
  const [, refresh] = useState(0);
  const wanted = tracks
    .filter((t) => t && !t.title)
    .map((t) => t.uri)
    .join(',');
  useEffect(() => {
    const missing = wanted.split(',').filter((uri) => uri && !names.current.has(uri));
    if (!missing.length) return;
    const controller = new AbortController();
    fetchTrackDetails(missing, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        for (const [uri, details] of result) names.current.set(uri, details);
        if (result.size) refresh((n) => n + 1);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [wanted]);
  return (t: any) => {
    const details = names.current.get(t.uri);
    if (details) return { ...t, ...details, duration_ms: details.duration_ms ?? t.duration_ms };
    return t;
  };
}

function trackTitle(track: any) {
  return track.title || 'Track …' + track.id.slice(-6);
}

function Song({ track, label }: { track: any; label?: string }) {
  const title = trackTitle(track);
  return (
    <div className="crate-radio__song">
      <TrackCoverThumb cover={track.cover} />
      <div className="crate-radio__name">
        {label && <span className="crate-radio__label">{label}</span>}
        <strong title={title}>{title}</strong>
        {track.artist && <span title={track.artist}>{track.artist}</span>}
      </div>
      <ReactKeyChip camelot={track.camelot} />
      <span className="crate-radio__bpm">{formatBpm(track.tempo) || 'BPM unknown'}</span>
    </div>
  );
}

function Fit({ fit }: { fit: ReturnType<typeof describeTransition> }) {
  return (
    <div className="crate-radio__fit">
      <strong data-verdict={fit.verdict}>{fit.verdict}</strong>
      <span>{fit.details}</span>
    </div>
  );
}

function QueueButton({ tracks, label = 'Queue' }: { tracks: any[]; label?: string }) {
  const { useState } = getReact();
  const [busy, setBusy] = useState(false);
  const titles = tracks.map(trackTitle).join(' → ');
  return (
    <button
      className={small}
      type="button"
      disabled={busy}
      title={'Add to queue · ' + titles}
      aria-label={label + ' · ' + titles}
      onClick={async () => {
        setBusy(true);
        try {
          if (await queueTracks(tracks.map((t) => t.uri))) notify('Queued ' + titles);
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? 'Queuing…' : label}
    </button>
  );
}

function withPoolDetails(track: any, pool: { tracks: any[] } | null) {
  if (!track || !pool) return track;
  const entry = pool.tracks.find((candidate) => candidate.uri === track.uri);
  if (!entry) return track;
  const fit = track.camelot && track.tempo > 0 ? track : entry;
  return {
    ...fit,
    cover: track.cover || entry.cover,
    artist: track.artist || entry.artist,
    title: track.title === 'Untitled track' ? entry.title : track.title,
    duration_ms: track.duration_ms ?? entry.duration_ms,
  };
}

function RadioApp({ uri, drawer }: { uri: string; drawer: Drawer }) {
  const { useState, useEffect, useMemo } = getReact();
  const playing = usePlayingUri();
  const [history, setHistory] = useState<any[]>([]);
  const selected = history.at(-1);
  const seed = selected?.uri ?? uri;
  const selectedTrack = useRadioTrack(seed, selected);
  const playingTrack = useRadioTrack(playing && playing !== seed ? playing : null);
  const [source, setSource] = useState(CURRENT);
  const [sources, setSources] = useState<{ uri: string; name: string }[]>([]);
  const [direction, setDirection] = useState<Direction>(playingTrack ? 'into' : 'after');
  const [limit, setLimit] = useState(PAGE);
  const [preview, setPreview] = useState(getTransitionPreviewState);
  const { pool, reload } = useRadioPool(source, seed);
  const anchor = useMemo(() => withPoolDetails(selectedTrack, pool), [selectedTrack, pool]);
  const now = useMemo(() => withPoolDetails(playingTrack, pool), [playingTrack, pool]);
  const direct = now ? describeTransition(now, anchor) : null;
  const ready = Boolean(anchor?.camelot && anchor?.tempo > 0);
  const results = useMemo(
    () => (ready && pool ? rankTransitions(anchor, pool.tracks, direction, playing) : []),
    [anchor, pool, direction, playing, ready],
  );
  const visible = results.slice(0, limit);
  const bridge = useMemo(
    () =>
      direct?.verdict === 'Clash' && pool
        ? findBridgeCandidates(now, anchor, pool.tracks, { limit: 1 })[0]
        : null,
    [now, anchor, pool, direct?.verdict],
  );
  const named = useTrackNames([bridge?.track, ...visible.map((row) => row.track)]);
  const via = bridge ? named(bridge.track) : null;

  useEffect(() => {
    listTrackSources({ signal: drawer.signal })
      .then((list) => {
        if (!drawer.signal.aborted) setSources(list.sources);
      })
      .catch(() => {});
    return subscribeTransitionPreview(setPreview);
  }, []);
  useEffect(() => {
    drawer.setSubtitle(playing === seed ? 'From Now Playing' : 'Find transitions');
    setLimit(PAGE);
  }, [seed, direction, source, playing]);
  const navigate = (next: any[]) => {
    cancelTransitionPreview();
    setHistory(next);
    drawer.bodyEl.scrollTop = 0;
    drawer.root.focus();
  };
  const hear = (from: any, to: any, label = 'Hear mix') => {
    const active = preview.active && preview.fromUri === from.uri && preview.toUri === to.uri;
    const pair = trackTitle(from) + ' → ' + trackTitle(to);
    return (
      <>
        <button
          type="button"
          aria-pressed={active}
          className={small + ' crate-btn--toggle'}
          aria-label={(active ? 'Cancel preview' : label) + ' · ' + pair}
          title={
            pair +
            ' · ' +
            (active
              ? 'Return to your music'
              : 'Preview with Spotify Mix, then return to your music')
          }
          onClick={() => previewTransition(from, to, { signal: drawer.signal })}
        >
          {active ? 'Cancel preview' : label}
        </button>
        {active && (
          <span className="crate-audition__mix-status" role="status">
            {transitionPreviewLabel(preview)}
          </span>
        )}
      </>
    );
  };

  return (
    <div className="crate-radio">
      {history.length > 0 && (
        <button className={ghost} type="button" onClick={() => navigate(history.slice(0, -1))}>
          ← Back
        </button>
      )}
      <section className="crate-radio__pair" aria-label="Selected transition">
        {now && <Song track={now} label="Now playing" />}
        {direct && (
          <div className="crate-radio__transition" aria-live="polite">
            <span aria-hidden="true">↓</span>
            <Fit fit={direct} />
          </div>
        )}
        <Song track={anchor} label={playing === seed ? 'Now playing' : 'Selected song'} />
        <div className="crate-radio__actions">
          {now && hear(now, anchor)}
          <QueueButton tracks={[anchor]} label="Queue song" />
        </div>
        {bridge && via && (
          <div className="crate-radio__bridge">
            <strong>Try a bridge</strong>
            <Song track={via} />
            <div>In · {bridge.left.summary}</div>
            <div>Out · {bridge.right.summary}</div>
            <div className="crate-radio__actions">
              {hear(now, via, 'Hear in')}
              {hear(via, anchor, 'Hear out')}
              <QueueButton tracks={[via, anchor]} label="Queue both" />
            </div>
          </div>
        )}
      </section>

      <div role="group" aria-label="Transition direction" className="crate-radio__directions">
        {(['into', 'after'] as const).map((value) => (
          <button
            type="button"
            key={value}
            className="crate-btn crate-btn--toggle"
            aria-pressed={direction === value}
            onClick={() => {
              cancelTransitionPreview();
              setDirection(value);
            }}
          >
            {value === 'into' ? 'Into this song' : 'After this song'}
          </button>
        ))}
      </div>
      <label className="crate-radio__source">
        Find in
        <select
          className="crate-field"
          value={source}
          onChange={(event) => {
            cancelTransitionPreview();
            setSource(event.currentTarget.value);
          }}
        >
          <option value={CURRENT}>This list</option>
          <option value={ANALYZED}>All analyzed tracks</option>
          <option value={RADIO}>Spotify Song Radio</option>
          {sources.length > 0 && (
            <optgroup label="My library">
              {sources.map((s) => (
                <option key={s.uri} value={s.uri}>
                  {s.name}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>
      <div role="status" className="crate-radio__status">
        {anchor?.checking && !ready
          ? 'Checking the selected song…'
          : !ready
            ? 'Key and BPM are needed to rank transitions. Check this song’s analysis.'
            : !pool
              ? 'Finding transitions…'
              : pool.error
                ? pool.note
                : [
                    results.length
                      ? `${results.length} match${results.length === 1 ? '' : 'es'}`
                      : 'No other matches. Try another source.',
                    pool.note,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
        {pool?.error && (
          <button type="button" className={small} onClick={reload}>
            Retry
          </button>
        )}
      </div>
      <ol className="crate-radio__list" aria-label="Suggested tracks">
        {visible.map(({ track: raw, fit }) => {
          const track = named(raw);
          return (
            <li key={track.uri} className="crate-radio__result">
              <Song track={track} />
              <Fit fit={fit} />
              <div className="crate-radio__actions">
                {direction === 'into' ? hear(track, anchor) : hear(anchor, track)}
                <QueueButton tracks={[track]} />
                <button
                  type="button"
                  className={ghost}
                  aria-label={'Explore transitions for ' + trackTitle(track)}
                  title={'Find transitions for ' + trackTitle(track)}
                  onClick={() => navigate([...history, track])}
                >
                  Explore →
                </button>
              </div>
            </li>
          );
        })}
      </ol>
      {limit < results.length && (
        <button type="button" className={small} onClick={() => setLimit((n) => n + PAGE)}>
          Show more
        </button>
      )}
    </div>
  );
}

export function openTransitionRadio(uri: string) {
  if (!isTrackUri(uri)) return;
  const dom = (globalThis as any).Spicetify?.ReactDOM;
  if (!dom?.createRoot && !dom?.render)
    return notify('Transition Radio requires Spotify ReactDOM', true);
  let root: any;
  const drawer = openDrawer({
    title: 'Transition Radio',
    subtitle: 'Find transitions',
    onClose: () => {
      cancelTransitionPreview();
      root?.unmount();
    },
  });
  drawer.footerEl.hidden = true;
  root = dom.createRoot
    ? dom.createRoot(drawer.bodyEl)
    : {
        render: (el) => dom.render(el, drawer.bodyEl),
        unmount: () => dom.unmountComponentAtNode?.(drawer.bodyEl),
      };
  root.render(<RadioApp uri={uri} drawer={drawer} />);
}

export function registerTransitionRadioMenu() {
  const label = 'Find transitions';
  const item = new Spicetify.ContextMenu.Item(
    label,
    (uris) => {
      if (uris?.length === 1) openTransitionRadio(uris[0]);
    },
    (uris) => {
      if (uris?.length !== 1 || !isTrackUri(uris[0])) return false;
      // No network, IndexedDB or tracklist scan on right-click.
      const playing = playingTrackUri();
      const from = playing && playing !== uris[0] && trackDb[parseTrackId(playing)!];
      const to = trackDb[parseTrackId(uris[0])!];
      item.name = from && to ? label + ' · ' + describeTransition(from, to).verdict : label;
      return true;
    },
    'radio',
  );
  item.register();
  return () => item.deregister?.();
}
