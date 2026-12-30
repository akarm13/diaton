import { autoUpdate, computePosition, flip, offset, shift, size } from '@floating-ui/dom';
import { CONFIG } from '../config.ts';
import {
  CACHE_SCHEMA_VERSION,
  clearTrackManualOverride,
  setTrackManualOverride,
  trackDb,
} from '../data/trackCache.ts';
import { describeKeyConfidence, formatKeyLabel, formatTempoValue } from '../music/format.ts';
import {
  ALL_CAMELOT_CODES,
  camelotFromKey,
  compatibleKeys,
  createTapTempo,
  describeCamelot,
  keyFromCamelot,
  scaleNotes,
  scalePitchClasses,
  tempoReadings,
} from '../music/theory.ts';
import { getTrackSourceComparison } from '../spotify/metadata.ts';
import { parseTrackId } from '../spotify/uri.ts';
import { setFilter } from '../tracklist/filter.ts';
import { el } from '../utils/dom.ts';
import { compactKeyLabel, keyChip } from './chip.ts';
import { closeActiveDropdown, createDropdown, isDropdownOpen } from './dropdown.ts';
import { ICON_COPY, ICON_FILTER, ICON_INFO, ICON_SET } from './icons.ts';
import { ESCAPE_PRIORITY, pushEscapeHandler, registerPopoverDismisser } from './overlays.ts';
import { chipStyle } from './tokens.ts';

/**
 * Hover/focus popover for the key chip: the key in full with its tempo, the scale on a one-octave
 * keyboard with copyable spelled notes, the four neighbours it mixes with (each named by its move,
 * and a click filters to it), Show matches / Build a set, and the note that says how far to trust
 * the key: whether Spotify's two analyses agree, and what the other one says when they do not.
 *
 * Mounted on `document.body` so virtualized row clipping cannot cut it off, with managed Tab
 * hand-off so keyboard users reach every control inside the dialog.
 */

const POPOVER_ID = 'crate-popover';
const CLOSE_DELAY_MS = 220;
const FOCUSABLE_SELECTOR =
  'button:not([disabled]), select:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

let popover: HTMLDivElement | null = null;
let activeChip: HTMLElement | null = null;
let closeTimer: ReturnType<typeof setTimeout> | null = null;
let stopAutoUpdate: (() => void) | null = null;
let removeEscape: (() => void) | null = null;
let compareController: AbortController | null = null;
let listenerController: AbortController | null = null;
let restoringFocus = false;
let isEditing = false;

function setEditingMode(next: boolean) {
  isEditing = next;
  popover?.classList?.toggle?.('crate-popover--editing', next);
}

function focusablesInPopover() {
  if (!popover || popover.hidden) return [];
  return Array.from(popover.querySelectorAll(FOCUSABLE_SELECTOR)) as HTMLElement[];
}

function build() {
  popover = el('div', 'crate-popover');
  popover.id = POPOVER_ID;
  popover.setAttribute('role', 'dialog');
  popover.setAttribute('aria-label', 'Key details');
  popover.tabIndex = -1;
  popover.hidden = true;
  document.body.appendChild(popover);
  return popover;
}

function sourceNoteText(source) {
  if (source === 'audio-attributes-v2' || source === 'attributes') {
    return "Spotify's mixing data, as in its Mix view · still an estimate";
  }
  return "Spotify's older estimate · about 1 in 6 keys is wrong";
}

/** The cached record behind a chip, when the chip names a track that has one. */
function recordFor(uri) {
  const id = parseTrackId(uri);
  return (id && trackDb[id]) || null;
}

/**
 * Whether the mixing data is worth asking for on hover. A record with both readings already says
 * whether they agree. One with a single reading needs the question only if the mixing data may not
 * have been asked: it was unreachable when the record was written (`partial`), or the record
 * predates the schema that keeps both readings. Otherwise Spotify was asked and has no second key,
 * and asking again on every hover would learn nothing.
 */
