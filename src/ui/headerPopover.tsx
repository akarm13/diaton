import { autoUpdate, computePosition, flip, offset, shift } from '@floating-ui/dom';
import { CONFIG } from '../config.ts';
import { trackDb } from '../data/trackCache.ts';
import { mixesWith } from '../music/mixing.ts';
import { camelotFromKey, keyFromCamelot, keyName } from '../music/theory.ts';
import { openSetPlanner } from '../setbuilder/setlist.tsx';
import { parseTrackId } from '../spotify/uri.ts';
import {
  clearFilter,
  getBpmRangeState,
  getFilterState,
  setBpmRange,
  subscribeFilter,
  toggleFilter,
  toggleMatchNowPlaying,
} from '../tracklist/filter.ts';
import { ICON_SET } from './icons.ts';
import { ESCAPE_PRIORITY, pushEscapeHandler, registerPopoverDismisser } from './overlays.ts';
import { getReact } from './settings/controls.tsx';
import { chipStyle } from './tokens.ts';

/**
 * Interactive Diaton column-header popover: 24-key Camelot wheel picker, BPM range presets and
 * custom bounds, 1-click Match Now Playing, Clear filter, and Order this list as a set.
 */

const HEADER_POPOVER_ID = 'crate-header-popover';

const MINOR_CODES = ['1A', '2A', '3A', '4A', '5A', '6A', '7A', '8A', '9A', '10A', '11A', '12A'];
const MAJOR_CODES = ['1B', '2B', '3B', '4B', '5B', '6B', '7B', '8B', '9B', '10B', '11B', '12B'];

const BPM_PRESETS: ReadonlyArray<{ label: string; min: number; max: number }> = [
  { label: '90–115', min: 90, max: 115 },
  { label: '118–126', min: 118, max: 126 },
  { label: '126–134', min: 126, max: 134 },
  { label: '135–145', min: 135, max: 145 },
  { label: '145–160', min: 145, max: 160 },
  { label: '160–178', min: 160, max: 178 },
];

function readNowPlayingFilterSeed(): { code: string | null; tempo: number | null; label: string } {
  const uri = (globalThis as any).Spicetify?.Player?.data?.item?.uri || '';
  const id = parseTrackId(uri);
  const info = id ? trackDb[id] : null;
  const code = info ? camelotFromKey(info.key, info.mode) : null;
  const tempo = info && typeof info.tempo === 'number' && info.tempo > 0 ? info.tempo : null;
  if (!code) return { code: null, tempo: null, label: 'Match Now Playing' };
  const parsed = keyFromCamelot(code);
  const written = parsed ? keyName(parsed.key, parsed.mode) : '';
  const keyText =
    CONFIG.key && CONFIG.camelot && written
      ? `${written} · ${code}`
      : CONFIG.camelot
        ? code
        : written || code;
  return {
    code,
    tempo,
    label: `Match Now Playing (${keyText}${tempo ? ` · ${Math.round(tempo)} BPM` : ''})`,
  };
}

