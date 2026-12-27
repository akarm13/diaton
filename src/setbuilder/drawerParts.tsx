import { CONFIG, isBridgeConfigured } from '../config.ts';
import {
  cancelActiveDownloads,
  formatDownloadBytes,
  type DownloadProgressSnapshot,
} from '../download/progress.ts';
import { normalizeCamelot } from '../music/theory.ts';
import { helperCapabilities, syncRekordboxXml } from '../spotify/bridge.ts';
import { compactKeyLabel } from '../ui/chip.ts';
import { ICON_CHEVRON_SM, ICON_DISC, ICON_OWNED } from '../ui/icons.ts';
import { ESCAPE_PRIORITY, pushEscapeHandler } from '../ui/overlays.ts';
import { getReact } from '../ui/settings/controls.tsx';
import { chipStyle } from '../ui/tokens.ts';
import { countLinked, exportCSV, exportM3U8, exportRekordboxXML } from './export.ts';
import {
  exportLinkNote,
  notify,
  resolveExportLocations,
  setFileName,
  setlistText,
  triggerFileDownload,
} from './spotifyActions.ts';

/** Shared Camelot / musical key badge rendered identically in Set Builder and Set Planner. */
export function ReactKeyChip({ camelot }: { camelot?: string | null }) {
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

/** 36×36 rounded album artwork thumbnail with clean disc fallback when no image is available. */
export function TrackCoverThumb({ cover }: { cover?: string | null }) {
  const { useState } = getReact();
  const [failed, setFailed] = useState(false);
  const url = typeof cover === 'string' ? cover.trim() : '';

  if (!url || failed) {
    return (
      <span
        className="crate-cover crate-cover--fallback"
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: ICON_DISC }}
      />
    );
  }

  return (
    <img
      className="crate-cover"
      src={url}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}

export function isTrackOwned(
  track: { id?: string; uri?: string } | null | undefined,
  ownedLocations: ReadonlyMap<string, string>,
): boolean {
  if (!track || ownedLocations.size === 0) return false;
  if (track.id && ownedLocations.has(track.id)) return true;
  if (track.uri && ownedLocations.has(track.uri)) return true;
  return false;
}

/** Spotify-style local ownership checkmark or live active-download indicator on a drawer row. */
export function TrackStatusBadge({
  track,
  ownedLocations,
  dlProgress,
}: {
  track: { id?: string; uri?: string };
  ownedLocations: ReadonlyMap<string, string>;
  dlProgress?: DownloadProgressSnapshot | null;
}) {
  const isDownloadingThis = Boolean(
    dlProgress?.active && track?.uri && dlProgress.currentUri === track.uri,
  );
  if (isDownloadingThis) {
    const pct = dlProgress?.progress != null ? `${Math.round(dlProgress.progress)}%` : '…';
    const label = dlProgress?.substage || dlProgress?.stage || 'Downloading';
    return (
      <span
        className="crate-row-dl-badge"
        title={`${label} (${pct})`}
        aria-label={`Downloading ${pct}`}
      >
        {`↓ ${pct}`}
      </span>
    );
  }

  if (!isTrackOwned(track, ownedLocations)) return null;
  const path =
    (track.id ? ownedLocations.get(track.id) : undefined) ||
    (track.uri ? ownedLocations.get(track.uri) : undefined) ||
    '';

  return (
    <span
      className="crate-owned-badge"
      title={path ? `On disk: ${path}` : 'On disk'}
      aria-label="On disk"
      dangerouslySetInnerHTML={{ __html: ICON_OWNED }}
    />
  );
}

