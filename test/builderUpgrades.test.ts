import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';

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
const { createPortal } = await import('react-dom');
const { createRoot } = await import('react-dom/client');

const { trackDb, idb } = await import('../src/data/trackCache.ts');
const { resetMemoryDraftsForTests, loadBuilderDraft, saveBuilderDraft } =
  await import('../src/setbuilder/drafts.ts');
const { closeDrawer } = await import('../src/setbuilder/drawer.ts');
const { toCandidate } = await import('../src/setbuilder/sequencer.ts');
const {
  cancelTransitionPreview,
  clearPreviewPlaybackGuards,
  computeOutroPreviewSeek,
  createBuilderQueue,
  getTransitionPreviewState,
  previewTrack,
  previewTransition,
} = await import('../src/setbuilder/spotifyActions.ts');
const { clearContextCache } = await import('../src/spotify/contextTracks.ts');
const { clearBuilderSourceState, createBuilderSession, openSetBuilder } =
  await import('../src/setbuilder/builder.tsx');

const mk = (
  id: string,
  key: number,
  mode: number,
  tempo: number,
  energy = 70,
  duration_ms = 240_000,
) => ({
  ...toCandidate({
    uri: `spotify:track:${id}`,
    id,
    title: `Track ${id}`,
    artist: `Artist ${id}`,
    key,
    mode,
    tempo,
    energy,
  })!,
  duration_ms,
});

test('builderSession: mid-set branching (dual-neighbor scoring), seed replacement, reordering, and multi-step undo', () => {
  // 8A (Am: 9,0) -> 10A (Bm: 11,0) jumps +2 steps; inserting 9A (Em: 4,0) bridges both neighbors!
  const t1 = mk('t1', 9, 0, 124, 60); // 8A
  const t3 = mk('t3', 11, 0, 128, 80); // 10A
  const bridge9A = mk('b9A', 4, 0, 126, 70); // 9A (+1 from 8A AND +1 into 10A)
  const back7A = mk('b7A', 2, 0, 124, 60); // 7A (-1 from 8A, but clashes 3 steps into 10A!)

  const session = createBuilderSession(t1, [t1, t3, bridge9A, back7A]);
  assert.equal(session.pick(t3), true);
  assert.deepEqual(
    session.getPicked().map((t) => t.id),
    ['t1', 't3'],
  );
  assert.equal(session.isBranching(), false);

  // Branch after t1 (index 0): dual-neighbor scoring must rank bridge9A above back7A!
  session.setBranchAnchor(t1.uri);
  assert.equal(session.isBranching(), true);
  assert.equal(session.getAnchorIndex(), 0);
  assert.equal(session.nextNeighbor()?.id, 't3');

  const midSuggestions = session.suggestions();
  assert.equal(midSuggestions[0].id, 'b9A', '9A bridges 8A -> 10A cleanly on both seams');
  assert.equal(midSuggestions[0].nextFit?.targetCamelot, '10A');
  assert.equal(midSuggestions[0].nextFit?.level, 'great');

  // Picking while branched splices right after t1 -> [t1, b9A, t3] and advances branch cursor.
  assert.equal(session.pick(bridge9A), true);
  assert.deepEqual(
    session.getPicked().map((t) => t.id),
    ['t1', 'b9A', 't3'],
  );
  assert.equal(session.isBranching(), true);
  assert.equal(session.currentAnchor()?.id, 'b9A');

  // Clear branch -> back to tail t3.
  session.setBranchAnchor(null);
  assert.equal(session.isBranching(), false);
  assert.equal(session.currentAnchor()?.id, 't3');

  // Reorder trail [t1, b9A, t3] -> move t3 to index 1 -> [t1, t3, b9A].
  assert.equal(session.move(2, 1), true);
  assert.deepEqual(
    session.getPicked().map((t) => t.id),
    ['t1', 't3', 'b9A'],
  );
  assert.equal(session.currentAnchor()?.id, 'b9A', 'tail mode follows new last track');

  // Swap seed track 0 (t1 -> back7A).
  const oldSeed = session.replaceAt(0, back7A);
  assert.equal(oldSeed?.id, 't1');
  assert.deepEqual(
    session.getPicked().map((t) => t.id),
    ['b7A', 't3', 'b9A'],
  );

  // Multi-step undo reverses seed swap, reorder, and mid-set insertion cleanly.
  session.undo();
  assert.deepEqual(
    session.getPicked().map((t) => t.id),
    ['t1', 't3', 'b9A'],
  );
  session.undo();
  assert.deepEqual(
    session.getPicked().map((t) => t.id),
    ['t1', 'b9A', 't3'],
  );
  session.undo();
  assert.deepEqual(
    session.getPicked().map((t) => t.id),
    ['t1', 't3'],
  );
});

