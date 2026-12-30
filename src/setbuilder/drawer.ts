import { closeActiveDropdown } from '../ui/dropdown.ts';
import { dismissAllPopovers, ESCAPE_PRIORITY, pushEscapeHandler } from '../ui/overlays.ts';
import { syncSpotifyTypography } from '../ui/tokens.ts';
import { el } from '../utils/dom.ts';

const DRAWER_WIDTH_KEY = 'crate-drawer-width';
const DEFAULT_DRAWER_WIDTH = 500;
const MIN_DRAWER_WIDTH = 400;
const MAX_DRAWER_WIDTH = 760;
const KEYBOARD_RESIZE_STEP = 20;

/**
 * Measure Spotify's top global bar and bottom Now Playing bar so the drawer docks cleanly below
 * Windows/macOS window controls (`_ □ ×`) and above the player bar, matching Spotify's native
 * right-hand Queue / Now Playing View panel.
 */
function syncDrawerViewportBounds(root: HTMLElement) {
  if (typeof document === 'undefined' || !root?.style) return;
  try {
    let top = 0;
    const navEl = document.querySelector<HTMLElement>(
      '.Root__globalNav, [data-testid="global-nav-bar"], #global-nav-bar',
    );
    if (navEl && typeof navEl.getBoundingClientRect === 'function') {
      const rect = navEl.getBoundingClientRect();
      if (rect.height > 20 && rect.bottom > 0 && rect.bottom < 120) {
        top = Math.round(rect.bottom);
      }
    }
    if (top === 0) {
      const topBar = document.querySelector<HTMLElement>(
        '.Root__top-bar, .main-topBar-container, header[data-testid="topbar"]',
      );
      if (topBar && typeof topBar.getBoundingClientRect === 'function') {
        const rect = topBar.getBoundingClientRect();
        if (rect.height > 20 && rect.bottom > 0 && rect.bottom < 120) {
          top = Math.round(rect.bottom);
        }
      }
    }
    let bottom = 0;
    const footerEl = document.querySelector<HTMLElement>(
      '[data-testid="now-playing-bar"], .Root__now-playing-bar, footer',
    );
    if (footerEl && typeof footerEl.getBoundingClientRect === 'function') {
      const rect = footerEl.getBoundingClientRect();
      if (rect.height > 40 && rect.height < 160) {
        bottom = Math.round(rect.height);
      }
    }
    const docked = top > 0 || bottom > 0;
    const effectiveTop = docked && top === 0 ? 8 : top;
    const effectiveBottom = docked && bottom > 0 ? bottom + 8 : bottom;
    root.style.setProperty('--crate-drawer-top', `${effectiveTop}px`);
    root.style.setProperty('--crate-drawer-bottom', `${effectiveBottom}px`);
    root.classList?.toggle?.('crate-drawer--docked', docked);
  } catch {
    // Ignore in minimal DOM shims.
  }
}

function readSavedDrawerWidth(): number | null {
  try {
    const raw = globalThis.localStorage?.getItem(DRAWER_WIDTH_KEY);
    const num = Number(raw);
    if (Number.isFinite(num) && num >= MIN_DRAWER_WIDTH && num <= MAX_DRAWER_WIDTH) {
      return Math.round(num);
    }
  } catch {}
  return null;
}

function saveDrawerWidth(width: number) {
  try {
    globalThis.localStorage?.setItem(DRAWER_WIDTH_KEY, String(Math.round(width)));
  } catch {}
}

/**
 * On-demand slide-over drawer for Set Builder and Set Planner.
 *
 * Mounted on `document.body` only while open (zero permanent sidebar chrome), styled purely via
 * the shared `.crate-drawer*` classes in `ui/styles.ts`, and responsible for Escape interception
 * (without clearing the tracklist key filter) plus AbortController cleanup on close.
 *
 * Keyboard: focus moves into the drawer when it opens and returns to where it was on close. The
 * body and footer are rebuilt on every change, so a control that should keep focus across a
 * rebuild carries a `data-crate-focus` key; focus goes to the control with the same key in the new
 * content, or to the drawer itself when that control is gone, never out to the page behind.
 */

let active: {
  root: HTMLElement;
  controller: AbortController;
  onClose?: () => void;
  removeEscape?: () => void;
  cleanupResizeDrag?: () => void;
  onResize?: () => void;
  previousFocus: Element | null;
} | null = null;