/** Live download progress bar inside the Set Builder and Set Planner footer. */
export function DrawerDownloadStatus({ dlProgress }: { dlProgress: DownloadProgressSnapshot }) {
  if (!dlProgress?.active) return null;
  const currentIndex = Math.min(dlProgress.done + 1, Math.max(1, dlProgress.total));
  const pct = dlProgress.progress != null ? Math.round(dlProgress.progress) : null;
  const countsText =
    dlProgress.total === 1
      ? pct != null
        ? `Downloading 1 of 1 (1 left) · ${pct}%`
        : 'Downloading 1 of 1 (1 left)'
      : `Downloading ${currentIndex} of ${dlProgress.total} (${dlProgress.remaining} left)${
          pct != null ? ` · ${pct}%` : ''
        }`;

  const barPct =
    dlProgress.total > 1 ? (dlProgress.batchProgress ?? dlProgress.progress) : dlProgress.progress;
  const stageLabel = dlProgress.substage || dlProgress.stage;
  const bytesLabel = formatDownloadBytes(dlProgress.bytesDone, dlProgress.bytesTotal);
  const head = bytesLabel ? `${stageLabel} (${bytesLabel})` : stageLabel;
  const detailText = dlProgress.currentTitle ? `${head} · ${dlProgress.currentTitle}` : head;

  return (
    <div className="crate-plan__dl-status" role="status" aria-live="polite">
      <div className="crate-plan__dl-body">
        <span className="crate-plan__dl-counts">{countsText}</span>
        <div
          className={`crate-dl-bar${barPct == null ? ' crate-dl-bar--indeterminate' : ''}`}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={barPct != null ? Math.round(barPct) : undefined}
          aria-label="Download progress"
        >
          <div
            className="crate-dl-bar__fill"
            style={barPct != null ? { width: `${Math.round(barPct)}%` } : undefined}
          />
        </div>
        <span className="crate-plan__dl-detail">{detailText}</span>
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
  );
}