test('builderSession: 2-hop dead-end lookahead demotes 0-exit traps and quick filter pills combine cleanly', () => {
  // Anchor: 8A @ 126 BPM, energy 60
  const anchor = mk('seed', 9, 0, 126, 60);
  // Two otherwise comparable +1 / -1 candidates:
  // - deadEnd7A: 7A (Dm: 2,0) @ 120 BPM (-4.8% from 126, clean!) -> 0 onward tracks in pool near 7A @ 120!
  // - connected9A: 9A (Em: 4,0) @ 128 BPM (+1.6% from 126) -> 3 onward tracks in 9A/10A @ 128-130!
  const deadEnd7A = mk('dead7A', 2, 0, 119, 65);
  const connected9A = mk('conn9A', 4, 0, 128, 72);
  const onward10A = mk('o10A', 11, 0, 131, 80);
  const onward11A = mk('o11A', 6, 0, 132, 85);
  const onward9B = mk('o9B', 7, 1, 130, 76);
  const sameKeyLowE = mk('same8A', 9, 0, 128, 45); // 8A @ 128 (+1.6%, tight-bpm & same-key, lower energy 45 < 60)

  const connected9AEqual = mk('connEq', 4, 0, 133, 65); // +5.56% from 126, same 1-hop tempo offset as deadEnd7A (-5.56%), with 3 exits!
  const s1 = createBuilderSession(anchor, [
    anchor,
    deadEnd7A,
    connected9AEqual,
    onward10A,
    onward11A,
    onward9B,
  ]);
  const ranked = s1.suggestions();
  const deadRow = ranked.find((r) => r.id === 'dead7A')!;
  const connRow = ranked.find((r) => r.id === 'connEq')!;
  assert.equal(deadRow.onwardCount, 0);
  assert.equal(deadRow.isDeadEnd, true);
  assert.equal(connRow.onwardCount, 3);
  assert.equal(connRow.isDeadEnd, false);
  assert.ok(connRow.score > deadRow.score, 'connected candidate beats 0-exit dead-end trap');

  // Test combinable quick filters (`same-key`, `energy-up`, `tight-bpm`, `has-exits`, `clean`).
  const s2 = createBuilderSession(anchor, [
    anchor,
    deadEnd7A,
    connected9A,
    sameKeyLowE,
    onward11A, // 11A clashes harmonically with 8A
  ]);
  s2.toggleFilter('clean');
  assert.ok(
    s2.suggestions().every((r) => r.level === 'great'),
    'clean filter drops 11A clash',
  );

  s2.toggleFilter('has-exits');
  assert.ok(
    !s2.suggestions().some((r) => r.id === 'dead7A'),
    'has-exits filter removes 0-exit dead-end',
  );

  s2.toggleFilter('energy-up');
  assert.deepEqual(
    s2.suggestions().map((r) => r.id),
    ['conn9A'],
    'combining clean + has-exits + energy-up isolates conn9A',
  );

  s2.clearFilters();
  s2.toggleFilter('same-key');
  s2.toggleFilter('tight-bpm');
  assert.deepEqual(
    s2.suggestions().map((r) => r.id),
    ['same8A'],
  );
});

