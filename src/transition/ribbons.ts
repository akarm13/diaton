import { CONFIG, saveConfig } from '../config.ts';
import { el } from '../utils/dom.ts';
import type { RibbonPair, RibbonTrack } from './ribbonArt.ts';
import { createStoryArt, STORY_STYLES, type StoryStyle } from './storyArt.ts';
import { storyControls } from './storyControls.ts';
import {
  createPreviewClock,
  handoffMs,
  ribbonFrame,
  ribbonGrid,
  type PreviewSample,
  type RibbonGrid,
} from './ribbonClock.ts';

interface PreviewAPI {
  subscribeToPreviewState(callback: (state: { status: string }) => void): () => void;
  getTransitionPreviewProgress(): PreviewSample | null;
  getTransitionPreviewState?(): { status: string };
}

const HEAD = '[data-testid="transition-playhead"]';

/** Observe the same CSS property Spotify writes during its frame callback, before paint.
 * On clients without that element, interpolate the current player sample instead.
 * Neither path starts playback or mutates the transition recipe.
 */
export function watchRibbonPreview(
  panel: HTMLElement,
  api: PreviewAPI,
  onFrame: (sample: PreviewSample, ms: number) => void,
  onStatus: (status: string) => void,
) {
  const clock = createPreviewClock();
  let head: HTMLElement | null = null;
  let lastNative = -Infinity;
  let raf = 0;
  let playing = false;
  let disposed = false;
  const observer = new MutationObserver(() => {
    if (!head?.isConnected || !playing) return;
    const pct = Number.parseFloat(head.style.getPropertyValue('--playhead-position'));
    if (!Number.isFinite(pct)) return;
    lastNative = performance.now();
    draw(pct);
  });

  function stop() {
    playing = false;
    cancelAnimationFrame(raf);
    observer.disconnect();
    head = null;
    lastNative = -Infinity;
    clock.reset();
  }
  function draw(percent?: number) {
    if (document.hidden || !panel.isConnected) return;
    try {
      const sample = api.getTransitionPreviewProgress();
      if (!sample?.overlap || !sample.isPlaying || sample.isBuffering) {
        clock.reset();
        return;
      }
      const fallback = clock.read(sample);
      const ms = percent === undefined ? fallback : (sample.overlap.durationMs * percent) / 100;
      if (ms !== null && Number.isFinite(ms)) onFrame(sample, ms);
    } catch {
      stop();
      onStatus('error');
    }
  }
  function tick() {
    if (disposed || !playing || !panel.isConnected) return stop();
    if (!head?.isConnected) {
      observer.disconnect();
      head = panel.querySelector<HTMLElement>(HEAD);
      if (head) observer.observe(head, { attributes: true, attributeFilter: ['style'] });
    }
    if (performance.now() - lastNative > 50) draw();
    if (playing) raf = requestAnimationFrame(tick);
  }
  function update({ status }: { status: string }) {
    if (disposed) return;
    if (status !== 'playing') stop();
    onStatus(status);
    if (status === 'playing' && !playing) {
      playing = true;
      raf = requestAnimationFrame(tick);
    }
  }
  const unsubscribe = api.subscribeToPreviewState(update);
  if (!playing && api.getTransitionPreviewState?.()?.status === 'playing')
    update({ status: 'playing' });
  return () => {
    disposed = true;
    stop();
    unsubscribe?.();
  };
}

function control(label: string, description: string, action: () => void) {
  const button = el('button', 'crate-ribbons__action', label);
  button.type = 'button';
  button.title = description;
  button.setAttribute('aria-label', description);
  button.onclick = action;
  return button;
}

