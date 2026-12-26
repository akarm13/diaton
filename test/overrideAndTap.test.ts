import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';

import {
  clearTrackManualOverride,
  getNegativeMiss,
  setNegativeMiss,
  setTrackManualOverride,
  trackDb,
} from '../src/data/trackCache.ts';
import { describeKeyConfidence } from '../src/music/format.ts';
import { createTapTempo } from '../src/music/theory.ts';
import { getTrackInfoBatch, resetMetadataState } from '../src/spotify/metadata.ts';
import { createChip, keyIsUncertain } from '../src/ui/chip.ts';
import { disposeKeyPopover, initKeyPopover } from '../src/ui/popover.ts';

test('createTapTempo computes rolling BPM, rejects out-of-range taps, and resets after silence', () => {
  const tapper = createTapTempo({ resetGapMs: 2000, maxTaps: 5 });

  // 125 BPM = 480 ms per beat
  assert.deepEqual(tapper.tap(1000), { bpm: null, count: 1 });
  assert.deepEqual(tapper.tap(1480), { bpm: 125, count: 2 });
  assert.deepEqual(tapper.tap(1960), { bpm: 125, count: 3 });
  assert.deepEqual(tapper.tap(2440), { bpm: 125, count: 4 });

  // > 2000 ms gap resets tap counter
  assert.deepEqual(tapper.tap(5000), { bpm: null, count: 1 });
  // 128 BPM = 468.75 ms per beat -> 128.0
  assert.deepEqual(tapper.tap(5468.75), { bpm: 128, count: 2 });

  // Out-of-range interval (e.g. 20 ms = 3000 BPM) returns null bpm
  tapper.reset();
  tapper.tap(10_000);
  assert.deepEqual(tapper.tap(10_020), { bpm: null, count: 2 });
});

test('setTrackManualOverride and clearTrackManualOverride persist user edits, clear uncertainty, and survive network refreshes', async () => {
  const id = 'overrideTrack01';
  trackDb[id] = {
    v: 6,
    source: 'audio-attributes-v2',
    fetchedAt: Date.now() - 100_000,
    partial: true,
    key: 6, // F♯m (11A)
    mode: 0,
    keySource: 'attributes',
    altKey: 0, // Cm (5A) -> disagrees
    altMode: 0,
    tempo: 126,
    tempoSource: 'attributes',
  };

  assert.equal(keyIsUncertain(trackDb[id]), true);

  // Override to Am (8A, key=9, mode=0) and 128.5 BPM.
  const updated = await setTrackManualOverride(id, { key: 9, mode: 0, tempo: 128.5 });
  assert.ok(updated);
  assert.equal(updated.key, 9);
  assert.equal(updated.mode, 0);
  assert.equal(updated.tempo, 128.5);
  assert.equal(updated.keySource, 'user');
  assert.equal(updated.tempoSource, 'user');
  assert.equal(updated.autoKey, 6);
  assert.equal(updated.autoTempo, 126);
  assert.equal(keyIsUncertain(trackDb[id]), false, 'user-verified key is never uncertain');

  const conf = describeKeyConfidence(trackDb[id]);
  assert.equal(conf.text, 'Key set by you · Spotify detected F♯m (11A)');
  assert.equal(conf.tempoText, 'BPM set by you · Spotify detected 126 BPM');

  // Simulate a subsequent network batch refresh (partial record expired) returning Spotify's old key:
  // user override MUST NOT be overwritten.
  trackDb[id].fetchedAt = 0;
  resetMetadataState();
  const prevSpicetify = (globalThis as any).Spicetify;
  const prevFetch = globalThis.fetch;
  try {
    (globalThis as any).Spicetify = {
      Platform: {
        AuthorizationAPI: { getState: () => ({ token: { accessToken: 'tok' } }) },
      },
    };
    globalThis.fetch = (async (url: string) => {
      if (String(url).includes('audio-features')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            audio_features: [{ id, key: 6, mode: 0, tempo: 126, energy: 0.88 }],
          }),
        };
      }
      return { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(0) };
    }) as any;

    await getTrackInfoBatch([id]);
    assert.equal(trackDb[id].key, 9, 'manual key must survive Spotify re-fetch');
    assert.equal(trackDb[id].tempo, 128.5, 'manual BPM must survive Spotify re-fetch');
    assert.equal(trackDb[id].energy, 88, 'other audio descriptors still merge cleanly');
  } finally {
    (globalThis as any).Spicetify = prevSpicetify;
    globalThis.fetch = prevFetch;
  }

  // Resetting restores Spotify's original reading.
  const restored = await clearTrackManualOverride(id);
  assert.ok(restored);
  assert.equal(restored.key, 6);
  assert.equal(restored.mode, 0);
  assert.equal(restored.tempo, 126);
  assert.equal(restored.manualOverride, undefined);

  // Also rescues an unanalyzed negative-miss ("XX") track and cleans up back to null on reset.
  const missId = 'keylessPromo02';
  setNegativeMiss(missId, {});
  assert.ok(getNegativeMiss(missId));
  await setTrackManualOverride(missId, { key: 0, mode: 1, tempo: 130 });
  assert.equal(getNegativeMiss(missId), null);
  assert.equal(trackDb[missId].key, 0);
  assert.equal(trackDb[missId].tempo, 130);
  const clearedMiss = await clearTrackManualOverride(missId);
  assert.equal(clearedMiss, null);
  assert.equal(trackDb[missId], undefined);
});