test('verdict first, both neighbors on inserts and replacements, inclusive limits and clean exits', () => {
  const seed = mk('seed', 9, 0, 100);
  const clash = mk('clash', 9, 0, 130);
  const compatible = mk('compatible', 11, 0, 105);
  const bridge = mk('bridge', 4, 0, 103);
  const badExit = mk('bad', 2, 0, 100);
  const session = createBuilderSession(seed, [clash, compatible]);
  assert.equal(session.suggestions()[0].uri, compatible.uri);
  session.pick(compatible);
  session.setPool([badExit, bridge]);
  session.setBranchAnchor(seed.uri);
  session.toggleFilter('clean');
  assert.deepEqual(
    session.suggestions().map((t) => t.id),
    ['bridge'],
  );
  session.pick(badExit);
  session.setBranchAnchor(null);
  assert.deepEqual(
    session.suggestions({ swapIndex: 1 }).map((t) => t.id),
    ['bridge'],
  );
  assert.equal(session.suggestions({ swapIndex: 1 })[0].pitch, '+3%');
  const odd = { ...bridge, time_signature: 3 };
  const four = { ...seed, id: 'four', uri: 'spotify:track:four', time_signature: 4 };
  const exits = createBuilderSession(seed, [odd, four]);
  assert.equal(exits.suggestions({ filters: ['tight-bpm'] }).length, 2);
  assert.deepEqual(exits.suggestions({ filters: ['has-exits'] }), []);
});

test('only queued additions are replaced, and ambiguous queue entries stay untouched', async (t) => {
  const old = globalThis.Spicetify;
  const live: any[] = [];
  const removed: string[] = [];
  const warnings: string[] = [];
  globalThis.Spicetify = {
    showNotification: (message) => warnings.push(message),
    Queue: { nextTracks: live },
    addToQueue: async (rows) => live.push(...rows),
    removeFromQueue: async (rows) => {
      for (const { uri } of rows) {
        removed.push(uri);
        live.splice(
          live.findIndex((t) => t.uri === uri),
          1,
        );
      }
    },
  };
  t.after(() => {
    globalThis.Spicetify = old;
  });
  const queue = createBuilderQueue();
  await Promise.all([queue.add('a'), queue.add('b'), queue.replace('a', 'x')]);
  assert.deepEqual(live, [{ uri: 'x' }, { uri: 'b' }]);
  await queue.replace('unqueued', 'y');
  live.push({ uri: 'x' });
  await queue.replace('x', 'duplicate');
  live.pop();
  live.splice(1, 0, { uri: 'mine' });
  await queue.replace('x', 'avoid-reordering');
  assert.equal(warnings.length, 2);
  live.shift();
  await queue.replace('x', 'already-played');
  assert.deepEqual(removed, ['a', 'b']);
  assert.deepEqual(live, [{ uri: 'mine' }, { uri: 'b' }]);
});

test('a cancelled preview cannot seek or cut after its original playback promise settles', async (t) => {
  const old = globalThis.Spicetify;
  const listeners = new Set<() => void>();
  let finish;
  const seeks: number[] = [];
  const controller = new AbortController();
  const item = { uri: 'out' };
  globalThis.Spicetify = {
    Player: {
      data: { item },
      getDuration: () => 240000,
      seek: (v) => seeks.push(v),
      playUri: () => new Promise((resolve) => (finish = resolve)),
      addEventListener: (_, cb) => listeners.add(cb),
      removeEventListener: (_, cb) => listeners.delete(cb),
    },
  };
  t.after(() => {
    cancelTransitionPreview();
    clearPreviewPlaybackGuards();
    globalThis.Spicetify = old;
  });
  previewTransition('out', 'in', { leadMs: 25, signal: controller.signal });
  assert.ok(listeners.size > 0);
  controller.abort();
  finish();
  await Promise.resolve();
  assert.equal(listeners.size, 0);
  assert.deepEqual(seeks, []);
  assert.equal(getTransitionPreviewState().active, false);
});

