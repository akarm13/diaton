import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { mockMix } from './mockMix.ts';

const bootWin = new Window({ url: 'https://xpui.app.spotify.com/' });
const prevBootWin = globalThis.window;
const prevBootDoc = globalThis.document;
globalThis.window = bootWin as any;
globalThis.document = bootWin.document as any;
const React = await import('react');
const { act } = React;
const { createPortal } = await import('react-dom');
const { createRoot } = await import('react-dom/client');
globalThis.window = prevBootWin;
globalThis.document = prevBootDoc;

const { CONFIG, DEFAULTS } = await import('../src/config.ts');
const { trackDb } = await import('../src/data/trackCache.ts');
const {
  computeBatchProgress,
  disposeDownloadProgress,
  enqueueDownloadBatch,
  formatDownloadBytes,
  getDownloadProgress,
} = await import('../src/download/progress.ts');
const { clearBuilderSourceState, openSetBuilder } = await import('../src/setbuilder/builder.tsx');
const { closeDrawer } = await import('../src/setbuilder/drawer.ts');
const { openSetPlanner } = await import('../src/setbuilder/setlist.tsx');
const { clearContextCache } = await import('../src/spotify/contextTracks.ts');
const { cancelTransitionPreview, clearPreviewPlaybackGuards, getTransitionPreviewState } =
  await import('../src/setbuilder/spotifyActions.ts');

function installReactEnv(t: any, spicetifyOverrides: any = {}) {
  const prev = {
    document: globalThis.document,
    window: globalThis.window,
    HTMLElement: globalThis.HTMLElement,
    HTMLInputElement: globalThis.HTMLInputElement,
    HTMLButtonElement: globalThis.HTMLButtonElement,
    Element: globalThis.Element,
    Node: globalThis.Node,
    Event: globalThis.Event,
    CustomEvent: globalThis.CustomEvent,
    MouseEvent: globalThis.MouseEvent,
    KeyboardEvent: globalThis.KeyboardEvent,
    FocusEvent: globalThis.FocusEvent,
    Spicetify: (globalThis as any).Spicetify,
    fetch: globalThis.fetch,
    IS_REACT_ACT_ENVIRONMENT: (globalThis as any).IS_REACT_ACT_ENVIRONMENT,
  };
  const prevCfg = { ...CONFIG };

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
    Spicetify: {
      React,
      ReactDOM: { createRoot, createPortal },
      showNotification: () => {},
      ...spicetifyOverrides,
    },
  });

  t.after(() => {
    act(() => {
      closeDrawer();
    });
    cancelTransitionPreview();
    clearPreviewPlaybackGuards();
    disposeDownloadProgress();
    clearContextCache();
    clearBuilderSourceState();
    Object.assign(globalThis, prev);
    for (const k of Object.keys(CONFIG)) delete (CONFIG as any)[k];
    Object.assign(CONFIG, DEFAULTS, prevCfg);
  });

  return { win, document: win.document };
}

