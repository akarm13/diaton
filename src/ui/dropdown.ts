import { autoUpdate, computePosition, flip, offset, shift, size } from '@floating-ui/dom';
import { el } from '../utils/dom.ts';

export interface DropdownOption {
  value: string;
  label: string;
  hint?: string;
}

export interface DropdownProps {
  id?: string;
  focusKey?: string;
  ariaLabel?: string;
  options: DropdownOption[];
  value: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  onChange: (value: string) => void;
  signal?: AbortSignal;
}

const ICON_CHEVRON =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>';

const ICON_CHECK =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5L6.5 11.5L12.5 4.5"/></svg>';

let activeClose: (() => void) | null = null;

/** Close any open custom dropdown menu. */
export function closeActiveDropdown() {
  activeClose?.();
}

/**
 * Custom dark-themed, searchable dropdown powered by `@floating-ui/dom`.
 *
 * Replaces native `<select>` on Windows Chromium/CEF where OS-painted option popups ignore
 * dark theme colors and render unreadable white-on-white lists.
 */
export function createDropdown({
  id,
  focusKey,
  ariaLabel,
  options,
  value,
  searchable = options.length >= 6,
  searchPlaceholder = 'Search playlists…',
  onChange,
  signal,
}: DropdownProps) {
  let currentValue = value;
  const selected = options.find((opt) => opt.value === currentValue) ?? options[0] ?? null;

  const trigger: any = el('button', 'crate-dropdown__trigger');
  trigger.type = 'button';
  if (id) trigger.id = id;
  if (focusKey) trigger.dataset.crateFocus = focusKey;
  if (ariaLabel) trigger.setAttribute('aria-label', ariaLabel);
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');

  const labelSpan = el('span', 'crate-dropdown__label', selected?.label || '');
  const chevron = el('span', 'crate-dropdown__chevron');
  chevron.innerHTML = ICON_CHEVRON;
  trigger.append(labelSpan, chevron);

  // Expose `.value` and `.options` metadata on the trigger for ergonomic scripting & tests.
  Object.defineProperty(trigger, 'value', {
    get: () => currentValue,
    set: (next: string) => {
      currentValue = String(next ?? '');
      const match = options.find((opt) => opt.value === currentValue);
      if (match) labelSpan.textContent = match.label;
    },
    configurable: true,
  });
  trigger._options = options;

  let menu: HTMLElement | null = null;
  let cleanupFloating: (() => void) | null = null;
  let highlightedIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === currentValue),
  );
  let filtered = options.slice();

  const close = ({ restoreFocus = false } = {}) => {
    if (!menu) return;
    const toRemove = menu;
    menu = null;
    if (activeClose === closeCurrent) activeClose = null;
    cleanupFloating?.();
    cleanupFloating = null;
    if (typeof document !== 'undefined') {
      document.removeEventListener('pointerdown', onOutsidePointer, true);
      document.removeEventListener('keydown', onKeyDown, true);
    }
    toRemove.remove?.();
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) {
      try {
        trigger.focus?.();
      } catch {}
    }
  };
  const closeCurrent = () => close({ restoreFocus: false });

  const selectOption = (opt: DropdownOption) => {
    currentValue = opt.value;
    labelSpan.textContent = opt.label;
    close({ restoreFocus: true });
    onChange(opt.value);
  };

  const onOutsidePointer = (event: any) => {
    if (!menu) return;
    const target = event.target;
    if (target === trigger || trigger.contains?.(target) || menu.contains?.(target)) return;
    close({ restoreFocus: false });
  };

  let listEl: HTMLElement | null = null;
  const renderList = () => {
    if (!listEl) return;
    listEl.textContent = '';
    if (filtered.length === 0) {
      listEl.appendChild(el('div', 'crate-dropdown__empty', 'No matching playlists'));
      return;
    }
    highlightedIndex = Math.max(0, Math.min(highlightedIndex, filtered.length - 1));
    filtered.forEach((opt, idx) => {
      const isSelected = opt.value === currentValue;
      const isActive = idx === highlightedIndex;
      const item = el(
        'button',
        `crate-dropdown__option${isSelected ? ' crate-dropdown__option--selected' : ''}${isActive ? ' crate-dropdown__option--active' : ''}`,
      );
      item.type = 'button';
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(isSelected));
      item.dataset.value = opt.value;

      const text = el('span', 'crate-dropdown__option-label', opt.label);
      const check = el('span', 'crate-dropdown__check');
      if (isSelected) check.innerHTML = ICON_CHECK;
      item.append(text, check);

      item.addEventListener('pointerenter', () => {
        highlightedIndex = idx;
        for (const node of listEl?.querySelectorAll?.('.crate-dropdown__option') ?? []) {
          node.classList?.toggle?.('crate-dropdown__option--active', node === item);
        }
      });
      item.addEventListener('click', (event) => {
        event.stopPropagation();
        selectOption(opt);
      });
      listEl!.appendChild(item);
    });
  };

  const scrollActiveIntoView = () => {
    const active = listEl?.querySelector?.('.crate-dropdown__option--active') as any;
    active?.scrollIntoView?.({ block: 'nearest' });
  };

  const onKeyDown = (event: any) => {
    if (!menu) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
      close({ restoreFocus: true });
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (filtered.length > 0) {
        highlightedIndex = (highlightedIndex + 1) % filtered.length;
        renderList();
        scrollActiveIntoView();
      }
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (filtered.length > 0) {
        highlightedIndex = (highlightedIndex - 1 + filtered.length) % filtered.length;
        renderList();
        scrollActiveIntoView();
      }
      return;
    }
    if (event.key === 'Enter') {
      const target = filtered[highlightedIndex];
      if (target) {
        event.preventDefault();
        event.stopPropagation();
        selectOption(target);
      }
    }
  };

  const open = () => {
    if (menu) {
      close({ restoreFocus: true });
      return;
    }
    closeActiveDropdown();

    filtered = options.slice();
    highlightedIndex = Math.max(
      0,
      filtered.findIndex((opt) => opt.value === currentValue),
    );

    menu = el('div', 'crate-dropdown__menu');
    menu.setAttribute('role', 'presentation');

    let searchInput: HTMLInputElement | null = null;
    if (searchable) {
      const searchWrap = el('div', 'crate-dropdown__search-wrap');
      searchInput = el('input', 'crate-dropdown__search') as HTMLInputElement;
      searchInput.type = 'search';
      searchInput.placeholder = searchPlaceholder;
      searchInput.setAttribute('aria-label', searchPlaceholder);
      searchInput.addEventListener('input', () => {
        const q = searchInput!.value.trim().toLowerCase();
        filtered = q
          ? options.filter((opt) => opt.label.toLowerCase().includes(q))
          : options.slice();
        highlightedIndex = 0;
        renderList();
      });
      searchWrap.appendChild(searchInput);
      menu.appendChild(searchWrap);
    }

    listEl = el('div', 'crate-dropdown__list');
    listEl.setAttribute('role', 'listbox');
    renderList();
    menu.appendChild(listEl);

    document.body.appendChild(menu);
    trigger.setAttribute('aria-expanded', 'true');
    activeClose = closeCurrent;

    // Position with @floating-ui/dom when real layout geometry exists.
    if (typeof trigger.getBoundingClientRect === 'function' && typeof window !== 'undefined') {
      const updatePos = () => {
        if (!menu) return;
        computePosition(trigger, menu, {
          placement: 'bottom-start',
          strategy: 'fixed',
          middleware: [
            offset(4),
            flip({ padding: 8 }),
            shift({ padding: 8 }),
            size({
              padding: 8,
              apply({ rects, availableHeight, elements }) {
                const width = Math.max(220, Math.round(rects.reference.width));
                Object.assign(elements.floating.style, {
                  width: `${width}px`,
                  maxHeight: `${Math.max(160, Math.min(360, Math.floor(availableHeight)))}px`,
                });
              },
            }),
          ],
        })
          .then(({ x, y }) => {
            if (!menu) return;
            menu.style.left = `${Math.round(x)}px`;
            menu.style.top = `${Math.round(y)}px`;
          })
          .catch(() => {});
      };
      try {
        cleanupFloating = autoUpdate(trigger, menu, updatePos);
      } catch {
        updatePos();
      }
    }

    document.addEventListener('pointerdown', onOutsidePointer, true);
    document.addEventListener('keydown', onKeyDown, true);

    // Focus search box (if present) so typing immediately filters playlists.
    if (searchInput) {
      try {
        searchInput.focus();
      } catch {}
    }
    scrollActiveIntoView();
  };

  trigger.addEventListener('click', (event: any) => {
    event.stopPropagation();
    open();
  });

  // Also support synthetic `change` event (used by tests/automation setting `.value`).
  trigger.addEventListener('change', () => {
    onChange(currentValue);
  });

  signal?.addEventListener?.('abort', closeCurrent, { once: true });

  return trigger;
}