test('manual playback wins during the preview lead, even if no songchange arrives', async (t) => {
  const old = globalThis.Spicetify;
  t.after(() => {
    cancelTransitionPreview();
    clearPreviewPlaybackGuards();
    globalThis.Spicetify = old;
  });
  const item = { uri: '' };
  globalThis.Spicetify = {
    Player: {
      data: { item },
      playUri(uri) {
        item.uri = uri;
      },
    },
  };
  previewTransition('out', 'in', { leadMs: 25 });
  item.uri = 'mine';
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(item.uri, 'mine');
  assert.equal(getTransitionPreviewState().active, false);
});

test('previewTransition (Hear mix) plays outgoing outro (~80%), auto-cuts to incoming drop (~35%), and cancels cleanly', async (t) => {
  const prevSpicetify = (globalThis as any).Spicetify;
  t.after(() => {
    cancelTransitionPreview();
    clearPreviewPlaybackGuards();
    (globalThis as any).Spicetify = prevSpicetify;
  });

  // 4-min track (240s) with 8s lead seeks to ~192s (3:12), clamped safely before end.
  assert.equal(computeOutroPreviewSeek(240_000, 8_000), 192_000);
  assert.equal(computeOutroPreviewSeek(null), 0.78);

  const events: string[] = [];
  const songListeners = new Set<() => void>();
  let activeUri = '';

  (globalThis as any).Spicetify = {
    LocalStorage: { get: () => null, set: () => {} },
    Player: {
      get data() {
        return { item: { uri: activeUri, duration: { milliseconds: 240_000 } } };
      },
      playUri: async (uri: string) => {
        activeUri = uri;
        events.push(`play:${uri}`);
        songListeners.forEach((fn) => fn());
      },
      seek: (pos: number) => {
        events.push(`seek:${activeUri}:${pos}`);
      },
      getDuration: () => 240_000,
      addEventListener: (_type: string, fn: () => void) => songListeners.add(fn),
      removeEventListener: (_type: string, fn: () => void) => songListeners.delete(fn),
    },
  };

  const from = { uri: 'spotify:track:outroA', duration_ms: 240_000 };
  const to = { uri: 'spotify:track:dropB', duration_ms: 300_000 };

  const started = previewTransition(from, to, { leadMs: 45, holdMs: 60 });
  assert.equal(started, true);
  assert.equal(getTransitionPreviewState().active, true);
  assert.equal(getTransitionPreviewState().phase, 'outro');

  // Wait for Phase 1 seek + Phase 2 automatic cut to incoming drop (35% of 300_000 = 105_000 ms).
  await new Promise((r) => setTimeout(r, 75));
  assert.equal(getTransitionPreviewState().phase, 'drop');
  assert.deepEqual(events, [
    'play:spotify:track:outroA',
    'seek:spotify:track:outroA:192000',
    'play:spotify:track:dropB',
    'seek:spotify:track:dropB:105000',
  ]);

  // Clicking Hear mix again on the active pair stops the transition state immediately.
  assert.equal(previewTransition(from, to, { leadMs: 45, holdMs: 60 }), false);
  assert.equal(getTransitionPreviewState().active, false);
});

