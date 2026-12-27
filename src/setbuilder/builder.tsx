import { CONFIG, DOWNLOAD_FORMAT_BY_ID, isBridgeConfigured, saveConfig } from '../config.ts';
import { onCacheCleared, trackDb } from '../data/trackCache.ts';
import { downloadTracks } from '../download/menu.ts';
import {
  cancelActiveDownloads,
  getDownloadProgress,
  setDownloadDrawerOpen,
  subscribeDownloadProgress,
} from '../download/progress.ts';
import { countLinked, exportCSV, exportM3U8, exportRekordboxXML } from './export.ts';
import { formatBpm, formatKeyLabel } from '../music/format.ts';
import { assessTransition } from '../music/mixing.ts';
import { normalizeCamelot } from '../music/theory.ts';
import { rerankTransitions, syncRekordboxXml } from '../spotify/bridge.ts';
import {
  fetchTrackDetails,
  getCachedSourceTracks,
  listTrackSources,
  loadContextTracks,
  loadSourceTracks,
  SOURCE_TRACK_CAP,
} from '../spotify/contextTracks.ts';
import { getTrackInfoBatch } from '../spotify/metadata.ts';
import { isTrackUri, parseTrackId } from '../spotify/uri.ts';
import { compactKeyLabel } from '../ui/chip.ts';
import { createDropdown, type DropdownOption } from '../ui/dropdown.ts';
import {
  ICON_ADD,
  ICON_FIT_CLASH,
  ICON_FIT_GOOD,
  ICON_FIT_OK,
  ICON_MIX,
  ICON_PLAY,
  ICON_SWAP,
} from '../ui/icons.ts';
import { ESCAPE_PRIORITY, pushEscapeHandler } from '../ui/overlays.ts';
import { getReact } from '../ui/settings/controls.tsx';
import { chipStyle } from '../ui/tokens.ts';
import { createArcGraph } from './arcGraph.ts';
import {
  BIAS_OPTIONS,
  createBuilderSession,
  formatPitchDelta,
  MAX_SUGGESTIONS,
  SUGGEST_FILTER_OPTIONS,
  type SuggestFilterId,
  UI_SUGGESTION_BATCH,
} from './builderSession.ts';
import {
  clearBuilderDraft,
  loadBuilderDraft,
  saveBuilderDraft,
  type BuilderDraft,
} from './drafts.ts';
import { openDrawer } from './drawer.ts';
import { attachRowDrag } from './rowDrag.ts';
import { estimateSetDurationMs } from './sequencer.ts';
import { openSetPlanner } from './setlist.ts';
import {
  buildTrackMetaMap,
  cancelTransitionPreview,
  exportLinkNote,
  getTransitionPreviewState,
  hydrateCandidate,
  isPreviewPlaybackUri,
  notify,
  nudgePreview,
  previewTrack,
  previewTransition,
  queueTracks,
  readDomTrackDetails,
  resolveExportLocations,
  saveAsNewPlaylist,
  setFileName,
  setlistText,
  subscribeTransitionPreview,
  triggerFileDownload,
  type TransitionPreviewState,
  unqueueTracks,
} from './spotifyActions.ts';

export {
  BIAS_OPTIONS,
  createBuilderSession,
  formatPitchDelta,
  MAX_SUGGESTIONS,
  SUGGEST_FILTER_OPTIONS,
  UI_SUGGESTION_BATCH,
};
export type { SuggestFilterId };

const THIS_LIST = 'this-list';

const FIT_ICON: Record<string, string> = {
  great: ICON_FIT_GOOD,
  ok: ICON_FIT_OK,
  clash: ICON_FIT_CLASH,
};

interface LoadedSourceEntry {
  candidates: any[];
  note: string;
}

// Persistent external crate metadata across drawer opens (stays in sync with contextTracks' sourceCache).
const knownWarmSourceUris = new Set<string>();
const savedSourceNotes = new Map<string, string>();
let savedCombinedExternalUris: string[] = [];

export function clearBuilderSourceState() {
  knownWarmSourceUris.clear();
  savedSourceNotes.clear();
  savedCombinedExternalUris = [];
}

onCacheCleared(clearBuilderSourceState);

function count(n: number): string {
  return Number(n).toLocaleString('en-US');
}

function formatDurationShort(ms?: number | null): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return '';
  const totalSec = Math.round(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function anchorFor(uri: string, candidates: any[]) {
  return candidates.find((candidate) => candidate.uri === uri) ?? null;
}

function mergeSourcePools(
  poolUris: readonly string[],
  loadedMap: ReadonlyMap<string, LoadedSourceEntry>,
): any[] {
  const seen = new Set<string>();
  const combined: any[] = [];
  for (const uri of poolUris) {
    const entry = loadedMap.get(uri);
    if (!entry) continue;
    for (const candidate of entry.candidates) {
      if (!candidate?.uri || seen.has(candidate.uri)) continue;
      seen.add(candidate.uri);
      combined.push(candidate);
    }
  }
  return combined;
}

function summarizeSourceLoad(rawTracks: any, candidates: any[]): string {
  const parts: string[] = [];
  if (rawTracks?.capped) {
    parts.push(
      `Only the ${count(rawTracks.length)} most recently added of ${count(rawTracks.total)} tracks are loaded.`,
    );
  }
  const unkeyed = (rawTracks?.length ?? 0) - candidates.length;
  if (unkeyed > 0) {
    parts.push(
      `${count(unkeyed)} track${unkeyed === 1 ? ' has' : 's have'} no key or BPM and cannot be suggested.`,
    );
  }
  return parts.join(' ');
}

function hydrateWarmExternalSources(intoMap: Map<string, LoadedSourceEntry>) {
  const stillWarm: string[] = [];
  for (const uri of Array.from(knownWarmSourceUris)) {
    const cached = getCachedSourceTracks(uri);
    if (!cached) {
      knownWarmSourceUris.delete(uri);
      savedSourceNotes.delete(uri);
      continue;
    }
    const candidates = cached.map(hydrateCandidate).filter(Boolean);
    const note = savedSourceNotes.get(uri) ?? summarizeSourceLoad(cached, candidates);
    intoMap.set(uri, { candidates, note });
    stillWarm.push(uri);
  }
  savedCombinedExternalUris = savedCombinedExternalUris.filter((u) => stillWarm.includes(u));
}

function ReactKeyChip({ camelot }: { camelot?: string | null }) {
  const code = normalizeCamelot(camelot) || '';
  const colorCode = CONFIG.camelot ? code : '';
  const style = chipStyle(colorCode);
  const variant = CONFIG.chipStyle || 'filled';
  const classes = ['crate-chip', `crate-chip--${variant}`, style ? '' : 'crate-chip--muted']
    .filter(Boolean)
    .join(' ');
  const cssVars = style
    ? ({
        '--crate-chip-hue': style.fill,
        '--crate-chip-ink': style.ink,
        '--crate-chip-tint': style.tint,
        '--crate-chip-edge': style.edge,
      } as any)
    : undefined;

  return (
    <span className={classes} style={cssVars}>
      {compactKeyLabel(code)}
    </span>
  );
}

function BuilderArcGraph({
  trail,
  onSelectTrack,
}: {
  trail: any[];
  onSelectTrack: (track: any) => void;
}) {
  const { useEffect, useRef } = getReact();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const onSelectRef = useRef(onSelectTrack);
  onSelectRef.current = onSelectTrack;

  const signature = trail
    .map((t) => `${t.uri}:${t.camelot}:${t.tempo}:${t.energy ?? ''}`)
    .join('|');

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    host.textContent = '';
    if (trail.length < 2) return;
    const seams = trail.slice(1).map((t, idx) => assessTransition(trail[idx], t));
    const graph = createArcGraph(trail, seams, {
      onSelectTrack: (t) => onSelectRef.current(t),
    });
    if (graph) host.appendChild(graph);
  }, [signature, trail.length]);

  if (trail.length < 2) return null;
  return <div ref={hostRef} className="crate-builder__arc-host" />;
}

function SourceDropdownHost({
  options,
  value,
  onChange,
  signal,
}: {
  options: DropdownOption[];
  value: string;
  onChange: (nextUri: string) => void;
  signal: AbortSignal;
}) {
  const { useEffect, useRef } = getReact();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<any>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const valueRef = useRef(value);
  valueRef.current = value;

  const optionsSig = options.map((o) => `${o.value}\u0000${o.label}`).join('\u0001');

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    host.textContent = '';
    const trigger = createDropdown({
      id: 'crate-source-select',
      focusKey: 'source',
      ariaLabel: 'Suggest from',
      options,
      value: valueRef.current,
      searchPlaceholder: 'Search playlists…',
      onChange: (nextUri) => onChangeRef.current(nextUri),
      signal,
    });
    triggerRef.current = trigger;
    host.appendChild(trigger);
    return () => {
      triggerRef.current = null;
    };
  }, [signal]);

  useEffect(() => {
    if (triggerRef.current?.updateOptions) {
      triggerRef.current.updateOptions(options, value);
    } else if (triggerRef.current && triggerRef.current.value !== value) {
      triggerRef.current.value = value;
    }
  }, [optionsSig, value]);

  return <div ref={hostRef} className="crate-builder__source" />;
}

