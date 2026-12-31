import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { mockMix } from './mockMix.ts';
import { describeTransition, rankTransitions } from '../src/transition/recommendations.ts';
import { setNegativeMiss, clearNegativeMiss, trackDb } from '../src/data/trackCache.ts';
import { clearContextCache, loadSongRadioTracks } from '../src/spotify/contextTracks.ts';
import {
  getTransitionPreviewState,
  clearPreviewPlaybackGuards,
} from '../src/setbuilder/spotifyActions.ts';
import { closeDrawer } from '../src/setbuilder/drawer.ts';
import { registerTransitionRadioMenu } from '../src/transition/radio.tsx';

const uri = (id: string) => 'spotify:track:' + id;
const track = (id: string, camelot: string, tempo: number) => ({
  uri: uri(id),
  camelot,
  tempo,
  time_signature: 4,
});
test('Ideal uses exact tempo, key confidence and meter, with half-time supported', () => {
  const a = track('a', '8A', 100);
  const b = track('b', '9A', 102);
  assert.equal(describeTransition(a, b).verdict, 'Ideal');
  assert.equal(describeTransition(a, { ...b, tempo: 102.01 }).verdict, 'Compatible');
  assert.equal(describeTransition(a, { ...b, time_signature: undefined }).verdict, 'Compatible');
  assert.equal(describeTransition(a, { ...b, time_signature: 3 }).verdict, 'Workable');
  const noisy = { ...a, key: 9, mode: 0, altKey: 3, altMode: 0 };
  assert.equal(describeTransition(noisy, b).verdict, 'Compatible');
  assert.match(describeTransition(noisy, b).details, /verify key/);
  assert.equal(describeTransition({ ...noisy, keySource: 'user' }, b).verdict, 'Ideal');
  assert.equal(describeTransition(a, { ...b, altTempo: 115 }).verdict, 'Compatible');
  assert.equal(describeTransition(a, { ...b, altTempo: 51 }).verdict, 'Ideal');
  assert.equal(describeTransition(a, { ...b, tempo: 50 }).verdict, 'Ideal');
  assert.equal(describeTransition(a, { ...b, tempo: 0 }).verdict, 'Unknown');
  assert.equal(describeTransition(a, { ...b, tempo: 109 }).verdict, 'Clash');
  assert.equal(describeTransition(a, { ...b, camelot: '2A' }).verdict, 'Clash');
});

test('ranking reverses the actual pair and skips missing, duplicate and clashing tracks', () => {
  const anchor = track('a', '8A', 100);
  const pool = [
    anchor,
    track('x', '8A', 130),
    track('b', '10A', 101),
    track('c', '6A', 101),
    track('d', '8B', 101),
    track('e', '8A', 0),
  ];
  const summarize = (dir: 'into' | 'after') =>
    rankTransitions(anchor, [...pool, ...pool], dir).map((row) => [
      row.track.camelot,
      row.fit.verdict,
    ]);
  assert.deepEqual(summarize('after'), [
    ['8B', 'Ideal'],
    ['10A', 'Compatible'],
    ['6A', 'Workable'],
  ]);
  assert.deepEqual(summarize('into'), [
    ['8B', 'Ideal'],
    ['6A', 'Compatible'],
    ['10A', 'Workable'],
  ]);
  assert.equal(rankTransitions(anchor, pool, 'into', uri('d')).length, 2);
});