test('live download progress renders determinate progress bar, MB readout, batch percentage, and active tracklist highlight', async (t) => {
  const { document } = installReactEnv(t);

  assert.equal(formatDownloadBytes(15_728_640, 31_457_280), '15.0 / 30.0 MB');
  assert.equal(formatDownloadBytes(5_242_880, null), '5.0 MB');
  assert.equal(formatDownloadBytes(0, 100), '');
  assert.equal(computeBatchProgress({ active: true, done: 1, total: 2, progress: 50 }), 75);

  const trackRow = document.createElement('div');
  trackRow.dataset.crateUri = 'spotify:track:dlrow1';
  document.body.appendChild(trackRow);

  let releaseFirst!: () => void;
  let updateProgress!: (info: any) => void;

  const batchPromise = enqueueDownloadBatch(
    [
      { uri: 'spotify:track:dlrow1', metadata: { title: 'Laser Beam', artist: 'Ray Volpe' } },
      { uri: 'spotify:track:dlrow2', metadata: { title: 'Afterglow', artist: 'Wilkinson' } },
    ],
    {
      runner: async (item, ctx) => {
        ctx.setStage('Downloading');
        if (item.uri === 'spotify:track:dlrow1') {
          updateProgress = (info) => ctx.setJobProgress?.(info);
          await new Promise<void>((r) => {
            releaseFirst = r;
          });
        }
        return 'saved';
      },
    },
  );

  await new Promise((r) => setTimeout(r, 5));

  const pill = document.querySelector('.crate-dl-pill') as HTMLElement;
  assert.ok(pill && !pill.hidden);
  const bar = pill.querySelector('.crate-dl-bar') as HTMLElement;
  assert.ok(bar);
  assert.equal(bar.classList.contains('crate-dl-bar--indeterminate'), true);
  assert.equal(trackRow.classList.contains('crate-row-downloading'), true);

  updateProgress({
    substage: 'Downloading',
    progress: 60,
    bytesDone: 18_874_368,
    bytesTotal: 31_457_280,
  });

  const snap = getDownloadProgress();
  assert.equal(snap.progress, 60);
  assert.equal(snap.batchProgress, 30);
  assert.equal(bar.classList.contains('crate-dl-bar--indeterminate'), false);
  assert.equal(bar.getAttribute('aria-valuenow'), '30');
  assert.match(pill.querySelector('.crate-dl-pill__counts')?.textContent || '', /60%/);
  assert.match(
    pill.querySelector('.crate-dl-pill__detail')?.textContent || '',
    /\(18\.0 \/ 30\.0 MB\) · Laser Beam — Ray Volpe/,
  );

  releaseFirst();
  const res = await batchPromise;
  assert.equal(res.saved, 2);
  assert.equal(trackRow.classList.contains('crate-row-downloading'), false);
});