function PreviewIconButton({
  uri,
  trackTitle,
  durationMs,
  previewAtDrop,
}: {
  uri: string;
  trackTitle?: string;
  durationMs?: number | null;
  previewAtDrop: boolean;
}) {
  return (
    <button
      type="button"
      className="crate-btn crate-btn--ghost crate-btn--icon"
      data-crate-focus={`preview:${uri}`}
      title={
        previewAtDrop
          ? 'Preview from drop (Shift+click for 0:00)'
          : 'Preview (Shift+click for drop)'
      }
      aria-label={trackTitle ? `Preview ${trackTitle}` : 'Preview'}
      onClick={(event) => {
        event.stopPropagation();
        const useDrop = event.shiftKey ? !CONFIG.previewAtDrop : Boolean(CONFIG.previewAtDrop);
        previewTrack(uri, { atDrop: useDrop, durationMs: durationMs ?? null });
      }}
      dangerouslySetInnerHTML={{ __html: ICON_PLAY }}
    />
  );
}

function SuggestionRow({
  candidate,
  smartScore,
  swapArmed,
  previewAtDrop,
  transitionState,
  onHearMix,
  onAddOrSwap,
}: {
  candidate: any;
  smartScore?: any;
  swapArmed: boolean;
  previewAtDrop: boolean;
  transitionState: TransitionPreviewState;
  onHearMix: (candidate: any) => void;
  onAddOrSwap: (candidate: any) => void;
}) {
  const pitch = String(candidate.pitch || '');
  const factor = /\((half|double)-time\)$/.exec(pitch);
  const rawMove = String(candidate.move || '');
  const shortMove = rawMove.replace(/^semitone boost \(\+7\)$/i, '+7 boost');
  const dropTag = smartScore && Number(smartScore.drop_swap_prob) >= 0.75 ? ' · Drop swap' : '';
  const moveLabel = `${factor ? `${shortMove} · ${factor[1]}-time` : shortMove}${dropTag}`;
  const fullMoveLabel = `${factor ? `${rawMove} · ${factor[1]}-time` : rawMove}${dropTag}`;
  const cleanPitch = factor ? pitch.slice(0, factor.index).trim() : pitch;

  const hasEnergy = typeof candidate.energy === 'number' && Number.isFinite(candidate.energy);
  const durationLabel = formatDurationShort(candidate.duration_ms);
  const isMixActive = Boolean(transitionState.active && transitionState.toUri === candidate.uri);

  return (
    <div className="crate-drawer__row crate-suggest">
      <div className="crate-picker__title">
        <ReactKeyChip camelot={candidate.camelot} />
        <span className="crate-track">
          <span className="crate-track__title" title={candidate.title}>
            {candidate.title}
          </span>
          <span className="crate-track__sub">
            <span className="crate-suggest__move" title={fullMoveLabel}>
              <span
                className={`crate-suggest__fit crate-suggest__fit--${candidate.level}`}
                dangerouslySetInnerHTML={{ __html: FIT_ICON[candidate.level] || ICON_FIT_OK }}
              />
              <span>{moveLabel}</span>
            </span>
            {candidate.nextFit ? (
              <span
                className={`crate-suggest__bridge crate-suggest__bridge--${candidate.nextFit.level}`}
                title={`Next seam into ${candidate.nextFit.targetCamelot}: ${candidate.nextFit.move}`}
              >
                {`→ ${candidate.nextFit.targetCamelot}`}
              </span>
            ) : null}
            {candidate.artist ? (
              <span className="crate-track__artist" title={candidate.artist}>
                {candidate.artist}
              </span>
            ) : null}
          </span>
        </span>
      </div>

      <div className="crate-suggest__stats">
        <span className="crate-suggest__bpm">
          {formatBpm(candidate.tempo)}
          {cleanPitch ? (
            <span className="crate-suggest__pitch-inline">{` ${cleanPitch}`}</span>
          ) : (
            ''
          )}
        </span>
        <span className="crate-suggest__substats">
          {hasEnergy ? (
            <span
              className="crate-suggest__energy"
              title={`Energy ${Math.round(candidate.energy)} of 100`}
            >
              {`E ${Math.round(candidate.energy)}`}
            </span>
          ) : null}
          {durationLabel ? (
            <span className="crate-suggest__dur" title={`Duration ${durationLabel}`}>
              {durationLabel}
            </span>
          ) : null}
          {typeof candidate.onwardCount === 'number' ? (
            <span
              className={`crate-suggest__next${candidate.isDeadEnd ? ' crate-suggest__next--dead' : ''}`}
              title={
                candidate.isDeadEnd
                  ? '0 clean onward mixes in active pool (dead-end risk)'
                  : `${candidate.onwardCount} clean onward mixes in active pool`
              }
            >
              {`${candidate.onwardCount} next`}
            </span>
          ) : null}
        </span>
      </div>

      <div className="crate-drawer__actions">
        <button
          type="button"
          className={`crate-btn crate-btn--ghost crate-btn--icon crate-suggest__mix${isMixActive ? ' crate-suggest__mix--active' : ''}`}
          data-crate-focus={`mix:${candidate.uri}`}
          aria-pressed={isMixActive}
          title={
            isMixActive
              ? 'Stop transition preview'
              : 'Hear mix: play anchor outro (~8s) into this track’s drop'
          }
          aria-label={
            isMixActive
              ? `Stop mix preview into ${candidate.title}`
              : `Hear mix into ${candidate.title}`
          }
          onClick={(event) => {
            event.stopPropagation();
            onHearMix(candidate);
          }}
        >
          <span
            className="crate-suggest__mix-icon"
            dangerouslySetInnerHTML={{ __html: ICON_MIX }}
          />
        </button>

        <PreviewIconButton
          uri={candidate.uri}
          trackTitle={candidate.title}
          durationMs={candidate.duration_ms}
          previewAtDrop={previewAtDrop}
        />

        <button
          type="button"
          className="crate-btn crate-btn--ghost crate-btn--icon crate-suggest__add"
          data-crate-focus={`add:${candidate.uri}`}
          title={swapArmed ? 'Replace selected track in set' : 'Add to set'}
          aria-label={
            swapArmed
              ? `Replace selected track with ${candidate.title}`
              : `Add ${candidate.title} to the set`
          }
          onClick={(event) => {
            event.stopPropagation();
            onAddOrSwap(candidate);
          }}
          dangerouslySetInnerHTML={{ __html: swapArmed ? ICON_SWAP : ICON_ADD }}
        />
      </div>
    </div>
  );
}