test('off-page seeds, pending drafts, stale Follow responses and queued swaps', async (t) => {
  const old = globalThis.Spicetify;
  const getMany = idb.getMany;
  const uri = (id) => 'spotify:track:' + id;
  const ids = ['a', 'b', 'c', 'd'];
  const info = { v: 6, key: 9, mode: 0, tempo: 124, source: 'audio-features' };
  const listeners = new Set<() => void>();
  const queue: string[] = [];
  let playing = 'outside';
  let resolveSlow;
  idb.getMany = async (ids) => {
    if (ids[0] === 'slow') await new Promise((resolve) => (resolveSlow = resolve));
    return ids.map((id) => ({ id, val: info }));
  };
  for (const id of ids) trackDb[id] = info;
  clearContextCache();
  clearBuilderSourceState();
  resetMemoryDraftsForTests();
  t.after(() => {
    act(() => closeDrawer());
    for (const id of [...ids, 'outside', 'slow']) delete trackDb[id];
    clearContextCache();
    resetMemoryDraftsForTests();
    globalThis.Spicetify = old;
    idb.getMany = getMany;
  });
  globalThis.Spicetify = {
    React,
    ReactDOM: { createRoot, createPortal },
    showNotification: () => {},
    Player: {
      get data() {
        return { item: { uri: uri(playing), name: playing } };
      },
      addEventListener: (_, cb) => listeners.add(cb),
      removeEventListener: (_, cb) => listeners.delete(cb),
    },
    Platform: {
      History: { location: { pathname: '/playlist/x' } },
      PlaylistAPI: {
        getContents: async () => ({ items: ids.map((id) => ({ uri: uri(id), name: id })) }),
      },
      PlayerAPI: { addToQueue: async (rows) => queue.push(...rows.map((r) => r.uri)) },
    },
    removeFromQueue: async (rows) => {
      for (const { uri } of rows) queue.splice(queue.indexOf(uri), 1);
    },
  };
  const click = async (key) =>
    act(async () => {
      document.querySelector<HTMLElement>('[data-crate-focus="' + key + '"]')!.click();
    });
  const trail = () =>
    Array.from(document.querySelectorAll<HTMLElement>('.crate-builder__trail-row')).map((t) =>
      t.dataset.crateFocus!.split(':').pop(),
    );
  await saveBuilderDraft({ anchorUri: uri('a'), pickedUris: [uri('a'), uri('b')], bias: 'steady' });
  await act(async () => {
    await openSetBuilder(uri('outside'));
  });
  assert.deepEqual(trail(), ['outside']);
  await click('bias:build');
  assert.deepEqual((await loadBuilderDraft())?.pickedUris, [uri('a'), uri('b')]);
  await click('follow-now-playing');
  for (const id of ['slow', 'a'])
    await act(async () => {
      playing = id;
      listeners.forEach((cb) => cb());
    });
  await act(async () => {
    resolveSlow();
  });
  assert.deepEqual(trail(), ['a']);
  await click('follow-now-playing');
  await click('add:' + uri('b'));
  await click('add:' + uri('c'));
  await click('swap:' + uri('b'));
  await click('add:' + uri('d'));
  assert.deepEqual(queue, [uri('d'), uri('c')]);
  await click('undo');
  assert.deepEqual(queue, [uri('b'), uri('c')]);
});

