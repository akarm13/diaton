import { CONFIG, resetConfig } from '../../config.ts';
import {
  diagnosticsText,
  healthLines,
  healthSnapshot,
  type HealthLine,
} from '../../data/health.ts';
import { knownHelper } from '../../spotify/bridge.ts';
import { GridCoordinator } from '../../tracklist/grid.ts';
import { VERSION } from '../../version.ts';
import { RowShell, getReact } from './controls.tsx';

const HEALTH_MARKS: Record<HealthLine['level'], string> = {
  ok: '✓',
  info: '•',
  warn: '!',
  err: '!',
};
const HEALTH_REFRESH_MS = 1000;

export function readHealthSnapshot(columnOff = !CONFIG.playlist) {
  let rows: HTMLElement[] = [];
  try {
    rows = GridCoordinator.getAllTrackRows();
  } catch {}
  return healthSnapshot({ rows, columnOff });
}

function hasActiveCountdown(snap: any): boolean {
  const now = Date.now();
  const ext = snap?.extendedMetadata;
  const af = snap?.audioFeatures;
  return Boolean(
    (ext?.until && Number.isFinite(ext.until) && ext.until > now) ||
    (af?.until && Number.isFinite(af.until) && af.until > now),
  );
}

/**
 * Diagnostics status block: row recognition and Spotify data sources, with Copy diagnostics.
 * Polls on a 1 Hz timer only while a rate-limit countdown is running, and cleans up on unmount.
 */
export function HealthBlock({
  columnOff,
  refreshSignal,
  onLinesChange,
}: {
  columnOff: boolean;
  refreshSignal: number;
  onLinesChange?: (lines: HealthLine[]) => void;
}) {
  const { useEffect, useState } = getReact();
  const [snap, setSnap] = useState(() => readHealthSnapshot(columnOff));
  const [copyLabel, setCopyLabel] = useState('Copy diagnostics');
  const [fallbackText, setFallbackText] = useState<string | null>(null);

  const refresh = () => {
    const next = readHealthSnapshot(columnOff);
    setSnap(next);
    onLinesChange?.(healthLines(next));
  };

  useEffect(() => {
    refresh();
  }, [columnOff, refreshSignal]);

  const countingDown = hasActiveCountdown(snap);
  useEffect(() => {
    if (!countingDown) return undefined;
    const timer = setInterval(() => {
      const next = readHealthSnapshot(columnOff);
      setSnap(next);
      onLinesChange?.(healthLines(next));
    }, HEALTH_REFRESH_MS);
    return () => clearInterval(timer);
  }, [countingDown, columnOff]);

  const lines = healthLines(snap);

  const handleCopy = async () => {
    const fresh = readHealthSnapshot(columnOff);
    setSnap(fresh);
    onLinesChange?.(healthLines(fresh));
    const text = diagnosticsText({
      version: VERSION,
      spotifyVersion: Spicetify?.Platform?.version,
      helper: knownHelper(),
      snapshot: fresh,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopyLabel('Copied');
      setFallbackText(null);
    } catch {
      setCopyLabel('Select and copy');
      setFallbackText(text);
    }
  };

  return (
    <div className="crate-health">
      <div className="crate-health__lines" role="status">
        {lines.map((line, index) => (
          <div
            key={`${line.level}-${index}`}
            className={`crate-health__line crate-health__line--${line.level}`}
          >
            <span className="crate-health__mark" aria-hidden="true">
              {HEALTH_MARKS[line.level]}
            </span>
            <span className="crate-health__sentence">{line.text}</span>
          </div>
        ))}
      </div>
      <div className="crate-health__actions">
        <button type="button" className="crate-btn crate-btn--ghost" onClick={refresh}>
          Refresh
        </button>
        <button
          type="button"
          className="crate-btn crate-btn--ghost"
          aria-label={
            copyLabel === 'Copy diagnostics'
              ? 'Copy diagnostics: versions and this status, as plain text'
              : `Copy diagnostics (${copyLabel})`
          }
          onClick={() => {
            void handleCopy();
          }}
        >
          {copyLabel}
        </button>
      </div>
      {fallbackText !== null ? (
        <pre className="crate-code crate-health__text">{fallbackText}</pre>
      ) : null}
    </div>
  );
}

export function ResetRow() {
  const { useEffect, useRef, useState } = getReact();
  const [confirming, setConfirming] = useState(false);
  const resetBtnRef = useRef<HTMLButtonElement | null>(null);
  const confirmFirstRef = useRef<HTMLButtonElement | null>(null);
  const didMountRef = useRef(false);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    if (confirming) {
      confirmFirstRef.current?.focus();
    } else {
      resetBtnRef.current?.focus();
    }
  }, [confirming]);

  const applyReset = (keepBridge: boolean, message: string) => {
    setConfirming(false);
    resetConfig({ keepBridge });
    document.dispatchEvent(new CustomEvent('crate-config-changed'));
    Spicetify.PopupModal.hide();
    Spicetify.showNotification(message);
  };

  return (
    <RowShell
      label="Reset settings"
      hint="Restore display and field options to defaults. Your download settings are kept unless you choose Reset all."
    >
      {!confirming ? (
        <button
          ref={resetBtnRef}
          type="button"
          className="crate-btn"
          onClick={() => setConfirming(true)}
        >
          Reset
        </button>
      ) : (
        <>
          <button
            ref={confirmFirstRef}
            type="button"
            className="crate-btn"
            onClick={() =>
              applyReset(true, 'Diaton display settings reset (download settings kept)')
            }
          >
            Reset display
          </button>
          <button
            type="button"
            className="crate-btn crate-btn--danger"
            onClick={() => applyReset(false, 'All Diaton settings reset')}
          >
            Reset all
          </button>
          <button
            type="button"
            className="crate-btn crate-btn--ghost"
            onClick={() => setConfirming(false)}
          >
            Cancel
          </button>
        </>
      )}
    </RowShell>
  );
}