test('Spotify Song Radio accepts only playlist metadata, handles unavailable stations and respects cancellation', async (t) => {
  const previous = globalThis.Spicetify;
  const oldFetch = globalThis.fetch;
  const calls: string[] = [];
  t.after(() => {
    globalThis.Spicetify = previous;
    globalThis.fetch = oldFetch;
    clearContextCache();
    delete trackDb.pick;
  });
  globalThis.Spicetify = {
    Platform: {
      AuthorizationAPI: { getState: () => ({ token: { accessToken: 'stub' } }) },
      PlaylistAPI: {
        getContents: async (playlist) => {
          calls.push(playlist);
          return { items: [{ uri: uri('pick'), name: 'Choice' }] };
        },
      },
    },
  };
  trackDb.pick = { key: 9, mode: 0, tempo: 100 };
  let response: unknown = { total: 1, mediaItems: [{ uri: 'spotify:playlist:station' }] };
  globalThis.fetch = async (url, opts) => {
    calls.push(String(url));
    assert.equal(opts?.headers?.Authorization, 'Bearer stub');
    return Response.json(response);
  };
  const signal = new AbortController().signal;
  const list = await loadSongRadioTracks(uri('one'), signal);
  assert.equal(list[0].title, 'Choice');
  assert.equal(calls[1], 'spotify:playlist:station');
  assert.match(calls[0], /seed_to_playlist\/spotify:track:one/);
  response = {
    total: 2,
    mediaItems: [{ uri: uri('notplaylist') }, { uri: 'spotify:playlist:second' }],
  };
  await loadSongRadioTracks(uri('two'), signal);
  assert.equal(calls.at(-1), 'spotify:playlist:second');
  response = { uri: 'spotify:playlist:legacy' };
  await loadSongRadioTracks(uri('three'), signal);
  assert.equal(calls.at(-1), 'spotify:playlist:legacy');
  response = { total: 0, mediaItems: [] };
  await assert.rejects(loadSongRadioTracks(uri('empty'), signal), /No Song Radio/);
  response = { uri: uri('notplaylist') };
  await assert.rejects(loadSongRadioTracks(uri('bad'), signal), /No Song Radio/);
  await assert.rejects(loadSongRadioTracks(uri('one'), AbortSignal.abort()), {
    name: 'AbortError',
  });
  assert.equal(calls.length, 8);
});