function needsSecondReading(record) {
  if (!record || record.keySource === 'attributes' || record.keySource === 'user') return false;
  if (Number.isInteger(record.altKey)) return false;
  return Boolean(record.partial) || !(record.v >= CACHE_SCHEMA_VERSION) || !record.keySource;
}

/**
 * The note under the actions: what stands behind this key. Built from the record's two readings
 * when there is one; a chip with no record behind it keeps the general line about its source.
 */
function fillNote(note, record, source) {
  note.textContent = '';
  note.className = 'crate-popover__note';
  note.innerHTML = ICON_INFO;
  if (!record) {
    note.appendChild(el('span', '', sourceNoteText(source)));
    return;
  }
  const confidence = describeKeyConfidence(record, {
    showKey: CONFIG.key,
    showCamelot: CONFIG.camelot,
  });
  if (confidence.keyClass === 'other') note.classList.add('crate-popover__note--uncertain');
  const lines = el('span', 'crate-popover__note-lines');
  lines.appendChild(el('span', '', confidence.text));
  if (confidence.tempoText) lines.appendChild(el('span', '', confidence.tempoText));
  note.appendChild(lines);
}

const WHITE_KEYS = [0, 2, 4, 5, 7, 9, 11];
const BLACK_KEYS: Array<[number, number]> = [
  // pitch class, x offset in white-key widths
  [1, 1],
  [3, 2],
  [6, 4],
  [8, 5],
  [10, 6],
];

/**
 * One octave from C, piano-coloured, with a dot on each note of the scale in the key's own colour
 * and a ring on the tonic: the seven notes as a hand would find them, not a list of letters.
 */
function keyboard(code) {
  const pcs = scalePitchClasses(code);
  const lit = new Set(pcs);
  const tonic = pcs[0];
  const hue = CONFIG.camelot ? chipStyle(code)?.fill : null;
  const W = 20;
  const H = 36;
  const BH = 22;
  const ns = 'http://www.w3.org/2000/svg';
  const make = (tag, attrs) => {
    const node = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  };
  const root = make('svg', {
    viewBox: `0 0 ${W * 7} ${H}`,
    class: 'crate-popover__keys',
    role: 'img',
    'aria-label': `Scale on a keyboard: ${scaleNotes(code).join(', ')}`,
  });
  const marks: SVGElement[] = [];
  const mark = (cx, cy, pc, isBlack = false) => {
    const isTonic = pc === tonic;
    const dotClass = isTonic
      ? `crate-popover__dot crate-popover__dot--tonic${isBlack ? ' crate-popover__dot--tonic-black' : ''}`
      : 'crate-popover__dot';
    const dot = make('circle', {
      cx,
      cy,
      r: isTonic ? 3.25 : 2.75,
      class: dotClass,
    });
    if (hue) dot.setAttribute('style', `fill:${hue}`);
    marks.push(dot);
  };
  WHITE_KEYS.forEach((pc, i) => {
    root.appendChild(
      make('rect', {
        x: i * W + 0.5,
        y: 0.5,
        width: W - 1,
        height: H - 1,
        rx: 2.5,
        class: lit.has(pc) ? 'crate-popover__key' : 'crate-popover__key crate-popover__key--off',
      }),
    );
    if (lit.has(pc)) mark(i * W + W / 2, H - 7, pc, false);
  });
  for (const [pc, slot] of BLACK_KEYS) {
    const x = slot * W - 6.5;
    root.appendChild(
      make('rect', { x, y: 0.5, width: 13, height: BH, rx: 2, class: 'crate-popover__black' }),
    );
    if (lit.has(pc)) mark(x + 6.5, BH - 6, pc, true);
  }
  // Dots last, so a black key never covers a white key's mark.
  marks.forEach((dot) => root.appendChild(dot));
  return root;
}

function iconButton(icon, label, onClick) {
  const button = el('button', 'crate-btn crate-btn--ghost crate-btn--icon');
  button.type = 'button';
  button.innerHTML = icon;
  button.title = label;
  button.setAttribute('aria-label', label);
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    onClick(button);
  });
  return button;
}