function appendContent(container, content) {
  container.textContent = '';
  if (content == null) return;
  if (Array.isArray(content)) {
    for (const item of content) {
      if (item != null) container.appendChild(item);
    }
    return;
  }
  if (typeof content === 'string') {
    container.textContent = content;
    return;
  }
  container.appendChild(content);
}

function focusOf(node) {
  try {
    node?.focus?.();
  } catch {
    // Ignore focus errors.
  }
}

/** The focus key of the focused control inside `container`; '' if unkeyed, null if focus is elsewhere. */
function focusKeyWithin(container) {
  const focused = typeof document !== 'undefined' ? (document.activeElement as any) : null;
  if (!focused || focused === container || !container.contains?.(focused)) return null;
  return focused.dataset?.crateFocus || '';
}

function restoreFocusWithin(root, container, key) {
  if (key === null) return;
  let target = null;
  if (key) {
    for (const node of container.querySelectorAll?.('[data-crate-focus]') ?? []) {
      if (node.dataset?.crateFocus === key && !node.disabled) {
        target = node;
        break;
      }
    }
  }
  focusOf(target ?? root);
}

export function isDrawerOpen() {
  return active !== null;
}

export function closeDrawer() {
  closeActiveDropdown();
  if (!active) return;
  const current = active;
  active = null;

  current.removeEscape?.();
  current.cleanupResizeDrag?.();

  if (
    typeof window !== 'undefined' &&
    typeof window.removeEventListener === 'function' &&
    current.onResize
  ) {
    window.removeEventListener('resize', current.onResize);
  }

  current.root.classList?.remove('crate-drawer--open');
  current.root.remove?.();

  if (!current.controller.signal.aborted) {
    current.controller.abort(new DOMException('Drawer closed', 'AbortError'));
  }

  try {
    current.onClose?.();
  } catch (error) {
    console.warn('Diaton: drawer onClose handler failed', error);
  }

  if (current.previousFocus && current.previousFocus.isConnected) {
    try {
      (current.previousFocus as HTMLElement).focus?.();
    } catch {
      // Ignore focus restoration errors.
    }
  }
}

/**
 * Open the slide-over drawer, replacing any currently open drawer cleanly.
 * Returns a handle with `signal` (aborted on close) and in-place updaters for title/body/footer.
 */
