import test from 'node:test';
import assert from 'node:assert/strict';
import {
  frameAt,
  renderFrames,
  SAMPLE_RATE,
  storyWindow,
  suggestedLength,
  type StoryPlan,
} from '../src/transition/ribbonFrames.ts';
import { audioWindow, makeStoryUpload } from '../src/transition/storyExport.ts';
import { ribbonRequest, LOCAL_HELPER_URL } from '../src/spotify/bridge.ts';
import { CONFIG } from '../src/config.ts';
import { ribbonTitleLines } from '../src/transition/ribbonArt.ts';

const plan: StoryPlan = {
  grid: { id: 'test', durationMs: 29538, beatMs: 29538 / 64, bars: 16 },
  cueMs: 14769,
  frames: 480,
  reveal: 240,
  tracks: [
    { title: 'Roof', artist: 'Night', key: '7A', bpm: '130' },
    { title: 'Beam', artist: 'Sun', key: '8A', bpm: '130' },
  ],
};

test('long titles wrap at a balanced word boundary throughout the reveal', () => {
  const measure = (line: string) => line.length * 44;
  assert.deepEqual(ribbonTitleLines('Beam', measure), ['Beam']);
  assert.deepEqual(ribbonTitleLines('Into The Void (feat. Jordo)', measure), [
    'Into The Void',
    '(feat. Jordo)',
  ]);
  const longWord = 'A'.repeat(32);
  assert.deepEqual(ribbonTitleLines(longWord, measure), [longWord]);
});

test('offline frames use a frozen cue and exact frame timestamps, without monitor delay', () => {
  assert.deepEqual(storyWindow(8), { start: 0, reveal: 240, frames: 480 });
  assert.equal(frameAt(plan, 239).count, 1);
  assert.equal(frameAt(plan, 240).beat, 0);
  assert.equal(frameAt(plan, 240).count, 0);
  assert.equal(frameAt(plan, 130).count, 4);
  assert.equal(frameAt({ ...plan, cueMs: 7933 }, 240).beat, 0);
  assert.equal(frameAt({ ...plan, grid: { ...plan.grid, bars: 0, beatMs: 0 } }, 225).count, 0);
});
test('audio trim anchors the handoff, shifts near edges and rejects invalid selections', () => {
  assert.deepEqual(storyWindow(8, 20, 12), { start: 8, frames: 480, reveal: 240 });
  assert.deepEqual(storyWindow(8, 20, 2.5), { start: 0, frames: 480, reveal: 150 });
  assert.deepEqual(storyWindow(8, 20, 19.1), { start: 12, frames: 480, reveal: 426 });
  assert.equal(storyWindow(8, 20, 19.999).reveal, 479);
  for (const bad of [3, 121, Infinity, NaN, 7.5]) assert.throws(() => storyWindow(bad));
  for (const bad of [-2, 22, NaN]) assert.throws(() => storyWindow(8, 20, bad));
  assert.throws(() => storyWindow(12, 8));
});

test('duration follows real bars and available local audio with a manual two-minute ceiling', () => {
  assert.equal(suggestedLength({ id: '8', durationMs: 12800, bars: 8, beatMs: 400 }), 20);
  assert.equal(suggestedLength(plan.grid), 37);
  assert.equal(suggestedLength(plan.grid, 9.9), 9);
  assert.equal(suggestedLength({ ...plan.grid, durationMs: 6400, beatMs: 0, bars: 0 }), 11);
  assert.equal(suggestedLength({ ...plan.grid, durationMs: 180000 }), 120);
  assert.equal(storyWindow(120).frames, 7200);
  for (const style of ['ribbons', 'eclipse', 'press'] as const) {
    const part = { ...plan, style, offset: 240, frames: 240, reveal: 300 };
    assert.equal(frameAt(part, 59).count, 1);
    assert.equal(frameAt({ ...part, countdown: false }, 59).count, 0);
    assert.equal(frameAt({ ...part, countdown: false }, 60).beat, 0);
    assert.equal(frameAt(part, 60).beat, 0);
  }
});

test('only the selected stereo clip leaves the renderer and mono is duplicated', async () => {
  const samples = new Float32Array(9 * SAMPLE_RATE);
  samples[0] = 1;
  samples[5 * SAMPLE_RATE] = -1;
  const mix = {
    sampleRate: SAMPLE_RATE,
    length: samples.length,
    numberOfChannels: 1,
    getChannelData: () => samples,
  } as AudioBuffer;
  const pcm = audioWindow(mix, 1, plan.frames);
  const view = new DataView(pcm);
  assert.equal(view.byteLength, 8 * 48000 * 4);
  assert.equal(view.getInt16(0, true), 0);
  assert.equal(view.getInt16(4 * 48000 * 4, true), -32768);
  assert.equal(view.getInt16(4 * 48000 * 4 + 2, true), -32768);
  assert.throws(() => audioWindow(mix, 2, plan.frames));
  const upload = makeStoryUpload(plan, { jpeg: new Blob(['jpeg']), sizes: [4] }, pcm);
  const hdr = JSON.parse((await upload.slice(0, 160).text()).split('\n')[0]);
  assert.deepEqual(hdr, { format: 'ribbons-1', from: 'Roof', to: 'Beam', audio: true, sizes: [4] });
  assert.equal(upload.type, 'application/octet-stream');
});

test('a 30-second export fits detailed frames to the byte limit and remains cancellable', async (t) => {
  const previous = globalThis.OffscreenCanvas;
  t.after(() => {
    if (previous) globalThis.OffscreenCanvas = previous;
    else Reflect.deleteProperty(globalThis, 'OffscreenCanvas');
  });
  const qualities: number[] = [];
  const controller = new AbortController();
  const ctx = new Proxy(
    { measureText: () => ({ width: 80 }) },
    {
      get(target: any, key: string) {
        return target[key] ?? (key.startsWith('create') ? () => ({ addColorStop() {} }) : () => {});
      },
    },
  );
  class TestCanvas {
    width: number;
    height: number;
    constructor(width: number, height: number) {
      this.width = width;
      this.height = height;
    }
    getContext() {
      return ctx;
    }
    async convertToBlob({ quality }: { quality: number }) {
      qualities.push(quality);
      return new Blob([new Uint8Array(quality > 0.8 ? 417000 : 190000)]);
    }
  }
  globalThis.OffscreenCanvas = TestCanvas as any;
  await assert.rejects(
    renderFrames({ ...plan, ...storyWindow(30) }, () => controller.abort(), controller.signal),
    { name: 'AbortError' },
  );
  assert.equal(qualities[0], 0.94);
  assert.ok(qualities.at(-1)! <= 0.8);
  assert.equal(qualities.filter((q) => q <= 0.8).length, 12);
});

test('an export cannot follow redirects or send a selected file or tokens to the remote bridge', async (t) => {
  const saved = { endpoint: CONFIG.endpoint, token: CONFIG.token };
  t.after(() => {
    Object.assign(CONFIG, saved);
  });
  Object.assign(CONFIG, { endpoint: 'https://remote.example', token: 'token' });
  const blob = new Blob(['example']);
  t.mock.method(globalThis, 'fetch', async (url: string, opts: RequestInit) => {
    assert.equal(url, LOCAL_HELPER_URL + '/record/ribbons');
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.headers, undefined);
    assert.equal(opts.body, blob);
    return new Response(JSON.stringify({ ok: true }));
  });
  assert.deepEqual(await ribbonRequest('ribbons', undefined, blob), { ok: true });
});
