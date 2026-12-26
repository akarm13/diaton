import assert from 'node:assert/strict';
import test from 'node:test';

import { CONFIG, resetConfig } from '../src/config.ts';
import {
  cancelPendingPreviewSeek,
  computeDropPreviewSeek,
  nudgePreview,
  previewTrack,
} from '../src/setbuilder/spotifyActions.ts';

test('computeDropPreviewSeek targets ~35% clamped to [30s..150s] and skips short tracks (<60s)', () => {
  assert.equal(computeDropPreviewSeek(45_000), null, 'short tracks play from 0:00');
  assert.equal(computeDropPreviewSeek(240_000), 84_000, '4-min track seeks to 1:24');
  assert.equal(computeDropPreviewSeek(600_000), 150_000, '10-min track caps at 2:30');
  assert.equal(computeDropPreviewSeek(70_000), 30_000, 'floors at 30s');
  assert.equal(computeDropPreviewSeek(null), 0.35, 'unknown duration falls back to 0.35 ratio');
});

test('previewTrack seeks to drop once songchange activates the target URI and nudgePreview scrubs', async (t) => {
  const prevSpicetify = (globalThis as any).Spicetify;
  t.after(() => {
    cancelPendingPreviewSeek();
    resetConfig({ keepBridge: false });
    (globalThis as any).Spicetify = prevSpicetify;
  });

  const played: string[] = [];
  const seeks: number[] = [];
  const listeners = new Set<() => void>();
  let activeUri = '';
  let progress = 60_000;

  (globalThis as any).Spicetify = {
    LocalStorage: { get: () => null, set: () => {} },
    Player: {
      get data() {
        return { item: { uri: activeUri, duration: { milliseconds: 300_000 } } };
      },
      playUri: async (uri: string) => {
        played.push(uri);
      },
      seek: (pos: number) => {
        seeks.push(pos);
        progress = pos;
      },
      getProgress: () => progress,
      getDuration: () => 300_000,
      addEventListener: (_type: string, fn: () => void) => listeners.add(fn),
      removeEventListener: (_type: string, fn: () => void) => listeners.delete(fn),
    },
  };

  CONFIG.previewAtDrop = true;
  previewTrack('spotify:track:clubTrack0000000000001');
  assert.deepEqual(played, ['spotify:track:clubTrack0000000000001']);
  assert.deepEqual(seeks, [], 'must not seek before target track becomes active');

  // Wrong track songchange does NOT trigger seek.
  activeUri = 'spotify:track:otherTrack000000000002';
  listeners.forEach((fn) => fn());
  assert.deepEqual(seeks, []);

  // Target track becomes active -> seeks to 35% of 300_000 = 105_000 ms and detaches listener.
  activeUri = 'spotify:track:clubTrack0000000000001';
  listeners.forEach((fn) => fn());
  assert.deepEqual(seeks, [105_000]);
  assert.equal(listeners.size, 0, 'songchange listener cleans up immediately after seek');

  // atDrop: false plays from 0:00 without seeking.
  previewTrack('spotify:track:introTrack000000000003', { atDrop: false });
  activeUri = 'spotify:track:introTrack000000000003';
  listeners.forEach((fn) => fn());
  assert.deepEqual(seeks, [105_000]);

  // nudgePreview scrubs forward +30s and backward -15s cleanly.
  assert.equal(nudgePreview(30_000), true);
  assert.equal(progress, 135_000);
  assert.equal(nudgePreview(-15_000), true);
  assert.equal(progress, 120_000);
});