test('Set Builder and Set Planner render 36x36 cover art, On disk badges, Download missing, Smart rank gating, and Hear mix seams', async (t) => {
  const downloadedCalls: string[][] = [];
  const playedUris: string[] = [];
  const mix = mockMix();

  const playlistItems = [
    {
      track: {
        uri: 'spotify:track:v23a',
        name: 'Opener Track',
        artists: [{ name: 'DJ One' }],
        album: { name: 'EP 1', images: [{ url: 'https://i.scdn.co/image/art1', width: 64 }] },
        duration_ms: 240_000,
      },
    },
    {
      track: {
        uri: 'spotify:track:v23b',
        name: 'Missing Track',
        artists: [{ name: 'DJ Two' }],
        album: { name: 'EP 2', images: [{ url: 'spotify:image:art2', width: 64 }] },
        duration_ms: 250_000,
      },
    },
  ];

  let decisionsFlag = false;
  const { document } = installReactEnv(t, {
    PopupModal: { display: () => {}, hide: () => {} },
    Player: {
      playUri: async (uri: string) => {
        playedUris.push(uri);
      },
      seek: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
    },
    Platform: {
      History: { location: { pathname: '/playlist/pl-v230' } },
      PlaylistMixingAPI: mix.api,
      PlayerAPI: { addToQueue: async () => {} },
      PlaylistAPI: {
        getContents: async () => ({
          totalLength: playlistItems.length,
          items: playlistItems,
        }),
      },
    },
  });

  trackDb.v23a = { v: 3, source: 'audio-features', key: 9, mode: 0, tempo: 126, energy: 65 };
  trackDb.v23b = { v: 3, source: 'audio-features', key: 4, mode: 0, tempo: 127, energy: 72 };
  t.after(() => {
    delete trackDb.v23a;
    delete trackDb.v23b;
  });

  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input);
    if (url.endsWith('/health')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          version: '2.3.2',
          tiddl_available: true,
          ffmpeg_available: true,
          rekordbox_available: true,
          decisions_available: decisionsFlag,
          recorder_available: false,
        }),
      };
    }
    if (url.endsWith('/jobs/jnew1')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 'jnew1',
          status: 'downloaded',
          saved_locally: true,
          file: '/Users/dj/Music/Diaton/DJ Two - Missing Track [2].flac',
        }),
      };
    }
    if (url.includes('/jobs') && (!init?.method || init.method === 'GET')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          jobs: [
            {
              id: 'j-owned',
              status: 'downloaded',
              saved_locally: true,
              url: 'https://open.spotify.com/track/v23a',
              file: '/Users/dj/Music/Diaton/DJ One - Opener Track [1].flac',
            },
          ],
        }),
      };
    }
    if (url.endsWith('/rekordbox/match')) {
      return { ok: true, status: 200, json: async () => ({ matches: {} }) };
    }
    if (init?.method === 'POST' && url.endsWith('/jobs')) {
      const parsed = JSON.parse(init.body);
      downloadedCalls.push([parsed.url]);
      return { ok: true, status: 202, json: async () => ({ id: 'jnew1', status: 'queued' }) };
    }
    throw new Error(`Unexpected fetch: ${url}`);
  }) as any;

  const byKey = (key: string) =>
    Array.from(document.querySelectorAll<HTMLElement>('[data-crate-focus]')).find(
      (n) => n.dataset.crateFocus === key,
    ) as any;
  const settle = () =>
    act(async () => {
      await new Promise((r) => setTimeout(r, 15));
    });

  // 1. Set Builder with decisions_available = false: hides Smart rank, shows 36x36 cover art & On disk badge.
  await act(async () => {
    await openSetBuilder('spotify:track:v23a');
  });
  await settle();

  assert.equal(byKey('smart-rank'), undefined, 'Smart rank hidden when GEMINI_API_KEY unset');
  const covers = Array.from(document.querySelectorAll<HTMLImageElement>('img.crate-cover'));
  assert.equal(covers.length, 2);
  assert.equal(covers[0].src, 'https://i.scdn.co/image/art1');
  assert.equal(covers[1].src, 'https://i.scdn.co/image/art2');
  assert.equal(document.querySelectorAll('.crate-owned-badge').length, 1);

  // Add second track to set -> 1 owned + 1 missing -> button reads "Download 1 missing (FLAC)"!
  await act(async () => {
    byKey('add:spotify:track:v23b').click();
  });
  await settle();
  const dlBtn = byKey('download') as HTMLButtonElement;
  assert.equal(dlBtn.textContent, 'Download 1 missing (FLAC)');

  // Clicking Download only enqueues the 1 missing track (`v23b`), skipping `v23a`!
  await act(async () => {
    dlBtn.click();
  });
  await settle();
  assert.deepEqual(downloadedCalls, [['https://open.spotify.com/track/v23b']]);

  await act(async () => {
    closeDrawer();
  });

  // 2. When decisions_available = true, Smart rank button renders!
  decisionsFlag = true;
  await act(async () => {
    await openSetBuilder('spotify:track:v23a');
  });
  await settle();
  assert.ok(byKey('smart-rank'), 'Smart rank visible when decisions_available is true');
  await act(async () => {
    closeDrawer();
  });

  // 3. Set Planner renders cover art, On disk badge, compact Export menu, and 1-click Hear mix seam button.
  await act(async () => {
    await openSetPlanner([]);
  });
  await settle();
  assert.equal(document.querySelectorAll('img.crate-cover').length, 2);
  assert.equal(document.querySelectorAll('.crate-owned-badge').length, 1);
  assert.equal((byKey('download') as HTMLButtonElement).textContent, 'Download 1 missing (FLAC)');
  assert.ok(byKey('export-menu'), 'compact Export menu button rendered');

  const seamMixBtn = byKey('seam-mix:1') as HTMLButtonElement;
  assert.ok(seamMixBtn, 'Set Planner seam renders 1-click Hear mix button');
  await act(async () => {
    seamMixBtn.click();
  });
  assert.equal(getTransitionPreviewState().active, true);
  assert.equal(getTransitionPreviewState().phase, 'beatmatched');
  assert.deepEqual(playedUris, []);
  const order = Array.from(
    document.querySelectorAll<HTMLElement>('[data-crate-focus^="row:"]'),
  ).map((row) => row.dataset.crateFocus!.slice(4));
  assert.deepEqual([mix.events[0].a, mix.events[0].b], order);
  await act(async () => closeDrawer());
  assert.equal(mix.events[1], 'cleanup');
  assert.equal(mix.listeners.size, 0);
});
