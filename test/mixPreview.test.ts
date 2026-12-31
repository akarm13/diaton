import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import {
  cancelTransitionPreview,
  clearPreviewPlaybackGuards,
  getTransitionPreviewState,
  isPreviewPlaybackUri,
  nudgePreview,
  previewTrack,
  previewTransition,
  subscribeTransitionPreview,
  transitionPreviewLabel,
} from '../src/setbuilder/spotifyActions.ts';
import { mockMix, recipe } from './mockMix.ts';

const a = 'spotify:track:one';
const b = 'spotify:track:two';
const c = 'spotify:track:three';
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

function setup(t: TestContext) {
  const previous = globalThis.Spicetify;
  const mix = mockMix();
  const messages: string[] = [];
  const commands: unknown[] = [];
  const data = {
    item: { uri: a, uid: 'original' },
    context: { uri: 'spotify:playlist:original' },
    isPaused: false,
    positionAsOfTimestamp: 81_234,
  };
  const platform: any = { PlaylistMixingAPI: mix.api };
  globalThis.Spicetify = {
    Platform: platform,
    Player: {
      data,
      getProgress: () => data.positionAsOfTimestamp,
      isPlaying: () => !data.isPaused,
      playUri: (uri) => commands.push(['playUri', uri]),
      play: () => {
        data.isPaused = false;
        commands.push('resume');
      },
      pause: () => {
        data.isPaused = true;
        commands.push('pause');
      },
      seek: (ms) => {
        data.positionAsOfTimestamp = ms;
        commands.push(['seek', ms]);
      },
    },
    showNotification: (message) => messages.push(message),
  };
  t.after(async () => {
    cancelTransitionPreview();
    await settle();
    clearPreviewPlaybackGuards();
    globalThis.Spicetify = previous;
    assert.equal(mix.listeners.size, 0);
  });
  return { ...mix, commands, messages, data, platform };
}

test('native beatmatched recipe plays intact, then returns to the original position on idle', async (t) => {
  const { api, platform, data, commands, events, emit, messages } = setup(t);
  const phases: string[] = [];
  t.after(subscribeTransitionPreview((s) => phases.push(s.phase)));
  const best = { ...recipe(a, b), extraNativeParameters: [1, 2, 3] };
  api.getAutoTransitionCandidatesForTrackPair = async () => ({
    autoTransition: recipe(a, b, false),
    beatmatchedCandidate: best,
  });
  platform.History = { location: { pathname: '/playlist/1234567890123456789012' } };
  assert.equal(previewTransition({ uri: a }, { uri: b }), true);
  data.positionAsOfTimestamp = 82_890; // Still listening while Spotify calculates the transition.
  await settle();
  assert.equal(events[0].mix, best);
  assert.equal(events[0].context, 'spotify:playlist:1234567890123456789012');
  assert.equal(getTransitionPreviewState().phase, 'beatmatched');
  assert.equal(nudgePreview(30_000), false, 'single-song seeking must not scrub a mix');
  data.item = { uri: b, uid: 'automix_preview_b_test' };
  assert.equal(isPreviewPlaybackUri(b), true);
  emit('playing', a, b);
  data.item = { uri: a, uid: 'original' };
  data.positionAsOfTimestamp = 0;
  data.isPaused = true;
  emit('idle');
  await settle();
  assert.deepEqual(phases, ['loading', 'beatmatched', 'returning', 'idle']);
  assert.deepEqual(commands, [['seek', 82_890], 'resume']);
  assert.equal(isPreviewPlaybackUri(b), false);
  assert.equal(events[1], 'cleanup');
  assert.deepEqual(messages, []);
});

test('use the native Fade preset over a hard cut, preserving beat timing and the cached recipe', async (t) => {
  const { api, events, emit } = setup(t);
  for (const preset of [
    { id: 11, type: 2 },
    { id: 7, type: 2, volumeStyleOverride: { id: 1 } },
  ]) {
    const original = { ...recipe(a, b), preset };
    api.getAutoTransitionCandidatesForTrackPair = async () => ({ autoTransition: original });
    previewTransition(a, b);
    await settle();
    const { mix } = events.at(-1);
    assert.equal(mix.overlap, original.overlap);
    assert.deepEqual(mix.preset, { id: 1, type: 2 });
    assert.equal(mix.isPresetIdOverride, true);
    assert.equal(original.preset, preset);
    assert.notEqual(preset.id, 1);
    emit('idle');
    await settle();
  }
});

