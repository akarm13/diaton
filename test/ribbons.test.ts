import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import {
  createPreviewClock,
  handoffMs,
  ribbonFrame,
  ribbonGrid,
  type PreviewSample,
} from '../src/transition/ribbonClock.ts';
import { mountRibbons, watchRibbonPreview } from '../src/transition/ribbons.ts';
import { readTransitionRows } from '../src/transition/recorder.ts';

const overlap = {
  trackAUri: 'a',
  trackBUri: 'b',
  durationMs: 29538,
  durationBars: 16,
  startAMs: 339274,
  startBMs: 88721,
  isBeatmatched: true,
  speedB: 1,
};
const grid = ribbonGrid(overlap)!;
const sample: PreviewSample = {
  overlap,
  currentTrack: 'track_a',
  positionMs: overlap.startAMs - 1000,
  timestamp: 1000,
  isPlaying: true,
  isBuffering: false,
};

test('the live 16-bar grid counts down exactly four beats to the selected handoff', () => {
  const cue = handoffMs(grid, NaN);
  assert.equal(cue, 14769);
  assert.equal(grid.beatMs, 461.53125);
  for (const [ms, number] of [
    [12922, 0],
    [12922.875, 4],
    [13384.40625, 3],
    [13845.9375, 2],
    [14307.46875, 1],
    [14768.999, 1],
    [14769, 0],
  ]) {
    assert.equal(ribbonFrame(grid, ms, cue).count, number);
  }
  assert.equal(ribbonFrame(grid, cue, cue).beat, 0);
  assert.equal(ribbonFrame(grid, cue - 40, cue).count, 1);
  assert.equal(ribbonFrame(grid, cue + 900, cue).count, 0);
});

test('cue follows the actual pair, snaps to a beat and never invents a full count', () => {
  const shorter = ribbonGrid({ ...overlap, durationMs: 8000, durationBars: 4 })!;
  assert.notEqual(shorter.id, grid.id);
  assert.notEqual(ribbonGrid({ ...overlap, trackBUri: 'c' })!.id, grid.id);
  assert.equal(handoffMs(shorter, 2820), 3000);
  assert.equal(handoffMs(shorter, -1000), 500);
  assert.equal(handoffMs(shorter, 9000), 7500);
  assert.equal(ribbonFrame(shorter, 250, 1000).count, 0);
  assert.equal(ribbonFrame(shorter, 1000, 3000).count, 4);
  for (const invalid of [
    { isBeatmatched: false },
    { durationBars: 0 },
    { durationBars: 4.5 },
    { speedB: NaN },
    { durationBars: undefined },
  ]) {
    const free = ribbonGrid({ ...overlap, ...invalid })!;
    assert.equal(free.beatMs, 0);
    assert.equal(ribbonFrame(free, 5990, 6500).count, 0);
    assert.equal(handoffMs(free, 6123), 6123);
  }
  assert.equal(ribbonGrid({ ...overlap, durationMs: NaN }), null);
});

test('the fallback holds through A to B, then reanchors on seek, buffering and pause', () => {
  const clock = createPreviewClock();
  assert.equal(clock.read(sample, 10, 1042), -958);
  const b: PreviewSample = {
    ...sample,
    currentTrack: 'track_b',
    positionMs: overlap.startBMs + 25,
    timestamp: 2000,
  };
  assert.equal(clock.read(b, 1010, 2042), 42);
  assert.equal(clock.read(b, 2010, 54321), 1042);
  assert.equal(
    clock.read({ ...b, positionMs: overlap.startBMs + 9700, timestamp: 3042 }, 2020, 3052),
    9710,
  );
  assert.equal(clock.read({ ...b, isBuffering: true }, 2030, 3062), null);
  assert.equal(clock.read(b, 3000, 2100), 125);
  assert.equal(clock.read({ ...b, isPlaying: false }, 4000, 2350), null);
  assert.equal(clock.read({ ...b, timestamp: NaN }, 4600, 2900), null);
  assert.equal(clock.read({ ...b, timestamp: 4000 }, 5000, 4050), 75);
});

const win = new Window();
const { document } = win;
const jobs = new Map<number, FrameRequestCallback>();
let id = 0;
Object.assign(globalThis, {
  document,
  window: win,
  MutationObserver: win.MutationObserver,
  requestAnimationFrame: (fn: FrameRequestCallback) => {
    jobs.set(++id, fn);
    return id;
  },
  cancelAnimationFrame: (n: number) => jobs.delete(n),
});
function tick() {
  const work = Array.from(jobs.values());
  jobs.clear();
  work.forEach((cb) => cb(performance.now()));
}
const flush = () => new Promise((resolve) => setTimeout(resolve, 5));