/** Compact floating `Export ▾` menu consolidating M3U8, Rekordbox XML, CSV, Copy text, & Sync. */
export function ExportMenuButton({
  tracks,
  setName,
  bridgeReady = isBridgeConfigured(),
}: {
  tracks: any[];
  setName: string;
  bridgeReady?: boolean;
}) {
  const { useEffect, useRef, useState } = getReact();
  const [open, setOpen] = useState(false);
  const [exportBusy, setExportBusy] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    const removeEsc = pushEscapeHandler(ESCAPE_PRIORITY.POPOVER, () => {
      setOpen(false);
      return true;
    });
    const onPointerDown = (event: Event) => {
      const target = event.target as Node | null;
      if (wrapRef.current && target && !wrapRef.current.contains(target)) {
        setOpen(false);
      }
    };
    document.addEventListener?.('pointerdown', onPointerDown, true);
    return () => {
      removeEsc();
      document.removeEventListener?.('pointerdown', onPointerDown, true);
    };
  }, [open]);

  const runFileExport = async (
    format: 'm3u8' | 'xml',
    build: (order: any[], locations: any) => string,
    mimeType: string,
  ) => {
    if (exportBusy) return;
    setExportBusy(format);
    try {
      const locations = await resolveExportLocations(tracks);
      triggerFileDownload(build(tracks, locations), setFileName(setName, format), mimeType);
      const note = exportLinkNote(format, countLinked(tracks, locations), tracks.length);
      if (note) notify(note);
      setOpen(false);
    } finally {
      setExportBusy(null);
    }
  };

  return (
    <div ref={wrapRef} className="crate-export-wrap">
      <button
        type="button"
        className="crate-btn crate-btn--ghost"
        data-crate-focus="export-menu"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={tracks.length === 0}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span>
          {copyStatus === 'copied'
            ? 'Copied'
            : copyStatus === 'failed'
              ? 'Copy failed'
              : exportBusy
                ? 'Exporting…'
                : 'Export'}
        </span>
        <span
          className={`crate-export-wrap__chevron${open ? ' crate-export-wrap__chevron--open' : ''}`}
          dangerouslySetInnerHTML={{ __html: ICON_CHEVRON_SM }}
        />
      </button>

      <div className="crate-export-menu" role="menu" aria-label="Export set" hidden={!open}>
        <button
          type="button"
          role="menuitem"
          className="crate-export-menu__item"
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
          <span>M3U8 playlist</span>
          <span className="crate-export-menu__ext">.m3u8</span>
        </button>

        <button
          type="button"
          role="menuitem"
          className="crate-export-menu__item"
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
          <span>Rekordbox XML</span>
          <span className="crate-export-menu__ext">.xml</span>
        </button>

        <button
          type="button"
          role="menuitem"
          className="crate-export-menu__item"
          data-crate-focus="export:csv"
          onClick={() => {
            triggerFileDownload(
              exportCSV(tracks),
              setFileName(setName, 'csv'),
              'text/csv;charset=utf-8',
            );
            setOpen(false);
          }}
        >
          <span>Spreadsheet CSV</span>
          <span className="crate-export-menu__ext">.csv</span>
        </button>

        <button
          type="button"
          role="menuitem"
          className="crate-export-menu__item"
          data-crate-focus="export:text"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(setlistText(tracks));
              setCopyStatus('copied');
              const timer = setTimeout(() => setCopyStatus('idle'), 1500);
              (timer as any)?.unref?.();
            } catch {
              setCopyStatus('failed');
              const timer = setTimeout(() => setCopyStatus('idle'), 2000);
              (timer as any)?.unref?.();
            }
            setOpen(false);
          }}
        >
          <span>
            {copyStatus === 'copied'
              ? 'Copied'
              : copyStatus === 'failed'
                ? 'Copy failed'
                : 'Copy tracklist'}
          </span>
        </button>

        {bridgeReady ? (
          <button
            type="button"
            role="menuitem"
            className="crate-export-menu__item"
            data-crate-focus="export:rb-sync"
            disabled={exportBusy === 'rb-sync'}
            onClick={async () => {
              if (exportBusy) return;
              setExportBusy('rb-sync');
              try {
                const locations = await resolveExportLocations(tracks);
                const xml = exportRekordboxXML(tracks, { playlistName: setName, locations });
                const res = await syncRekordboxXml(xml, setName);
                const linked = countLinked(tracks, locations);
                notify(
                  `Synced ${tracks.length} tracks (${linked} linked) to ${res?.path || 'rekordbox.xml'}`,
                );
                setOpen(false);
              } catch (err: any) {
                notify(`Could not sync to Rekordbox: ${err?.message || err}`, true);
              } finally {
                setExportBusy(null);
              }
            }}
          >
            <span>Sync to Rekordbox</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Asynchronously resolves helper optional capabilities (`decisionsAvailable`) and local file
 * ownership (`ownedLocations` from `~/Music/Diaton` + Rekordbox `master.db`), refreshing after
 * active downloads complete.
 */
export function useDrawerLibraryStatus(
  tracks: ReadonlyArray<{
    id?: string;
    uri?: string;
    title?: string;
    artist?: string;
    isrc?: string;
  }>,
  signal: AbortSignal,
  dlActive: boolean,
) {
  const { useEffect, useRef, useState } = getReact();
  const [decisionsAvailable, setDecisionsAvailable] = useState(false);
  const [ownedLocations, setOwnedLocations] = useState<Map<string, string>>(() => new Map());
  const prevDlActiveRef = useRef(dlActive);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (prevDlActiveRef.current && !dlActive) {
      setRefreshTick((n) => n + 1);
    }
    prevDlActiveRef.current = dlActive;
  }, [dlActive]);

  useEffect(() => {
    if (!isBridgeConfigured() || signal.aborted) return;
    let cancelled = false;
    helperCapabilities({ signal })
      .then((caps) => {
        if (!cancelled && !signal.aborted) {
          setDecisionsAvailable(Boolean(caps.decisionsAvailable));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [signal]);

  const trackKeySig = tracks
    .map((t) => t?.id || t?.uri || '')
    .filter(Boolean)
    .join(',');

  useEffect(() => {
    if (!isBridgeConfigured() || signal.aborted || tracks.length === 0) return;
    let cancelled = false;
    resolveExportLocations(tracks)
      .then((locs) => {
        if (!cancelled && !signal.aborted && locs instanceof Map) {
          setOwnedLocations(locs);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [trackKeySig, refreshTick, signal]);

  return { decisionsAvailable, ownedLocations };
}
