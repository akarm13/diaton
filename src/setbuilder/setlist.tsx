/**
 * "Order this list as a set" — Spicetify.React Set Planner in the slide-over drawer.
 *
 * Pure planner state lives in `plannerSession.ts`, pointer drag in `rowDrag.ts`, and shared
 * drawer primitives (`36×36` cover art, `On disk` badges, `Export ▾`, live download bar) in
 * `drawerParts.tsx`.
 */

import { CONFIG, DOWNLOAD_FORMAT_BY_ID, isBridgeConfigured, saveConfig } from '../config.ts';
import { idb } from '../data/trackCache.ts';
import { downloadTracks } from '../download/menu.ts';
import {
  getDownloadProgress,
  setDownloadDrawerOpen,
  subscribeDownloadProgress,
} from '../download/progress.ts';
import { formatBpm } from '../music/format.ts';
import { transitionWord } from '../music/mixing.ts';
import { loadContextTracks, loadPlaylistRawSnapshot } from '../spotify/contextTracks.ts';
import {
  buildTargetUids,
  checkReorderEligibility,
  computeMinimalMoves,
  getLatestReorderEntry,
  reorderPlaylistInPlace,
  undoPlaylistReorder,
} from '../spotify/playlistReorder.ts';
import { isTrackUri } from '../spotify/uri.ts';
import {
  ICON_FIT_CLASH,
  ICON_LOCK,
  ICON_MIX,
  ICON_PIN_END,
  ICON_PIN_START,
  ICON_PLAY,
} from '../ui/icons.ts';
import { ESCAPE_PRIORITY, pushEscapeHandler } from '../ui/overlays.ts';
import { getReact } from '../ui/settings/controls.tsx';
import { createArcGraph } from './arcGraph.ts';
import {
  clearPlannerDraft,
  loadPlannerDraft,
  savePlannerDraft,
  type PlannerDraft,
} from './drafts.ts';
import { openDrawer } from './drawer.ts';
import {
  DrawerDownloadStatus,
  ExportMenuButton,
  isTrackOwned,
  ReactKeyChip,
  TrackCoverThumb,
  TrackStatusBadge,
  useDrawerLibraryStatus,
} from './drawerParts.tsx';
import {
  ARC_PRESETS,
  ARTIST_WINDOW_OPTIONS,
  HARMONIC_STYLE_OPTIONS,
  MOOD_DIRECTION_OPTIONS,
  SET_LENGTH_OPTIONS,
  activeOptionSummary,
  createPlannerSession,
  formatApproxRuntime,
  formatBpmSpan,
  tracksLeftOut,
} from './plannerSession.ts';
import { runPlan, workerThreshold } from './plannerWorker.ts';
import { attachRowDrag, dropIndex } from './rowDrag.ts';
import {
  buildTrackMetaMap,
  cancelTransitionPreview,
  exportLinkNote,
  getTransitionPreviewState,
  loadMixTracks,
  hydrateCandidate,
  notify,
  nudgePreview,
  previewTrack,
  previewTransition,
  queueTracks,
  readDomTrackDetails,
  saveAsNewPlaylist,
  setFileName,
  setlistText,
  subscribeTransitionPreview,
  triggerFileDownload,
  type TransitionPreviewState,
  unqueueTracks,
} from './spotifyActions.ts';

export {
  ARC_PRESETS,
  ARTIST_WINDOW_OPTIONS,
  HARMONIC_STYLE_OPTIONS,
  MOOD_DIRECTION_OPTIONS,
  SET_LENGTH_OPTIONS,
  buildTrackMetaMap,
  createPlannerSession,
  dropIndex,
  exportLinkNote,
  hydrateCandidate,
  previewTrack,
  queueTracks,
  readDomTrackDetails,
  saveAsNewPlaylist,
  setFileName,
  setlistText,
  tracksLeftOut,
  triggerFileDownload,
  unqueueTracks,
};

const MAX_ROWS = 250;
const CHEVRON_SVG =
  '<svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4.5L6 7.5L9 4.5"/></svg>';

export async function resolvePlannerTracks(uris: any, { signal, onProgress }: any = {}) {
  const uniqueSelected = Array.from(
    new Set((Array.isArray(uris) ? uris : []).filter((u) => isTrackUri(u))),
  );

  if (uniqueSelected.length > 1) {
    const selected = await loadMixTracks(uniqueSelected, signal, onProgress);
    return Array.from(selected.values());
  }

  return loadContextTracks({ signal, onProgress });
}

function PlannerArcGraph({
  ordered,
  seams,
  onSelectTrack,
}: {
  ordered: any[];
  seams: any[];
  onSelectTrack: (track: any) => void;
}) {
  const { useEffect, useRef } = getReact();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const onSelectRef = useRef(onSelectTrack);
  onSelectRef.current = onSelectTrack;

  const sig = ordered.map((t) => `${t.uri}:${t.camelot}:${t.tempo}:${t.energy ?? ''}`).join('|');

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    host.textContent = '';
    if (ordered.length < 2) return;
    const graph = createArcGraph(ordered, seams, {
      onSelectTrack: (track) => onSelectRef.current(track),
    });
    if (graph) host.appendChild(graph);
  }, [sig, ordered.length]);

  if (ordered.length < 2) return null;
  return <div ref={hostRef} className="crate-builder__arc-host" />;
}