/** A neighbour on the wheel, named by what the move does; picking it filters the list to it. */
function moveButton(code, move, tempo) {
  const target = describeCamelot(code);
  const button = el('button', 'crate-popover__move');
  button.type = 'button';
  const keyText = target ? `${target.tonic} ${target.mode}` : code;
  button.setAttribute('aria-label', `Show tracks that mix with ${compactKeyLabel(code)}, ${move}`);
  button.title = `Show tracks that mix with ${compactKeyLabel(code)}`;
  const text = el('span', 'crate-popover__move-text');
  text.append(
    el('span', 'crate-popover__move-name', keyText),
    el('span', 'crate-popover__move-kind', move),
  );
  button.append(keyChip(code, { small: true }), text);
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    setFilter(code, { tempo });
    close();
  });
  return button;
}

function buildOverrideEditor(trackId, record, initialCamelot, initialTempo, onApplied) {
  const editor = el('div', 'crate-popover__editor');
  const tapSession = createTapTempo();
  const errNode = el('div', 'crate-popover__editor-err');
  errNode.hidden = true;
  errNode.setAttribute('role', 'alert');

  const row = el('div', 'crate-popover__editor-row');
  const keyOptions = [
    { value: '', label: 'Key —' },
    ...ALL_CAMELOT_CODES.map((code) => {
      const parsed = keyFromCamelot(code);
      const label = parsed
        ? formatKeyLabel(parsed.key, parsed.mode, { showKey: true, showCamelot: true })
        : code;
      return { value: code, label };
    }),
  ];
  const keySelect = createDropdown({
    ariaLabel: 'Override musical key',
    className: 'crate-popover__editor-key',
    options: keyOptions,
    value: initialCamelot || '',
    searchable: true,
    searchPlaceholder: 'Search key…',
    onChange: () => {
      errNode.hidden = true;
    },
  });

  const bpmInput = el('input', 'crate-field crate-popover__editor-bpm') as HTMLInputElement;
  bpmInput.type = 'number';
  bpmInput.min = '30';
  bpmInput.max = '300';
  bpmInput.step = '0.1';
  bpmInput.placeholder = 'BPM';
  bpmInput.value = formatTempoValue(initialTempo);
  bpmInput.setAttribute('aria-label', 'Override BPM');
  bpmInput.addEventListener('input', () => {
    errNode.hidden = true;
  });

  const tapBtn = el(
    'button',
    'crate-btn crate-btn--ghost crate-btn--small crate-popover__tap',
    'Tap',
  );
  tapBtn.type = 'button';
  tapBtn.title = 'Tap along to measure tempo';
  tapBtn.setAttribute('aria-label', 'Tap tempo');
  tapBtn.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    errNode.hidden = true;
    const { bpm, count } = tapSession.tap();
    if (bpm != null) {
      bpmInput.value = String(bpm);
      const rounded = Math.round(bpm);
      tapBtn.textContent = `${rounded}`;
      tapBtn.setAttribute('aria-label', `Tap tempo (${rounded} BPM)`);
    } else {
      tapBtn.textContent = count === 1 ? 'Tap…' : 'Tap';
      tapBtn.setAttribute('aria-label', count === 1 ? 'Tap tempo (keep tapping)' : 'Tap tempo');
    }
  });

  row.append(keySelect, bpmInput, tapBtn);
  editor.append(row, errNode);

  const actions = el('div', 'crate-popover__editor-actions');
  const saveBtn = el('button', 'crate-btn crate-btn--primary crate-btn--small', 'Save');
  saveBtn.type = 'button';
  const applySave = async () => {
    const chosenCode = keySelect.value;
    const parsedKey = chosenCode ? keyFromCamelot(chosenCode) : null;
    const rawStr = bpmInput.value.trim();
    const rawBpm = Number(rawStr);
    if (rawStr !== '' && (!Number.isFinite(rawBpm) || rawBpm < 30 || rawBpm > 300)) {
      errNode.textContent = 'Enter a BPM between 30 and 300.';
      errNode.hidden = false;
      bpmInput.focus?.();
      return;
    }
    const hasBpm = rawStr !== '';
    if (!parsedKey && !hasBpm) {
      errNode.textContent = 'Choose a key or enter a BPM.';
      errNode.hidden = false;
      return;
    }
    errNode.hidden = true;
    saveBtn.disabled = true;
    try {
      await setTrackManualOverride(trackId, {
        key: parsedKey ? parsedKey.key : undefined,
        mode: parsedKey ? parsedKey.mode : undefined,
        tempo: hasBpm ? rawBpm : undefined,
      });
      document.dispatchEvent(new CustomEvent('crate-config-changed'));
      onApplied();
    } finally {
      saveBtn.disabled = false;
    }
  };
  saveBtn.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    void applySave();
  });
  bpmInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      void applySave();
    }
  });
  actions.appendChild(saveBtn);

  const hasOverride = Boolean(
    record?.manualOverride || record?.keySource === 'user' || record?.tempoSource === 'user',
  );
  if (hasOverride) {
    const resetBtn = el('button', 'crate-btn crate-btn--ghost crate-btn--small', 'Reset');
    resetBtn.type = 'button';
    resetBtn.title = "Restore Spotify's detected key and BPM";
    resetBtn.addEventListener('click', async (event) => {
      event.preventDefault();
      event.stopPropagation();
      resetBtn.disabled = true;
      try {
        await clearTrackManualOverride(trackId);
        document.dispatchEvent(new CustomEvent('crate-config-changed'));
        onApplied();
      } finally {
        resetBtn.disabled = false;
      }
    });
    actions.appendChild(resetBtn);
  }

  editor.appendChild(actions);
  return editor;
}