function BuilderFooter({
  trail,
  dlProgress,
  downloading,
  onStartDownload,
}: {
  trail: any[];
  dlProgress: any;
  downloading: boolean;
  onStartDownload: () => void;
}) {
  const { useState } = getReact();
  const [saving, setSaving] = useState(false);
  const [queuing, setQueuing] = useState(false);
  const [customName, setCustomName] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');

  const defaultName = `Diaton Set (${trail[0]?.title || 'Mix'})`;
  const setName = (customName !== null ? customName.trim() : '') || defaultName;
  const bridgeReady = isBridgeConfigured();
  const dlActive = Boolean(dlProgress?.active || downloading);
  const fmtShort = DOWNLOAD_FORMAT_BY_ID[CONFIG.downloadFormat]?.shortLabel || 'FLAC';

  const runFileExport = async (
    format: 'm3u8' | 'xml',
    build: (order: any[], locations: any) => string,
    mimeType: string,
  ) => {
    if (exportBusy) return;
    setExportBusy(format);
    try {
      const locations = await resolveExportLocations(trail);
      triggerFileDownload(build(trail, locations), setFileName(setName, format), mimeType);
      const note = exportLinkNote(format, countLinked(trail, locations), trail.length);
      if (note) notify(note);
    } finally {
      setExportBusy(null);
    }
  };

  return (
    <div className="crate-plan__foot">
      {dlProgress?.active ? (
        <div className="crate-plan__dl-status" role="status" aria-live="polite">
          <div className="crate-plan__dl-body">
            <span className="crate-plan__dl-counts">
              {`Downloading ${Math.min(dlProgress.done + 1, Math.max(1, dlProgress.total))} of ${dlProgress.total} (${dlProgress.remaining} left)`}
            </span>
            <span className="crate-plan__dl-detail">
              {dlProgress.currentTitle
                ? `${dlProgress.stage} · ${dlProgress.currentTitle}`
                : dlProgress.stage}
            </span>
          </div>
          <button
            type="button"
            className="crate-btn crate-btn--ghost crate-btn--small"
            data-crate-focus="download-cancel"
            onClick={() => cancelActiveDownloads()}
          >
            Cancel
          </button>
        </div>
      ) : null}

      <div className="crate-builder__foot-name">
        <input
          type="text"
          className="crate-field crate-builder__name-input"
          aria-label="Playlist name"
          data-crate-focus="playlist-name"
          placeholder={defaultName}
          value={customName ?? defaultName}
          onChange={(event: any) => setCustomName(event.target.value)}
        />
      </div>

      <div className="crate-drawer__actions">
        <button
          type="button"
          className="crate-btn crate-btn--primary"
          data-crate-focus="save"
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            try {
              await saveAsNewPlaylist(
                setName,
                trail.map((t) => t.uri),
              );
            } finally {
              setSaving(false);
            }
          }}
        >
          Save as new playlist
        </button>

        <button
          type="button"
          className="crate-btn"
          data-crate-focus="queue-set"
          disabled={queuing || trail.length === 0}
          onClick={async () => {
            setQueuing(true);
            try {
              const ok = await queueTracks(trail.map((t) => t.uri));
              if (ok) {
                notify(`Queued ${trail.length} track${trail.length === 1 ? '' : 's'} in Spotify`);
              }
            } finally {
              setQueuing(false);
            }
          }}
        >
          Queue set
        </button>

        {trail.length >= 2 ? (
          <button
            type="button"
            className="crate-btn crate-btn--ghost"
            data-crate-focus="open-planner"
            onClick={() => {
              void openSetPlanner(trail.map((t) => t.uri));
            }}
          >
            Refine in Planner
          </button>
        ) : null}

        {bridgeReady ? (
          <button
            type="button"
            className="crate-btn"
            data-crate-focus="download"
            disabled={dlActive}
            onClick={onStartDownload}
          >
            {dlActive ? 'Downloading…' : `Download (${fmtShort})`}
          </button>
        ) : null}
      </div>

      <div className="crate-drawer__actions">
        <button
          type="button"
          className="crate-btn crate-btn--ghost crate-btn--small"
          data-crate-focus="export:m3u8"
          disabled={exportBusy === 'm3u8'}
          onClick={() =>
            void runFileExport(
              'm3u8',
              (order, locations) => exportM3U8(order, { title: setName, locations }),
              'audio/x-mpegurl;charset=utf-8',
            )
          }
        >
          M3U8
        </button>

        <button
          type="button"
          className="crate-btn crate-btn--ghost crate-btn--small"
          data-crate-focus="export:xml"
          disabled={exportBusy === 'xml'}
          onClick={() =>
            void runFileExport(
              'xml',
              (order, locations) => exportRekordboxXML(order, { playlistName: setName, locations }),
              'application/xml;charset=utf-8',
            )
          }
        >
          Rekordbox XML
        </button>

        <button
          type="button"
          className="crate-btn crate-btn--ghost crate-btn--small"
          data-crate-focus="export:csv"
          onClick={() => {
            triggerFileDownload(
              exportCSV(trail),
              setFileName(setName, 'csv'),
              'text/csv;charset=utf-8',
            );
          }}
        >
          CSV
        </button>

        <button
          type="button"
          className="crate-btn crate-btn--ghost crate-btn--small"
          data-crate-focus="export:text"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(setlistText(trail));
              setCopyStatus('copied');
              const timer = setTimeout(() => setCopyStatus('idle'), 1500);
              (timer as any)?.unref?.();
            } catch {
              setCopyStatus('failed');
              const timer = setTimeout(() => setCopyStatus('idle'), 2000);
              (timer as any)?.unref?.();
            }
          }}
        >
          {copyStatus === 'copied'
            ? 'Copied'
            : copyStatus === 'failed'
              ? 'Copy failed'
              : 'Copy text'}
        </button>

        {bridgeReady ? (
          <button
            type="button"
            className="crate-btn crate-btn--ghost crate-btn--small"
            data-crate-focus="export:rb-sync"
            disabled={exportBusy === 'rb-sync'}
            onClick={async () => {
              if (exportBusy) return;
              setExportBusy('rb-sync');
              try {
                const locations = await resolveExportLocations(trail);
                const xml = exportRekordboxXML(trail, { playlistName: setName, locations });
                const res = await syncRekordboxXml(xml, setName);
                const linked = countLinked(trail, locations);
                notify(
                  `Synced ${trail.length} tracks (${linked} linked) to ${res?.path || 'rekordbox.xml'}`,
                );
              } catch (err: any) {
                notify(`Could not sync to Rekordbox: ${err?.message || err}`, true);
              } finally {
                setExportBusy(null);
              }
            }}
          >
            Sync to Rekordbox
          </button>
        ) : null}
      </div>
    </div>
  );
}

interface LoadJob {
  uri: string;
  combine: boolean;
  controller: AbortController;
  done: number;
  total: number;
}