test('right click, bridge, source changes, preview, exploration and disposal in the real drawer', async (t) => {
  const win = new Window({ url: 'https://xpui.app.spotify.com/' });
  Object.assign(globalThis, {
    window: win,
    document: win.document,
    HTMLElement: win.HTMLElement,
    HTMLInputElement: win.HTMLInputElement,
    HTMLButtonElement: win.HTMLButtonElement,
    Element: win.Element,
    Node: win.Node,
    Event: win.Event,
    CustomEvent: win.CustomEvent,
    MouseEvent: win.MouseEvent,
    KeyboardEvent: win.KeyboardEvent,
    FocusEvent: win.FocusEvent,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const React = await import('react');
  const { act } = React;
  const { createRoot } = await import('react-dom/client');
  const previous = globalThis.Spicetify;
  const ids = ['playing', 'target', 'bridge', 'alternate'];
  const songs = [
    [9, 122],
    [11, 134],
    [4, 128],
    [11, 133],
  ];
  ids.forEach(
    (id, i) => (trackDb[id] = { key: songs[i][0], mode: 0, tempo: songs[i][1], time_signature: 4 }),
  );
  const queue: string[] = [];
  const plays: string[] = [];
  const mix = mockMix();
  const listeners = new Set<() => void>();
  let menu,
    playing = 'playing',
    listCalls = 0,
    finishSlow;
  const change = (id) => {
    playing = id;
    listeners.forEach((fn) => fn());
  };
  globalThis.Spicetify = {
    React,
    ReactDOM: { createRoot },
    Player: {
      get data() {
        return { item: { uri: uri(playing), name: playing } };
      },
      playUri: (u: string) => {
        plays.push(u);
        change(u.split(':')[2]);
      },
      addEventListener: (_, cb) => listeners.add(cb),
      removeEventListener: (_, cb) => listeners.delete(cb),
    },
    Platform: {
      History: { location: { pathname: '/playlist/start' } },
      PlaylistMixingAPI: mix.api,
      PlayerAPI: { addToQueue: async (rows) => queue.push(...rows.map((r) => r.uri)) },
      PlaylistAPI: {
        getContents: async () => {
          listCalls++;
          return { items: ids.map((id) => ({ uri: uri(id), name: id })) };
        },
      },
      LibraryAPI: { getTracks: () => new Promise((resolve) => (finishSlow = resolve)) },
    },
    ContextMenu: {
      Item: class {
        constructor(name, onClick, shouldAdd) {
          Object.assign(this, { name, onClick, shouldAdd });
        }
        register() {
          menu = this;
        }
        deregister() {
          menu = null;
        }
      },
    },
    CosmosAsync: { get: async () => ({ tracks: ids.map((id) => ({ id, name: id })) }) },
  };
  const dispose = registerTransitionRadioMenu();
  t.after(() => {
    act(() => closeDrawer());
    dispose();
    clearContextCache();
    clearPreviewPlaybackGuards();
    ids.forEach((id) => delete trackDb[id]);
    clearNegativeMiss('unknown');
    globalThis.Spicetify = previous;
    win.close();
  });
  assert.equal(menu.shouldAdd([uri('target')]), true);
  assert.match(menu.name, /Clash/);
  assert.equal(menu.shouldAdd([uri('unknown')]), true);
  assert.equal(menu.name, 'Find transitions');
  assert.equal(menu.shouldAdd([uri('target'), uri('bridge')]), false);
  assert.equal(menu.shouldAdd(['spotify:episode:episode']), false);
  assert.equal(listCalls, 0);
  const get = (sel: string) => document.querySelector<HTMLElement>(sel)!;
  const click = async (selector: string, label: string) =>
    act(async () => {
      const btn = Array.from(get(selector).querySelectorAll('button')).find(
        (btn) => btn.textContent === label,
      );
      assert.ok(btn, 'Missing ' + label);
      btn.click();
    });
  const source = async (value) =>
    act(async () => {
      const select = document.querySelector('select')!;
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
  await act(async () => {
    menu.onClick([uri('target')]);
  });
  assert.deepEqual(plays, []);
  assert.deepEqual(queue, []);
  assert.match(get('.crate-radio__bridge').textContent!, /bridge/);
  await click('.crate-radio__bridge', 'Queue both');
  assert.deepEqual(queue, [uri('bridge'), uri('target')]);
  await source('spotify:collection:tracks');
  await source('radio');
  assert.match(get('.crate-radio__status').textContent!, /unavailable/);
  await source('analyzed');
  await act(async () => {
    finishSlow({ items: [] });
  });
  assert.ok(get('.crate-radio__result'));
  await source('current');
  await click('.crate-radio__result', 'Hear mix');
  assert.equal(getTransitionPreviewState().toUri, uri('target'));
  assert.equal(mix.events[0].a, uri('alternate'));
  assert.equal(mix.events[0].b, uri('target'));
  assert.match(get('.crate-radio__result').textContent!, /Beatmatched/);
  assert.deepEqual(plays, []);
  await click('.crate-radio__directions', 'After this song');
  assert.equal(mix.events[1], 'cleanup');
  await click('.crate-radio__result', 'Hear mix');
  assert.equal(getTransitionPreviewState().fromUri, uri('target'));
  assert.equal(mix.events[2].a, uri('target'));
  assert.equal(mix.events[2].b, uri('alternate'));
  await click('.crate-radio__result', 'Explore →');
  assert.equal(mix.events[3], 'cleanup');
  assert.equal(mix.listeners.size, 0);
  assert.deepEqual(queue, [uri('bridge'), uri('target')]);
  assert.equal(getTransitionPreviewState().active, false);
  assert.match(get('.crate-radio__pair').textContent!, /alternate/);
  await click('.crate-radio', '← Back');
  assert.match(get('.crate-radio__pair').textContent!, /target/);
  await act(async () => change('bridge'));
  assert.equal(get('.crate-radio__pair [data-verdict]').dataset.verdict, 'Compatible');
  setNegativeMiss('unknown');
  await act(async () => {
    menu.onClick([uri('unknown')]);
  });
  assert.equal(get('.crate-radio__pair [data-verdict]').dataset.verdict, 'Unknown');
  assert.match(get('.crate-radio__status').textContent!, /Key and BPM/);
  await act(async () => closeDrawer());
  assert.equal(listeners.size, 0);
  dispose();
  assert.equal(menu, null);
});