test('the editor overrides a stale player clock, suspends on pause and unsubscribes on close', async () => {
  const panel = document.createElement('div');
  const head = document.createElement('div');
  head.dataset.testid = 'transition-playhead';
  panel.append(head);
  document.body.append(panel);
  let notify: (e: { status: string }) => void;
  let closed = false;
  const positions: number[] = [];
  const dispose = watchRibbonPreview(
    panel as any,
    {
      subscribeToPreviewState(listener) {
        notify = listener;
        listener({ status: 'playing' });
        return () => {
          closed = true;
        };
      },
      getTransitionPreviewProgress: () => ({ ...sample, timestamp: Date.now() }),
    },
    (_, position) => positions.push(position),
    () => {},
  );
  tick();
  assert.ok(positions.at(-1)! < 0);
  head.style.setProperty('--playhead-position', '50');
  await flush();
  assert.equal(positions.at(-1), 14769);
  notify!({ status: 'paused' });
  assert.equal(jobs.size, 0);
  head.style.setProperty('--playhead-position', '60');
  await flush();
  assert.equal(positions.at(-1), 14769);
  notify!({ status: 'playing' });
  tick();
  dispose();
  assert.equal(jobs.size, 0);
  assert.equal(closed, true);
  panel.remove();
});

test('the mounted preview draws both labels, countdown, reveal and a new pair without controlling playback', async () => {
  const drawn: string[] = [];
  const gradient = { addColorStop() {} };
  const ctx = new Proxy(
    { measureText: () => ({ width: 100 }), fillText: (s: string) => drawn.push(s) },
    {
      get(target: any, key: string) {
        return target[key] ?? (key.startsWith('create') ? () => gradient : () => {});
      },
    },
  );
  win.HTMLCanvasElement.prototype.getContext = (() => ctx) as any;
  const panel = document.createElement('section');
  panel.innerHTML = '<button>Save</button><div data-testid="transition-playhead"></div>';
  document.body.append(panel);
  const head = panel.querySelector('div')!;
  const save = panel.querySelector('button')!;
  let disposed = 0;
  let current = overlap;
  let stateChange: (state: { status: string }) => void;
  const api = {
    subscribeToPreviewState(cb: any) {
      stateChange = cb;
      cb({ status: 'playing' });
      return () => disposed++;
    },
    getTransitionPreviewProgress: () => ({ ...sample, overlap: current, timestamp: Date.now() }),
  };
  (globalThis as any).Spicetify = { Platform: { PlaylistMixingAPI: api } };
  const tracks = ['One', 'Two'].map((title) => ({
    title,
    artist: 'Artist',
    bpm: '130',
    key: '7A',
  }));
  const preview = mountRibbons(
    panel as any,
    save as any,
    () => tracks,
    () => true,
  );
  assert.equal(document.querySelector('canvas'), null);
  preview.button.click();
  const start = document.querySelector<HTMLButtonElement>('.crate-story button')!;
  assert.equal(start.disabled, true);
  tick();
  assert.equal(start.disabled, false);
  assert.ok(drawn.includes('One') && drawn.includes('Two'));
  head.style.setProperty('--playhead-position', '49');
  await flush();
  assert.ok(drawn.includes('1'));
  head.style.setProperty('--playhead-position', '50');
  await flush();
  assert.ok(drawn.includes('NOW PLAYING'));
  (document.querySelector('[aria-label="Move handoff one beat earlier"]') as any).click();
  assert.match(document.querySelector('.crate-ribbons__tools')!.textContent, /14\.31s/);
  tracks[1].title = 'Different';
  current = { ...overlap, trackBUri: 'another' };
  head.style.setProperty('--playhead-position', '55');
  await flush();
  assert.ok(drawn.includes('Different'));
  assert.match(document.querySelector('.crate-ribbons__tools')!.textContent, /14\.77s/);
  stateChange!({ status: 'stopped' });
  assert.match(document.querySelector('.crate-ribbons__status')!.textContent, /Ready to export/);
  start.click();
  assert.equal(start.getAttribute('aria-expanded'), 'true');
  assert.equal(document.querySelector('.crate-story__settings')!.hasAttribute('hidden'), false);
  assert.equal(
    document.querySelector('input[aria-label="Length in seconds"]')!.getAttribute('min'),
    '4',
  );
  const length = document.querySelector<HTMLInputElement>('input[aria-label="Length in seconds"]')!;
  assert.equal(length.value, '37');
  for (const style of ['ribbons', 'eclipse', 'press']) {
    const option = document.querySelector<HTMLButtonElement>('[data-style="' + style + '"]')!;
    option.click();
    assert.equal(option.getAttribute('aria-pressed'), 'true');
    const countdown = document.querySelector<HTMLButtonElement>('.crate-story__switch')!;
    assert.equal(countdown.getAttribute('aria-checked'), 'true');
    countdown.click();
    assert.equal(countdown.getAttribute('aria-checked'), 'false');
  }
  document.querySelector<HTMLButtonElement>('[data-style="ribbons"]')!.click();
  assert.equal(
    document.querySelector('.crate-story__switch')!.getAttribute('aria-checked'),
    'false',
  );
  assert.match(document.querySelector('.crate-story__settings')!.textContent, /Silent video/);
  preview.dispose();
  assert.equal(disposed, 1);
  assert.equal(jobs.size, 0);
  assert.equal(document.querySelector('canvas'), null);
  assert.equal(panel.querySelectorAll('button').length, 1);
  panel.remove();
  assert.deepEqual(readTransitionRows(document.createElement('section') as any), []);
});