test('same-pair toggle cancels exactly once and keeps paused listening paused', async (t) => {
  const { data, events, commands } = setup(t);
  data.isPaused = true;
  previewTransition(a, b);
  await settle();
  data.isPaused = false;
  data.positionAsOfTimestamp = 100;
  assert.equal(previewTransition(a, b), false);
  cancelTransitionPreview();
  await settle();
  assert.equal(getTransitionPreviewState().active, false);
  assert.deepEqual(events.slice(1), ['cleanup']);
  assert.deepEqual(commands, [['seek', 81_234], 'pause']);
});

test('crossfade-only alternative respects Spotify beatmatch restrictions, no extra play or seek', async (t) => {
  const { api, events, emit, commands } = setup(t);
  api.getAutoTransitionCandidatesForTrackPair = async () => ({
    autoTransition: recipe(a, b, false),
    beatmatchedCandidate: recipe(a, b),
    beatmatchOverrideAllowed: false,
  });
  previewTransition(a, b);
  await settle();
  assert.match(transitionPreviewLabel(getTransitionPreviewState()), /Crossfade only/);
  assert.equal(events[0].mix.overlap.isBeatmatched, false);
  assert.equal(events[0].context, 'spotify:playlist:original');
  emit('idle');
  await settle();
  assert.deepEqual(commands, []);
});

test('auto-only client previews outside a playlist using the native preview context', async (t) => {
  const { api, events, data } = setup(t);
  data.context.uri = 'spotify:album:abc';
  Object.assign(api, {
    getAutoTransitionCandidatesForTrackPair: undefined,
    getAutoTransitionForTrackPair: async () => recipe(a, b),
  });
  previewTransition(a, b);
  await settle();
  assert.equal(events[0].context, 'spotify:mixing:preview');
  assert.equal(getTransitionPreviewState().phase, 'beatmatched');
});

test('unavailable Mix, zero length, invalid beat grid, wrong tracks and absent presets leave playback untouched', async (t) => {
  const { api, platform, events, commands, messages } = setup(t);
  const valid = recipe(a, b);
  for (const autoTransition of [
    null,
    recipe(b, a),
    { ...valid, preset: { id: 0 } },
    { ...valid, overlap: { ...valid.overlap, durationMs: 0 } },
    { ...valid, overlap: { ...valid.overlap, speedB: 0 } },
  ]) {
    api.getAutoTransitionCandidatesForTrackPair = async () => ({ autoTransition });
    previewTransition(a, b);
    await settle();
    assert.equal(getTransitionPreviewState().active, false);
    assert.match(messages.pop()!, /no mix/);
  }
  delete platform.PlaylistMixingAPI;
  previewTransition(a, b);
  await settle();
  assert.match(messages.pop()!, /unavailable/);
  assert.deepEqual(commands, []);
  assert.deepEqual(events, []);
});

test('closing a drawer during lookup discards the late result and does not delay a new preview', async (t) => {
  const { api, events, commands, messages } = setup(t);
  const controller = new AbortController();
  const { promise, resolve } = Promise.withResolvers<any>();
  const lookup = api.getAutoTransitionCandidatesForTrackPair;
  api.getAutoTransitionCandidatesForTrackPair = () => promise;
  previewTransition(a, b, { signal: controller.signal });
  controller.abort();
  api.getAutoTransitionCandidatesForTrackPair = lookup;
  previewTransition(b, c);
  await settle();
  assert.equal(events[0].a, b);
  resolve({ autoTransition: recipe(a, b) });
  await settle();
  assert.equal(events.length, 1);
  assert.deepEqual(commands, []);
  assert.deepEqual(messages, []);
});

test('manual playback during lookup wins with no songchange event', async (t) => {
  const { events, data, commands } = setup(t);
  previewTransition(a, b);
  data.item = { uri: c, uid: 'user' };
  await settle();
  assert.equal(getTransitionPreviewState().active, false);
  previewTransition(a, b);
  data.isPaused = true;
  await settle();
  assert.deepEqual(events, []);
  assert.deepEqual(commands, []);
});

test('never seeks over a manual skip, including the same song in a different queue slot', async (t) => {
  const { commands, data, emit } = setup(t);
  for (const item of [
    { uri: c, uid: 'mine' },
    { uri: c, uid: 'repeat' },
  ]) {
    previewTransition(a, b);
    await settle();
    data.item = item;
    data.positionAsOfTimestamp += 35_000;
    data.isPaused = !data.isPaused;
    emit('idle');
    await settle();
  }
  assert.deepEqual(commands, []);
});

