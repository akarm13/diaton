/**
 * Central overlay coordination for Diaton:
 * 1. Topmost-first `Escape` key priority stack so pressing Escape closes only the topmost active
 *    surface (custom dropdown -> modal -> popover -> drawer transient mode -> drawer -> filter)
 *    instead of firing capture-phase listeners in FIFO registration order.
 * 2. Shared transient popover dismissal (`dismissAllPopovers`) invoked when opening drawers,
 *    modals, or native right-click context menus.
 */

export const ESCAPE_PRIORITY = {
  DROPDOWN: 50,
  MODAL: 40,
  POPOVER: 30,
  DRAWER_INNER: 25,
  DRAWER: 20,
  FILTER: 10,
} as const;

interface EscapeEntry {
  token: symbol;
  priority: number;
  order: number;
  handler: () => boolean | void;
}

const escapeEntries: EscapeEntry[] = [];
let seq = 0;
let boundDoc: Document | null = null;

function onGlobalCaptureKeyDown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || escapeEntries.length === 0) return;

  // Sort highest priority first; ties break LIFO (most recently opened first).
  const ordered = escapeEntries
    .slice()
    .sort((a, b) => b.priority - a.priority || b.order - a.order);

  for (const entry of ordered) {
    const handled = entry.handler();
    if (handled !== false) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
      return;
    }
  }
}

function ensureEscapeListener() {
  if (typeof document === 'undefined' || !document?.addEventListener) return;
  if (boundDoc === document) return;
  if (boundDoc?.removeEventListener) {
    try {
      boundDoc.removeEventListener('keydown', onGlobalCaptureKeyDown as any, { capture: true });
    } catch {}
  }
  boundDoc = document;
  document.addEventListener('keydown', onGlobalCaptureKeyDown as any, { capture: true });
}

/**
 * Push an Escape handler onto the priority stack. Returning `false` from `handler` passes Escape
 * through to the next lower layer; returning `true` or `void` consumes the event.
 */
export function pushEscapeHandler(priority: number, handler: () => boolean | void): () => void {
  ensureEscapeListener();
  const token = Symbol('escape-layer');
  escapeEntries.push({ token, priority, order: ++seq, handler });
  return () => {
    const idx = escapeEntries.findIndex((e) => e.token === token);
    if (idx >= 0) escapeEntries.splice(idx, 1);
  };
}

const popoverDismissers = new Set<() => void>();

export function registerPopoverDismisser(fn: () => void): () => void {
  popoverDismissers.add(fn);
  return () => {
    popoverDismissers.delete(fn);
  };
}

export function dismissAllPopovers() {
  for (const fn of Array.from(popoverDismissers)) {
    try {
      fn();
    } catch {}
  }
}