function renderKeylessEditor(meta) {
  const pop = popover;
  if (!pop) return;
  pop.textContent = '';
  setEditingMode(true);
  const trackId = parseTrackId(meta.uri);
  const record = recordFor(meta.uri);
  const storedTempo = record?.tempo ?? meta.tempo;
  const tempo = tempoReadings(storedTempo, { precise: true });

  const head = el('div', 'crate-popover__head');
  const heading = el('div', 'crate-popover__heading');
  heading.appendChild(el('span', 'crate-popover__title', 'Unknown key'));
  heading.appendChild(
    el(
      'span',
      'crate-popover__sub',
      tempo.bpm ? `${tempo.bpm} BPM · set key or tap tempo` : 'Spotify has no key for this track',
    ),
  );
  head.appendChild(heading);
  pop.appendChild(head);

  if (trackId) {
    pop.appendChild(
      buildOverrideEditor(trackId, record, '', storedTempo, () => {
        const updated = trackDb[trackId];
        const nextCode = updated ? camelotFromKey(updated.key, updated.mode) : null;
        if (nextCode) {
          const nextInfo = describeCamelot(nextCode);
          if (nextInfo) {
            render(nextInfo, {
              tempo: updated.tempo,
              source: updated.source || 'user',
              uri: meta.uri,
            });
            position();
            return;
          }
        }
        close({ restoreFocus: true });
      }),
    );
  }
}