function OptionSegmentedGroup({
  groupKey,
  labelText,
  items,
  isSelected,
  onSelect,
  disabled = false,
  note = '',
}: {
  groupKey: string;
  labelText: string;
  items: readonly any[];
  isSelected: (item: any) => boolean;
  onSelect: (item: any) => void;
  disabled?: boolean;
  note?: string;
}) {
  return (
    <div className="crate-plan__option-group">
      <span className="crate-plan__option-label">{labelText}</span>
      <div className="crate-plan__segmented" role="group" aria-label={labelText}>
        {items.map((item) => {
          const selectedOpt = isSelected(item);
          return (
            <button
              key={item.id}
              type="button"
              className={`crate-plan__seg-btn${selectedOpt ? ' crate-plan__seg-btn--active' : ''}`}
              data-crate-focus={`opt:${groupKey}:${item.id}`}
              aria-pressed={selectedOpt}
              disabled={disabled}
              onClick={() => {
                if (!disabled) onSelect(item);
              }}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      {note ? <p className="crate-plan__option-note">{note}</p> : null}
    </div>
  );
}

function PlannerFooter({
  state,
  partial,
  isPlaylistView,
  playlistUri,
  drawerSignal,
  dlProgress,
  downloading,
  ownedLocations,
  reorderMetaLoading,
  rawSnapshot,
  latestReorderEntry,
  idbAvailable,
  confirmingReorder,
  setConfirmingReorder,
  onRefreshReorderMeta,
  onStartDownload,
  reorderAbortRef,
}: {
  state: any;
  partial: boolean;
  isPlaylistView: boolean;
  playlistUri: string | null;
  drawerSignal: AbortSignal;
  dlProgress: any;
  downloading: boolean;
  ownedLocations: ReadonlyMap<string, string>;
  reorderMetaLoading: boolean;
  rawSnapshot: any;
  latestReorderEntry: any;
  idbAvailable: boolean;
  confirmingReorder: boolean;
  setConfirmingReorder: (next: boolean) => void;
  onRefreshReorderMeta: (nextSnapshot: any, nextEntry: any) => void;
  onStartDownload: () => void;
  reorderAbortRef: { current: AbortController | null };
}) {
  const { useEffect, useState, useMemo } = getReact();
  const [customPlaylistName, setCustomPlaylistName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [reorderRunning, setReorderRunning] = useState(false);
  const [reorderActionLabel, setReorderActionLabel] = useState('Reordering');
  const [reorderProgress, setReorderProgress] = useState({ done: 0, total: 0 });
  const [conflictBackupUris, setConflictBackupUris] = useState<string[] | null>(null);
  const [savingBackup, setSavingBackup] = useState(false);

  const { ordered, arc, manual } = state;
  const arcLabel = ARC_PRESETS.find((p) => p.id === arc)?.label || 'Smooth';
  const defaultSetName = `Diaton Set (${manual ? 'Custom' : arcLabel})`;
  const setName = (customPlaylistName !== null ? customPlaylistName.trim() : '') || defaultSetName;

  const { plannedTarget, plannedMoves } = useMemo(() => {
    let plannedTarget: any = null;
    let plannedMoves: any[] = [];
    if (
      isPlaylistView &&
      rawSnapshot &&
      !rawSnapshot.renderedOnly &&
      rawSnapshot.loadedCount === rawSnapshot.totalLength &&
      Array.isArray(rawSnapshot.items) &&
      rawSnapshot.items.every((item: any) => Boolean(item?.uid)) &&
      !rawSnapshot.hasDuplicateTrackUris
    ) {
      plannedTarget = buildTargetUids(
        rawSnapshot.items,
        ordered.map((t: any) => t.uri),
      );
      if (plannedTarget.targetUids.length === rawSnapshot.items.length) {
        try {
          plannedMoves = computeMinimalMoves(
            rawSnapshot.items.map((item: any) => item.uid),
            plannedTarget.targetUids,
          );
        } catch {
          plannedMoves = [];
        }
      }
    }

    return { plannedTarget, plannedMoves };
  }, [ordered, rawSnapshot, isPlaylistView]);

  const reorderEligibility = partial
    ? { ok: false, reason: 'Full playlist contents could not be loaded' }
    : isPlaylistView
      ? reorderMetaLoading
        ? { ok: false, reason: 'Checking playlist edit permissions…' }
        : checkReorderEligibility({
            isPlaylist: isPlaylistView,
            snapshot: rawSnapshot,
            setLength: state.targetMinutes == null ? 'all' : `${state.targetMinutes}m`,
            excludeOutliers: state.excludeOutliers,
            moveCount: plannedMoves.length,
            idbAvailable,
          })
      : { ok: false, reason: 'Only available on a single playlist view' };

  useEffect(() => {
    if (!reorderEligibility.ok && confirmingReorder) {
      setConfirmingReorder(false);
    }
  }, [reorderEligibility.ok, confirmingReorder]);

  const playlistTitle = rawSnapshot?.name || 'this playlist';
  const bridgeReady = isBridgeConfigured();
  const dlActive = Boolean(dlProgress?.active || downloading);
  const fmtShort = DOWNLOAD_FORMAT_BY_ID[CONFIG.downloadFormat]?.shortLabel || 'FLAC';
  const missingCount = ordered.filter((t: any) => !isTrackOwned(t, ownedLocations)).length;
  const allOwned = ordered.length > 0 && ownedLocations.size > 0 && missingCount === 0;
  const downloadLabel = dlActive
    ? 'Downloading…'
    : allOwned
      ? 'All on disk'
      : ownedLocations.size > 0 && missingCount < ordered.length
        ? `Download ${missingCount} missing (${fmtShort})`
        : `Download (${fmtShort})`;

  const disabledReorderReason =
    isPlaylistView && !reorderEligibility.ok && !reorderMetaLoading && reorderEligibility.reason
      ? reorderEligibility.reason
      : '';

  return (
    <div className="crate-plan__foot">
      <DrawerDownloadStatus dlProgress={dlProgress} />

      {isPlaylistView ? (
        reorderRunning ? (
          <div className="crate-plan__reorder-bar" role="status" aria-live="polite">
            <span className="crate-plan__reorder-text">
              {reorderProgress.total > 0
                ? `${reorderActionLabel}… ${reorderProgress.done} / ${reorderProgress.total} moves`
                : `${reorderActionLabel}…`}
            </span>
            <div className="crate-plan__reorder-actions">
              <button
                type="button"
                className="crate-btn crate-btn--ghost crate-btn--small"
                data-crate-focus="reorder-abort"
                onClick={() => {
                  reorderAbortRef.current?.abort(
                    new DOMException('Cancelled by user', 'AbortError'),
                  );
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : confirmingReorder && reorderEligibility.ok ? (
          <div className="crate-plan__reorder-bar">
            <span className="crate-plan__reorder-text">
              {(() => {
                const seqCount = plannedTarget?.sequencedCount ?? ordered.length;
                const trailingCount = plannedTarget?.trailingUnsequencedCount ?? 0;
                const trailingNote =
                  trailingCount > 0
                    ? ` ${trailingCount} unanalyzed item${trailingCount === 1 ? '' : 's'} move to the end.`
                    : '';
                return `Reorder ${seqCount} track${seqCount === 1 ? '' : 's'} in "${playlistTitle}"?${trailingNote}`;
              })()}
            </span>
            <div className="crate-plan__reorder-actions">
              <button
                type="button"
                className="crate-btn crate-btn--small"
                data-crate-focus="reorder-confirm"
                onClick={async () => {
                  if (!playlistUri) return;
                  const controller = new AbortController();
                  reorderAbortRef.current = controller;
                  setConfirmingReorder(false);
                  setReorderRunning(true);
                  setReorderActionLabel('Reordering');
                  setReorderProgress({ done: 0, total: plannedMoves.length });
                  setConflictBackupUris(null);

                  const uidByUri = new Map<string, string>();
                  for (const item of rawSnapshot?.items ?? []) {
                    if (item?.kind === 'track' && item?.uid && !uidByUri.has(item.uri)) {
                      uidByUri.set(item.uri, item.uid);
                    }
                  }
                  const orderedUids = ordered
                    .map((t: any) => uidByUri.get(t.uri))
                    .filter(Boolean) as string[];

                  try {
                    const result = await reorderPlaylistInPlace(playlistUri, orderedUids, {
                      signal: controller.signal,
                      onProgress: ({ done, total }: any) => {
                        if (!drawerSignal.aborted) setReorderProgress({ done, total });
                      },
                    });
                    if (drawerSignal.aborted) return;
                    const [nextEntry, nextSnap] = await Promise.all([
                      getLatestReorderEntry(playlistUri).catch(() => null),
                      loadPlaylistRawSnapshot(playlistUri, { signal: drawerSignal }).catch(
                        () => rawSnapshot,
                      ),
                    ]);
                    if (!drawerSignal.aborted) onRefreshReorderMeta(nextSnap, nextEntry);
                    notify(
                      result.movesExecuted > 0
                        ? `Reordered "${playlistTitle}" (${result.movesExecuted} move${result.movesExecuted === 1 ? '' : 's'})`
                        : 'Playlist is already in this order',
                    );
                  } catch (err: any) {
                    if (drawerSignal.aborted) return;
                    const nextEntry = await getLatestReorderEntry(playlistUri).catch(() => null);
                    if (!drawerSignal.aborted) onRefreshReorderMeta(rawSnapshot, nextEntry);
                    if (err?.name === 'AbortError' || controller.signal.aborted) {
                      notify('Playlist reorder cancelled');
                    } else {
                      notify(`Could not reorder playlist: ${err?.message || err}`, true);
                    }
                  } finally {
                    if (reorderAbortRef.current === controller) reorderAbortRef.current = null;
                    if (!drawerSignal.aborted) setReorderRunning(false);
                  }
                }}
              >
                Confirm reorder
              </button>
              <button
                type="button"
                className="crate-btn crate-btn--ghost crate-btn--small"
                data-crate-focus="reorder-cancel"
                onClick={() => setConfirmingReorder(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : conflictBackupUris ? (
          <div className="crate-plan__reorder-bar">
            <span className="crate-plan__reorder-text">
              Playlist changed since it was reordered. Cannot undo in place.
            </span>
            <div className="crate-plan__reorder-actions">
              <button
                type="button"
                className="crate-btn crate-btn--small"
                data-crate-focus="reorder-backup"
                disabled={savingBackup}
                onClick={async () => {
                  setSavingBackup(true);
                  const urisToSave = conflictBackupUris;
                  try {
                    await saveAsNewPlaylist(`${playlistTitle} (Backup)`, urisToSave);
                    if (!drawerSignal.aborted) setConflictBackupUris(null);
                  } finally {
                    if (!drawerSignal.aborted) setSavingBackup(false);
                  }
                }}
              >
                Save original as backup playlist
              </button>
              <button
                type="button"
                className="crate-btn crate-btn--ghost crate-btn--small"
                data-crate-focus="reorder-dismiss"
                onClick={() => setConflictBackupUris(null)}
              >
                Dismiss
              </button>
            </div>
          </div>
        ) : latestReorderEntry ? (
          <div className="crate-plan__reorder-bar">
            <span className="crate-plan__reorder-text">
              {latestReorderEntry.status === 'interrupted'
                ? 'Previous reorder was interrupted.'
                : 'Playlist reordered.'}
            </span>
            <div className="crate-plan__reorder-actions">
              <button
                type="button"
                className="crate-btn crate-btn--small"
                data-crate-focus="reorder-undo"
                onClick={async () => {
                  if (!playlistUri) return;
                  const controller = new AbortController();
                  reorderAbortRef.current = controller;
                  setReorderRunning(true);
                  setReorderActionLabel('Undoing reorder');
                  setReorderProgress({ done: 0, total: 0 });
                  setConflictBackupUris(null);

                  try {
                    const res: any = await undoPlaylistReorder(playlistUri, {
                      signal: controller.signal,
                      onProgress: ({ done, total }: any) => {
                        if (!drawerSignal.aborted) setReorderProgress({ done, total });
                      },
                    });
                    if (drawerSignal.aborted) return;
                    if (res?.status === 'conflict') {
                      setConflictBackupUris(
                        Array.isArray(res.originalUris) ? res.originalUris : [],
                      );
                    } else if (res?.status === 'undone') {
                      const [nextEntry, nextSnap] = await Promise.all([
                        getLatestReorderEntry(playlistUri).catch(() => null),
                        loadPlaylistRawSnapshot(playlistUri, { signal: drawerSignal }).catch(
                          () => rawSnapshot,
                        ),
                      ]);
                      if (!drawerSignal.aborted) onRefreshReorderMeta(nextSnap, nextEntry);
                      notify('Restored original playlist order');
                    }
                  } catch (err: any) {
                    if (drawerSignal.aborted) return;
                    const nextEntry = await getLatestReorderEntry(playlistUri).catch(() => null);
                    if (!drawerSignal.aborted) onRefreshReorderMeta(rawSnapshot, nextEntry);
                    if (err?.name === 'AbortError' || controller.signal.aborted) {
                      notify('Undo cancelled');
                    } else {
                      notify(`Could not undo reorder: ${err?.message || err}`, true);
                    }
                  } finally {
                    if (reorderAbortRef.current === controller) reorderAbortRef.current = null;
                    if (!drawerSignal.aborted) setReorderRunning(false);
                  }
                }}
              >
                Undo reorder
              </button>
            </div>
          </div>
        ) : null
      ) : null}

      <div className="crate-builder__foot-name">
        <input
          type="text"
          className="crate-field crate-builder__name-input"
          aria-label="Playlist name"
          data-crate-focus="playlist-name"
          placeholder={defaultSetName}
          value={customPlaylistName ?? defaultSetName}
          onChange={(event: any) => setCustomPlaylistName(event.target.value)}
        />
        <ExportMenuButton tracks={ordered} setName={setName} bridgeReady={bridgeReady} />
      </div>

      <div className="crate-drawer__actions">
        <button
          type="button"
          className="crate-btn crate-btn--primary"
          data-crate-focus="queue"
          onClick={async () => {
            const ok = await queueTracks(ordered.map((t: any) => t.uri));
            if (ok) notify(`Queued ${ordered.length} tracks in Spotify`);
          }}
        >
          Queue in Spotify
        </button>

        <button
          type="button"
          className="crate-btn"
          data-crate-focus="save"
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            try {
              await saveAsNewPlaylist(
                setName,
                ordered.map((t: any) => t.uri),
              );
            } finally {
              setSaving(false);
            }
          }}
        >
          Save as new playlist
        </button>

        {isPlaylistView ? (
          <button
            type="button"
            className="crate-btn crate-btn--ghost"
            data-crate-focus="reorder-playlist"
            disabled={!reorderEligibility.ok || reorderRunning || confirmingReorder}
            title={
              !reorderEligibility.ok && reorderEligibility.reason
                ? reorderEligibility.reason
                : undefined
            }
            onClick={() => {
              if (!reorderEligibility.ok || reorderRunning || confirmingReorder) return;
              setConflictBackupUris(null);
              setConfirmingReorder(true);
            }}
          >
            Reorder this playlist
          </button>
        ) : null}

        {bridgeReady ? (
          <button
            type="button"
            className="crate-btn"
            data-crate-focus="download"
            disabled={dlActive || allOwned}
            onClick={onStartDownload}
          >
            {downloadLabel}
          </button>
        ) : null}
      </div>

      {disabledReorderReason ? (
        <p className="crate-plan__reorder-hint">{`Reorder unavailable: ${disabledReorderReason}`}</p>
      ) : null}
    </div>
  );
}

function SetPlannerApp({
  partial,
  candidates,
  leftOut,
  startUri,
  isPlaylistView,
  playlistUri,
  drawer,
  footRoot,
  reorderAbortRef,
}: {
  partial: boolean;
  candidates: any[];
  leftOut: any[];
  startUri: string | null;
  isPlaylistView: boolean;
  playlistUri: string | null;
  drawer: ReturnType<typeof openDrawer>;
  footRoot: any;
  reorderAbortRef: { current: AbortController | null };
}) {
  const { useEffect, useMemo, useRef, useState } = getReact();

  const session = useMemo(
    () => createPlannerSession(candidates, { startUri, deferAt: workerThreshold }),
    [],
  );
  const draftContextKey = useMemo(
    () =>
      playlistUri ||
      `selection:${candidates
        .slice(0, 12)
        .map((c) => c.id || c.uri)
        .join(',')}`,
    [],
  );

  const [, setRevision] = useState(0);
  const bump = () => setRevision((n) => n + 1);

  const [pendingPlannerDraft, setPendingPlannerDraft] = useState<PlannerDraft | null>(null);
  const [openBridgeSeamIndex, setOpenBridgeSeamIndex] = useState<number | null>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [previewAtDrop, setPreviewAtDrop] = useState(() => Boolean(CONFIG.previewAtDrop));
  const [dlProgress, setDlProgress] = useState(() => getDownloadProgress());
  const [downloading, setDownloading] = useState(false);
  const [transitionState, setTransitionState] = useState<TransitionPreviewState>(() =>
    getTransitionPreviewState(),
  );

  const [reorderMetaLoading, setReorderMetaLoading] = useState(isPlaylistView && !partial);
  const [rawSnapshot, setRawSnapshot] = useState<any>(null);
  const [latestReorderEntry, setLatestReorderEntry] = useState<any>(null);
  const [idbAvailable, setIdbAvailable] = useState(false);
  const [confirmingReorder, setConfirmingReorder] = useState(false);

  const rowRefs = useRef<Array<HTMLDivElement | null>>([]);
  const dragJustEndedUntilRef = useRef(0);
  const pendingFocusKeyRef = useRef<string | null>(null);
  const focusInsideDrawerRef = useRef(false);

  const draftReady = useRef(false);
  const persistAfterPlan = useRef(false);
  const persistPlanner = () => {
    if (!draftReady.current || pendingPlannerDraft || partial) return;
    if (session.getState().pending) persistAfterPlan.current = true;
    else void savePlannerDraft(draftContextKey, session.getState());
  };

  // Focus retention across row moves, Re-order, and disabled/unmounted controls.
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

  // Inner Escape handler: dismiss inline reorder confirmation or clash bridge picker first.
  const confirmingRef = useRef(confirmingReorder);
  confirmingRef.current = confirmingReorder;
  const bridgeIdxRef = useRef(openBridgeSeamIndex);
  bridgeIdxRef.current = openBridgeSeamIndex;
  useEffect(() => {
    return pushEscapeHandler(ESCAPE_PRIORITY.DRAWER_INNER, () => {
      if (confirmingRef.current) {
        setConfirmingReorder(false);
        return true;
      }
      if (bridgeIdxRef.current !== null) {
        setOpenBridgeSeamIndex(null);
        return true;
      }
      return false;
    });
  }, []);

  // Subscriptions to download queue, transition preview, and global config updates.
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

  // Load saved planner draft + playlist in-place reorder metadata asynchronously.
  useEffect(() => {
    if (partial) return;
    loadPlannerDraft(draftContextKey)
      .then((draft) => {
        draftReady.current = true;
        if (!drawer.signal.aborted && draft) {
          setPendingPlannerDraft(draft);
        }
      })
      .catch(() => {
        draftReady.current = true;
      });

    if (isPlaylistView && playlistUri) {
      Promise.all([
        loadPlaylistRawSnapshot(playlistUri, { signal: drawer.signal }).catch(() => null),
        getLatestReorderEntry(playlistUri).catch(() => null),
        idb.isAvailable().catch(() => false),
      ]).then(([snapshot, latestEntry, hasIdb]) => {
        if (drawer.signal.aborted) return;
        setRawSnapshot(snapshot);
        setLatestReorderEntry(latestEntry);
        setIdbAvailable(Boolean(hasIdb));
        setReorderMetaLoading(false);
      });
    }
  }, [drawer.signal]);

  const state = session.getState();
  const request = state.pending;
  const [failedRequest, setFailedRequest] = useState(null);
  useEffect(() => {
    if (!request || drawer.signal.aborted) return;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    drawer.signal.addEventListener('abort', cancel);
    runPlan(request, controller.signal)
      .then((result) => {
        if (controller.signal.aborted || !session.completePlan(request, result)) return;
        if (persistAfterPlan.current) {
          persistAfterPlan.current = false;
          void savePlannerDraft(draftContextKey, session.getState());
        }
        bump();
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailedRequest(request);
      });
    return () => {
      drawer.signal.removeEventListener('abort', cancel);
      cancel();
    };
  }, [request]);
  const { ordered, analysis, arc, excludeOutliers, excludedCount, manual } = state;
  const roughCount = analysis.roughIndices.length;
  const arcLabel = ARC_PRESETS.find((p) => p.id === arc)?.label || 'Smooth';
  const runtimeLabel = formatApproxRuntime(ordered);
  const bpmSpanLabel = formatBpmSpan(ordered);

  const subtitleText = request
    ? failedRequest === request
      ? 'Could not order this set'
      : `Ordering ${request.tracks.length} tracks…`
    : [
        `${ordered.length} tracks`,
        runtimeLabel,
        bpmSpanLabel,
        leftOut.length > 0 ? `${leftOut.length} left out` : '',
        roughCount === 0
          ? 'every transition mixes'
          : `${roughCount} clash${roughCount === 1 ? '' : 'es'}`,
        manual ? 'your order' : '',
        announcement,
      ]
        .filter(Boolean)
        .join(' · ');

  useEffect(() => {
    drawer.setSubtitle(subtitleText);
  }, [subtitleText]);

  const visible = request ? [] : ordered.slice(0, MAX_ROWS);
  const openBridges = useMemo(
    () =>
      openBridgeSeamIndex == null || request
        ? []
        : session.suggestBridges(openBridgeSeamIndex, [], 3),
    [state, openBridgeSeamIndex],
  );
  const place = (uri: string) => session.getState().ordered.findIndex((t) => t.uri === uri) + 1;

  const { ownedLocations } = useDrawerLibraryStatus(
    ordered,
    drawer.signal,
    Boolean(dlProgress?.active || downloading),
  );

  // Pointer drag-and-drop across rendered rows (excluding locked/pinned rows).
  const dragSig = visible
    .map((t) => {
      const held =
        state.startUri === t.uri || state.endUri === t.uri || state.lockedUris.has(t.uri);
      return `${t.uri}:${held ? 1 : 0}`;
    })
    .join('|');

  useEffect(() => {
    const nodes = rowRefs.current.slice(0, visible.length).filter(Boolean) as HTMLDivElement[];
    if (nodes.length < 2) return undefined;
    const cleanups: Array<() => void> = [];
    for (let idx = 0; idx < nodes.length; idx += 1) {
      const track = visible[idx];
      if (!track) continue;
      const held =
        state.startUri === track.uri ||
        state.endUri === track.uri ||
        state.lockedUris.has(track.uri);
      if (held) continue;
      cleanups.push(
        attachRowDrag(nodes[idx], idx, nodes, {
          scrollHost: drawer.bodyEl,
          onDrop: (toIndex: number) => {
            dragJustEndedUntilRef.current = Date.now() + 120;
            if (toIndex === idx) return;
            session.move(track.uri, toIndex);
            if (place(track.uri) === idx + 1) return;
            setOpenBridgeSeamIndex(null);
            persistPlanner();
            pendingFocusKeyRef.current = `row:${track.uri}`;
            setAnnouncement(
              `${track.title} moved to ${place(track.uri)} of ${session.getState().ordered.length}`,
            );
            bump();
          },
        }),
      );
    }
    return () => {
      for (const detach of cleanups) detach?.();
    };
  }, [dragSig]);

  const moveByKey = (track: any, delta: number, keepRowFocus = false) => {
    const target = session.moveTarget(track.uri, delta);
    if (target < 0 || target >= visible.length) return;
    session.moveBy(track.uri, delta);
    setOpenBridgeSeamIndex(null);
    persistPlanner();
    if (keepRowFocus) pendingFocusKeyRef.current = `row:${track.uri}`;
    setAnnouncement(`${track.title} moved to ${place(track.uri)} of ${ordered.length}`);
    bump();
  };

  const handleStartDownload = async () => {
    setDownloading(true);
    try {
      const currentOrdered = session.getState().ordered;
      const targets =
        ownedLocations.size > 0
          ? currentOrdered.filter((t) => !isTrackOwned(t, ownedLocations))
          : currentOrdered;
      if (targets.length === 0) return;
      await downloadTracks(
        targets.map((t) => t.uri),
        { trackMetaMap: buildTrackMetaMap(targets) },
      );
    } finally {
      if (!drawer.signal.aborted) setDownloading(false);
    }
  };

  const ReactDOM = (globalThis as any).Spicetify?.ReactDOM;
  const hasPortal = typeof ReactDOM?.createPortal === 'function';
  const footerElement = (
    <PlannerFooter
      state={state}
      partial={partial}
      isPlaylistView={isPlaylistView}
      playlistUri={playlistUri}
      drawerSignal={drawer.signal}
      dlProgress={dlProgress}
      downloading={downloading}
      ownedLocations={ownedLocations}
      reorderMetaLoading={reorderMetaLoading}
      rawSnapshot={rawSnapshot}
      latestReorderEntry={latestReorderEntry}
      idbAvailable={idbAvailable}
      confirmingReorder={confirmingReorder}
      setConfirmingReorder={setConfirmingReorder}
      onRefreshReorderMeta={(nextSnap, nextEntry) => {
        setRawSnapshot(nextSnap);
        setLatestReorderEntry(nextEntry);
      }}
      onStartDownload={() => void handleStartDownload()}
      reorderAbortRef={reorderAbortRef}
    />
  );

  useEffect(() => {
    drawer.footerEl.hidden = Boolean(request);
    if (!hasPortal && footRoot) {
      footRoot.render(request ? null : footerElement);
    }
  });

  if (request)
    return (
      <p className="crate-drawer__empty" role="status">
        {failedRequest === request
          ? 'Unable to order these tracks. Close the drawer and try again.'
          : 'Finding transitions…'}
      </p>
    );

  const optionsSummary = activeOptionSummary(state);

  return (
    <>
      <div>
        {partial && (
          <div className="crate-plan__notice" role="status">
            Only part of this playlist loaded. Reopen the planner to retry before reordering it in
            Spotify.
          </div>
        )}
        {pendingPlannerDraft ? (
          <div className="crate-plan__notice crate-draft-banner">
            <span>{`Saved set plan (${pendingPlannerDraft.orderedUris.length} tracks)`}</span>
            <div className="crate-drawer__actions">
              <button
                type="button"
                className="crate-btn crate-btn--small"
                data-crate-focus="planner-draft-resume"
                onClick={() => {
                  const toRestore = pendingPlannerDraft;
                  setPendingPlannerDraft(null);
                  if (toRestore) {
                    session.restoreDraft(toRestore);
                    setAnnouncement('restored saved plan');
                  }
                  bump();
                }}
              >
                Resume plan
              </button>
              <button
                type="button"
                className="crate-btn crate-btn--ghost crate-btn--small"
                data-crate-focus="planner-draft-discard"
                onClick={() => {
                  setPendingPlannerDraft(null);
                  setAnnouncement('');
                  void clearPlannerDraft(draftContextKey);
                }}
              >
                Discard
              </button>
            </div>
          </div>
        ) : null}

        {leftOut.length > 0 ? (
          <details className="crate-drawer__leftout">
            <summary className="crate-drawer__leftout-summary" data-crate-focus="leftout">
              {`${leftOut.length} track${leftOut.length === 1 ? ' is' : 's are'} left out: Spotify has no key or BPM for ${leftOut.length === 1 ? 'it' : 'them'}`}
            </summary>
            <ul className="crate-drawer__leftout-list">
              {leftOut.map((track) => (
                <li key={track.uri || track.title}>
                  {track.artist ? `${track.artist} — ${track.title}` : track.title || track.uri}
                </li>
              ))}
            </ul>
          </details>
        ) : null}

        <div className="crate-drawer__section">
          <div className="crate-drawer__pills" role="group" aria-label="Set arc">
            {ARC_PRESETS.map((preset) => {
              const active = preset.id === arc;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`crate-drawer__pill${active ? ' crate-drawer__pill--active' : ''}`}
                  data-crate-focus={`arc:${preset.id}`}
                  aria-pressed={active}
                  onClick={() => {
                    session.setArc(preset.id);
                    setOpenBridgeSeamIndex(null);
                    setAnnouncement('');
                    persistPlanner();
                    bump();
                  }}
                >
                  <span
                    className="crate-plan__arc-icon"
                    dangerouslySetInnerHTML={{ __html: preset.icon }}
                  />
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>

          {manual ? (
            <div className="crate-plan__notice">
              <span>
                {`You moved tracks by hand, so this order is kept. Re-order sequences it again as ${arcLabel}; locked and pinned tracks stay where they are.`}
              </span>
              <button
                type="button"
                className="crate-btn crate-btn--small"
                data-crate-focus="reorder"
                onClick={() => {
                  session.reorder();
                  setOpenBridgeSeamIndex(null);
                  persistPlanner();
                  setAnnouncement(`re-ordered as ${arcLabel}`);
                  bump();
                }}
              >
                Re-order
              </button>
            </div>
          ) : null}

          <button
            type="button"
            className="crate-plan__options-toggle"
            data-crate-focus="options-toggle"
            aria-expanded={optionsOpen}
            aria-controls="crate-plan-options"
            onClick={() => {
              setOptionsOpen((prev) => !prev);
              setAnnouncement('');
            }}
          >
            <span className="crate-plan__options-left">
              <span className="crate-plan__options-title">Options</span>
              {optionsSummary ? (
                <span className="crate-plan__options-summary">{optionsSummary}</span>
              ) : null}
            </span>
            <span
              className={`crate-plan__options-chevron${optionsOpen ? ' crate-plan__options-chevron--open' : ''}`}
              aria-hidden="true"
              dangerouslySetInnerHTML={{ __html: CHEVRON_SVG }}
            />
          </button>

          <div id="crate-plan-options" className="crate-plan__options-panel" hidden={!optionsOpen}>
            <OptionSegmentedGroup
              groupKey="harmonic"
              labelText="Harmonic style"
              items={HARMONIC_STYLE_OPTIONS}
              isSelected={(item) => item.id === state.harmonicStyle}
              onSelect={(item) => {
                session.setHarmonicStyle(item.id);
                setOpenBridgeSeamIndex(null);
                setAnnouncement('');
                persistPlanner();
                bump();
              }}
            />
            <OptionSegmentedGroup
              groupKey="length"
              labelText="Set length"
              items={SET_LENGTH_OPTIONS}
              isSelected={(item) => item.value === state.targetMinutes}
              onSelect={(item) => {
                session.setTargetMinutes(item.value);
                setOpenBridgeSeamIndex(null);
                setAnnouncement('');
                persistPlanner();
                bump();
              }}
              note={
                state.overBudgetFloor
                  ? 'Pinned and locked tracks already exceed the target length.'
                  : ''
              }
            />
            <OptionSegmentedGroup
              groupKey="artist"
              labelText="Artist spacing"
              items={ARTIST_WINDOW_OPTIONS}
              isSelected={(item) => item.value === state.artistWindow}
              onSelect={(item) => {
                session.setArtistWindow(item.value);
                setOpenBridgeSeamIndex(null);
                setAnnouncement('');
                persistPlanner();
                bump();
              }}
            />
            <OptionSegmentedGroup
              groupKey="mood"
              labelText="Mood"
              items={MOOD_DIRECTION_OPTIONS}
              isSelected={(item) => item.id === (state.moodAvailable ? state.moodDirection : 'off')}
              onSelect={(item) => {
                session.setMoodDirection(item.id);
                setOpenBridgeSeamIndex(null);
                setAnnouncement('');
                persistPlanner();
                bump();
              }}
              disabled={!state.moodAvailable}
              note={
                state.moodAvailable
                  ? ''
                  : 'Mood needs valence data on at least half of these tracks.'
              }
            />
          </div>

          {state.excludableCount > 0 || excludedCount > 0 ? (
            <div className="crate-drawer__actions">
              <button
                type="button"
                className="crate-btn crate-btn--ghost"
                data-crate-focus="outliers"
                onClick={() => {
                  session.toggleExcludeOutliers();
                  setOpenBridgeSeamIndex(null);
                  setAnnouncement('');
                  persistPlanner();
                  bump();
                }}
              >
                {excludeOutliers
                  ? `Restore ${excludedCount} excluded`
                  : `Exclude ${state.excludableCount} outlier${state.excludableCount === 1 ? '' : 's'}`}
              </button>
            </div>
          ) : null}

          <PlannerArcGraph
            ordered={ordered}
            seams={analysis.seams}
            onSelectTrack={(track) => {
              const node = Array.from(
                drawer.bodyEl.querySelectorAll<HTMLElement>('[data-crate-focus]'),
              ).find((n) => n.dataset?.crateFocus === `row:${track.uri}`);
              node?.focus?.();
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
          </div>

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

        <div className="crate-drawer__list">
          <p className="crate-picker__hint">
            Drag or press Alt+↑ / Alt+↓ to move · lock tracks to hold their slot.
          </p>

          {visible.map((track, i) => {
            const seam = i > 0 ? analysis.seams[i - 1] : null;
            const prevTrack = i > 0 ? visible[i - 1] : null;
            const isRough = seam?.level === 'clash';
            const isBridgeOpen = openBridgeSeamIndex === i;
            const isSeamMixActive = Boolean(
              prevTrack &&
              transitionState.active &&
              transitionState.fromUri === prevTrack.uri &&
              transitionState.toUri === track.uri,
            );

            const isStart = state.startUri === track.uri;
            const isEnd = state.endUri === track.uri;
            const isLocked = state.lockedUris.has(track.uri);
            const held = isStart || isEnd || isLocked;

            const canUp = !held && session.moveTarget(track.uri, -1) >= 0;
            const downTarget = !held ? session.moveTarget(track.uri, 1) : -1;
            const canDown = !held && downTarget >= 0 && downTarget < visible.length;

            return (
              <div key={track.uri} className="crate-builder__trail-entry">
                {seam ? (
                  <>
                    <div
                      className={`crate-drawer__seam${isRough ? ' crate-drawer__seam--rough' : ''}`}
                    >
                      <span className="crate-drawer__seam-text">
                        {isRough ? (
                          <span
                            className="crate-drawer__seam-icon"
                            aria-hidden="true"
                            dangerouslySetInnerHTML={{ __html: ICON_FIT_CLASH }}
                          />
                        ) : null}
                        <span>
                          {isRough ? `${transitionWord(seam)} · ${seam.summary}` : seam.summary}
                        </span>
                      </span>
                      {prevTrack ? (
                        <button
                          type="button"
                          className={`crate-btn crate-btn--ghost crate-btn--icon crate-seam__mix${isSeamMixActive ? ' crate-suggest__mix--active' : ''}`}
                          data-crate-focus={`seam-mix:${i}`}
                          aria-pressed={isSeamMixActive}
                          title={
                            isSeamMixActive
                              ? 'Stop transition preview'
                              : 'Hear mix: play outgoing outro (~8s) into incoming drop'
                          }
                          aria-label={
                            isSeamMixActive
                              ? `Stop mix preview into ${track.title}`
                              : `Hear mix from ${prevTrack.title} into ${track.title}`
                          }
                          onClick={(event) => {
                            event.stopPropagation();
                            previewTransition(prevTrack, track, { signal: drawer.signal });
                          }}
                          dangerouslySetInnerHTML={{ __html: ICON_MIX }}
                        />
                      ) : null}
                    </div>

                    {isRough ? (
                      <div className="crate-plan__bridge-bar">
                        <button
                          type="button"
                          className="crate-btn crate-btn--ghost crate-btn--small crate-plan__fix-btn"
                          data-crate-focus={`fix-clash:${i}`}
                          aria-expanded={isBridgeOpen}
                          onClick={() => setOpenBridgeSeamIndex(isBridgeOpen ? null : i)}
                        >
                          {isBridgeOpen ? 'Hide bridges' : 'Fix clash'}
                        </button>

                        {isBridgeOpen ? (
                          <div className="crate-plan__bridge-list">
                            {openBridges.length === 0 ? (
                              <span>No unlocked track fits both sides.</span>
                            ) : null}
                            {openBridges.map((pick) => {
                              const titleText = pick.track.artist
                                ? `${pick.track.title} — ${pick.track.artist}`
                                : pick.track.title;
                              return (
                                <div key={pick.track.uri} className="crate-plan__bridge-item">
                                  <span className="crate-plan__bridge-desc">
                                    <span className="crate-plan__bridge-head">
                                      <ReactKeyChip camelot={pick.track.camelot} />
                                      <span className="crate-plan__bridge-title" title={titleText}>
                                        {titleText}
                                      </span>
                                    </span>
                                    <span className="crate-plan__bridge-hops">
                                      {`${formatBpm(pick.track.tempo)} · ${pick.left.move} → ${pick.right.move}`}
                                    </span>
                                  </span>
                                  <div className="crate-drawer__actions">
                                    <button
                                      type="button"
                                      className="crate-btn crate-btn--ghost crate-btn--icon"
                                      data-crate-focus={`preview:${pick.track.uri}`}
                                      aria-label={`Preview ${pick.track.title}`}
                                      title="Preview track"
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        previewTrack(pick.track.uri, {
                                          atDrop: previewAtDrop,
                                          durationMs: pick.track.duration_ms ?? null,
                                        });
                                      }}
                                      dangerouslySetInnerHTML={{ __html: ICON_PLAY }}
                                    />
                                    <button
                                      type="button"
                                      className="crate-btn crate-btn--small"
                                      data-crate-focus={`bridge:${i}:${pick.track.uri}`}
                                      onClick={() => {
                                        session.bridgeSeam(i, pick.track);
                                        setOpenBridgeSeamIndex(null);
                                        persistPlanner();
                                        pendingFocusKeyRef.current = `row:${pick.track.uri}`;
                                        setAnnouncement(
                                          `${pick.track.title} bridged seam at ${place(pick.track.uri)}`,
                                        );
                                        bump();
                                      }}
                                    >
                                      Bridge here
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </>
                ) : null}

                <div
                  ref={(node) => {
                    rowRefs.current[i] = node;
                  }}
                  className={`crate-drawer__row crate-plan__row${held ? ' crate-plan__row--held' : ''}`}
                  role="group"
                  tabIndex={0}
                  data-crate-focus={`row:${track.uri}`}
                  aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                  aria-label={[
                    `${i + 1}. ${track.artist ? `${track.title} — ${track.artist}` : track.title}`,
                    track.camelot,
                    formatBpm(track.tempo),
                    isStart
                      ? 'start of the set'
                      : isEnd
                        ? 'end of the set'
                        : isLocked
                          ? 'locked'
                          : '',
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  title={
                    held
                      ? 'Click to preview. Unlock or unpin to move.'
                      : 'Click to preview. Drag, or press Alt+↑ or Alt+↓, to move.'
                  }
                  onClick={(event) => {
                    if (Date.now() < dragJustEndedUntilRef.current) {
                      dragJustEndedUntilRef.current = 0;
                      return;
                    }
                    if ((event.target as HTMLElement | null)?.closest?.('button')) return;
                    previewTrack(track.uri, {
                      atDrop: previewAtDrop,
                      durationMs: track.duration_ms ?? null,
                    });
                  }}
                  onKeyDown={(event) => {
                    if ((event.target as HTMLElement | null)?.closest?.('button')) return;
                    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
                      event.preventDefault();
                      event.stopPropagation();
                      moveByKey(track, event.key === 'ArrowUp' ? -1 : 1, true);
                      return;
                    }
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      previewTrack(track.uri, {
                        atDrop: previewAtDrop,
                        durationMs: track.duration_ms ?? null,
                      });
                    }
                  }}
                >
                  <span className="crate-picker__index">{String(i + 1)}</span>
                  <span className="crate-picker__title">
                    <TrackCoverThumb cover={track.cover} />
                    <ReactKeyChip camelot={track.camelot} />
                    <span className="crate-track">
                      <span className="crate-track__title" title={track.title}>
                        {track.title}
                      </span>
                      <span className="crate-track__sub">
                        <TrackStatusBadge
                          track={track}
                          ownedLocations={ownedLocations}
                          dlProgress={dlProgress}
                        />
                        {track.artist ? (
                          <span className="crate-track__artist" title={track.artist}>
                            {track.artist}
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </span>

                  <span
                    className="crate-plan__flag"
                    dangerouslySetInnerHTML={
                      isLocked && !isStart && !isEnd ? { __html: ICON_LOCK } : undefined
                    }
                  >
                    {isStart ? 'Start' : isEnd ? 'End' : undefined}
                  </span>

                  <span className="crate-picker__meta">{formatBpm(track.tempo)}</span>

                  <span className="crate-drawer__actions crate-plan__tools">
                    {!held && visible.length > 1 ? (
                      <>
                        <button
                          type="button"
                          className="crate-btn crate-btn--ghost crate-btn--icon crate-plan__tool"
                          data-crate-focus={`up:${track.uri}`}
                          disabled={!canUp}
                          title="Move up"
                          aria-label={`Move up: ${track.title}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            moveByKey(track, -1);
                          }}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="crate-btn crate-btn--ghost crate-btn--icon crate-plan__tool"
                          data-crate-focus={`down:${track.uri}`}
                          disabled={!canDown}
                          title="Move down"
                          aria-label={`Move down: ${track.title}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            moveByKey(track, 1);
                          }}
                        >
                          ↓
                        </button>
                      </>
                    ) : null}

                    <button
                      type="button"
                      className="crate-btn crate-btn--ghost crate-btn--icon crate-plan__tool"
                      data-crate-focus={`start:${track.uri}`}
                      aria-pressed={isStart}
                      title={isStart ? 'Unpin from the start' : 'Start here'}
                      aria-label={`${isStart ? 'Unpin from the start' : 'Start here'}: ${track.title}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        session.setStart(track.uri);
                        setOpenBridgeSeamIndex(null);
                        persistPlanner();
                        pendingFocusKeyRef.current = `start:${track.uri}`;
                        setAnnouncement(
                          `${track.title} ${isStart ? 'unpinned' : 'starts the set'}`,
                        );
                        bump();
                      }}
                      dangerouslySetInnerHTML={{ __html: ICON_PIN_START }}
                    />

                    <button
                      type="button"
                      className="crate-btn crate-btn--ghost crate-btn--icon crate-plan__tool"
                      data-crate-focus={`end:${track.uri}`}
                      aria-pressed={isEnd}
                      title={isEnd ? 'Unpin from the end' : 'End here'}
                      aria-label={`${isEnd ? 'Unpin from the end' : 'End here'}: ${track.title}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        session.setEnd(track.uri);
                        setOpenBridgeSeamIndex(null);
                        persistPlanner();
                        pendingFocusKeyRef.current = `end:${track.uri}`;
                        setAnnouncement(`${track.title} ${isEnd ? 'unpinned' : 'ends the set'}`);
                        bump();
                      }}
                      dangerouslySetInnerHTML={{ __html: ICON_PIN_END }}
                    />

                    <button
                      type="button"
                      className="crate-btn crate-btn--ghost crate-btn--icon crate-plan__tool"
                      data-crate-focus={`lock:${track.uri}`}
                      aria-pressed={isLocked}
                      disabled={isStart || isEnd}
                      title={isLocked ? 'Unlock' : 'Lock in place'}
                      aria-label={`${isLocked ? 'Unlock' : 'Lock in place'}: ${track.title}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        session.toggleLock(track.uri);
                        setOpenBridgeSeamIndex(null);
                        persistPlanner();
                        pendingFocusKeyRef.current = `lock:${track.uri}`;
                        setAnnouncement(
                          `${track.title} ${isLocked ? 'unlocked' : `locked at ${i + 1}`}`,
                        );
                        bump();
                      }}
                      dangerouslySetInnerHTML={{ __html: ICON_LOCK }}
                    />
                  </span>
                </div>
              </div>
            );
          })}

          {ordered.length > MAX_ROWS ? (
            <p className="crate-picker__hint">
              {`Showing the first ${MAX_ROWS}; only these can be moved, locked or pinned. Queue, Save, and Export include all ${ordered.length} tracks.`}
            </p>
          ) : null}
        </div>
      </div>

      {hasPortal ? ReactDOM.createPortal(footerElement, drawer.footerEl) : null}
    </>
  );
}

export async function openSetPlanner(uris: any) {
  const selected = Array.isArray(uris) ? uris : uris ? [uris] : [];
  const startUri = selected.length === 1 ? selected[0] : null;
  const isSelectionMode = selected.length > 1;

  const pathname = (globalThis as any).Spicetify?.Platform?.History?.location?.pathname || '';
  const [, pathKind, pathId] = pathname.split('/');
  const isPlaylistView = !isSelectionMode && pathKind === 'playlist' && Boolean(pathId);
  const playlistUri = isPlaylistView ? `spotify:playlist:${pathId}` : null;

  let bodyRoot: any = null;
  let footRoot: any = null;
  const reorderAbortRef: { current: AbortController | null } = { current: null };

  const loadingNode = document.createElement('p');
  loadingNode.className = 'crate-drawer__empty';
  loadingNode.textContent = 'Reading track list…';

  const drawer = openDrawer({
    title: 'Order as a set',
    subtitle: isSelectionMode ? `${selected.length} selected tracks` : 'Reading the list…',
    body: loadingNode,
    onClose: () => {
      cancelTransitionPreview();
      if (reorderAbortRef.current && !reorderAbortRef.current.signal.aborted) {
        reorderAbortRef.current.abort(new DOMException('Drawer closed', 'AbortError'));
      }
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
    tracks = await resolvePlannerTracks(selected, {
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

  const candidates = tracks.map(hydrateCandidate).filter(Boolean);
  const leftOut = tracksLeftOut(tracks, candidates);
  if (candidates.length < 2) {
    drawer.setSubtitle('Not enough analysed tracks');
    const emptyNode = document.createElement('p');
    emptyNode.className = 'crate-drawer__empty';
    emptyNode.textContent = 'Not enough tracks with key and BPM data to order a set.';
    drawer.setBody(emptyNode);
    return;
  }

  const ReactDOM = (globalThis as any).Spicetify?.ReactDOM;
  if (!ReactDOM?.createRoot && typeof ReactDOM?.render !== 'function') {
    throw new Error('Spicetify.ReactDOM is required to render Set Planner');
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

  const partial = isPlaylistView && Boolean((tracks as any).renderedOnly || (tracks as any).capped);
  const appElement = (
    <SetPlannerApp
      partial={partial}
      candidates={candidates}
      leftOut={leftOut}
      startUri={startUri}
      isPlaylistView={isPlaylistView}
      playlistUri={playlistUri}
      drawer={drawer}
      footRoot={footRoot}
      reorderAbortRef={reorderAbortRef}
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

export function registerSetlistMenu() {
  const item = new Spicetify.ContextMenu.Item(
    'Order this list as a set',
    (uris: string[]) => {
      void openSetPlanner(uris);
    },
    (uris: string[]) =>
      Array.isArray(uris) && uris.length > 0 && uris.every((uri) => isTrackUri(uri)),
    'queue',
  );
  item.register();

  return () => {
    item.deregister?.();
  };
}