test('builder.tsx UI: multi-playlist crate pool persists across drawer closes, Follow Now Playing ignores previews, and keyboard/swap/filter controls work', async (t) => {
  resetMemoryDraftsForTests();
  clearContextCache();
  clearBuilderSourceState();
  clearPreviewPlaybackGuards();

  const songListeners = new Set<() => void>();
  let livePlayingUri = 'spotify:track:m1';

  const listItems = [
    {
      track: {
        uri: 'spotify:track:m1',
        name: 'Main 1',
        artists: [{ name: 'DJ M1' }],
        duration_ms: 240_000,
      },
    },
    {
      track: {
        uri: 'spotify:track:m2',
        name: 'Main 2',
        artists: [{ name: 'DJ M2' }],
        duration_ms: 252_000,
      },
    },
  ];
  const crateItems = [
    // m1 appears in both lists to verify deduplication in combined pools!
    {
      track: {
        uri: 'spotify:track:m1',
        name: 'Main 1',
        artists: [{ name: 'DJ M1' }],
        duration_ms: 240_000,
      },
    },
    {
      track: {
        uri: 'spotify:track:c1',
        name: 'Crate Peak',
        artists: [{ name: 'DJ C1' }],
        duration_ms: 310_000,
      },
    },
    {
      track: {
        uri: 'spotify:track:c2',
        name: 'Crate Tool',
        artists: [{ name: 'DJ C2' }],
        duration_ms: 215_000,
      },
    },
  ];

  let crateLoads = 0;

  (globalThis as any).Spicetify = {
    React,
    ReactDOM: { createRoot, createPortal },
    showNotification: () => {},
    Player: {
      get data() {
        return {
          item: { uri: livePlayingUri, name: 'Live Track', artists: [{ name: 'Live DJ' }] },
        };
      },
      playUri: async (uri: string) => {
        livePlayingUri = uri;
        songListeners.forEach((fn) => fn());
      },
      seek: () => {},
      getDuration: () => 240_000,
      addEventListener: (_type: string, fn: () => void) => songListeners.add(fn),
      removeEventListener: (_type: string, fn: () => void) => songListeners.delete(fn),
    },
    Platform: {
      History: { location: { pathname: '/playlist/pl-main' } },
      PlayerAPI: { addToQueue: async () => {} },
      RootlistAPI: {
        getContents: async () => ({
          items: [{ type: 'playlist', uri: 'spotify:playlist:techno', name: 'Peak Techno' }],
        }),
      },
      PlaylistAPI: {
        getContents: async (uri: string) => {
          if (uri === 'spotify:playlist:techno') {
            crateLoads += 1;
            return { items: crateItems, totalLength: crateItems.length };
          }
          return { items: listItems, totalLength: listItems.length };
        },
      },
    },
  };

  trackDb.m1 = {
    v: 3,
    source: 'audio-features',
    key: 9,
    mode: 0,
    tempo: 126,
    energy: 65,
    duration_ms: 240_000,
  }; // 8A
  trackDb.m2 = {
    v: 3,
    source: 'audio-features',
    key: 9,
    mode: 0,
    tempo: 127,
    energy: 75,
    duration_ms: 252_000,
  }; // 8A
  trackDb.c1 = {
    v: 3,
    source: 'audio-features',
    key: 4,
    mode: 0,
    tempo: 128,
    energy: 88,
    duration_ms: 310_000,
  }; // 9A
  trackDb.c2 = {
    v: 3,
    source: 'audio-features',
    key: 3,
    mode: 0,
    tempo: 145,
    energy: 50,
    duration_ms: 215_000,
  }; // 2A clash
  trackDb.livedeck = {
    v: 3,
    source: 'audio-features',
    key: 4,
    mode: 0,
    tempo: 128,
    energy: 82,
    duration_ms: 260_000,
  }; // 9A

  t.after(() => {
    act(() => {
      closeDrawer();
    });
    cancelTransitionPreview();
    clearContextCache();
    clearBuilderSourceState();
    clearPreviewPlaybackGuards();
    for (const id of ['m1', 'm2', 'c1', 'c2', 'livedeck']) delete trackDb[id];
  });

  const byKey = (key: string) =>
    Array.from(document.querySelectorAll<HTMLElement>('[data-crate-focus]')).find(
      (n) => n.dataset.crateFocus === key,
    );
  const addKeys = () =>
    Array.from(document.querySelectorAll<HTMLElement>('[data-crate-focus]'))
      .map((n) => n.dataset.crateFocus!)
      .filter((k) => k.startsWith('add:'));
  const trailUris = () =>
    Array.from(document.querySelectorAll<HTMLElement>('.crate-builder__trail-row')).map((n) =>
      n.dataset.crateFocus!.replace('row:', ''),
    );
  const settle = () =>
    act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });

  await act(async () => {
    await openSetBuilder('spotify:track:m1');
  });
  await settle();

  // 1. Multi-playlist crate pool (`+ Pool`): combines This list + Peak Techno without duplicates.
  await act(async () => {
    byKey('source')!.click();
    const opt = Array.from(document.querySelectorAll<HTMLElement>('.crate-dropdown__option')).find(
      (o) => o.dataset.value === 'spotify:playlist:techno',
    )!;
    opt.click();
  });
  assert.ok(byKey('source-combine'), '+ Pool button should render beside Load');
  await act(async () => {
    byKey('source-combine')!.click();
  });
  await settle();

  assert.equal(crateLoads, 1);
  assert.equal(addKeys().length, 3, 'm2 + c1 + c2 combined, duplicate m1 excluded');
  assert.match(document.querySelector('.crate-builder__pool-meta')?.textContent || '', /2 crates/);

  // Row badges display Energy (`E 88`), formatted Duration (`5:10`), and `N next` onward mixes.
  const bodyText = document.querySelector('.crate-builder__list-host')?.textContent || '';
  assert.match(bodyText, /E 88/);
  assert.match(bodyText, /5:10/);
  assert.match(bodyText, /\d+ next/);

  // Quick filter pill `Clean only` drops the 2A/145 BPM clash (`c2`).
  await act(async () => {
    byKey('filter:clean')!.click();
  });
  assert.ok(!addKeys().includes('add:spotify:track:c2'));
  assert.equal(addKeys().length, 2);
  await act(async () => {
    byKey('filter:reset')!.click();
  });
  assert.equal(addKeys().length, 3);

  // 2. Close and reopen Set Builder: combined crate pool stays warm with ZERO extra network loads!
  await act(async () => {
    closeDrawer();
  });
  await act(async () => {
    await openSetBuilder('spotify:track:m1');
  });
  await settle();
  assert.equal(crateLoads, 1, 'reopening drawer reuses cached multi-crate pool');
  assert.equal(addKeys().length, 3, 'combined pool suggestions active immediately on reopen');

  // 3. Follow Now Playing live co-pilot: ignores Diaton's own preview clicks, tracks real deck changes.
  await act(async () => {
    byKey('follow-now-playing')!.click();
  });
  assert.equal(byKey('follow-now-playing')!.getAttribute('aria-pressed'), 'true');

  // Auditioning c2 via previewTrack must NOT hijack the builder anchor to c2!
  await act(async () => {
    previewTrack('spotify:track:c2');
  });
  await settle();
  assert.deepEqual(trailUris(), ['spotify:track:m1'], 'audition preview must not hijack anchor');

  // Genuine external Spotify track change to `spotify:track:livedeck` updates co-pilot seed automatically!
  await act(async () => {
    livePlayingUri = 'spotify:track:livedeck';
    songListeners.forEach((fn) => fn());
  });
  await settle();
  assert.deepEqual(trailUris(), ['spotify:track:livedeck']);

  // Turn off Follow Now Playing, add m2 and c1, then reorder trail via Alt+ArrowUp and branch mid-set.
  await act(async () => {
    byKey('follow-now-playing')!.click();
    byKey('add:spotify:track:c1')!.click();
  });
  await settle();
  await act(async () => {
    byKey('add:spotify:track:m2')!.click();
  });
  await settle();
  assert.deepEqual(trailUris(), ['spotify:track:livedeck', 'spotify:track:c1', 'spotify:track:m2']);

  // Alt+ArrowUp on m2 moves it above c1!
  const rowM2 = byKey('row:spotify:track:m2')!;
  await act(async () => {
    rowM2.dispatchEvent(
      new win.KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, bubbles: true }) as any,
    );
  });
  assert.deepEqual(trailUris(), ['spotify:track:livedeck', 'spotify:track:m2', 'spotify:track:c1']);

  // Click row 1 (`livedeck`) to branch mid-set, then pick `m1` -> inserts at index 1!
  await act(async () => {
    byKey('row:spotify:track:livedeck')!.click();
  });
  assert.ok(byKey('branch-clear'), 'Jump to end button appears while branching mid-set');
  await act(async () => {
    byKey('add:spotify:track:m1')!.click();
  });
  await settle();
  assert.deepEqual(trailUris(), [
    'spotify:track:livedeck',
    'spotify:track:m1',
    'spotify:track:m2',
    'spotify:track:c1',
  ]);
});