function render(info, meta) {
  const pop = popover;
  if (!pop) return;
  pop.textContent = '';
  setEditingMode(false);
  const trackId = parseTrackId(meta.uri);
  const record = recordFor(meta.uri);
  const effectiveTempo = record?.tempo ?? meta.tempo;

  // One decimal here when the stored tempo has one; the rows and the player bar keep whole numbers.
  const tempo = tempoReadings(effectiveTempo, { precise: true });
  // What the filter computes with is the stored tempo, not the figure printed above it.
  const validTempo = tempo.bpm ? effectiveTempo : null;

  // Header: the badge, the key in full, the tempo and its other reading, plus optional Edit toggle.
  const head = el('div', 'crate-popover__head');
  const heading = el('div', 'crate-popover__heading');
  heading.appendChild(el('span', 'crate-popover__title', `${info.tonic} ${info.mode}`));
  if (tempo.bpm) {
    heading.appendChild(
      el(
        'span',
        'crate-popover__sub',
        `${tempo.bpm} BPM${tempo.alternate ? ` · ${tempo.alternate.bpm} ${tempo.alternate.label}` : ''}`,
      ),
    );
  }
  head.append(keyChip(info.code), heading);

  let editorSlot: HTMLElement | null = null;
  if (trackId) {
    const editBtn = el(
      'button',
      'crate-btn crate-btn--ghost crate-btn--small crate-popover__edit-btn',
      'Edit',
    );
    editBtn.type = 'button';
    editBtn.setAttribute('aria-expanded', 'false');
    editBtn.setAttribute('aria-label', 'Edit key and BPM');
    editorSlot = el('div', 'crate-popover__editor-wrap');
    editorSlot.hidden = true;
    editBtn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!editorSlot) return;
      const opening = Boolean(editorSlot.hidden);
      editorSlot.hidden = !opening;
      setEditingMode(opening);
      if (!opening) closeActiveDropdown();
      editBtn.setAttribute('aria-expanded', String(opening));
      if (opening && editorSlot.childElementCount === 0) {
        editorSlot.appendChild(
          buildOverrideEditor(trackId, recordFor(meta.uri), info.code, effectiveTempo, () => {
            const updated = trackDb[trackId];
            const nextCode = updated ? camelotFromKey(updated.key, updated.mode) : null;
            const nextInfo = nextCode ? describeCamelot(nextCode) : null;
            if (nextInfo) {
              render(nextInfo, {
                tempo: updated?.tempo ?? effectiveTempo,
                source: updated?.source || meta.source,
                uri: meta.uri,
              });
              position();
            } else {
              close({ restoreFocus: true });
            }
          }),
        );
      }
      position();
    });
    head.appendChild(editBtn);
  }
  pop.appendChild(head);
  if (editorSlot) pop.appendChild(editorSlot);

  // The scale: a keyboard, the spelled notes aligned in 7 columns, and copy.
  const scale = el('div', 'crate-popover__scale');
  const notesLine = el('div', 'crate-popover__notes-line');
  const notesGrid = el('span', 'crate-popover__notes crate-popover__notes--grid');
  info.notes.forEach((noteName: string, idx: number) => {
    notesGrid.appendChild(el('span', '', idx < info.notes.length - 1 ? `${noteName} ` : noteName));
  });
  notesLine.append(
    notesGrid,
    iconButton(ICON_COPY, 'Copy notes', async (button) => {
      try {
        await navigator.clipboard.writeText(info.notes.join(' '));
        button.title = 'Copied';
        button.setAttribute('aria-label', 'Copied');
        button.classList.add('crate-btn--done');
      } catch {
        button.title = 'Copy failed';
        button.setAttribute('aria-label', 'Copy failed');
      }
    }),
  );
  scale.append(keyboard(info.code), notesLine);
  pop.appendChild(scale);

  // What it mixes with, named by the move rather than left as bare codes.
  const neighbours = compatibleKeys(info.code);
  if (neighbours) {
    pop.appendChild(el('div', 'crate-popover__section', 'Mixes with'));
    const moves = el('div', 'crate-popover__moves');
    moves.append(
      moveButton(neighbours.adjacent[0], '−1', validTempo),
      moveButton(neighbours.adjacent[1], '+1', validTempo),
      moveButton(neighbours.relative, 'relative', validTempo),
      moveButton(neighbours.energy, '+2 energy', validTempo),
    );
    pop.appendChild(moves);
  }

  // One primary action, one secondary.
  const actions = el('div', 'crate-popover__actions');
  const show = el('button', 'crate-btn crate-btn--primary');
  show.type = 'button';
  show.innerHTML = `${ICON_FILTER}<span>Show matches</span>`;
  show.title = 'Filter compatible key + BPM (Shift+click any key badge for key only)';
  show.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    setFilter(info.code, { tempo: event.shiftKey ? null : validTempo });
    close();
  });
  actions.appendChild(show);
  if (meta.uri) {
    const buildBtn = el('button', 'crate-btn');
    buildBtn.type = 'button';
    buildBtn.innerHTML = `${ICON_SET}<span>Build a set</span>`;
    buildBtn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      close();
      document.dispatchEvent(
        new CustomEvent('crate-open-setbuilder', { detail: { uri: meta.uri } }),
      );
    });
    actions.appendChild(buildBtn);
  }
  pop.appendChild(actions);

  // Honesty note (DESIGN.md): quiet, and specific about this track where the record allows it.
  const note = el('div', 'crate-popover__note');
  fillNote(note, record, meta.source);
  pop.appendChild(note);

  // Lazy single-track check, only for a record whose mixing data may never have been asked for.
  // The reading is written back to the record, so the note is rebuilt from that and not from the
  // reply, and the next hover finds both readings already there.
  if (needsSecondReading(record)) {
    const trackId = parseTrackId(meta.uri);
    if (!trackId) return;
    compareController = new AbortController();
    const { signal } = compareController;
    const targetChip = activeChip;
    getTrackSourceComparison(trackId, { signal })
      .then(() => {
        if (signal.aborted || !popover || popover.hidden || activeChip !== targetChip) return;
        const updated = recordFor(meta.uri);
        if (!updated || updated === record) return;
        fillNote(note, updated, meta.source);
        position();
      })
      .catch(() => {
        // Silent on abort or network failure; the note already says there is one reading.
      });
  }
}