test('do not take over a native preview that is already active or starts in the editor', async (t) => {
  const { events, messages, emit } = setup(t);
  emit('loading', b, c);
  previewTransition(a, b);
  await settle();
  assert.match(messages[0], /Finish/);
  assert.deepEqual(events, []);
  emit('idle');
  previewTransition(a, b);
  await settle();
  emit('loading', c, b);
  await settle();
  assert.equal(getTransitionPreviewState().active, false);
  assert.equal(events.length, 1, 'must not stop another preview');
});

test('rapid pair changes and single previews wait for the previous native cleanup', async (t) => {
  const { api, events, commands } = setup(t);
  const cleanup = api.cleanupTransitionPreview;
  const { promise, resolve } = Promise.withResolvers<void>();
  api.cleanupTransitionPreview = async () => {
    await promise;
    await cleanup();
  };
  previewTransition(a, b);
  await settle();
  previewTransition(b, c);
  previewTransition(c, a);
  await settle();
  assert.equal(events.length, 1);
  resolve();
  await settle();
  assert.equal(events[1], 'cleanup');
  assert.equal(events[2].a, c);
  assert.equal(events[2].b, a);
  previewTrack(c, { atDrop: false });
  assert.deepEqual(commands, []);
  await settle();
  assert.equal(events[3], 'cleanup');
  assert.deepEqual(commands, [['playUri', c]]);
});

test('cancel while starting waits for native play, then restores instead of stranding a late mix', async (t) => {
  const { api, events } = setup(t);
  const start = api.playTransitionPreview;
  const { promise, resolve } = Promise.withResolvers<void>();
  api.playTransitionPreview = async (...args) => {
    await promise;
    await start(...args);
  };
  const controller = new AbortController();
  previewTransition(a, b, { signal: controller.signal });
  await settle();
  controller.abort();
  assert.deepEqual(events, []);
  resolve();
  await settle();
  assert.equal(events[1], 'cleanup');
  assert.equal(getTransitionPreviewState().active, false);
});

test('cancelling after the start request waits for late device activation before cleanup', async (t) => {
  const { api, events, emit } = setup(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let active = false;
  Object.assign(api, { isTransitionPreviewActive: () => active });
  api.playTransitionPreview = async () => {
    emit('loading', a, b);
  };
  const cleanup = api.cleanupTransitionPreview;
  api.cleanupTransitionPreview = async () => {
    active = false;
    await cleanup();
  };
  previewTransition(a, b);
  await settle();
  cancelTransitionPreview();
  t.mock.timers.tick(2000);
  await settle();
  assert.deepEqual(events, []);
  active = true;
  emit('playing', a, b);
  await settle();
  assert.deepEqual(events, ['cleanup']);
  assert.equal(active, false);
  assert.equal(getTransitionPreviewState().active, false);
});

test('preserve a manually selected paused song if Spotify cleanup resumes it', async (t) => {
  const { api, data, emit, commands } = setup(t);
  const cleanup = api.cleanupTransitionPreview;
  api.cleanupTransitionPreview = async () => {
    data.isPaused = false;
    await cleanup();
  };
  previewTransition(a, b);
  await settle();
  data.item = { uri: c, uid: 'new' };
  data.isPaused = true;
  data.positionAsOfTimestamp = 7000;
  emit('idle');
  await settle();
  assert.equal(data.isPaused, true);
  assert.equal(data.positionAsOfTimestamp, 7000);
  assert.deepEqual(commands, ['pause']);
});

test('a rejected player command after pause still restores listening', async (t) => {
  const { api, events, commands, messages, data, emit } = setup(t);
  api.playTransitionPreview = async () => {
    data.isPaused = true;
    emit('error');
    throw new Error('native failure');
  };
  previewTransition(a, b);
  await settle();
  assert.deepEqual(events, ['cleanup']);
  assert.deepEqual(commands, ['resume']);
  assert.match(messages[0], /couldn’t preview/);
  assert.equal(getTransitionPreviewState().active, false);
});

test('missing native completion events cannot leave the preview running indefinitely', async (t) => {
  const { events } = setup(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  previewTransition(a, b);
  await settle();
  t.mock.timers.tick(30_000);
  await settle();
  assert.equal(events[1], 'cleanup');
  assert.equal(getTransitionPreviewState().active, false);
});
