/**
 * "Order this list as a set" — actionable Set Planner in the slide-over drawer.
 *
 * Pure planner state lives in `plannerSession.ts`, pointer drag in `rowDrag.ts`, and shared
 * Spotify playback/queue/export helpers in `spotifyActions.ts`.
 */

import { CONFIG, DOWNLOAD_FORMAT_BY_ID, isBridgeConfigured } from '../config.ts';
import { idb, trackDb } from '../data/trackCache.ts';
import { downloadTracks } from '../download/menu.ts';
import {
  cancelActiveDownloads,
  getDownloadProgress,
  setDownloadDrawerOpen,
  subscribeDownloadProgress,
} from '../download/progress.ts';
import { formatBpm } from '../music/format.ts';
import { transitionWord } from '../music/mixing.ts';
import { loadContextTracks, loadPlaylistRawSnapshot } from '../spotify/contextTracks.ts';
import { getTrackInfoBatch } from '../spotify/metadata.ts';
import {
  buildTargetUids,
  checkReorderEligibility,
  computeMinimalMoves,
  getLatestReorderEntry,
  reorderPlaylistInPlace,
  undoPlaylistReorder,
} from '../spotify/playlistReorder.ts';
import { isTrackUri, parseTrackId } from '../spotify/uri.ts';
import { keyChip } from '../ui/chip.ts';
import { ICON_FIT_CLASH, ICON_LOCK, ICON_PIN_END, ICON_PIN_START } from '../ui/icons.ts';
import { ESCAPE_PRIORITY, pushEscapeHandler } from '../ui/overlays.ts';
import { el } from '../utils/dom.ts';
import { openDrawer } from './drawer.ts';
import { createArcGraph } from './arcGraph.ts';
import {
  clearPlannerDraft,
  loadPlannerDraft,
  savePlannerDraft,
  type PlannerDraft,
} from './drafts.ts';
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
import { attachRowDrag, dropIndex } from './rowDrag.ts';
import {
  buildAuditionBar,
  buildExportButtons,
  buildTrackMetaMap,
  exportLinkNote,
  hydrateCandidate,
  notify,
  previewButton,
  previewTrack,
  queueTracks,
  readDomTrackDetails,
  saveAsNewPlaylist,
  setFileName,
  setlistText,
  triggerFileDownload,
  unqueueTracks,
} from './spotifyActions.ts';