function position() {
  if (!activeChip || !activeChip.isConnected || !popover) {
    close();
    return;
  }
  const anchor = activeChip.getBoundingClientRect();
  if (
    anchor.width === 0 ||
    anchor.height === 0 ||
    anchor.bottom < 0 ||
    anchor.top > window.innerHeight
  ) {
    close();
    return;
  }

  // Use Floating UI in real browser environments for flip/shift/available-height positioning.
  if (typeof getComputedStyle === 'function') {
    const targetChip = activeChip;
    const targetPopover = popover;
    void computePosition(targetChip, targetPopover, {
      strategy: 'fixed',
      placement: 'bottom-start',
      middleware: [
        offset(6),
        flip({ padding: 8 }),
        shift({ padding: 8 }),
        size({
          padding: 8,
          apply({ availableHeight, elements }) {
            elements.floating.style.maxHeight = `${Math.max(160, Math.floor(availableHeight))}px`;
          },
        }),
      ],
    })
      .then(({ x, y }) => {
        if (activeChip !== targetChip || !targetPopover || targetPopover.hidden) return;
        targetPopover.style.left = `${Math.round(x)}px`;
        targetPopover.style.top = `${Math.round(y)}px`;
        targetPopover.style.visibility = '';
      })
      .catch(() => {
        if (targetPopover?.style) targetPopover.style.visibility = '';
      });
    return;
  }

  // Fallback for minimal Node DOM shims without getComputedStyle.
  const box = popover.getBoundingClientRect();
  let top = anchor.bottom + 6;
  if (top + box.height > window.innerHeight - 8) {
    top = Math.max(8, anchor.top - box.height - 6);
  }
  const left = Math.min(
    Math.max(8, anchor.left - 4),
    Math.max(8, window.innerWidth - box.width - 8),
  );

  popover.style.top = `${Math.round(top)}px`;
  popover.style.left = `${Math.round(left)}px`;
}