test('popover inline editor rescues an XX keyless badge and edits an existing track badge', async () => {
  const win = new Window({ url: 'https://xpui.app.spotify.com/' });
  const prevGlobals = {
    window: globalThis.window,
    document: globalThis.document,
    Element: globalThis.Element,
    Node: globalThis.Node,
    HTMLElement: globalThis.HTMLElement,
    CustomEvent: globalThis.CustomEvent,
    MouseEvent: globalThis.MouseEvent,
  };
  Object.assign(globalThis, {
    window: win,
    document: win.document,
    Element: win.Element,
    Node: win.Node,
    HTMLElement: win.HTMLElement,
    CustomEvent: win.CustomEvent,
    MouseEvent: win.MouseEvent,
  });

  try {
    initKeyPopover();
    const id = '1234567890123456789012';
    const uri = `spotify:track:${id}`;
    delete trackDb[id];

    const xxChip = createChip('', 'XX', {
      editable: true,
      uri,
    });
    xxChip.getBoundingClientRect = () =>
      ({ left: 40, top: 40, right: 80, bottom: 60, width: 40, height: 20 }) as DOMRect;
    document.body.appendChild(xxChip);

    xxChip.dispatchEvent(new win.MouseEvent('click', { bubbles: true }) as any);
    const pop = document.getElementById('crate-popover')!;
    assert.ok(pop && !pop.hidden, 'clicking XX chip should open keyless editor popover');

    const keySelect = pop.querySelector<HTMLElement>('[aria-label="Override musical key"]')!;
    const bpmInput = pop.querySelector<HTMLInputElement>('input[aria-label="Override BPM"]')!;
    assert.ok(keySelect && bpmInput);

    // Out-of-range BPM shows inline validation instead of silently failing, and hover drift keeps editor open.
    document.body.dispatchEvent(new win.MouseEvent('mouseout', { bubbles: true }) as any);
    assert.equal(pop.hidden, false, 'mouseout must not close popover while editing');

    bpmInput.value = '15';
    const saveBtn = Array.from(pop.querySelectorAll('button')).find(
      (b) => b.textContent === 'Save',
    )!;
    saveBtn.click();
    const errEl = pop.querySelector<HTMLElement>('.crate-popover__editor-err')!;
    assert.equal(errEl.hidden, false, 'out-of-range BPM must show inline validation message');

    (keySelect as any).value = '8A';
    bpmInput.value = '128.4';
    saveBtn.click();
    await new Promise((r) => setTimeout(r, 20));

    assert.equal(trackDb[id]?.key, 9);
    assert.equal(trackDb[id]?.mode, 0);
    assert.equal(trackDb[id]?.tempo, 128.4);
    // Popover transitions straight into the full A minor scale card with "Key set by you".
    assert.match(pop.textContent || '', /A minor/);
    assert.match(pop.textContent || '', /Key set by you/);
  } finally {
    disposeKeyPopover();
    Object.assign(globalThis, prevGlobals);
  }
});