export function HeaderFilterPanel({ onClose }: { onClose: () => void }) {
  const { useEffect, useRef, useState } = getReact();
  const [filter, setFilterSnap] = useState(() => ({ ...getFilterState(), ...getBpmRangeState() }));
  const minInputRef = useRef<HTMLInputElement | null>(null);
  const maxInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return subscribeFilter(() => {
      const next = { ...getFilterState(), ...getBpmRangeState() };
      setFilterSnap(next);
      if (minInputRef.current) {
        minInputRef.current.value = next.min != null ? String(next.min) : '';
      }
      if (maxInputRef.current) {
        maxInputRef.current.value = next.max != null ? String(next.max) : '';
      }
    });
  }, []);

  const active = Boolean(
    filter.code || filter.matchNowPlaying || filter.min != null || filter.max != null,
  );
  const npSeed = readNowPlayingFilterSeed();

  const applyCustomBpm = (halfDouble = filter.halfDouble) => {
    const rawMin = minInputRef.current?.value.trim() ?? '';
    const rawMax = maxInputRef.current?.value.trim() ?? '';
    const minVal = rawMin ? Number(rawMin) : null;
    const maxVal = rawMax ? Number(rawMax) : null;
    setBpmRange(minVal, maxVal, { halfDouble });
  };

  const renderWheelRow = (codes: string[]) => (
    <div className="crate-hpop__wheel-row">
      {codes.map((code) => {
        const selected = !filter.matchNowPlaying && filter.code === code;
        const compatible = Boolean(filter.code && !selected && mixesWith(filter.code, code));
        const style = chipStyle(code);
        const parsed = keyFromCamelot(code);
        const written = parsed ? keyName(parsed.key, parsed.mode) : code;
        const classes = [
          'crate-hpop__key',
          selected ? 'crate-hpop__key--selected' : '',
          compatible ? 'crate-hpop__key--compat' : '',
          filter.code && !selected && !compatible ? 'crate-hpop__key--dim' : '',
        ]
          .filter(Boolean)
          .join(' ');
        const vars = style
          ? ({
              '--crate-chip-hue': style.fill,
              '--crate-chip-ink': style.ink,
              '--crate-chip-tint': style.tint,
              '--crate-chip-edge': style.edge,
            } as any)
          : undefined;
        return (
          <button
            key={code}
            type="button"
            className={classes}
            style={vars}
            aria-pressed={selected}
            aria-label={`Filter compatible with ${written} (${code})`}
            title={`${written} (${code})`}
            onClick={() => toggleFilter(code)}
          >
            {code}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="crate-hpop__inner">
      <div className="crate-hpop__top">
        <button
          type="button"
          className={`crate-drawer__pill${filter.matchNowPlaying ? ' crate-drawer__pill--active' : ''}`}
          aria-pressed={filter.matchNowPlaying}
          disabled={!npSeed.code && !filter.matchNowPlaying}
          onClick={() => {
            if (filter.matchNowPlaying) clearFilter();
            else if (npSeed.code) toggleMatchNowPlaying(npSeed.code, npSeed.tempo);
          }}
        >
          {npSeed.label}
        </button>
        {active ? (
          <button
            type="button"
            className="crate-btn crate-btn--ghost crate-btn--small"
            onClick={() => clearFilter()}
          >
            Clear
          </button>
        ) : null}
      </div>

      <div className="crate-popover__section">Filter by key</div>
      <div className="crate-hpop__wheel" role="group" aria-label="Camelot wheel key filter">
        <div className="crate-hpop__wheel-group">
          <span className="crate-hpop__wheel-tag">Minor</span>
          {renderWheelRow(MINOR_CODES)}
        </div>
        <div className="crate-hpop__wheel-group">
          <span className="crate-hpop__wheel-tag">Major</span>
          {renderWheelRow(MAJOR_CODES)}
        </div>
      </div>

      <div className="crate-popover__section">Filter by BPM</div>
      <div className="crate-hpop__presets" role="group" aria-label="BPM range presets">
        {BPM_PRESETS.map((preset) => {
          const isCurrent = filter.min === preset.min && filter.max === preset.max;
          return (
            <button
              key={preset.label}
              type="button"
              className={`crate-drawer__pill${isCurrent ? ' crate-drawer__pill--active' : ''}`}
              aria-pressed={isCurrent}
              onClick={() => {
                if (isCurrent) setBpmRange(null, null);
                else setBpmRange(preset.min, preset.max);
              }}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <div className="crate-hpop__bpm-custom">
        <input
          ref={minInputRef}
          type="number"
          className="crate-field crate-hpop__bpm-input"
          min={30}
          max={300}
          placeholder="Min"
          defaultValue={filter.min != null ? String(filter.min) : ''}
          aria-label="Minimum BPM"
          onBlur={() => applyCustomBpm()}
          onKeyDown={(event) => {
            if (event.key === 'Enter') applyCustomBpm();
          }}
        />
        <span className="crate-hpop__bpm-dash" aria-hidden="true">
          –
        </span>
        <input
          ref={maxInputRef}
          type="number"
          className="crate-field crate-hpop__bpm-input"
          min={30}
          max={300}
          placeholder="Max"
          defaultValue={filter.max != null ? String(filter.max) : ''}
          aria-label="Maximum BPM"
          onBlur={() => applyCustomBpm()}
          onKeyDown={(event) => {
            if (event.key === 'Enter') applyCustomBpm();
          }}
        />
        <button
          type="button"
          className="crate-btn crate-btn--small crate-btn--toggle"
          aria-pressed={filter.halfDouble}
          title="Include half-time and double-time matches when a BPM filter is active"
          onClick={() => applyCustomBpm(!filter.halfDouble)}
        >
          ½× / 2×
        </button>
      </div>

      <div className="crate-hpop__foot">
        <button
          type="button"
          className="crate-btn crate-hpop__plan-btn"
          onClick={() => {
            onClose();
            void openSetPlanner([]);
          }}
        >
          <span
            className="crate-hpop__btn-icon"
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: ICON_SET }}
          />
          <span>Order this list as a set</span>
        </button>
      </div>
    </div>
  );
}

let containerEl: HTMLElement | null = null;
let reactRoot: any = null;
let activeAnchor: HTMLElement | null = null;
let stopFloating: (() => void) | null = null;
let removeEscape: (() => void) | null = null;
let controller: AbortController | null = null;

function triggerForHeader(headerEl: HTMLElement | null): HTMLElement | null {
  if (!headerEl) return null;
  return headerEl.querySelector?.<HTMLElement>('.crateHeaderCol__trigger') ?? headerEl;
}

function positionHeaderPopover() {
  if (!containerEl || containerEl.hidden || !activeAnchor || !activeAnchor.isConnected) {
    closeHeaderPopover();
    return;
  }
  const rect = activeAnchor.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) {
    closeHeaderPopover();
    return;
  }

  if (typeof getComputedStyle === 'function') {
    const anchor = activeAnchor;
    const pop = containerEl;
    void computePosition(anchor, pop, {
      strategy: 'fixed',
      placement: 'bottom-end',
      middleware: [offset(6), flip({ padding: 8 }), shift({ padding: 8 })],
    })
      .then(({ x, y }) => {
        if (activeAnchor !== anchor || !pop || pop.hidden) return;
        pop.style.left = `${Math.round(x)}px`;
        pop.style.top = `${Math.round(y)}px`;
        pop.style.visibility = '';
      })
      .catch(() => {
        if (pop?.style) pop.style.visibility = '';
      });
    return;
  }

  containerEl.style.top = `${Math.round(rect.bottom + 6)}px`;
  containerEl.style.left = `${Math.max(8, Math.round(rect.right - 360))}px`;
}

export function closeHeaderPopover({ restoreFocus = false }: { restoreFocus?: boolean } = {}) {
  removeEscape?.();
  removeEscape = null;
  if (stopFloating) {
    stopFloating();
    stopFloating = null;
  }
  const prevTrigger = triggerForHeader(activeAnchor);
  if (activeAnchor) {
    activeAnchor.removeAttribute('aria-expanded');
    activeAnchor.removeAttribute('aria-controls');
  }
  if (prevTrigger && prevTrigger !== activeAnchor) {
    prevTrigger.setAttribute('aria-expanded', 'false');
    prevTrigger.removeAttribute('aria-controls');
  }
  activeAnchor = null;
  if (reactRoot) {
    try {
      reactRoot.unmount();
    } catch {}
    reactRoot = null;
  }
  if (containerEl) {
    containerEl.hidden = true;
    containerEl.textContent = '';
  }
  if (restoreFocus && prevTrigger?.isConnected) {
    try {
      prevTrigger.focus?.();
    } catch {}
  }
}

registerPopoverDismisser(() => closeHeaderPopover());

export function openHeaderPopover(
  headerEl: HTMLElement,
  { focusInside = false }: { focusInside?: boolean } = {},
) {
  const ReactDOM = (globalThis as any).Spicetify?.ReactDOM;
  if (!ReactDOM?.createRoot && typeof ReactDOM?.render !== 'function') return;

  if (activeAnchor === headerEl && containerEl && !containerEl.hidden) {
    closeHeaderPopover({ restoreFocus: focusInside });
    return;
  }

  closeHeaderPopover();

  if (!containerEl) {
    containerEl = document.createElement('div');
    containerEl.id = HEADER_POPOVER_ID;
    containerEl.className = 'crate-popover crate-hpop';
    containerEl.setAttribute('role', 'dialog');
    containerEl.setAttribute('aria-label', 'Diaton filter and set tools');
    containerEl.tabIndex = -1;
    document.body.appendChild(containerEl);
  }

  activeAnchor = headerEl;
  const trigger = triggerForHeader(headerEl);
  headerEl.setAttribute('aria-expanded', 'true');
  headerEl.setAttribute('aria-controls', HEADER_POPOVER_ID);
  if (trigger && trigger !== headerEl) {
    trigger.setAttribute('aria-expanded', 'true');
    trigger.setAttribute('aria-controls', HEADER_POPOVER_ID);
  }
  if (typeof getComputedStyle === 'function' && containerEl.style) {
    containerEl.style.visibility = 'hidden';
  }
  containerEl.hidden = false;

  removeEscape = pushEscapeHandler(ESCAPE_PRIORITY.POPOVER, () => {
    if (!containerEl || containerEl.hidden) return false;
    closeHeaderPopover({ restoreFocus: true });
    return true;
  });

  const element = <HeaderFilterPanel onClose={() => closeHeaderPopover()} />;
  if (typeof ReactDOM.createRoot === 'function') {
    reactRoot = ReactDOM.createRoot(containerEl);
    reactRoot.render(element);
  } else {
    ReactDOM.render(element, containerEl);
    reactRoot = { unmount: () => ReactDOM.unmountComponentAtNode?.(containerEl) };
  }

  if (typeof getComputedStyle === 'function' && typeof ResizeObserver === 'function') {
    stopFloating = autoUpdate(headerEl, containerEl, () => positionHeaderPopover());
  } else {
    positionHeaderPopover();
  }

  if (focusInside) {
    queueMicrotask(() => {
      if (!containerEl || containerEl.hidden) return;
      const firstControl = containerEl.querySelector<HTMLElement>(
        'button:not([disabled]), input:not([disabled])',
      );
      try {
        (firstControl ?? containerEl).focus?.();
      } catch {}
    });
  }
}

export function initHeaderPopover() {
  if (controller) return disposeHeaderPopover;
  controller = new AbortController();
  const { signal } = controller;

  const isEventInsidePopover = (event: Event, target: Element) => {
    if (!containerEl || containerEl.hidden) return false;
    if (containerEl.contains(target)) return true;
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
    return path.includes(containerEl);
  };

  const onOutsidePointerOrMenu = (event: Event) => {
    if (!containerEl || containerEl.hidden) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (isEventInsidePopover(event, target)) return;
    if (activeAnchor && activeAnchor.contains(target) && event.type !== 'contextmenu') return;
    closeHeaderPopover();
  };

  document.addEventListener('pointerdown', onOutsidePointerOrMenu, { capture: true, signal });
  document.addEventListener('contextmenu', onOutsidePointerOrMenu, { capture: true, signal });
  window.addEventListener?.('blur', () => closeHeaderPopover(), { signal } as any);

  document.addEventListener(
    'click',
    (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      if (isEventInsidePopover(event, target)) {
        return;
      }

      if (!target.closest('.crate-header-grip')) {
        const headerCol = target.closest<HTMLElement>('.crateHeaderCol');
        if (headerCol && !event.shiftKey && !event.altKey) {
          event.preventDefault();
          event.stopPropagation();
          openHeaderPopover(headerCol, { focusInside: event.detail === 0 });
          return;
        }
      }

      if (containerEl && !containerEl.hidden) {
        closeHeaderPopover();
      }
    },
    { signal },
  );

  return disposeHeaderPopover;
}

export function disposeHeaderPopover() {
  closeHeaderPopover();
  if (controller) {
    controller.abort();
    controller = null;
  }
  containerEl?.remove();
  containerEl = null;
}