function open(chip) {
  const trackId = parseTrackId(chip.dataset?.crateUri);
  const liveRecord = trackId ? trackDb[trackId] : null;
  const liveCamelot = liveRecord ? camelotFromKey(liveRecord.key, liveRecord.mode) : null;
  const info = describeCamelot(liveCamelot || chip.dataset.camelot);
  const isEditableKeyless = !info && chip.dataset?.crateEditable === 'true' && Boolean(trackId);
  if (!info && !isEditableKeyless) return;

  if (closeTimer !== null) {
    clearTimeout(closeTimer);
    closeTimer = null;
  }
  if (stopAutoUpdate) {
    stopAutoUpdate();
    stopAutoUpdate = null;
  }
  if (compareController) {
    compareController.abort();
    compareController = null;
  }

  const pop = popover ?? build();
  if (activeChip && activeChip !== chip) {
    activeChip.removeAttribute('aria-controls');
    activeChip.removeAttribute('aria-expanded');
  }
  activeChip = chip;
  const meta = {
    tempo: liveRecord?.tempo ?? Number(chip.dataset.crateTempo),
    source: liveRecord?.source || chip.dataset.crateSource || 'audio-features',
    uri: chip.dataset.crateUri || '',
  };
  if (info) {
    render(info, meta);
  } else {
    renderKeylessEditor(meta);
  }
  if (typeof getComputedStyle === 'function' && pop.style) {
    pop.style.visibility = 'hidden';
  }
  pop.hidden = false;
  removeEscape?.();
  removeEscape = pushEscapeHandler(ESCAPE_PRIORITY.POPOVER, () => {
    if (!activeChip || !popover || popover.hidden) return false;
    close({ restoreFocus: true });
    return true;
  });
  if (typeof getComputedStyle === 'function' && typeof ResizeObserver === 'function') {
    stopAutoUpdate = autoUpdate(chip, pop, () => position());
  } else {
    position();
  }
  chip.setAttribute('aria-controls', POPOVER_ID);
  chip.setAttribute('aria-expanded', 'true');
}

function close({ restoreFocus = false }: any = {}) {
  if (closeTimer !== null) {
    clearTimeout(closeTimer);
    closeTimer = null;
  }
  closeActiveDropdown();
  removeEscape?.();
  removeEscape = null;
  setEditingMode(false);
  if (stopAutoUpdate) {
    stopAutoUpdate();
    stopAutoUpdate = null;
  }
  if (compareController) {
    compareController.abort();
    compareController = null;
  }
  if (!popover) return;
  const prevChip = activeChip;
  const focusWasInside = popover.contains(document.activeElement);
  if (prevChip) {
    prevChip.removeAttribute('aria-controls');
    prevChip.removeAttribute('aria-expanded');
  }
  activeChip = null;
  popover.hidden = true;
  if (restoreFocus && focusWasInside && prevChip?.isConnected) {
    // Handing focus back must not count as the chip being focused afresh: that reopened the
    // popover, and the next Tab went straight back inside it, so a keyboard could never get past
    // a chip. Focus events fire during `focus()`, so the flag only ever covers this one call.
    restoringFocus = true;
    try {
      prevChip.focus();
    } finally {
      restoringFocus = false;
    }
  }
}

function scheduleClose() {
  if (closeTimer !== null) clearTimeout(closeTimer);
  closeTimer = setTimeout(() => {
    closeTimer = null;
    close();
  }, CLOSE_DELAY_MS);
}

function keepOpen() {
  if (closeTimer !== null) {
    clearTimeout(closeTimer);
    closeTimer = null;
  }
}

function chipFromEvent(event) {
  const target = event.target;
  if (!(target instanceof Element)) return null;
  return (
    target.closest('[data-camelot]') ||
    ((target as HTMLElement).dataset?.crateEditable === 'true' ? target : null)
  );
}

export function closeKeyPopover() {
  close();
}

registerPopoverDismisser(() => close());