export function openDrawer({
  title = '',
  subtitle = '',
  body = null,
  footer = null,
  onClose,
}: any = {}) {
  dismissAllPopovers();
  if (active) closeDrawer();

  const previousFocus =
    typeof document !== 'undefined' && document.activeElement ? document.activeElement : null;
  const controller = new AbortController();

  const root = el('aside', 'crate-drawer');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'false');
  root.tabIndex = -1;

  syncSpotifyTypography();
  let currentWidth = readSavedDrawerWidth() || DEFAULT_DRAWER_WIDTH;
  if (root.style?.setProperty) {
    root.style.setProperty('--crate-drawer-width', `${currentWidth}px`);
  }

  // Subtle left-edge drag & keyboard handle so users can widen or narrow the drawer freely.
  const resizer = el('div', 'crate-drawer__resizer');
  resizer.setAttribute('role', 'separator');
  resizer.setAttribute('aria-orientation', 'vertical');
  resizer.setAttribute('aria-label', 'Resize panel');
  resizer.setAttribute('aria-valuemin', String(MIN_DRAWER_WIDTH));
  resizer.setAttribute('aria-valuemax', String(MAX_DRAWER_WIDTH));
  resizer.setAttribute('aria-valuenow', String(currentWidth));
  resizer.tabIndex = 0;

  const applyDrawerWidth = (rawNext: number, persist = false) => {
    const maxAllowed =
      typeof window !== 'undefined' && window.innerWidth
        ? Math.min(MAX_DRAWER_WIDTH, Math.round(window.innerWidth * 0.82))
        : MAX_DRAWER_WIDTH;
    const clamped = Math.max(MIN_DRAWER_WIDTH, Math.min(maxAllowed, Math.round(rawNext)));
    currentWidth = clamped;
    root.style?.setProperty?.('--crate-drawer-width', `${clamped}px`);
    resizer.setAttribute('aria-valuenow', String(clamped));
    if (persist) saveDrawerWidth(clamped);
  };

  let activeDragStop: (() => void) | null = null;
  resizer.addEventListener('pointerdown', (event: any) => {
    if (event.button !== 0 || typeof window === 'undefined' || !window.addEventListener) return;
    event.preventDefault();
    activeDragStop?.();
    const startX = event.clientX;
    const startWidth =
      typeof root.getBoundingClientRect === 'function'
        ? root.getBoundingClientRect().width || currentWidth
        : currentWidth;
    root.classList?.add('crate-drawer--resizing');

    const onMove = (moveEvent: any) => {
      applyDrawerWidth(startWidth + (startX - moveEvent.clientX), false);
    };
    const onStop = () => {
      activeDragStop = null;
      root.classList?.remove('crate-drawer--resizing');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onStop);
      window.removeEventListener('pointercancel', onStop);
      saveDrawerWidth(currentWidth);
    };
    activeDragStop = onStop;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onStop);
    window.addEventListener('pointercancel', onStop);
  });

  resizer.addEventListener('keydown', (event: any) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      applyDrawerWidth(currentWidth + KEYBOARD_RESIZE_STEP, true);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      applyDrawerWidth(currentWidth - KEYBOARD_RESIZE_STEP, true);
    } else if (event.key === 'Home') {
      event.preventDefault();
      applyDrawerWidth(DEFAULT_DRAWER_WIDTH, true);
    }
  });

  const head = el('div', 'crate-drawer__head');
  const titleWrap = el('div', 'crate-drawer__heading');
  const titleNode = el('h2', 'crate-drawer__title', title);
  titleNode.id = 'crate-drawer-title';
  root.setAttribute('aria-labelledby', titleNode.id);
  titleWrap.appendChild(titleNode);

  // The subtitle carries loading progress and the track / left-out / clash summary, so it is the
  // drawer's status line for screen readers too.
  const subtitleNode = el('div', 'crate-picker__hint', subtitle);
  subtitleNode.setAttribute('role', 'status');
  subtitleNode.setAttribute('aria-live', 'polite');
  subtitleNode.setAttribute('aria-atomic', 'true');
  subtitleNode.hidden = !subtitle;
  titleWrap.appendChild(subtitleNode);

  const closeBtn = el('button', 'crate-drawer__close', '×');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Close drawer');
  closeBtn.addEventListener('click', () => closeDrawer());

  head.append(titleWrap, closeBtn);

  const bodyNode = el('div', 'crate-drawer__body');
  appendContent(bodyNode, body);

  const footNode = el('div', 'crate-drawer__foot');
  appendContent(footNode, footer);
  footNode.hidden = footer == null;

  root.append(resizer, head, bodyNode, footNode);
  document.body.appendChild(root);
  syncDrawerViewportBounds(root);

  const onResize = () => syncDrawerViewportBounds(root);
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', onResize, { passive: true });
  }

  // Trigger layout when available so CSS slide-in transitions run smoothly on mount.
  void root.offsetWidth;
  root.classList.add('crate-drawer--open');

  // Into the drawer, so Tab starts from its first control and not from the page behind it.
  focusOf(root);

  const removeEscape = pushEscapeHandler(ESCAPE_PRIORITY.DRAWER, () => {
    // Yield if Spotify's native modal is currently open in front of the drawer.
    if (
      typeof document !== 'undefined' &&
      document.querySelector?.('.GenericModal, .main-trackCreditsModal-container, .sc-modal')
    ) {
      return false;
    }
    closeDrawer();
    return true;
  });

  active = {
    root,
    controller,
    onClose,
    removeEscape,
    cleanupResizeDrag: () => activeDragStop?.(),
    onResize,
    previousFocus,
  };

  return {
    root,
    bodyEl: bodyNode,
    footerEl: footNode,
    signal: controller.signal,
    setTitle(nextTitle) {
      titleNode.textContent = nextTitle ?? '';
    },
    setSubtitle(nextSubtitle) {
      subtitleNode.textContent = nextSubtitle ?? '';
      subtitleNode.hidden = !nextSubtitle;
    },
    setBody(nextBody) {
      const key = focusKeyWithin(bodyNode);
      const prevScroll = bodyNode.scrollTop || 0;
      appendContent(bodyNode, nextBody);
      if (prevScroll > 0) bodyNode.scrollTop = prevScroll;
      restoreFocusWithin(root, bodyNode, key);
    },
    setFooter(nextFooter) {
      const key = focusKeyWithin(footNode);
      appendContent(footNode, nextFooter);
      footNode.hidden = nextFooter == null;
      restoreFocusWithin(root, footNode, key);
    },
    close: closeDrawer,
  };
}