/** Remember the selected artwork, its countdown preference, and the device's display delay. */
export function mountRibbons(
  panel: HTMLElement,
  save: HTMLButtonElement,
  rows: () => RibbonTrack[],
  available: () => boolean,
) {
  const button = el('button', 'crate-rec__btn crate-ribbons__toggle', 'Ribbons');
  button.type = 'button';
  button.title = 'Preview and export a transition Story';
  button.setAttribute('aria-expanded', 'false');
  save.parentElement?.insertBefore(button, save);
  let stop: (() => void) | undefined;
  let rehearsal = 0;
  let story: ReturnType<typeof storyControls> | undefined;
  let card: HTMLElement | undefined;
  function close() {
    if (!card) return;
    cancelAnimationFrame(rehearsal);
    story?.dispose();
    story = undefined;
    const returnFocus = card.contains(document.activeElement);
    card.remove();
    card = undefined;
    button.setAttribute('aria-expanded', 'false');
    if (returnFocus && button.isConnected) button.focus({ preventScroll: true });
    const unsubscribe = stop;
    stop = undefined;
    unsubscribe?.();
  }
  function open(api: PreviewAPI) {
    const box = el('aside', 'crate-ribbons');
    card = box;
    box.setAttribute('aria-label', 'Diaton Ribbons');
    box.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Escape') close();
    });
    box.addEventListener('click', (event) => event.stopPropagation());
    const heading = el('div', 'crate-ribbons__heading');
    const title = el('strong', null, 'Transition Story');
    const move = control('⇄', 'Move preview to the other side', () =>
      box.classList.toggle('crate-ribbons--right'),
    );
    const dismiss = control('×', 'Close Ribbons', close);
    heading.append(title, move, dismiss);
    const stage = el('div', 'crate-ribbons__stage');
    const status = el('span', 'crate-ribbons__status', 'Play the transition to sync');
    const tools = el('div', 'crate-ribbons__tools');
    const cueRow = el('div', 'crate-ribbons__row');
    const cue = el('span', null, 'Handoff');
    const timing = el('div', 'crate-ribbons__row');
    const delay = el('input');
    delay.type = 'range';
    delay.min = '-200';
    delay.max = '400';
    delay.step = '10';
    delay.value = String(CONFIG.ribbonDelayMs);
    delay.setAttribute('aria-label', 'Visual delay in milliseconds');
    delay.title = 'Move the animation earlier or later on this device';
    const readout = el('output');
    const updateDelay = () => {
      readout.textContent = (Number(delay.value) > 0 ? '+' : '') + delay.value + ' ms';
      delay.setAttribute('aria-valuetext', readout.textContent);
    };
    updateDelay();
    delay.oninput = updateDelay;
    delay.onchange = () => {
      CONFIG.ribbonDelayMs = Number(delay.value);
      saveConfig();
    };
    timing.append(el('span', null, 'Delay'), delay, readout);

    let grid: RibbonGrid | null = null;
    let overlap: PreviewSample['overlap'] | undefined;
    let position = 0;
    let cueMs = 0;
    let active = false;
    let art: ReturnType<typeof createStoryArt<HTMLCanvasElement>> | undefined;
    let style = CONFIG.storyStyle as StoryStyle;
    const styles = el('div', 'crate-story__styles');
    styles.setAttribute('role', 'group');
    styles.setAttribute('aria-label', 'Story style');
    const counter = el('button', 'crate-story__switch');
    counter.type = 'button';
    counter.setAttribute('role', 'switch');
    counter.setAttribute('aria-label', 'Beat countdown');
    const cueHint = el('span', 'crate-story__hint');
    const cueStyle = el('div', 'crate-ribbons__row');
    cueStyle.append(cueHint, counter);
    cueStyle.classList.add('crate-story__cue');
    const countdown = () => CONFIG[`${style}Countdown` as const];
    function syncLook() {
      for (const option of styles.querySelectorAll('button'))
        option.setAttribute('aria-pressed', String(option.dataset.style === style));
      const noGrid = grid && (!grid.beatMs || cueMs < grid.beatMs * 4);
      counter.disabled = Boolean(noGrid);
      counter.setAttribute('aria-checked', String(!noGrid && countdown()));
      counter.textContent = 'Countdown';
      cueHint.textContent = noGrid || !countdown() ? STORY_STYLES[style].cue : 'Last 4 beats';
      counter.title = noGrid
        ? 'A four-beat lead-in is needed for a countdown'
        : 'Switch between numbers and a visual cue';
    }
    for (const name of Object.keys(STORY_STYLES) as StoryStyle[]) {
      const option = el('button', null, STORY_STYLES[name].label);
      option.type = 'button';
      option.dataset.style = name;
      option.onclick = () => {
        if (style === name) return;
        CONFIG.storyStyle = style = name;
        saveConfig();
        syncLook();
        refreshTracks();
        controls.changed();
        rehearse();
      };
      styles.append(option);
    }
    counter.onclick = () => {
      CONFIG[`${style}Countdown` as const] = !countdown();
      saveConfig();
      syncLook();
      controls.changed();
      rehearse();
    };
    syncLook();
    let pairLabel = '';
    let pair: RibbonPair | undefined;
    let lastCount = -1;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    // Compare the look at the cue without restarting Spotify or moving its playhead.
    const replay = control('▶ Cue', 'Replay the visual cue without audio', rehearse);
    replay.classList.add('crate-story__replay');
    replay.hidden = true;
    function rehearse() {
      cancelAnimationFrame(rehearsal);
      if (active || !grid || reduce?.matches) return paint(true);
      const unit = grid.beatMs || Math.min(500, grid.durationMs / 8);
      const start = performance.now();
      function draw(now: number) {
        if (!grid || active || !box.isConnected || document.hidden) return;
        const elapsed = now - start;
        const frame = ribbonFrame(grid, cueMs + elapsed - 4 * unit, cueMs);
        if (!countdown()) frame.count = 0;
        art?.draw(frame);
        if (elapsed < 6 * unit) rehearsal = requestAnimationFrame(draw);
      }
      rehearsal = requestAnimationFrame(draw);
    }
    function refreshTracks() {
      const [first, second] = rows();
      const tracks: RibbonPair = [first, second].map((row, i) => ({
        title: row?.title || (i ? 'Track B' : 'Track A'),
        artist: row?.artist || '',
        key: row?.key || '',
        bpm: row?.bpm || '',
      })) as RibbonPair;
      const label = style + JSON.stringify(tracks);
      if (art && pairLabel === label) return;
      pairLabel = label;
      pair = tracks;
      art = createStoryArt(tracks, style);
      art.canvas.setAttribute('role', 'img');
      art.canvas.setAttribute(
        'aria-label',
        tracks.map((t) => [t.title, t.artist].filter(Boolean).join(' by ')).join(' into '),
      );
      stage.replaceChildren(art.canvas, replay);
      art.draw({ beat: -6, bars: 0, start: -8, end: 8, count: 0 });
    }
    function paint(force = false) {
      if (!grid || !art) return;
      const frame = ribbonFrame(grid, position - Number(delay.value), cueMs);
      if (!countdown()) frame.count = 0;
      if (reduce?.matches) {
        // Keep the count and title change, without the continuous motion or flash.
        const step = frame.beat >= 0 ? -2 : frame.count;
        if (!force && step === lastCount) return;
        lastCount = step;
        frame.beat = step === -2 ? 3.5 : step === 0 ? -6 : -step + 0.3;
      }
      art.draw(frame);
    }
    function setCue(requested: number) {
      if (!grid) return;
      cancelAnimationFrame(rehearsal);
      controls.changed();
      cueMs = handoffMs(grid, requested);
      syncLook();
      cue.textContent = 'Cue ' + (cueMs / 1000).toFixed(2) + 's';
      earlier.disabled = handoffMs(grid, cueMs - (grid.beatMs || 100)) === cueMs;
      later.disabled = handoffMs(grid, cueMs + (grid.beatMs || 100)) === cueMs;
      const step = grid.beatMs ? 'one beat' : '100 ms';
      earlier.setAttribute('aria-label', (earlier.title = 'Move handoff ' + step + ' earlier'));
      later.setAttribute('aria-label', (later.title = 'Move handoff ' + step + ' later'));
      reset.disabled = cueMs === grid.durationMs / 2;
      paint(true);
    }
    const earlier = control('−', 'Earlier', () => setCue(cueMs - (grid?.beatMs || 100)));
    const later = control('+', 'Later', () => setCue(cueMs + (grid?.beatMs || 100)));
    const mark = control('Mark', 'Set handoff at the playhead', () => setCue(position));
    const reset = control('↺', 'Return handoff to midpoint', () =>
      setCue((grid?.durationMs || 0) / 2),
    );
    for (const b of [earlier, later, mark, reset]) b.disabled = true;
    cueRow.append(cue, earlier, later, mark, reset);
    tools.append(cueRow, timing);
    refreshTracks();
    const controls = storyControls(
      () => (grid && pair ? { grid, tracks: pair, cueMs, style, countdown: countdown() } : null),
      (busy) => {
        styles.inert = busy;
        cueStyle.inert = busy;
        tools.inert = busy;
        replay.disabled = busy;
      },
    );
    story = controls;
    box.append(heading, styles, stage, cueStyle, status, tools, controls.wrap);
    document.body.append(box);
    button.setAttribute('aria-expanded', 'true');
    dismiss.focus({ preventScroll: true });
    stop = watchRibbonPreview(
      panel,
      api,
      (sample, ms) => {
        position = ms;
        if (overlap !== sample.overlap) {
          overlap = sample.overlap;
          const next = ribbonGrid(overlap);
          if (!next) {
            grid = null;
            replay.hidden = true;
            syncLook();
            controls.ready(false);
            cue.textContent = 'Handoff';
            for (const b of [earlier, later, mark, reset]) b.disabled = true;
            status.textContent = 'Timing unavailable';
            return;
          }
          if (grid?.id !== next.id) {
            grid = next;
            lastCount = -1;
            refreshTracks();
            setCue(grid.durationMs / 2);
            controls.ready(true);
          }
          status.textContent = grid.bars
            ? grid.bars + ' bars · Beatmatched'
            : 'Free fade · Visual cue';
        }
        if (!grid) return;
        const disabled = !active || ms < 0 || ms > grid.durationMs;
        if (mark.disabled !== disabled) mark.disabled = disabled;
        paint();
      },
      (state) => {
        active = state === 'playing';
        replay.hidden = active || !grid || Boolean(reduce?.matches);
        if (active) cancelAnimationFrame(rehearsal);
        if (active) return;
        mark.disabled = true;
        overlap = undefined;
        status.textContent =
          state === 'error'
            ? 'Preview unavailable'
            : state === 'loading'
              ? 'Loading mix…'
              : state === 'paused'
                ? 'Paused'
                : grid
                  ? (grid.bars ? grid.bars + ' bars' : 'Free fade') + ' · Ready to export'
                  : 'Play the transition to sync';
      },
    );
  }
  button.onclick = (event) => {
    event.stopPropagation();
    if (card) return close();
    const sp = (globalThis as any).Spicetify;
    if (!available()) return sp?.showNotification?.('Finish recording before opening Ribbons.');
    const api = sp?.Platform?.PlaylistMixingAPI;
    if (!api?.subscribeToPreviewState || !api?.getTransitionPreviewProgress) {
      sp?.showNotification?.('Spotify Mix timing is unavailable on this client.', true);
      return;
    }
    try {
      open(api);
    } catch (error) {
      close();
      console.warn('Diaton: Ribbons preview unavailable', error);
      sp?.showNotification?.('Could not open the Ribbons preview.', true);
    }
  };
  return {
    button,
    close,
    dispose() {
      close();
      button.remove();
    },
  };
}