export function initKeyPopover() {
  if (listenerController) return disposeKeyPopover;
  listenerController = new AbortController();
  const { signal } = listenerController;

  const onOutsidePointerOrMenu = (event: any) => {
    if (!activeChip || !popover || popover.hidden) return;
    const target = event.target;
    if (!(target instanceof Node)) return;
    if (popover.contains(target)) return;
    if (activeChip.contains?.(target) && event.type !== 'contextmenu') return;
    const openMenu = document.querySelector?.('.crate-dropdown__menu');
    if (openMenu?.contains?.(target)) return;
    close();
  };

  document.addEventListener('pointerdown', onOutsidePointerOrMenu, { capture: true, signal });
  document.addEventListener('contextmenu', onOutsidePointerOrMenu, { capture: true, signal });

  document.addEventListener(
    'mouseover',
    (event) => {
      if (!CONFIG.keyPopover) return;
      if (isEditing) return;
      const chip = chipFromEvent(event);
      if (chip) {
        keepOpen();
        if (chip !== activeChip) open(chip);
        return;
      }
      if (popover && event.target instanceof Node && popover.contains(event.target)) {
        keepOpen();
        return;
      }
      if (activeChip) scheduleClose();
    },
    { signal },
  );

  document.addEventListener(
    'mouseout',
    (event) => {
      if (!activeChip || isEditing) return;
      const next = event.relatedTarget;
      const leavingChip = chipFromEvent(event) === activeChip;
      const leavingPopover =
        popover && event.target instanceof Node && popover.contains(event.target);

      if (!leavingChip && !leavingPopover) return;

      const enteringPopover = next instanceof Node && popover && popover.contains(next);
      const enteringChip =
        next instanceof Node && (next === activeChip || activeChip.contains(next));
      if (enteringPopover || enteringChip) keepOpen();
      else scheduleClose();
    },
    { signal },
  );

  document.addEventListener(
    'focusin',
    (event) => {
      if (!CONFIG.keyPopover) return;
      if (restoringFocus || isEditing) return;
      if (popover && event.target instanceof Node && popover.contains(event.target)) {
        keepOpen();
        return;
      }
      const chip = chipFromEvent(event);
      if (chip) open(chip);
    },
    { signal },
  );

  document.addEventListener(
    'focusout',
    (event) => {
      if (!activeChip || isEditing || isDropdownOpen()) return;
      const fromChip = event.target === activeChip;
      const fromPopover = popover && event.target instanceof Node && popover.contains(event.target);
      if (!fromChip && !fromPopover) return;

      const next = event.relatedTarget;
      const staysInChip =
        next instanceof Node && (next === activeChip || activeChip.contains(next));
      const staysInPopover = next instanceof Node && popover && popover.contains(next);
      if (!staysInChip && !staysInPopover) close();
    },
    { signal },
  );

  document.addEventListener(
    'keydown',
    (event) => {
      if (
        (event.key === 'Enter' || event.key === ' ') &&
        event.target instanceof Element &&
        (event.target as HTMLElement).dataset?.crateEditable === 'true'
      ) {
        event.preventDefault();
        event.stopPropagation();
        open(event.target);
        return;
      }

      if (!activeChip || !popover || popover.hidden) return;

      if (event.key === 'Tab') {
        const items = focusablesInPopover();
        if (items.length === 0) return;

        // Tab from the anchored chip jumps directly into the popover controls.
        if (event.target === activeChip && !event.shiftKey) {
          event.preventDefault();
          items[0].focus();
          return;
        }

        // Shift+Tab from the first control closes the popover and returns to the anchored chip.
        if (event.target === items[0] && event.shiftKey) {
          event.preventDefault();
          close({ restoreFocus: true });
          return;
        }

        // Tab past the last control closes the popover and returns to the chip, which stays
        // closed, so the next Tab leaves the chip for whatever follows it.
        if (event.target === items[items.length - 1] && !event.shiftKey) {
          event.preventDefault();
          close({ restoreFocus: true });
        }
      }
    },
    { capture: true, signal },
  );

  window.addEventListener(
    'blur',
    () => {
      if (!isEditing) close();
    },
    { signal },
  );

  document.addEventListener(
    'click',
    (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const keylessChip =
        (target as HTMLElement).dataset?.crateEditable === 'true'
          ? target
          : target.closest?.('.crate-chip[data-crate-editable="true"]');
      if (keylessChip) {
        event.preventDefault();
        event.stopPropagation();
        open(keylessChip);
      }
    },
    { capture: true, signal },
  );

  return disposeKeyPopover;
}

export function disposeKeyPopover() {
  close();
  if (listenerController) {
    listenerController.abort();
    listenerController = null;
  }
  popover?.remove();
  popover = null;
}