export {
  ARC_PRESETS,
  ARTIST_WINDOW_OPTIONS,
  HARMONIC_STYLE_OPTIONS,
  MOOD_DIRECTION_OPTIONS,
  SET_LENGTH_OPTIONS,
  buildExportButtons,
  buildTrackMetaMap,
  createPlannerSession,
  dropIndex,
  exportLinkNote,
  hydrateCandidate,
  previewButton,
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

function leftOutNotice(leftOut) {
  const count = leftOut.length;
  const details = el('details', 'crate-drawer__leftout');
  const summary = el(
    'summary',
    'crate-drawer__leftout-summary',
    `${count} track${count === 1 ? ' is' : 's are'} left out: Spotify has no key or BPM for ${count === 1 ? 'it' : 'them'}`,
  );
  summary.dataset.crateFocus = 'leftout';
  details.appendChild(summary);
  const list = el('ul', 'crate-drawer__leftout-list');
  for (const track of leftOut) {
    list.appendChild(
      el('li', '', track.artist ? `${track.artist} — ${track.title}` : track.title || track.uri),
    );
  }
  details.appendChild(list);
  return details;
}

export async function resolvePlannerTracks(uris, { signal, onProgress }: any = {}) {
  const uniqueSelected = Array.from(
    new Set((Array.isArray(uris) ? uris : []).filter((u) => isTrackUri(u))),
  );

  if (uniqueSelected.length > 1) {
    const ids = uniqueSelected.map((uri) => parseTrackId(uri)).filter(Boolean);
    const missingIds = ids.filter((id) => !trackDb[id]);
    if (missingIds.length > 0) {
      onProgress?.({ done: 0, total: missingIds.length });
      await getTrackInfoBatch(missingIds, { signal });
      onProgress?.({ done: missingIds.length, total: missingIds.length });
    }
    if (signal?.aborted) throw signal.reason ?? new DOMException('Aborted', 'AbortError');

    return uniqueSelected.map((uri) => {
      const dom = readDomTrackDetails(uri);
      const id = parseTrackId(uri) || '';
      return {
        uri,
        id,
        title: dom?.title || 'Unknown track',
        artist: dom?.artist || '',
        album: dom?.album || '',
        duration_ms: trackDb[id]?.duration_ms ?? null,
      };
    });
  }

  return loadContextTracks({ signal, onProgress });
}

function focusRow(container, uri) {
  for (const node of container?.querySelectorAll?.('[data-crate-focus]') ?? []) {
    if (node.dataset?.crateFocus === `row:${uri}`) {
      node.focus?.();
      return;
    }
  }
}

export async function openSetPlanner(uris) {
  const selected = Array.isArray(uris) ? uris : uris ? [uris] : [];
  const startUri = selected.length === 1 ? selected[0] : null;
  const isSelectionMode = selected.length > 1;

  const pathname = (globalThis as any).Spicetify?.Platform?.History?.location?.pathname || '';
  const [, pathKind, pathId] = pathname.split('/');
  const isPlaylistView = !isSelectionMode && pathKind === 'playlist' && Boolean(pathId);
  const playlistUri = isPlaylistView ? `spotify:playlist:${pathId}` : null;

  let unsubscribeDownload = null;
  let removeInnerEscape: (() => void) | null = null;
  let dragCleanups: Array<() => void> = [];
  let reorderAbortController: AbortController | null = null;
  let renderFooterFn: (() => void) | null = null;
  let dlProgress = getDownloadProgress();

  const clearDragCleanups = () => {
    for (const detach of dragCleanups) detach?.();
    dragCleanups = [];
  };

  const drawer = openDrawer({
    title: 'Order as a set',
    subtitle: isSelectionMode ? `${selected.length} selected tracks` : 'Reading the list…',
    body: el('p', 'crate-drawer__empty', 'Reading track list…'),
    onClose: () => {
      clearDragCleanups();
      removeInnerEscape?.();
      removeInnerEscape = null;
      if (reorderAbortController && !reorderAbortController.signal.aborted) {
        reorderAbortController.abort(new DOMException('Drawer closed', 'AbortError'));
      }
      unsubscribeDownload?.();
      unsubscribeDownload = null;
      setDownloadDrawerOpen(false);
    },
  });

  setDownloadDrawerOpen(true);
  unsubscribeDownload = subscribeDownloadProgress((snapshot) => {
    dlProgress = snapshot;
    if (!drawer.signal.aborted && renderFooterFn) renderFooterFn();
  });

  let tracks;
  try {
    tracks = await resolvePlannerTracks(selected, {
      signal: drawer.signal,
      onProgress: ({ done, total }: any) => {
        if (drawer.signal.aborted) return;
        if (total > 0) {
          // The count goes in the subtitle, the drawer's live status line, so it is announced.
          drawer.setSubtitle(`Loading track details… ${done} / ${total}`);
          drawer.setBody(el('p', 'crate-drawer__empty', 'Loading track details…'));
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
    drawer.setBody(
      el('p', 'crate-drawer__empty', 'Not enough tracks with key and BPM data to order a set.'),
    );
    return;
  }

  const session = createPlannerSession(candidates, { startUri });
  const draftContextKey =
    playlistUri ||
    `selection:${candidates
      .slice(0, 12)
      .map((c) => c.id || c.uri)
      .join(',')}`;
  let pendingPlannerDraft: PlannerDraft | null = null;
  let openBridgeSeamIndex: number | null = null;
  let optionsOpen = false;
  let downloading = false;
  // What the last edit did, for the status line; shown by the next render and then dropped.
  let announcement = '';
  let dragJustEnded = false;

  const persistPlanner = () => {
    void savePlannerDraft(draftContextKey, session.getState());
  };

  // In-place playlist reorder state (single-playlist view only).
  let reorderMetaLoading = isPlaylistView;
  let rawSnapshot: any = null;
  let latestReorderEntry: any = null;
  let idbAvailable = false;
  let confirmingReorder = false;
  let reorderRunning = false;
  let reorderActionLabel = 'Reordering';
  let reorderProgress = { done: 0, total: 0 };
  let conflictBackupUris: string[] | null = null;
  let customPlaylistName: string | null = null;

  removeInnerEscape = pushEscapeHandler(ESCAPE_PRIORITY.DRAWER_INNER, () => {
    if (confirmingReorder) {
      confirmingReorder = false;
      renderFooter();
      return true;
    }
    if (openBridgeSeamIndex !== null) {
      openBridgeSeamIndex = null;
      render();
      return true;
    }
    return false;
  });

  const render = () => {
    clearDragCleanups();
    const state = session.getState();
    const { ordered, analysis, arc, excludeOutliers, excludedCount, manual } = state;
    const roughCount = analysis.roughIndices.length;
    const arcLabel = ARC_PRESETS.find((p) => p.id === arc)?.label || 'Smooth';
    const runtimeLabel = formatApproxRuntime(ordered);
    const bpmSpanLabel = formatBpmSpan(ordered);

    // The subtitle is the drawer's live status line, so what a move or a lock just did is said
    // there, once, after the counts it changed.
    drawer.setSubtitle(
      [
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
        .join(' · '),
    );
    announcement = '';

    const bodyFrag = el('div');

    if (pendingPlannerDraft) {
      const draftBanner = el('div', 'crate-plan__notice crate-draft-banner');
      draftBanner.appendChild(
        el('span', '', `Saved set plan (${pendingPlannerDraft.orderedUris.length} tracks)`),
      );
      const draftActions = el('div', 'crate-drawer__actions');
      const resumeBtn = el('button', 'crate-btn crate-btn--small', 'Resume plan');
      resumeBtn.type = 'button';
      resumeBtn.dataset.crateFocus = 'planner-draft-resume';
      resumeBtn.addEventListener('click', () => {
        const toRestore = pendingPlannerDraft;
        pendingPlannerDraft = null;
        if (toRestore) {
          session.restoreDraft(toRestore);
          announcement = 'restored saved plan';
        }
        render();
      });
      const discardBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'Discard');
      discardBtn.type = 'button';
      discardBtn.dataset.crateFocus = 'planner-draft-discard';
      discardBtn.addEventListener('click', () => {
        pendingPlannerDraft = null;
        void clearPlannerDraft(draftContextKey);
        render();
      });
      draftActions.append(resumeBtn, discardBtn);
      draftBanner.appendChild(draftActions);
      bodyFrag.appendChild(draftBanner);
    }

    // Say which tracks are missing from the set, and why, before anything is saved or exported.
    if (leftOut.length > 0) bodyFrag.appendChild(leftOutNotice(leftOut));

    // Arc preset selector + immediate manual-mode apply notice + collapsed Options disclosure.
    const arcSection = el('div', 'crate-drawer__section');
    const pills = el('div', 'crate-drawer__pills');
    pills.setAttribute('role', 'group');
    pills.setAttribute('aria-label', 'Set arc');
    for (const preset of ARC_PRESETS) {
      const pill = el(
        'button',
        `crate-drawer__pill${preset.id === arc ? ' crate-drawer__pill--active' : ''}`,
      );
      pill.type = 'button';
      pill.dataset.crateFocus = `arc:${preset.id}`;
      pill.setAttribute('aria-pressed', String(preset.id === arc));
      const glyph = el('span', 'crate-plan__arc-icon');
      glyph.innerHTML = preset.icon;
      pill.append(glyph, el('span', '', preset.label));
      pill.addEventListener('click', () => {
        session.setArc(preset.id);
        openBridgeSeamIndex = null;
        persistPlanner();
        render();
      });
      pills.appendChild(pill);
    }
    arcSection.appendChild(pills);

    // Placed directly below the arc pills so clicking an arc while in manual order shows
    // the Apply / Re-order action immediately next to the clicked control.
    if (manual) {
      const notice = el('div', 'crate-plan__notice');
      notice.appendChild(
        el(
          'span',
          '',
          `You moved tracks by hand, so this order is kept. Re-order sequences it again as ${arcLabel}; locked and pinned tracks stay where they are.`,
        ),
      );
      const reorderBtn = el('button', 'crate-btn crate-btn--small', 'Re-order');
      reorderBtn.type = 'button';
      reorderBtn.dataset.crateFocus = 'reorder';
      reorderBtn.addEventListener('click', () => {
        session.reorder();
        openBridgeSeamIndex = null;
        persistPlanner();
        announcement = `re-ordered as ${arcLabel}`;
        render();
      });
      notice.appendChild(reorderBtn);
      arcSection.appendChild(notice);
    }

    const optionsSummary = activeOptionSummary(state);
    const optionsToggle = el('button', 'crate-plan__options-toggle');
    optionsToggle.type = 'button';
    optionsToggle.dataset.crateFocus = 'options-toggle';
    optionsToggle.setAttribute('aria-expanded', String(optionsOpen));
    optionsToggle.setAttribute('aria-controls', 'crate-plan-options');
    const optionsLeft = el('span', 'crate-plan__options-left');
    optionsLeft.appendChild(el('span', 'crate-plan__options-title', 'Options'));
    if (optionsSummary) {
      optionsLeft.appendChild(el('span', 'crate-plan__options-summary', optionsSummary));
    }
    const optionsChevron = el(
      'span',
      `crate-plan__options-chevron${optionsOpen ? ' crate-plan__options-chevron--open' : ''}`,
    );
    optionsChevron.setAttribute('aria-hidden', 'true');
    optionsChevron.innerHTML = CHEVRON_SVG;
    optionsToggle.append(optionsLeft, optionsChevron);
    optionsToggle.addEventListener('click', () => {
      optionsOpen = !optionsOpen;
      render();
    });
    arcSection.appendChild(optionsToggle);

    const optionsPanel = el('div', 'crate-plan__options-panel');
    optionsPanel.id = 'crate-plan-options';
    optionsPanel.hidden = !optionsOpen;

    const addOptionGroup = (
      groupKey,
      labelText,
      items,
      isSelected,
      onSelect,
      { disabled = false, note = '' }: any = {},
    ) => {
      const group = el('div', 'crate-plan__option-group');
      group.appendChild(el('span', 'crate-plan__option-label', labelText));
      const seg = el('div', 'crate-plan__segmented');
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', labelText);
      for (const item of items) {
        const selectedOpt = isSelected(item);
        const btn = el(
          'button',
          `crate-plan__seg-btn${selectedOpt ? ' crate-plan__seg-btn--active' : ''}`,
          item.label,
        );
        btn.type = 'button';
        btn.dataset.crateFocus = `opt:${groupKey}:${item.id}`;
        btn.setAttribute('aria-pressed', String(selectedOpt));
        btn.disabled = disabled;
        btn.addEventListener('click', () => {
          if (btn.disabled) return;
          onSelect(item);
          openBridgeSeamIndex = null;
          persistPlanner();
          render();
        });
        seg.appendChild(btn);
      }
      group.appendChild(seg);
      if (note) {
        group.appendChild(el('p', 'crate-plan__option-note', note));
      }
      optionsPanel.appendChild(group);
    };

    addOptionGroup(
      'harmonic',
      'Harmonic style',
      HARMONIC_STYLE_OPTIONS,
      (item) => item.id === state.harmonicStyle,
      (item) => session.setHarmonicStyle(item.id),
    );
    addOptionGroup(
      'length',
      'Set length',
      SET_LENGTH_OPTIONS,
      (item) => item.value === state.targetMinutes,
      (item) => session.setTargetMinutes(item.value),
      {
        note: state.overBudgetFloor
          ? 'Pinned and locked tracks already exceed the target length.'
          : '',
      },
    );
    addOptionGroup(
      'artist',
      'Artist spacing',
      ARTIST_WINDOW_OPTIONS,
      (item) => item.value === state.artistWindow,
      (item) => session.setArtistWindow(item.value),
    );
    addOptionGroup(
      'mood',
      'Mood',
      MOOD_DIRECTION_OPTIONS,
      (item) => item.id === (state.moodAvailable ? state.moodDirection : 'off'),
      (item) => session.setMoodDirection(item.id),
      {
        disabled: !state.moodAvailable,
        note: state.moodAvailable
          ? ''
          : 'Mood needs valence data on at least half of these tracks.',
      },
    );
    arcSection.appendChild(optionsPanel);

    if (state.excludableCount > 0 || excludedCount > 0) {
      const controls = el('div', 'crate-drawer__actions');
      const outlierCount = state.excludableCount;
      const outlierLabel = excludeOutliers
        ? `Restore ${excludedCount} excluded`
        : `Exclude ${outlierCount} outlier${outlierCount === 1 ? '' : 's'}`;
      const outlierBtn = el('button', 'crate-btn crate-btn--ghost', outlierLabel);
      outlierBtn.type = 'button';
      outlierBtn.dataset.crateFocus = 'outliers';
      outlierBtn.addEventListener('click', () => {
        session.toggleExcludeOutliers();
        openBridgeSeamIndex = null;
        persistPlanner();
        render();
      });
      controls.appendChild(outlierBtn);
      arcSection.appendChild(controls);
    }

    const arcGraph = createArcGraph(ordered, analysis.seams, {
      onSelectTrack: (track) => {
        focusRow(drawer.bodyEl, track.uri);
      },
    });
    if (arcGraph) arcSection.appendChild(arcGraph);
    arcSection.appendChild(buildAuditionBar());

    bodyFrag.appendChild(arcSection);

    // Ordered track list with inline transition seams.
    const list = el('div', 'crate-drawer__list');
    const visible = ordered.slice(0, MAX_ROWS);
    const rowNodes = [];

    list.appendChild(
      el(
        'p',
        'crate-picker__hint',
        'Drag or press Alt+↑ / Alt+↓ to move · lock tracks to hold their slot.',
      ),
    );

    const place = (uri) => session.getState().ordered.findIndex((t) => t.uri === uri) + 1;
    const afterEdit = (uri, text) => {
      openBridgeSeamIndex = null;
      persistPlanner();
      announcement = text;
      render();
      // The row was rebuilt; keyboard focus goes back to the control it was on, and after a drag,
      // where nothing in the list had it, to the moved row.
      if (!drawer.bodyEl.contains?.(document.activeElement)) focusRow(drawer.bodyEl, uri);
    };
    const moveByKey = (track, delta) => {
      const target = session.moveTarget(track.uri, delta);
      // Only rows on screen can be edited; a move may not carry one past the last of them.
      if (target < 0 || target >= visible.length) return;
      session.moveBy(track.uri, delta);
      afterEdit(track.uri, `${track.title} moved to ${place(track.uri)} of ${ordered.length}`);
    };

    for (let i = 0; i < visible.length; i += 1) {
      if (i > 0) {
        const seam = analysis.seams[i - 1];
        if (seam) {
          const isRough = seam.level === 'clash';
          const seamEl = el(
            'div',
            `crate-drawer__seam${isRough ? ' crate-drawer__seam--rough' : ''}`,
          );
          const seamText = el('span', 'crate-drawer__seam-text');
          if (isRough) {
            const clashIcon = el('span', 'crate-drawer__seam-icon');
            clashIcon.setAttribute('aria-hidden', 'true');
            clashIcon.innerHTML = ICON_FIT_CLASH;
            seamText.appendChild(clashIcon);
          }
          seamText.appendChild(
            el('span', '', isRough ? `${transitionWord(seam)} · ${seam.summary}` : seam.summary),
          );
          seamEl.appendChild(seamText);
          list.appendChild(seamEl);

          if (isRough) {
            const bridges = session.suggestBridges(i, [], 3);
            if (bridges.length > 0) {
              const bridgeBar = el('div', 'crate-plan__bridge-bar');
              const isOpen = openBridgeSeamIndex === i;
              const fixBtn = el(
                'button',
                'crate-btn crate-btn--ghost crate-btn--small crate-plan__fix-btn',
                isOpen ? 'Hide bridges' : `Fix clash (${bridges.length})`,
              );
              fixBtn.type = 'button';
              fixBtn.dataset.crateFocus = `fix-clash:${i}`;
              fixBtn.setAttribute('aria-expanded', String(isOpen));
              fixBtn.addEventListener('click', () => {
                openBridgeSeamIndex = isOpen ? null : i;
                render();
              });
              bridgeBar.appendChild(fixBtn);

              if (isOpen) {
                const picks = el('div', 'crate-plan__bridge-list');
                for (const pick of bridges) {
                  const item = el('div', 'crate-plan__bridge-item');
                  const desc = el('span', 'crate-plan__bridge-desc');
                  const headRow = el('span', 'crate-plan__bridge-head');
                  const titleText = pick.track.artist
                    ? `${pick.track.title} — ${pick.track.artist}`
                    : pick.track.title;
                  const titleSpan = el('span', 'crate-plan__bridge-title', titleText);
                  titleSpan.title = titleText;
                  headRow.append(keyChip(pick.track.camelot, { small: true }), titleSpan);
                  desc.append(
                    headRow,
                    el(
                      'span',
                      'crate-plan__bridge-hops',
                      `${formatBpm(pick.track.tempo)} · ${pick.left.move} → ${pick.right.move}`,
                    ),
                  );
                  const itemActions = el('div', 'crate-drawer__actions');
                  itemActions.appendChild(
                    previewButton(pick.track.uri, {
                      durationMs: pick.track.duration_ms,
                      title: pick.track.title,
                    }),
                  );
                  const insertBtn = el('button', 'crate-btn crate-btn--small', 'Bridge here');
                  insertBtn.type = 'button';
                  insertBtn.dataset.crateFocus = `bridge:${i}:${pick.track.uri}`;
                  insertBtn.addEventListener('click', () => {
                    session.bridgeSeam(i, pick.track);
                    afterEdit(
                      pick.track.uri,
                      `${pick.track.title} bridged seam at ${place(pick.track.uri)}`,
                    );
                  });
                  itemActions.appendChild(insertBtn);
                  item.append(desc, itemActions);
                  picks.appendChild(item);
                }
                bridgeBar.appendChild(picks);
              }
              list.appendChild(bridgeBar);
            }
          }
        }
      }

      const track = visible[i];
      const isStart = state.startUri === track.uri;
      const isEnd = state.endUri === track.uri;
      const isLocked = state.lockedUris.has(track.uri);
      const held = isStart || isEnd || isLocked;

      const row = el(
        'div',
        `crate-drawer__row crate-plan__row${held ? ' crate-plan__row--held' : ''}`,
      );
      // A group, not a button: it holds buttons of its own. Its name is the whole line, with what
      // holds it in place, so a screen reader hears the same thing the row shows.
      row.setAttribute('role', 'group');
      row.setAttribute(
        'aria-label',
        [
          `${i + 1}. ${track.artist ? `${track.title} — ${track.artist}` : track.title}`,
          track.camelot,
          formatBpm(track.tempo),
          isStart ? 'start of the set' : isEnd ? 'end of the set' : isLocked ? 'locked' : '',
        ]
          .filter(Boolean)
          .join(', '),
      );
      row.setAttribute('aria-keyshortcuts', 'Alt+ArrowUp Alt+ArrowDown');
      row.tabIndex = 0;
      row.dataset.crateFocus = `row:${track.uri}`;
      row.title = held
        ? 'Click to preview. Unlock or unpin to move.'
        : 'Click to preview. Drag, or press Alt+↑ or Alt+↓, to move.';

      const indexNode = el('span', 'crate-picker__index', String(i + 1));
      const titleWrap = el('span', 'crate-picker__title');
      titleWrap.append(
        keyChip(track.camelot),
        el('span', null, track.artist ? `${track.title} — ${track.artist}` : track.title),
      );
      const meta = el('span', 'crate-picker__meta', formatBpm(track.tempo));

      // What holds the row, shown whether or not its tools are (they appear on hover and focus).
      const flag = el('span', 'crate-plan__flag');
      if (isStart) flag.textContent = 'Start';
      else if (isEnd) flag.textContent = 'End';
      else if (isLocked) flag.innerHTML = ICON_LOCK;

      const tool = (key, icon, label, pressed, onPress) => {
        const button = el('button', 'crate-btn crate-btn--ghost crate-btn--icon crate-plan__tool');
        button.type = 'button';
        button.dataset.crateFocus = `${key}:${track.uri}`;
        button.innerHTML = icon;
        button.title = label;
        button.setAttribute('aria-label', `${label}: ${track.title}`);
        button.setAttribute('aria-pressed', String(pressed));
        button.addEventListener('click', (event) => {
          // The row itself previews on click; a tool is not a click on the row.
          event.stopPropagation();
          onPress();
        });
        return button;
      };
      const tools = el('span', 'crate-drawer__actions crate-plan__tools');
      const lockBtn = tool(
        'lock',
        ICON_LOCK,
        isLocked ? 'Unlock' : 'Lock in place',
        isLocked,
        () => {
          session.toggleLock(track.uri);
          afterEdit(track.uri, `${track.title} ${isLocked ? 'unlocked' : `locked at ${i + 1}`}`);
        },
      );
      // A pin already holds the track; the lock has nothing to add until the pin is released.
      lockBtn.disabled = isStart || isEnd;
      if (!held && visible.length > 1) {
        const canUp = session.moveTarget(track.uri, -1) >= 0;
        const canDown =
          session.moveTarget(track.uri, 1) >= 0 &&
          session.moveTarget(track.uri, 1) < visible.length;
        const upBtn = el(
          'button',
          'crate-btn crate-btn--ghost crate-btn--icon crate-plan__tool',
          '↑',
        );
        upBtn.type = 'button';
        upBtn.dataset.crateFocus = `up:${track.uri}`;
        upBtn.disabled = !canUp;
        upBtn.title = 'Move up';
        upBtn.setAttribute('aria-label', `Move up: ${track.title}`);
        upBtn.addEventListener('click', (event) => {
          event.stopPropagation();
          moveByKey(track, -1);
        });
        const downBtn = el(
          'button',
          'crate-btn crate-btn--ghost crate-btn--icon crate-plan__tool',
          '↓',
        );
        downBtn.type = 'button';
        downBtn.dataset.crateFocus = `down:${track.uri}`;
        downBtn.disabled = !canDown;
        downBtn.title = 'Move down';
        downBtn.setAttribute('aria-label', `Move down: ${track.title}`);
        downBtn.addEventListener('click', (event) => {
          event.stopPropagation();
          moveByKey(track, 1);
        });
        tools.append(upBtn, downBtn);
      }
      tools.append(
        tool(
          'start',
          ICON_PIN_START,
          isStart ? 'Unpin from the start' : 'Start here',
          isStart,
          () => {
            session.setStart(track.uri);
            afterEdit(track.uri, `${track.title} ${isStart ? 'unpinned' : 'starts the set'}`);
          },
        ),
        tool('end', ICON_PIN_END, isEnd ? 'Unpin from the end' : 'End here', isEnd, () => {
          session.setEnd(track.uri);
          afterEdit(track.uri, `${track.title} ${isEnd ? 'unpinned' : 'ends the set'}`);
        }),
        lockBtn,
      );

      row.append(indexNode, titleWrap, flag, meta, tools);

      const handlePreview = () => previewTrack(track.uri);
      row.addEventListener('click', () => {
        // The click that ends a drag is the drop, not a request to play the track.
        if (dragJustEnded) return;
        handlePreview();
      });
      row.addEventListener('keydown', (event) => {
        // Keys pressed on one of the row's own buttons are that button's.
        if (event.target !== row) return;
        if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
          event.preventDefault();
          event.stopPropagation();
          moveByKey(track, event.key === 'ArrowUp' ? -1 : 1);
          return;
        }
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          handlePreview();
        }
      });

      if (!held) {
        dragCleanups.push(
          attachRowDrag(row, i, rowNodes, {
            scrollHost: drawer.bodyEl,
            onDrop: (toIndex) => {
              dragJustEnded = true;
              setTimeout(() => {
                dragJustEnded = false;
              }, 0);
              if (toIndex === i) return;
              session.move(track.uri, toIndex);
              // Dropped where only held tracks are, it has nowhere to go and stays put.
              if (place(track.uri) === i + 1) return;
              afterEdit(
                track.uri,
                `${track.title} moved to ${place(track.uri)} of ${ordered.length}`,
              );
              focusRow(drawer.bodyEl, track.uri);
            },
          }),
        );
      }

      rowNodes.push(row);
      list.appendChild(row);
    }

    if (ordered.length > MAX_ROWS) {
      list.appendChild(
        el(
          'p',
          'crate-picker__hint',
          `Showing the first ${MAX_ROWS}; only these can be moved, locked or pinned. Queue, Save, and Export include all ${ordered.length} tracks.`,
        ),
      );
    }
    bodyFrag.appendChild(list);
    drawer.setBody(bodyFrag);
    renderFooter();
  };

  const renderFooter = () => {
    const state = session.getState();
    const { ordered, arc, manual } = state;
    const arcLabel = ARC_PRESETS.find((p) => p.id === arc)?.label || 'Smooth';
    const defaultSetName = `Diaton Set (${manual ? 'Custom' : arcLabel})`;
    const resolveSetName = () =>
      (customPlaylistName !== null ? customPlaylistName.trim() : '') || defaultSetName;

    // Evaluate 9 in-place reorder gates on single-playlist views.
    let plannedTarget = null;
    let plannedMoves = [];
    if (
      isPlaylistView &&
      rawSnapshot &&
      !rawSnapshot.renderedOnly &&
      rawSnapshot.loadedCount === rawSnapshot.totalLength &&
      Array.isArray(rawSnapshot.items) &&
      rawSnapshot.items.every((item) => Boolean(item?.uid)) &&
      !rawSnapshot.hasDuplicateTrackUris
    ) {
      plannedTarget = buildTargetUids(
        rawSnapshot.items,
        ordered.map((t) => t.uri),
      );
      if (plannedTarget.targetUids.length === rawSnapshot.items.length) {
        try {
          plannedMoves = computeMinimalMoves(
            rawSnapshot.items.map((item) => item.uid),
            plannedTarget.targetUids,
          );
        } catch {
          plannedMoves = [];
        }
      }
    }

    const reorderEligibility = isPlaylistView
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

    if (!reorderEligibility.ok) confirmingReorder = false;

    const playlistTitle = rawSnapshot?.name || 'this playlist';

    // Footer actions: Queue (primary), Save as new playlist (secondary), optional in-place reorder,
    // download progress sync, and exports.
    const footFrag = el('div', 'crate-plan__foot');

    if (dlProgress?.active) {
      const dlBar = el('div', 'crate-plan__dl-status');
      dlBar.setAttribute('role', 'status');
      dlBar.setAttribute('aria-live', 'polite');
      const dlBody = el('div', 'crate-plan__dl-body');
      const currentIndex = Math.min(dlProgress.done + 1, Math.max(1, dlProgress.total));
      dlBody.appendChild(
        el(
          'span',
          'crate-plan__dl-counts',
          `Downloading ${currentIndex} of ${dlProgress.total} (${dlProgress.remaining} left)`,
        ),
      );
      dlBody.appendChild(
        el(
          'span',
          'crate-plan__dl-detail',
          dlProgress.currentTitle
            ? `${dlProgress.stage} · ${dlProgress.currentTitle}`
            : dlProgress.stage,
        ),
      );
      const cancelDlBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'Cancel');
      cancelDlBtn.type = 'button';
      cancelDlBtn.dataset.crateFocus = 'download-cancel';
      cancelDlBtn.addEventListener('click', () => {
        cancelActiveDownloads();
      });
      dlBar.append(dlBody, cancelDlBtn);
      footFrag.appendChild(dlBar);
    }

    if (isPlaylistView) {
      if (reorderRunning) {
        const bar = el('div', 'crate-plan__reorder-bar');
        bar.setAttribute('role', 'status');
        bar.setAttribute('aria-live', 'polite');
        const msg =
          reorderProgress.total > 0
            ? `${reorderActionLabel}… ${reorderProgress.done} / ${reorderProgress.total} moves`
            : `${reorderActionLabel}…`;
        bar.appendChild(el('span', 'crate-plan__reorder-text', msg));
        const cancelMoveBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'Cancel');
        cancelMoveBtn.type = 'button';
        cancelMoveBtn.dataset.crateFocus = 'reorder-abort';
        cancelMoveBtn.addEventListener('click', () => {
          reorderAbortController?.abort(new DOMException('Cancelled by user', 'AbortError'));
        });
        const barActions = el('div', 'crate-plan__reorder-actions');
        barActions.appendChild(cancelMoveBtn);
        bar.appendChild(barActions);
        footFrag.appendChild(bar);
      } else if (confirmingReorder && reorderEligibility.ok) {
        const bar = el('div', 'crate-plan__reorder-bar');
        const seqCount = plannedTarget?.sequencedCount ?? ordered.length;
        const trailingCount = plannedTarget?.trailingUnsequencedCount ?? 0;
        const trailingNote =
          trailingCount > 0
            ? ` ${trailingCount} unanalyzed item${trailingCount === 1 ? '' : 's'} move to the end.`
            : '';
        bar.appendChild(
          el(
            'span',
            'crate-plan__reorder-text',
            `Reorder ${seqCount} track${seqCount === 1 ? '' : 's'} in "${playlistTitle}"?${trailingNote}`,
          ),
        );
        const barActions = el('div', 'crate-plan__reorder-actions');
        const confirmBtn = el('button', 'crate-btn crate-btn--small', 'Confirm reorder');
        confirmBtn.type = 'button';
        confirmBtn.dataset.crateFocus = 'reorder-confirm';
        confirmBtn.addEventListener('click', async () => {
          const controller = new AbortController();
          reorderAbortController = controller;
          confirmingReorder = false;
          reorderRunning = true;
          reorderActionLabel = 'Reordering';
          reorderProgress = { done: 0, total: plannedMoves.length };
          conflictBackupUris = null;
          renderFooter();

          const uidByUri = new Map();
          for (const item of rawSnapshot?.items ?? []) {
            if (item?.kind === 'track' && item?.uid && !uidByUri.has(item.uri)) {
              uidByUri.set(item.uri, item.uid);
            }
          }
          const orderedUids = ordered.map((t) => uidByUri.get(t.uri)).filter(Boolean);

          try {
            const result = await reorderPlaylistInPlace(playlistUri, orderedUids, {
              signal: controller.signal,
              onProgress: ({ done, total }) => {
                reorderProgress = { done, total };
                if (!drawer.signal.aborted) renderFooter();
              },
            });
            if (drawer.signal.aborted) return;
            latestReorderEntry = await getLatestReorderEntry(playlistUri).catch(() => null);
            rawSnapshot = await loadPlaylistRawSnapshot(playlistUri, {
              signal: drawer.signal,
            }).catch(() => rawSnapshot);
            notify(
              result.movesExecuted > 0
                ? `Reordered "${playlistTitle}" (${result.movesExecuted} move${result.movesExecuted === 1 ? '' : 's'})`
                : 'Playlist is already in this order',
            );
          } catch (err: any) {
            if (drawer.signal.aborted) return;
            latestReorderEntry = await getLatestReorderEntry(playlistUri).catch(() => null);
            if (err?.name === 'AbortError' || controller.signal.aborted) {
              notify('Playlist reorder cancelled');
            } else {
              notify(`Could not reorder playlist: ${err?.message || err}`, true);
            }
          } finally {
            reorderRunning = false;
            if (reorderAbortController === controller) reorderAbortController = null;
            if (!drawer.signal.aborted) renderFooter();
          }
        });

        const cancelConfirmBtn = el(
          'button',
          'crate-btn crate-btn--ghost crate-btn--small',
          'Cancel',
        );
        cancelConfirmBtn.type = 'button';
        cancelConfirmBtn.dataset.crateFocus = 'reorder-cancel';
        cancelConfirmBtn.addEventListener('click', () => {
          confirmingReorder = false;
          renderFooter();
        });
        barActions.append(confirmBtn, cancelConfirmBtn);
        bar.appendChild(barActions);
        footFrag.appendChild(bar);
      } else if (conflictBackupUris) {
        const bar = el('div', 'crate-plan__reorder-bar');
        bar.appendChild(
          el(
            'span',
            'crate-plan__reorder-text',
            'Playlist changed since it was reordered. Cannot undo in place.',
          ),
        );
        const barActions = el('div', 'crate-plan__reorder-actions');
        const backupBtn = el(
          'button',
          'crate-btn crate-btn--small',
          'Save original as backup playlist',
        );
        backupBtn.type = 'button';
        backupBtn.dataset.crateFocus = 'reorder-backup';
        backupBtn.addEventListener('click', async () => {
          backupBtn.disabled = true;
          const urisToSave = conflictBackupUris;
          await saveAsNewPlaylist(`${playlistTitle} (Backup)`, urisToSave);
          conflictBackupUris = null;
          if (!drawer.signal.aborted) renderFooter();
        });
        const dismissBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'Dismiss');
        dismissBtn.type = 'button';
        dismissBtn.dataset.crateFocus = 'reorder-dismiss';
        dismissBtn.addEventListener('click', () => {
          conflictBackupUris = null;
          renderFooter();
        });
        barActions.append(backupBtn, dismissBtn);
        bar.appendChild(barActions);
        footFrag.appendChild(bar);
      } else if (latestReorderEntry) {
        const bar = el('div', 'crate-plan__reorder-bar');
        const bannerText =
          latestReorderEntry.status === 'interrupted'
            ? 'Previous reorder was interrupted.'
            : 'Playlist reordered.';
        bar.appendChild(el('span', 'crate-plan__reorder-text', bannerText));
        const undoBtn = el('button', 'crate-btn crate-btn--small', 'Undo reorder');
        undoBtn.type = 'button';
        undoBtn.dataset.crateFocus = 'reorder-undo';
        undoBtn.addEventListener('click', async () => {
          const controller = new AbortController();
          reorderAbortController = controller;
          reorderRunning = true;
          reorderActionLabel = 'Undoing reorder';
          reorderProgress = { done: 0, total: 0 };
          conflictBackupUris = null;
          renderFooter();

          try {
            const res: any = await undoPlaylistReorder(playlistUri, {
              signal: controller.signal,
              onProgress: ({ done, total }) => {
                reorderProgress = { done, total };
                if (!drawer.signal.aborted) renderFooter();
              },
            });
            if (drawer.signal.aborted) return;
            if (res?.status === 'conflict') {
              conflictBackupUris = Array.isArray(res.originalUris) ? res.originalUris : [];
            } else if (res?.status === 'undone') {
              latestReorderEntry = await getLatestReorderEntry(playlistUri).catch(() => null);
              rawSnapshot = await loadPlaylistRawSnapshot(playlistUri, {
                signal: drawer.signal,
              }).catch(() => rawSnapshot);
              notify('Restored original playlist order');
            }
          } catch (err: any) {
            if (drawer.signal.aborted) return;
            latestReorderEntry = await getLatestReorderEntry(playlistUri).catch(() => null);
            if (err?.name === 'AbortError' || controller.signal.aborted) {
              notify('Undo cancelled');
            } else {
              notify(`Could not undo reorder: ${err?.message || err}`, true);
            }
          } finally {
            reorderRunning = false;
            if (reorderAbortController === controller) reorderAbortController = null;
            if (!drawer.signal.aborted) renderFooter();
          }
        });
        const barActions = el('div', 'crate-plan__reorder-actions');
        barActions.appendChild(undoBtn);
        bar.appendChild(barActions);
        footFrag.appendChild(bar);
      }
    }

    const nameWrap = el('div', 'crate-builder__foot-name');
    const nameInput = el('input', 'crate-field crate-builder__name-input') as HTMLInputElement;
    nameInput.type = 'text';
    nameInput.dataset.crateFocus = 'playlist-name';
    nameInput.setAttribute('aria-label', 'Playlist name');
    nameInput.placeholder = defaultSetName;
    nameInput.value = customPlaylistName ?? defaultSetName;
    nameInput.addEventListener('input', () => {
      customPlaylistName = nameInput.value;
    });
    nameWrap.appendChild(nameInput);
    footFrag.appendChild(nameWrap);

    const primaryActions = el('div', 'crate-drawer__actions');

    const queueBtn = el('button', 'crate-btn crate-btn--primary', 'Queue in Spotify');
    queueBtn.type = 'button';
    queueBtn.dataset.crateFocus = 'queue';
    queueBtn.addEventListener('click', async () => {
      const ok = await queueTracks(ordered.map((t) => t.uri));
      if (ok) notify(`Queued ${ordered.length} tracks in Spotify`);
    });

    const saveBtn = el('button', 'crate-btn', 'Save as new playlist');
    saveBtn.type = 'button';
    saveBtn.dataset.crateFocus = 'save';
    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      try {
        await saveAsNewPlaylist(
          resolveSetName(),
          ordered.map((t) => t.uri),
        );
      } finally {
        saveBtn.disabled = false;
      }
    });

    primaryActions.append(queueBtn, saveBtn);

    let disabledReorderReason = '';
    if (isPlaylistView) {
      const reorderPlaylistBtn = el(
        'button',
        'crate-btn crate-btn--ghost',
        'Reorder this playlist',
      );
      reorderPlaylistBtn.type = 'button';
      reorderPlaylistBtn.dataset.crateFocus = 'reorder-playlist';
      reorderPlaylistBtn.disabled = !reorderEligibility.ok || reorderRunning || confirmingReorder;
      if (!reorderEligibility.ok && reorderEligibility.reason) {
        reorderPlaylistBtn.title = reorderEligibility.reason;
        if (!reorderMetaLoading) disabledReorderReason = reorderEligibility.reason;
      }
      reorderPlaylistBtn.addEventListener('click', () => {
        if (reorderPlaylistBtn.disabled) return;
        confirmingReorder = true;
        conflictBackupUris = null;
        renderFooter();
      });
      primaryActions.appendChild(reorderPlaylistBtn);
    }

    if (isBridgeConfigured()) {
      const dlActive = Boolean(dlProgress?.active || downloading);
      const fmtShort = DOWNLOAD_FORMAT_BY_ID[CONFIG.downloadFormat]?.shortLabel || 'FLAC';
      const dlBtn = el('button', 'crate-btn', dlActive ? 'Downloading…' : `Download (${fmtShort})`);
      dlBtn.type = 'button';
      dlBtn.dataset.crateFocus = 'download';
      dlBtn.disabled = dlActive;
      dlBtn.addEventListener('click', async () => {
        downloading = true;
        renderFooter();
        try {
          await downloadTracks(
            ordered.map((t) => t.uri),
            {
              trackMetaMap: buildTrackMetaMap(ordered),
            },
          );
        } finally {
          downloading = false;
          if (!drawer.signal.aborted) renderFooter();
        }
      });
      primaryActions.appendChild(dlBtn);
    }

    footFrag.appendChild(primaryActions);
    if (disabledReorderReason) {
      footFrag.appendChild(
        el('p', 'crate-plan__reorder-hint', `Reorder unavailable: ${disabledReorderReason}`),
      );
    }
    footFrag.appendChild(buildExportButtons(() => session.getState().ordered, resolveSetName));
    drawer.setFooter(footFrag);
  };

  renderFooterFn = renderFooter;
  render();

  loadPlannerDraft(draftContextKey)
    .then((draft) => {
      if (drawer.signal.aborted || !draft) return;
      if (!session.getState().manual) {
        pendingPlannerDraft = draft;
        render();
      }
    })
    .catch(() => {});

  if (isPlaylistView && playlistUri) {
    Promise.all([
      loadPlaylistRawSnapshot(playlistUri, { signal: drawer.signal }).catch(() => null),
      getLatestReorderEntry(playlistUri).catch(() => null),
      idb.isAvailable().catch(() => false),
    ]).then(([snapshot, latestEntry, hasIdb]) => {
      if (drawer.signal.aborted) return;
      rawSnapshot = snapshot;
      latestReorderEntry = latestEntry;
      idbAvailable = Boolean(hasIdb);
      reorderMetaLoading = false;
      renderFooter();
    });
  }
}

export function registerSetlistMenu() {
  const item = new Spicetify.ContextMenu.Item(
    'Order this list as a set',
    (uris) => openSetPlanner(uris),
    (uris) => Array.isArray(uris) && uris.length > 0 && uris.every((uri) => isTrackUri(uri)),
    'queue',
  );
  item.register();

  return () => {
    item.deregister?.();
  };
}