function SetBuilderApp({
  anchor,
  anchorUri,
  initialCandidates,
  drawer,
  footRoot,
}: {
  anchor: any;
  anchorUri: string;
  initialCandidates: any[];
  drawer: ReturnType<typeof openDrawer>;
  footRoot: any;
}) {
  const { useEffect, useMemo, useRef, useState } = getReact();

  const initialState = useMemo(() => {
    const map = new Map<string, LoadedSourceEntry>([
      [THIS_LIST, { candidates: initialCandidates, note: '' }],
    ]);
    hydrateWarmExternalSources(map);
    const warmPool = [
      THIS_LIST,
      ...savedCombinedExternalUris.filter((uri) => map.has(uri) && uri !== THIS_LIST),
    ];
    const s = createBuilderSession(anchor, mergeSourcePools(warmPool, map), {
      maxSuggestions: UI_SUGGESTION_BATCH,
    });
    return { map, warmPool, session: s };
  }, []);

  const session = initialState.session;
  const loadedRef = useRef<Map<string, LoadedSourceEntry>>(initialState.map);
  const queuedByAddRef = useRef<Map<string, Promise<boolean>>>(new Map());
  const loadRef = useRef<LoadJob | null>(null);
  const suppressRowClickRef = useRef(false);
  const pendingFocusKeyRef = useRef<string | null>(null);
  const focusInsideDrawerRef = useRef(false);

  const [, setRevision] = useState(0);
  const bump = () => setRevision((n) => n + 1);

  const [listed, setListed] = useState<{
    sources: Array<{ uri: string; name: string }>;
    liked: boolean;
    playlists: boolean;
  }>({ sources: [], liked: true, playlists: true });

  const [poolUris, setPoolUris] = useState<string[]>(initialState.warmPool);
  const [activeSource, setActiveSource] = useState<string>(THIS_LIST);
  const [chosenSource, setChosenSource] = useState<string>(THIS_LIST);
  const [sourceNote, setSourceNote] = useState<string>('');
  const [loadSnap, setLoadSnap] = useState<{ uri: string; done: number; total: number } | null>(
    null,
  );

  const [filterQuery, setFilterQuery] = useState('');
  const [swapIndex, setSwapIndex] = useState<number | null>(null);
  const [followNowPlaying, setFollowNowPlaying] = useState(false);
  const [previewAtDrop, setPreviewAtDrop] = useState(() => Boolean(CONFIG.previewAtDrop));
  const [pendingDraft, setPendingDraft] = useState<BuilderDraft | null>(null);
  const [draftRestoring, setDraftRestoring] = useState(false);
  const [dlProgress, setDlProgress] = useState(() => getDownloadProgress());
  const [downloading, setDownloading] = useState(false);
  const [smartRanking, setSmartRanking] = useState(false);
  const [smartScoresByAnchor, setSmartScoresByAnchor] = useState<
    Record<string, Record<string, any>>
  >({});
  const [transitionState, setTransitionState] = useState<TransitionPreviewState>(() =>
    getTransitionPreviewState(),
  );

  const filterInputRef = useRef<HTMLInputElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const trailRowRefs = useRef<Array<HTMLDivElement | null>>([]);

  const cancelLoad = () => {
    const active = loadRef.current;
    if (!active) return;
    loadRef.current = null;
    active.controller.abort(new DOMException('Source load cancelled', 'AbortError'));
    setLoadSnap(null);
  };

  useEffect(() => {
    const onAbort = () => {
      cancelLoad();
      cancelTransitionPreview();
    };
    drawer.signal.addEventListener?.('abort', onAbort);
    return () => {
      drawer.signal.removeEventListener?.('abort', onAbort);
      cancelLoad();
      cancelTransitionPreview();
    };
  }, [drawer.signal]);

  // Track whether focus was inside the drawer before interactions so unmounted/disabled buttons
  // return focus to `drawer.root` rather than dropping onto `document.body`.
  useEffect(() => {
    const root = drawer.root;
    const onFocusIn = () => {
      focusInsideDrawerRef.current = true;
    };
    const onFocusOut = (ev: FocusEvent) => {
      const next = ev.relatedTarget as Node | null;
      if (next && !root.contains(next)) {
        focusInsideDrawerRef.current = false;
      }
    };
    root.addEventListener?.('focusin', onFocusIn);
    root.addEventListener?.('focusout', onFocusOut as any);
    return () => {
      root.removeEventListener?.('focusin', onFocusIn);
      root.removeEventListener?.('focusout', onFocusOut as any);
    };
  }, [drawer.root]);

  useEffect(() => {
    if (pendingFocusKeyRef.current) {
      const key = pendingFocusKeyRef.current;
      pendingFocusKeyRef.current = null;
      const target = Array.from(
        drawer.root.querySelectorAll<HTMLElement>('[data-crate-focus]'),
      ).find((node) => node.dataset?.crateFocus === key && !(node as any).disabled);
      if (target) {
        target.focus();
        return;
      }
    }
    if (!focusInsideDrawerRef.current) return;
    const activeEl = typeof document !== 'undefined' ? (document.activeElement as any) : null;
    if (
      !activeEl ||
      activeEl === document.body ||
      !drawer.root.contains(activeEl) ||
      activeEl.disabled
    ) {
      drawer.root.focus?.();
    }
  });

  // Subscribe to download progress, transition preview state, and global config updates.
  useEffect(() => {
    const unsubDl = subscribeDownloadProgress((snap) => {
      if (!drawer.signal.aborted) setDlProgress(snap);
    });
    const unsubTx = subscribeTransitionPreview((snap) => {
      if (!drawer.signal.aborted) setTransitionState(snap);
    });
    const onCfg = () => {
      setPreviewAtDrop(Boolean(CONFIG.previewAtDrop));
      bump();
    };
    document.addEventListener('crate-config-changed', onCfg);
    return () => {
      unsubDl();
      unsubTx();
      document.removeEventListener('crate-config-changed', onCfg);
    };
  }, [drawer.signal]);

  // Discover user playlists + saved builder draft asynchronously after initial paint.
  useEffect(() => {
    listTrackSources({ signal: drawer.signal })
      .then((res) => {
        if (!drawer.signal.aborted) setListed(res);
      })
      .catch(() => {});

    loadBuilderDraft()
      .then((draft) => {
        if (!drawer.signal.aborted && draft && session.getPicked().length <= 1) {
          setPendingDraft(draft);
        }
      })
      .catch(() => {});
  }, [drawer.signal]);

  const sourceName = (uri: string) =>
    uri === THIS_LIST
      ? 'this list'
      : listed.sources.find((s) => s.uri === uri)?.name || 'that source';

  const applyPool = (nextUris: string[], nextPrimary?: string, explicitNote?: string) => {
    const deduped = Array.from(new Set(nextUris.filter((u) => loadedRef.current.has(u))));
    const finalUris = deduped.length > 0 ? deduped : [THIS_LIST];
    const primary =
      nextPrimary && finalUris.includes(nextPrimary)
        ? nextPrimary
        : finalUris[finalUris.length - 1];
    setPoolUris(finalUris);
    setActiveSource(primary);
    setChosenSource(primary);
    const externalCombined = finalUris.length > 1 ? finalUris.filter((u) => u !== THIS_LIST) : [];
    savedCombinedExternalUris = externalCombined;
    session.setPool(mergeSourcePools(finalUris, loadedRef.current));
    if (explicitNote !== undefined) {
      setSourceNote(explicitNote);
    } else if (finalUris.length === 1) {
      setSourceNote(loadedRef.current.get(finalUris[0])?.note || '');
    } else {
      const notes = finalUris
        .map((u) => loadedRef.current.get(u)?.note)
        .filter(Boolean)
        .join(' ');
      setSourceNote(notes);
    }
    bump();
  };

  const persistCurrentDraft = (urisForPool = poolUris) => {
    const trail = session.getPicked();
    void saveBuilderDraft({
      anchorUri: trail[0]?.uri || anchorUri,
      pickedUris: trail.map((t) => t.uri),
      bias: session.getBias(),
      sourceUris: urisForPool,
    });
  };

  // Follow Now Playing live DJ co-pilot mode.
  const syncNowPlayingUri = async (uri: string) => {
    if (!uri || !isTrackUri(uri) || drawer.signal.aborted) return;
    const current = session.currentAnchor();
    if (current?.uri === uri) return;

    const existingPicked = session.getPicked().find((t) => t.uri === uri);
    if (existingPicked) {
      session.setBranchAnchor(uri);
      bump();
      return;
    }

    let candidate = session.getPool().find((t) => t.uri === uri) ?? null;
    if (!candidate) {
      const id = parseTrackId(uri);
      if (id && !trackDb[id]) {
        await getTrackInfoBatch([id]).catch(() => {});
      }
      if (drawer.signal.aborted) return;
      let details = readDomTrackDetails(uri);
      if (!details?.title || details.title.startsWith('spotify:track:')) {
        const fetched = await fetchTrackDetails([uri], { signal: drawer.signal }).catch(
          () => new Map(),
        );
        if (drawer.signal.aborted) return;
        const hit = fetched.get(uri);
        if (hit) details = hit;
      }
      candidate = hydrateCandidate({
        uri,
        id: id || '',
        title: details?.title || 'Now Playing',
        artist: details?.artist || '',
        album: details?.album || '',
        duration_ms: details?.duration_ms ?? null,
      });
    }

    if (!candidate || drawer.signal.aborted) return;

    setSwapIndex(null);
    if (session.getPicked().length <= 1) {
      session.replaceAt(0, candidate);
    } else {
      session.setBranchAnchor(null);
      session.pick(candidate);
      persistCurrentDraft();
    }
    bump();
  };

  useEffect(() => {
    if (!followNowPlaying) return;
    const liveUri = (globalThis as any).Spicetify?.Player?.data?.item?.uri;
    if (liveUri) void syncNowPlayingUri(liveUri);

    const player = (globalThis as any).Spicetify?.Player;
    const onSongChange = () => {
      const nextUri = player?.data?.item?.uri;
      if (!nextUri || isPreviewPlaybackUri(nextUri)) return;
      void syncNowPlayingUri(nextUri);
    };
    player?.addEventListener?.('songchange', onSongChange);
    return () => {
      player?.removeEventListener?.('songchange', onSongChange);
    };
  }, [followNowPlaying]);

  const loadSource = async (uri: string, { combine = false }: { combine?: boolean } = {}) => {
    cancelLoad();
    const controller = new AbortController();
    const mine: LoadJob = { uri, combine, controller, done: 0, total: 0 };
    loadRef.current = mine;
    setSourceNote('');
    setLoadSnap({ uri, done: 0, total: 0 });

    let sourceTracks: any;
    try {
      sourceTracks = await loadSourceTracks(uri, {
        signal: controller.signal,
        onProgress: ({ done, total }: any) => {
          if (loadRef.current !== mine || controller.signal.aborted) return;
          mine.done = done;
          mine.total = total;
          setLoadSnap({ uri, done, total });
        },
      });
    } catch (error: any) {
      if (loadRef.current !== mine || controller.signal.aborted) return;
      loadRef.current = null;
      setLoadSnap(null);
      setChosenSource(activeSource);
      setSourceNote(
        `Could not load ${sourceName(uri)}: ${error?.message || 'unknown error'}. Still suggesting from ${sourceName(activeSource)}.`,
      );
      return;
    }

    if (loadRef.current !== mine || controller.signal.aborted) return;
    loadRef.current = null;
    setLoadSnap(null);

    const candidates = sourceTracks.map(hydrateCandidate).filter(Boolean);
    const note = summarizeSourceLoad(sourceTracks, candidates);
    loadedRef.current.set(uri, { candidates, note });
    if (uri !== THIS_LIST) {
      knownWarmSourceUris.add(uri);
      savedSourceNotes.set(uri, note);
    }

    const nextPool = combine ? [...poolUris, uri] : [uri];
    applyPool(nextPool, uri, combine ? undefined : note);
    persistCurrentDraft(nextPool);
  };

  const chooseSource = (uri: string) => {
    cancelLoad();
    setChosenSource(uri);
    if (loadedRef.current.has(uri)) {
      if (poolUris.length <= 1) {
        applyPool([uri], uri);
      }
    } else {
      setSourceNote('');
    }
  };

  const togglePoolSource = (uri: string) => {
    if (!loadedRef.current.has(uri)) return;
    const isIncluded = poolUris.includes(uri);
    if (isIncluded) {
      if (poolUris.length <= 1) return;
      const next = poolUris.filter((u) => u !== uri);
      applyPool(next, activeSource === uri ? next[next.length - 1] : activeSource);
      persistCurrentDraft(next);
    } else {
      const next = [...poolUris, uri];
      applyPool(next, uri);
      persistCurrentDraft(next);
    }
  };

  const handleAddOrSwap = async (candidate: any) => {
    if (swapIndex !== null) {
      const replaced = session.replaceAt(swapIndex, candidate);
      if (!replaced) return;
      setSwapIndex(null);
      setPendingDraft(null);
      persistCurrentDraft();
      bump();
      return;
    }

    const wasTail = !session.isBranching();
    if (!session.pick(candidate)) return;
    setPendingDraft(null);
    persistCurrentDraft();
    bump();

    // Queue immediately in Spotify when appending at the tail (keeping live playback uninterrupted).
    if (wasTail) {
      const queued = queueTracks([candidate.uri]);
      queuedByAddRef.current.set(candidate.uri, queued);
      await queued;
    }
  };

  const handleUndo = async () => {
    const undone = session.undo();
    if (!undone) return;
    setSwapIndex(null);
    persistCurrentDraft();
    bump();
    const uriToUnqueue = undone._unqueuedUri || null;
    const queued = uriToUnqueue ? queuedByAddRef.current.get(uriToUnqueue) : null;
    if (uriToUnqueue) queuedByAddRef.current.delete(uriToUnqueue);
    if (queued && (await queued)) {
      await unqueueTracks([uriToUnqueue]);
    }
  };

  const handleRemoveAt = async (idx: number) => {
    const removed = session.removeAt(idx);
    if (!removed) return;
    if (swapIndex === idx) setSwapIndex(null);
    else if (swapIndex !== null && idx < swapIndex) setSwapIndex(swapIndex - 1);
    persistCurrentDraft();
    bump();
    const queued = queuedByAddRef.current.get(removed.uri);
    queuedByAddRef.current.delete(removed.uri);
    if (queued && (await queued)) {
      await unqueueTracks([removed.uri]);
    }
  };

  const handleMoveTrail = (fromIdx: number, toIdx: number, focusUri?: string) => {
    if (!session.move(fromIdx, toIdx)) return;
    setSwapIndex(null);
    if (focusUri) pendingFocusKeyRef.current = `row:${focusUri}`;
    persistCurrentDraft();
    bump();
  };

  const handleMoveTrailBy = (uri: string, delta: number) => {
    const nextIdx = session.moveBy(uri, delta);
    if (nextIdx < 0) return;
    setSwapIndex(null);
    pendingFocusKeyRef.current = `row:${uri}`;
    persistCurrentDraft();
    bump();
  };

  const trail = session.getPicked();
  const anchorIdx = session.getAnchorIndex();
  const current = session.currentAnchor();
  const isBranching = session.isBranching();
  const activeFilters = session.getFilters();
  const suggestions = session.suggestions(filterQuery);
  const totalUnpicked = session.unpickedCount();
  const totalMatching = session.suggestionCount(filterQuery);
  const remainingMore = Math.max(0, totalMatching - suggestions.length);
  const hasFilterOrPills = Boolean(filterQuery.trim() || activeFilters.length > 0);

  // Sync drawer subtitle whenever active anchor or display settings change.
  const keyLabel = current
    ? formatKeyLabel(current.key, current.mode, {
        showKey: CONFIG.key,
        showCamelot: CONFIG.camelot || !CONFIG.key,
      })
    : '';
  const bpmLabel = current ? formatBpm(current.tempo) : '';
  const branchTag = isBranching ? ` (inserting after #${anchorIdx + 1})` : '';
  const subtitleText = current
    ? `From ${current.title}${keyLabel ? ` · ${keyLabel}` : ''}${bpmLabel ? ` · ${bpmLabel}` : ''}${branchTag}`
    : 'No key data yet';

  useEffect(() => {
    drawer.setSubtitle(subtitleText);
  }, [subtitleText]);

  // Inner Escape layer: cancel armed swap or clear focused suggestion search before closing drawer.
  const swapIndexRef = useRef(swapIndex);
  swapIndexRef.current = swapIndex;
  const filterQueryRef = useRef(filterQuery);
  filterQueryRef.current = filterQuery;
  useEffect(() => {
    return pushEscapeHandler(ESCAPE_PRIORITY.DRAWER_INNER, () => {
      if (swapIndexRef.current !== null) {
        setSwapIndex(null);
        return true;
      }
      if (
        typeof document !== 'undefined' &&
        filterInputRef.current &&
        document.activeElement === filterInputRef.current &&
        filterQueryRef.current.trim().length > 0
      ) {
        setFilterQuery('');
        filterInputRef.current.value = '';
        return true;
      }
      return false;
    });
  }, []);

  // Attach pointer drag-and-drop across rendered trail rows and dispose listeners on update.
  const trailUrisSig = trail.map((t) => t.uri).join('|');
  useEffect(() => {
    const nodes = trailRowRefs.current.slice(0, trail.length).filter(Boolean) as HTMLDivElement[];
    if (nodes.length < 2) return;
    const cleanups = nodes.map((rowNode, idx) =>
      attachRowDrag(rowNode, idx, nodes, {
        scrollHost: drawer.bodyEl,
        onDrop: (targetIdx: number) => {
          suppressRowClickRef.current = true;
          setTimeout(() => {
            suppressRowClickRef.current = false;
          }, 0);
          if (targetIdx !== idx) {
            handleMoveTrail(idx, targetIdx, trail[idx]?.uri);
          }
        },
      }),
    );
    return () => {
      for (const detach of cleanups) detach?.();
    };
  }, [trailUrisSig]);

  // Seamless scroll-to-load on `.crate-builder__sentinel`.
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || remainingMore <= 0) return;

    const loadNext = () => {
      if (drawer.signal.aborted || session.moreCount(filterQuery) <= 0) return;
      session.showMore(filterQuery);
      bump();
    };

    if (typeof IntersectionObserver === 'function') {
      const obs = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) loadNext();
        },
        { root: drawer.bodyEl, rootMargin: '160px' },
      );
      obs.observe(sentinel);
      return () => {
        obs.disconnect();
      };
    }

    const onScroll = () => {
      const elBody = drawer.bodyEl;
      if (!elBody) return;
      const remainingPx = elBody.scrollHeight - elBody.scrollTop - elBody.clientHeight;
      if (remainingPx < 160) loadNext();
    };
    drawer.bodyEl?.addEventListener?.('scroll', onScroll, { passive: true });
    return () => {
      drawer.bodyEl?.removeEventListener?.('scroll', onScroll);
    };
  }, [remainingMore, filterQuery, suggestions.length, drawer.bodyEl, drawer.signal]);

  // Sync footer via portal or secondary root.
  const ReactDOM = (globalThis as any).Spicetify?.ReactDOM;
  const hasPortal = typeof ReactDOM?.createPortal === 'function';
  const handleStartDownload = async () => {
    setDownloading(true);
    try {
      const currentTrail = session.getPicked();
      await downloadTracks(
        currentTrail.map((t) => t.uri),
        { trackMetaMap: buildTrackMetaMap(currentTrail) },
      );
    } finally {
      if (!drawer.signal.aborted) setDownloading(false);
    }
  };

  const footerElement = (
    <BuilderFooter
      trail={trail}
      dlProgress={dlProgress}
      downloading={downloading}
      onStartDownload={handleStartDownload}
    />
  );

  useEffect(() => {
    drawer.footerEl.hidden = false;
    if (!hasPortal && footRoot) {
      footRoot.render(footerElement);
    }
  });

  const approxMin = Math.max(1, Math.round(estimateSetDurationMs(trail) / 60_000));
  const bias = session.getBias();
  const sourceOptions: DropdownOption[] = [
    { value: THIS_LIST, label: 'This list' },
    ...listed.sources.map((s) => ({ value: s.uri, label: s.name })),
  ];
  const progressLineText =
    loadSnap && loadSnap.total > 0
      ? `Loading key and BPM… ${count(loadSnap.done)} / ${count(loadSnap.total)}`
      : 'Reading the track list…';

  const showFilterInput = totalUnpicked > 6 || filterQuery.trim().length > 0;
  useEffect(() => {
    const input = filterInputRef.current;
    if (!input) return;
    const onNativeInput = () => {
      setFilterQuery(input.value);
    };
    input.addEventListener('input', onNativeInput);
    return () => {
      input.removeEventListener('input', onNativeInput);
    };
  }, [showFilterInput]);

  useEffect(() => {
    const input = filterInputRef.current;
    if (input && input.value !== filterQuery) {
      input.value = filterQuery;
    }
  }, [filterQuery]);

  const missingSources = [
    listed.liked ? '' : 'Liked Songs',
    listed.playlists ? '' : 'your playlists',
  ].filter(Boolean);

  const loadedSourceEntries = Array.from(loadedRef.current.keys());
  const showCratePoolBar = loadedSourceEntries.length > 1 || poolUris.length > 1;

  const headingText = hasFilterOrPills
    ? `Suggestions · ${count(totalMatching)} matching`
    : totalMatching > suggestions.length
      ? `Suggestions · ${count(suggestions.length)} of ${count(totalMatching)}`
      : `Suggestions · ${count(totalMatching)}`;

  const anchorKey = current?.uri || '';
  const activeSmartScores = anchorKey ? smartScoresByAnchor[anchorKey] || null : null;
  const orderedSuggestions = useMemo(() => {
    if (!activeSmartScores) return suggestions;
    const rankScoreOf = (candidate: any) => {
      const s = activeSmartScores[candidate.id] || activeSmartScores[candidate.uri] || null;
      if (!s) return null;
      const base = typeof candidate.score === 'number' ? candidate.score : 0.5;
      return 0.65 * base + 0.35 * Number(s.vibe_score ?? 0.5);
    };
    return suggestions.slice().sort((a, b) => {
      const sa = rankScoreOf(a);
      const sb = rankScoreOf(b);
      if (sa === null && sb === null) return 0;
      if (sa === null) return 1;
      if (sb === null) return -1;
      return sb - sa;
    });
  }, [suggestions, activeSmartScores]);

  return (
    <>
      <div className="crate-builder__body">
        {pendingDraft && trail.length <= 1 ? (
          <div className="crate-plan__notice crate-draft-banner">
            <span>{`Saved set draft (${pendingDraft.pickedUris.length} tracks)`}</span>
            <div className="crate-drawer__actions">
              <button
                type="button"
                className="crate-btn crate-btn--small"
                data-crate-focus="draft-resume"
                disabled={draftRestoring}
                onClick={async () => {
                  const draftToLoad = pendingDraft;
                  if (!draftToLoad) return;
                  setDraftRestoring(true);
                  const byUri = new Map<string, any>();
                  if (anchor?.uri) byUri.set(anchor.uri, anchor);
                  for (const c of session.getPool()) if (c?.uri) byUri.set(c.uri, c);
                  const missingUris = draftToLoad.pickedUris.filter((u) => !byUri.has(u));
                  if (missingUris.length > 0) {
                    const fetchedMap = await fetchTrackDetails(missingUris, {
                      signal: drawer.signal,
                    }).catch(() => new Map());
                    for (const uri of missingUris) {
                      const id = parseTrackId(uri) || '';
                      const details = fetchedMap.get(uri) || readDomTrackDetails(uri);
                      const hydrated = hydrateCandidate({
                        uri,
                        id,
                        title: details?.title || id || uri,
                        artist: details?.artist || '',
                        album: details?.album || '',
                        duration_ms: details?.duration_ms ?? null,
                      });
                      if (hydrated?.uri) byUri.set(hydrated.uri, hydrated);
                    }
                  }
                  const restoredTracks = draftToLoad.pickedUris
                    .map((u) => byUri.get(u))
                    .filter(Boolean);
                  setPendingDraft(null);
                  setDraftRestoring(false);
                  if (restoredTracks.length >= 2) {
                    session.restoreDraft(restoredTracks, draftToLoad.bias);
                    if (
                      Array.isArray(draftToLoad.sourceUris) &&
                      draftToLoad.sourceUris.some((u) => loadedRef.current.has(u))
                    ) {
                      applyPool(draftToLoad.sourceUris);
                    } else {
                      bump();
                    }
                  }
                }}
              >
                Resume
              </button>
              <button
                type="button"
                className="crate-btn crate-btn--ghost crate-btn--small"
                data-crate-focus="draft-discard"
                onClick={() => {
                  setPendingDraft(null);
                  void clearBuilderDraft();
                }}
              >
                Discard
              </button>
            </div>
          </div>
        ) : null}

        {/* 1. Editable set trail: drag/Alt+Up/Down reorder, mid-set branching, seed swap */}
        <div className="crate-drawer__section crate-builder__trail-section">
          <div className="crate-drawer__bar">
            <span className="crate-drawer__label">
              {'Your set '}
              <span className="crate-drawer__label-meta">
                {`· ${trail.length} track${trail.length === 1 ? '' : 's'} · ~${approxMin} min${
                  swapIndex !== null
                    ? ` · swapping #${swapIndex + 1}`
                    : isBranching
                      ? ` · after #${anchorIdx + 1}`
                      : ''
                }`}
              </span>
            </span>
            <div className="crate-drawer__actions">
              {swapIndex !== null ? (
                <button
                  type="button"
                  className="crate-btn crate-btn--ghost crate-btn--small"
                  data-crate-focus="swap-cancel"
                  onClick={() => setSwapIndex(null)}
                >
                  Cancel swap
                </button>
              ) : isBranching ? (
                <button
                  type="button"
                  className="crate-btn crate-btn--ghost crate-btn--small"
                  data-crate-focus="branch-clear"
                  onClick={() => {
                    session.setBranchAnchor(null);
                    bump();
                  }}
                >
                  Jump to end
                </button>
              ) : null}
              <button
                type="button"
                className="crate-btn crate-btn--ghost crate-btn--small"
                data-crate-focus="undo"
                disabled={!session.canUndo()}
                onClick={() => void handleUndo()}
              >
                Undo
              </button>
            </div>
          </div>

          <div className="crate-drawer__trail">
            {trail.map((track, idx) => {
              const seam = idx > 0 ? assessTransition(trail[idx - 1], track) : null;
              const isCurrent = idx === anchorIdx;
              const isSwapping = swapIndex === idx;
              const rowClasses = [
                'crate-drawer__row',
                'crate-plan__row',
                'crate-builder__trail-row',
                isCurrent ? 'crate-drawer__row--active' : '',
                isCurrent && isBranching ? 'crate-builder__trail-row--branch' : '',
                isSwapping ? 'crate-builder__trail-row--swap' : '',
              ]
                .filter(Boolean)
                .join(' ');

              return (
                <div key={track.uri} className="crate-builder__trail-entry">
                  {seam && seam.summary ? (
                    <div
                      className={`crate-drawer__seam${seam.level === 'clash' ? ' crate-drawer__seam--rough' : ''}`}
                    >
                      <span className="crate-drawer__seam-text">
                        {seam.level === 'clash' ? (
                          <span
                            className="crate-drawer__seam-icon"
                            aria-hidden="true"
                            dangerouslySetInnerHTML={{ __html: ICON_FIT_CLASH }}
                          />
                        ) : null}
                        <span>{seam.summary}</span>
                      </span>
                    </div>
                  ) : null}

                  <div
                    ref={(node) => {
                      trailRowRefs.current[idx] = node;
                    }}
                    className={rowClasses}
                    role="group"
                    tabIndex={0}
                    data-crate-focus={`row:${track.uri}`}
                    aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                    aria-label={`${idx + 1}. ${track.title}${track.artist ? ` by ${track.artist}` : ''}${
                      isCurrent
                        ? isBranching
                          ? ', active branch anchor'
                          : ', current set anchor'
                        : ''
                    }`}
                    title={
                      trail.length > 1
                        ? 'Click to suggest tracks after this point · Drag or Alt+↑/↓ to reorder'
                        : 'Current opener track'
                    }
                    onClick={(event) => {
                      if (suppressRowClickRef.current) return;
                      if ((event.target as HTMLElement | null)?.closest?.('button')) return;
                      if (idx < trail.length - 1) {
                        session.setBranchAnchor(
                          session.getBranchUri() === track.uri ? null : track.uri,
                        );
                      } else {
                        session.setBranchAnchor(null);
                      }
                      setSwapIndex(null);
                      bump();
                    }}
                    onKeyDown={(event) => {
                      if ((event.target as HTMLElement | null)?.closest?.('button')) return;
                      if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
                        event.preventDefault();
                        event.stopPropagation();
                        handleMoveTrailBy(track.uri, event.key === 'ArrowUp' ? -1 : 1);
                        return;
                      }
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        if (idx < trail.length - 1) {
                          session.setBranchAnchor(
                            session.getBranchUri() === track.uri ? null : track.uri,
                          );
                        } else {
                          session.setBranchAnchor(null);
                        }
                        setSwapIndex(null);
                        bump();
                      }
                    }}
                  >
                    <span className="crate-picker__title">
                      <span className="crate-picker__index">{String(idx + 1)}</span>
                      <ReactKeyChip camelot={track.camelot} />
                      <span className="crate-track">
                        <span className="crate-track__title" title={track.title}>
                          {track.title}
                        </span>
                        <span className="crate-track__sub">
                          {isCurrent && isBranching ? (
                            <span className="crate-builder__branch-badge">Insert after</span>
                          ) : null}
                          {isSwapping ? (
                            <span className="crate-builder__branch-badge">Pick replacement</span>
                          ) : null}
                          {track.tempo ? <span>{formatBpm(track.tempo)}</span> : null}
                          {track.artist ? (
                            <span className="crate-track__artist" title={track.artist}>
                              {track.tempo ? `· ${track.artist}` : track.artist}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </span>

                    <div className="crate-drawer__actions">
                      {trail.length > 1 ? (
                        <>
                          <button
                            type="button"
                            className="crate-btn crate-btn--ghost crate-btn--icon"
                            data-crate-focus={`up:${track.uri}`}
                            disabled={idx === 0}
                            title="Move up"
                            aria-label={`Move ${track.title} up`}
                            onClick={(event) => {
                              event.stopPropagation();
                              handleMoveTrailBy(track.uri, -1);
                            }}
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className="crate-btn crate-btn--ghost crate-btn--icon"
                            data-crate-focus={`down:${track.uri}`}
                            disabled={idx === trail.length - 1}
                            title="Move down"
                            aria-label={`Move ${track.title} down`}
                            onClick={(event) => {
                              event.stopPropagation();
                              handleMoveTrailBy(track.uri, 1);
                            }}
                          >
                            ↓
                          </button>
                        </>
                      ) : null}

                      <PreviewIconButton
                        uri={track.uri}
                        trackTitle={track.title}
                        durationMs={track.duration_ms}
                        previewAtDrop={previewAtDrop}
                      />

                      <button
                        type="button"
                        className={`crate-btn crate-btn--ghost crate-btn--icon${isSwapping ? ' crate-builder__swap-btn--active' : ''}`}
                        data-crate-focus={`swap:${track.uri}`}
                        aria-pressed={isSwapping}
                        title={
                          isSwapping
                            ? 'Cancel replacing this track'
                            : 'Replace this track with the next picked suggestion'
                        }
                        aria-label={`Replace ${track.title}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          setSwapIndex(isSwapping ? null : idx);
                        }}
                        dangerouslySetInnerHTML={{ __html: ICON_SWAP }}
                      />

                      {trail.length > 1 ? (
                        <button
                          type="button"
                          className="crate-btn crate-btn--ghost crate-btn--icon"
                          data-crate-focus={`remove:${track.uri}`}
                          title="Remove from set"
                          aria-label={`Remove ${track.title} from set`}
                          onClick={(event) => {
                            event.stopPropagation();
                            void handleRemoveAt(idx);
                          }}
                        >
                          ×
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <BuilderArcGraph
            trail={trail}
            onSelectTrack={(t) => {
              previewTrack(t.uri, {
                atDrop: Boolean(CONFIG.previewAtDrop),
                durationMs: t.duration_ms ?? null,
              });
            }}
          />

          <div className="crate-audition">
            <button
              type="button"
              className="crate-btn crate-btn--small crate-btn--toggle"
              data-crate-focus="audition:drop"
              aria-pressed={previewAtDrop}
              title="Skip ~35% into tracks when previewing to hear harmonic content right away"
              onClick={() => {
                CONFIG.previewAtDrop = !CONFIG.previewAtDrop;
                saveConfig();
                setPreviewAtDrop(CONFIG.previewAtDrop);
                document.dispatchEvent(new CustomEvent('crate-config-changed'));
              }}
            >
              Preview @ drop
            </button>

            <button
              type="button"
              className="crate-btn crate-btn--ghost crate-btn--small"
              data-crate-focus="audition:back15"
              title="Rewind 15 seconds"
              aria-label="Rewind 15 seconds"
              onClick={() => nudgePreview(-15_000)}
            >
              −15s
            </button>

            <button
              type="button"
              className="crate-btn crate-btn--ghost crate-btn--small"
              data-crate-focus="audition:fwd30"
              title="Jump forward 30 seconds"
              aria-label="Jump forward 30 seconds"
              onClick={() => nudgePreview(30_000)}
            >
              +30s
            </button>

            <button
              type="button"
              className="crate-btn crate-btn--small crate-btn--toggle"
              data-crate-focus="follow-now-playing"
              aria-pressed={followNowPlaying}
              title="Live DJ co-pilot: update active anchor automatically whenever Spotify changes tracks"
              onClick={() => setFollowNowPlaying((prev) => !prev)}
            >
              Follow Now Playing
            </button>
          </div>
        </div>

        {/* 2. Energy direction + Multi-playlist crate pool controls */}
        <div className="crate-drawer__section crate-builder__controls">
          <div className="crate-builder__toolbar">
            <div
              className="crate-drawer__pills crate-builder__energy"
              role="group"
              aria-label="Energy direction"
            >
              {BIAS_OPTIONS.map((option) => {
                const isSelected = option.id === bias;
                return (
                  <button
                    key={option.id}
                    type="button"
                    className={`crate-drawer__pill${isSelected ? ' crate-drawer__pill--active' : ''}`}
                    data-crate-focus={`bias:${option.id}`}
                    aria-pressed={isSelected}
                    onClick={() => {
                      session.setBias(option.id);
                      persistCurrentDraft();
                      bump();
                    }}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <SourceDropdownHost
              options={sourceOptions}
              value={chosenSource}
              onChange={chooseSource}
              signal={drawer.signal}
            />
          </div>

          {loadSnap ? (
            <div className="crate-source__line">
              <span className="crate-picker__meta" role="status">
                {progressLineText}
              </span>
              <button
                type="button"
                className="crate-btn crate-btn--ghost crate-btn--small"
                data-crate-focus="source-cancel"
                onClick={() => {
                  cancelLoad();
                  setChosenSource(activeSource);
                }}
              >
                Cancel
              </button>
            </div>
          ) : !loadedRef.current.has(chosenSource) ? (
            <div className="crate-source__line">
              <span className="crate-picker__meta">
                {`Loading fetches key and BPM for every track, up to the ${count(SOURCE_TRACK_CAP)} most recently added.`}
              </span>
              <div className="crate-drawer__actions">
                <button
                  type="button"
                  className="crate-btn crate-btn--small"
                  data-crate-focus="source-load"
                  onClick={() => void loadSource(chosenSource, { combine: false })}
                >
                  {poolUris.length > 1 ? 'Switch & load' : 'Load'}
                </button>
                <button
                  type="button"
                  className="crate-btn crate-btn--ghost crate-btn--small"
                  data-crate-focus="source-combine"
                  title="Load this playlist and combine it with your active crate pool"
                  onClick={() => void loadSource(chosenSource, { combine: true })}
                >
                  + Pool
                </button>
              </div>
            </div>
          ) : poolUris.length > 1 && chosenSource !== activeSource ? (
            <div className="crate-source__line">
              <span className="crate-picker__meta">
                {poolUris.includes(chosenSource)
                  ? `${sourceName(chosenSource)} is already in your ${poolUris.length}-crate pool.`
                  : `Keep your ${poolUris.length}-crate pool or switch solely to ${sourceName(chosenSource)}?`}
              </span>
              <div className="crate-drawer__actions">
                {!poolUris.includes(chosenSource) ? (
                  <button
                    type="button"
                    className="crate-btn crate-btn--small"
                    data-crate-focus="source-add-warm"
                    onClick={() => togglePoolSource(chosenSource)}
                  >
                    + Pool
                  </button>
                ) : null}
                <button
                  type="button"
                  className="crate-btn crate-btn--ghost crate-btn--small"
                  data-crate-focus="source-switch-only"
                  onClick={() => {
                    applyPool([chosenSource], chosenSource);
                    persistCurrentDraft([chosenSource]);
                  }}
                >
                  Switch only
                </button>
              </div>
            </div>
          ) : null}

          {showCratePoolBar ? (
            <div
              className="crate-builder__pool-bar"
              role="group"
              aria-label="Combined crate pool sources"
            >
              <span className="crate-builder__pool-meta">
                {poolUris.length > 1
                  ? `Pool (${poolUris.length} crates · ${count(session.getPool().length)})`
                  : 'Crates:'}
              </span>
              {loadedSourceEntries.map((uri) => {
                const active = poolUris.includes(uri);
                const label = uri === THIS_LIST ? 'This list' : sourceName(uri);
                return (
                  <button
                    key={uri}
                    type="button"
                    className={`crate-drawer__pill crate-builder__pool-chip${active ? ' crate-drawer__pill--active' : ''}`}
                    data-crate-focus={`pool-chip:${uri}`}
                    aria-pressed={active}
                    title={
                      active
                        ? poolUris.length > 1
                          ? `Remove ${label} from combined pool`
                          : `${label} is your active crate`
                        : `Combine ${label} into active crate pool`
                    }
                    onClick={() => togglePoolSource(uri)}
                  >
                    {active ? label : `+ ${label}`}
                  </button>
                );
              })}
            </div>
          ) : null}

          {sourceNote ? <p className="crate-source__note">{sourceNote}</p> : null}

          {missingSources.length > 0 ? (
            <p className="crate-source__note">
              {`This Spotify client cannot list ${missingSources.join(' or ')}, so ${
                missingSources.length === 2
                  ? 'suggestions come from this list'
                  : 'that source is not offered'
              }.`}
            </p>
          ) : null}
        </div>

        {/* 3. Ranked next-track suggestions with sticky filter bar, 2-hop lookahead, & Hear mix */}
        <div className="crate-drawer__section crate-builder__suggest-section">
          <div className="crate-builder__sticky-controls">
            <div className="crate-drawer__bar">
              <span className="crate-drawer__label">{headingText}</span>
              {poolUris.length > 1 || activeSource !== THIS_LIST ? (
                <span className="crate-builder__source-tag">
                  {poolUris.length > 1
                    ? poolUris
                        .map((u) => (u === THIS_LIST ? 'This list' : sourceName(u)))
                        .join(' + ')
                    : sourceName(activeSource)}
                </span>
              ) : null}
              {isBridgeConfigured() && totalUnpicked > 0 ? (
                <button
                  type="button"
                  className="crate-btn crate-btn--ghost crate-btn--small"
                  data-crate-focus="smart-rank"
                  disabled={smartRanking}
                  onClick={async () => {
                    if (smartRanking || !current) return;
                    const stage1 = session.suggestions(filterQuery).slice(0, 15);
                    if (stage1.length === 0) return;
                    setSmartRanking(true);
                    try {
                      const scores = await rerankTransitions(current, stage1);
                      if (!drawer.signal.aborted) {
                        setSmartScoresByAnchor((prev) => ({
                          ...prev,
                          [anchorKey]: scores,
                        }));
                        notify(`Smart-ranked top ${stage1.length} suggestions`);
                      }
                    } catch (err: any) {
                      notify(`Smart rank unavailable: ${err?.message || err}`, true);
                    } finally {
                      if (!drawer.signal.aborted) setSmartRanking(false);
                    }
                  }}
                >
                  {smartRanking ? 'Ranking…' : activeSmartScores ? 'Smart ranked' : 'Smart rank'}
                </button>
              ) : null}
              {showFilterInput ? (
                <input
                  ref={filterInputRef}
                  type="search"
                  className="crate-builder__filter"
                  placeholder="Filter title, artist, key…"
                  aria-label="Filter suggestions"
                  data-crate-focus="suggest-filter"
                  defaultValue={filterQuery}
                />
              ) : null}
            </div>

            {totalUnpicked > 0 ? (
              <div
                className="crate-builder__quick-filters"
                role="group"
                aria-label="Quick mix filters"
              >
                {SUGGEST_FILTER_OPTIONS.map((opt) => {
                  const pressed = activeFilters.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      className={`crate-drawer__pill crate-builder__qpill${pressed ? ' crate-drawer__pill--active' : ''}`}
                      data-crate-focus={`filter:${opt.id}`}
                      aria-pressed={pressed}
                      title={opt.title}
                      onClick={() => {
                        session.toggleFilter(opt.id);
                        bump();
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
                {hasFilterOrPills ? (
                  <button
                    type="button"
                    className="crate-btn crate-btn--ghost crate-btn--small"
                    data-crate-focus="filter:reset"
                    onClick={() => {
                      session.clearFilters();
                      setFilterQuery('');
                      bump();
                    }}
                  >
                    Clear filters
                  </button>
                ) : null}
              </div>
            ) : null}

            {transitionState.active ? (
              <div className="crate-audition__mix-status" role="status" aria-live="polite">
                <span>
                  {transitionState.phase === 'outro'
                    ? 'Auditioning transition: outgoing outro → incoming drop…'
                    : 'Auditioning transition: dropped into incoming track'}
                </span>
                <button
                  type="button"
                  className="crate-btn crate-btn--ghost crate-btn--small"
                  data-crate-focus="mix:stop"
                  onClick={() => cancelTransitionPreview()}
                >
                  Stop
                </button>
              </div>
            ) : null}
          </div>

          <div className="crate-builder__list-host">
            {suggestions.length === 0 ? (
              <div className="crate-drawer__empty">
                <p>
                  {filterQuery.trim()
                    ? `No suggestions matching "${filterQuery.trim()}".`
                    : activeFilters.length > 0
                      ? 'No tracks match the active mix filters.'
                      : `No remaining unpicked tracks with key data in ${
                          poolUris.length > 1
                            ? `these ${poolUris.length} crates`
                            : sourceName(activeSource)
                        }.`}
                </p>
                {hasFilterOrPills ? (
                  <button
                    type="button"
                    className="crate-btn crate-btn--ghost crate-btn--small"
                    data-crate-focus="filter:empty-reset"
                    onClick={() => {
                      session.clearFilters();
                      setFilterQuery('');
                      bump();
                    }}
                  >
                    Clear filters
                  </button>
                ) : null}
              </div>
            ) : (
              <>
                <div className="crate-drawer__list">
                  {orderedSuggestions.map((candidate) => {
                    const s =
                      activeSmartScores?.[candidate.id] ||
                      activeSmartScores?.[candidate.uri] ||
                      null;
                    return (
                      <SuggestionRow
                        key={candidate.uri}
                        candidate={candidate}
                        smartScore={s}
                        swapArmed={swapIndex !== null}
                        previewAtDrop={previewAtDrop}
                        transitionState={transitionState}
                        onHearMix={(cand) => {
                          if (!current) return;
                          previewTransition(current, cand, { signal: drawer.signal });
                        }}
                        onAddOrSwap={(cand) => void handleAddOrSwap(cand)}
                      />
                    );
                  })}
                </div>
                {remainingMore > 0 ? (
                  <div ref={sentinelRef} className="crate-builder__sentinel">
                    {`Scroll for more (${count(remainingMore)} remaining)`}
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
      </div>

      {hasPortal ? ReactDOM.createPortal(footerElement, drawer.footerEl) : null}
    </>
  );
}

export async function openSetBuilder(anchorUri: string) {
  if (!anchorUri) return;

  let bodyRoot: any = null;
  let footRoot: any = null;

  const loadingNode = document.createElement('p');
  loadingNode.className = 'crate-drawer__empty';
  loadingNode.textContent = 'Reading track list…';

  const drawer = openDrawer({
    title: 'Build a set',
    subtitle: 'Reading the list…',
    body: loadingNode,
    onClose: () => {
      cancelTransitionPreview();
      try {
        bodyRoot?.unmount?.();
      } catch {}
      try {
        footRoot?.unmount?.();
      } catch {}
      bodyRoot = null;
      footRoot = null;
      setDownloadDrawerOpen(false);
    },
  });

  setDownloadDrawerOpen(true);

  let tracks: any[];
  try {
    tracks = await loadContextTracks({
      signal: drawer.signal,
      onProgress: ({ done, total }: any) => {
        if (drawer.signal.aborted) return;
        if (total > 0) {
          drawer.setSubtitle(`Loading track details… ${done} / ${total}`);
          loadingNode.textContent = 'Loading track details…';
        }
      },
    });
  } catch (error: any) {
    if (error?.name === 'AbortError' || drawer.signal.aborted) return;
    drawer.close();
    notify(`Could not read the list: ${error?.message || String(error)}`, true);
    return;
  }

  if (drawer.signal.aborted) return;

  const all = tracks.map(hydrateCandidate).filter(Boolean);
  let anchor = anchorFor(anchorUri, all);

  if (!anchor) {
    const id = parseTrackId(anchorUri);
    const info = id ? trackDb[id] : null;
    if (info) {
      let details = readDomTrackDetails(anchorUri);
      if (!details?.title || details.title.startsWith('spotify:track:')) {
        const fetched = await fetchTrackDetails([anchorUri], { signal: drawer.signal });
        if (drawer.signal.aborted) return;
        const hit = fetched.get(anchorUri);
        if (hit) details = hit;
      }
      anchor = hydrateCandidate({
        uri: anchorUri,
        id,
        title: details?.title || 'This track',
        artist: details?.artist || '',
        album: details?.album || '',
        duration_ms: details?.duration_ms ?? null,
      });
    }
  } else if (!anchor.title || anchor.title.startsWith('spotify:track:')) {
    const details =
      readDomTrackDetails(anchorUri) ||
      (await fetchTrackDetails([anchorUri], { signal: drawer.signal })).get(anchorUri);
    if (drawer.signal.aborted) return;
    if (details?.title) {
      anchor = {
        ...anchor,
        title: details.title,
        artist: anchor.artist || details.artist || '',
      };
    }
  }

  if (!anchor) {
    drawer.setSubtitle('No key data yet');
    const emptyNode = document.createElement('p');
    emptyNode.className = 'crate-drawer__empty';
    emptyNode.textContent = 'No key or BPM data for that track yet.';
    drawer.setBody(emptyNode);
    return;
  }

  const ReactDOM = (globalThis as any).Spicetify?.ReactDOM;
  if (!ReactDOM?.createRoot && typeof ReactDOM?.render !== 'function') {
    throw new Error('Spicetify.ReactDOM is required to render Set Builder');
  }

  drawer.bodyEl.textContent = '';
  drawer.footerEl.textContent = '';
  drawer.footerEl.hidden = false;

  const hasPortal = typeof ReactDOM.createPortal === 'function';
  if (!hasPortal) {
    footRoot =
      typeof ReactDOM.createRoot === 'function'
        ? ReactDOM.createRoot(drawer.footerEl)
        : {
            render: (el: any) => ReactDOM.render(el, drawer.footerEl),
            unmount: () => ReactDOM.unmountComponentAtNode?.(drawer.footerEl),
          };
  }

  const appElement = (
    <SetBuilderApp
      anchor={anchor}
      anchorUri={anchorUri}
      initialCandidates={all}
      drawer={drawer}
      footRoot={footRoot}
    />
  );

  if (typeof ReactDOM.createRoot === 'function') {
    bodyRoot = ReactDOM.createRoot(drawer.bodyEl);
    bodyRoot.render(appElement);
  } else {
    ReactDOM.render(appElement, drawer.bodyEl);
    bodyRoot = { unmount: () => ReactDOM.unmountComponentAtNode?.(drawer.bodyEl) };
  }
}

let activeOpenListener: ((event: any) => void) | null = null;

export function registerSetBuilderMenu() {
  const item = new Spicetify.ContextMenu.Item(
    'Build a set from this track',
    (uris: string[]) => {
      if (uris?.length) void openSetBuilder(uris[0]);
    },
    (uris: string[]) => Array.isArray(uris) && uris.length > 0 && uris.every((u) => isTrackUri(u)),
    'enhance',
  );
  item.register();

  if (typeof document !== 'undefined') {
    if (activeOpenListener) {
      document.removeEventListener('crate-open-setbuilder', activeOpenListener);
    }
    activeOpenListener = (event: any) => {
      const uri = event?.detail?.uri;
      if (isTrackUri(uri)) {
        void openSetBuilder(uri);
      }
    };
    document.addEventListener('crate-open-setbuilder', activeOpenListener);
  }

  return () => {
    item.deregister?.();
    if (typeof document !== 'undefined' && activeOpenListener) {
      document.removeEventListener('crate-open-setbuilder', activeOpenListener);
      activeOpenListener = null;
    }
  };
}
