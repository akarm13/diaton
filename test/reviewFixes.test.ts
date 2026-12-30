import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';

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
const { clearTrackManualOverride, idb, setTrackManualOverride, trackDb } =
  await import('../src/data/trackCache.ts');
const { ensureHelperReady, forgetHelperReady, safeTidalCandidateUrl } =
  await import('../src/download/menu.ts');
const { ExportMenuButton, TrackCoverThumb, useDrawerLibraryStatus } =
  await import('../src/setbuilder/drawerParts.tsx');
const { exportRekordboxXML } = await import('../src/setbuilder/export.ts');
const { resolveExportData } = await import('../src/setbuilder/spotifyActions.ts');
const { deleteJob, listJobs, retryJob } = await import('../src/spotify/bridge.ts');
const { clearContextCache, loadContextTracks } = await import('../src/spotify/contextTracks.ts');
const { getLatestReorderEntry } = await import('../src/spotify/playlistReorder.ts');
const { PARTIAL_RETRY_MS } = await import('../src/spotify/metadata.ts');
const { addInfoToTrack, effectiveColumnWidth, resetColumnState, setQueueTrackInfo } =
  await import('../src/tracklist/column.ts');
const { clearFilter, disposeKeyFilter, getActiveFilter, initKeyFilter, setFilter } =
  await import('../src/tracklist/filter.ts');
const { initTransitionRecorder, isRecorderPlatformSupported } =
  await import('../src/transition/recorder.ts');

function installDomEnv(t: any, spicetifyOverrides: any = {}) {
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
    MutationObserver: globalThis.MutationObserver,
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
    MutationObserver: win.MutationObserver,
    IS_REACT_ACT_ENVIRONMENT: true,
    Spicetify: {
      React,
      ReactDOM: { createRoot, createPortal },
      showNotification: () => {},
      ...spicetifyOverrides,
    },
  });

  t.after(() => {
    disposeKeyFilter();
    clearFilter();
    clearContextCache();
    resetColumnState();
    forgetHelperReady();
    Object.assign(globalThis, prev);
    for (const k of Object.keys(CONFIG)) delete (CONFIG as any)[k];
    Object.assign(CONFIG, DEFAULTS, prevCfg);
  });

  return { win, document: win.document };
}

test('safeTidalCandidateUrl blocks javascript: and non-Tidal URLs, falling back to candidate id', () => {
  assert.equal(
    safeTidalCandidateUrl({ id: 42, url: 'https://tidal.com/track/42' }),
    'https://tidal.com/track/42',
  );
  assert.equal(
    safeTidalCandidateUrl({ id: 42, url: 'https://listen.tidal.com/track/42' }),
    'https://listen.tidal.com/track/42',
  );
  assert.equal(
    safeTidalCandidateUrl({ id: 42, url: 'javascript:alert(1)' }),
    'https://tidal.com/track/42',
  );
  assert.equal(
    safeTidalCandidateUrl({ id: 42, url: 'http://tidal.com/track/42' }),
    'https://tidal.com/track/42',
  );
  assert.equal(
    safeTidalCandidateUrl({ id: 42, url: 'https://evil-tidal.com/track/42' }),
    'https://tidal.com/track/42',
  );
  assert.equal(safeTidalCandidateUrl({ url: 'javascript:alert(1)' }), '');
});

test('bodyless bridge GET/DELETE/POST requests omit Content-Type: application/json', async (t) => {
  const prevFetch = globalThis.fetch;
  const seenHeaders: Array<{ url: string; method: string; contentType: string | undefined }> = [];
  t.after(() => {
    globalThis.fetch = prevFetch;
  });

  globalThis.fetch = (async (url: any, init: any) => {
    seenHeaders.push({
      url: String(url),
      method: init?.method || 'GET',
      contentType: init?.headers?.['Content-Type'],
    });
    return { ok: true, status: 200, json: async () => ({ jobs: [], deleted: true }) };
  }) as any;

  await listJobs({ limit: 50 });
  await deleteJob('a'.repeat(32));
  await retryJob('a'.repeat(32));

  assert.equal(seenHeaders.length, 3);
  for (const call of seenHeaders) {
    assert.equal(
      call.contentType,
      undefined,
      `${call.method} ${call.url} must not send Content-Type`,
    );
  }
});

test('ensureHelperReady invalidates its cache when endpoint or token changes', async (t) => {
  const prevCfg = { ...CONFIG };
  t.after(() => {
    forgetHelperReady();
    Object.assign(CONFIG, DEFAULTS, prevCfg);
  });

  forgetHelperReady();
  let calls = 0;
  const statusFn = async () => {
    calls += 1;
    return { ready: true, local: true, outdated: false, steps: [] };
  };

  CONFIG.endpoint = '';
  CONFIG.token = '';
  await ensureHelperReady({ statusFn, now: () => 1_000_000 });
  await ensureHelperReady({ statusFn, now: () => 1_005_000 });
  assert.equal(calls, 1, 'cached within 60s when config unchanged');

  CONFIG.endpoint = 'https://bridge.example.ts.net:8446';
  CONFIG.token = 'tok-new';
  await ensureHelperReady({ statusFn, now: () => 1_006_000 });
  assert.equal(calls, 2, 'endpoint/token change must invalidate cached readiness');
});

test('resolveExportData merges Gemini profiles and Rekordbox metadata into exportRekordboxXML', async (t) => {
  const prevFetch = globalThis.fetch;
  const prevCfg = { ...CONFIG };
  t.after(() => {
    globalThis.fetch = prevFetch;
    Object.assign(CONFIG, DEFAULTS, prevCfg);
  });
  CONFIG.endpoint = '';
  CONFIG.token = '';

  globalThis.fetch = (async (input: any) => {
    const url = String(input);
    if (url.includes('/jobs')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          jobs: [
            {
              status: 'downloaded',
              saved_locally: true,
              url: 'https://open.spotify.com/track/t1',
              file: '/Users/dj/Music/Diaton/Track1.flac',
              profile: {
                subgenre: 'tech_house',
                set_role: 'peak_time',
                club_energy_stars: 5,
                my_tags: ['#PeakTime', '#CleanIntro'],
              },
            },
          ],
        }),
      };
    }
    if (url.endsWith('/rekordbox/match')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          matches: {
            t2: {
              path: '/Users/dj/Rekordbox/Track2.aiff',
              genre: 'Melodic Techno',
              rating: 4,
              comments: '2A #Afterhours #Dark',
            },
          },
        }),
      };
    }
    throw new Error(`Unexpected fetch: ${url}`);
  }) as any;

  const tracks = [
    {
      id: 't1',
      uri: 'spotify:track:t1',
      title: 'Track 1',
      artist: 'DJ One',
      tempo: 128,
      camelot: '8A',
      key: 9,
      mode: 0,
    },
    {
      id: 't2',
      uri: 'spotify:track:t2',
      title: 'Track 2',
      artist: 'DJ Two',
      tempo: 126,
      camelot: '2A',
      key: 3,
      mode: 0,
    },
  ];

  const { locations, profiles } = await resolveExportData(tracks);
  const xml = exportRekordboxXML(tracks, { playlistName: 'Club Night', locations, profiles });

  assert.match(xml, /Genre="tech_house"/);
  assert.match(xml, /Grouping="peak_time"/);
  assert.match(xml, /Rating="255"/);
  assert.match(xml, /#PeakTime #CleanIntro/);
  assert.match(xml, /Genre="Melodic Techno"/);
  assert.match(xml, /Rating="204"/);
  assert.match(xml, /#Afterhours #Dark/);
  assert.match(xml, /Location="file:\/\/localhost\/Users\/dj\/Rekordbox\/Track2\.aiff"/);
});

test('manual Key/BPM override updates cached contextTracks immediately', async (t) => {
  installDomEnv(t, {
    Platform: {
      History: { location: { pathname: '/playlist/pl-override' } },
      PlaylistAPI: {
        getContents: async () => ({
          totalLength: 1,
          items: [
            {
              track: {
                uri: 'spotify:track:ovr1',
                name: 'Override Test',
                artists: [{ name: 'DJ Test' }],
                album: { name: 'Single' },
                duration_ms: 210_000,
              },
            },
          ],
        }),
      },
    },
  });

  trackDb.ovr1 = {
    v: 6,
    source: 'audio-features',
    key: 9,
    mode: 0,
    tempo: 124,
  };
  t.after(() => {
    delete trackDb.ovr1;
  });

  const before = await loadContextTracks();
  assert.equal(before[0].info.tempo, 124);
  assert.equal(before[0].info.key, 9);

  await setTrackManualOverride('ovr1', { key: 2, mode: 1, tempo: 132 });
  const afterEdit = await loadContextTracks();
  assert.equal(afterEdit[0].info.tempo, 132);
  assert.equal(afterEdit[0].info.key, 2);
  assert.equal(afterEdit[0].info.mode, 1);

  await clearTrackManualOverride('ovr1');
  const afterReset = await loadContextTracks();
  assert.equal(afterReset[0].info.tempo, 124);
  assert.equal(afterReset[0].info.key, 9);
});

test('getLatestReorderEntry recovers a crashed in-progress journal entry as interrupted', async (t) => {
  const prevGetMeta = idb.getMeta;
  t.after(() => {
    idb.getMeta = prevGetMeta;
  });

  idb.getMeta = async () => ({
    entries: [
      {
        id: 'crash-1',
        status: 'in-progress',
        originalItems: [{ uid: 'u1', uri: 'spotify:track:a' }],
        initialSnapshotId: 'snap1',
        finalSnapshotId: null,
        at: Date.now(),
      },
    ],
  });

  const entry = await getLatestReorderEntry('spotify:playlist:crashed');
  assert.ok(entry);
  assert.equal(entry.id, 'crash-1');
  assert.equal(entry.status, 'interrupted');
});

test('column.ts preserves mixingHidesBpm across recommendations and retries partial records after PARTIAL_RETRY_MS', (t) => {
  const { document } = installDomEnv(t);
  CONFIG.hideWithMixing = true;
  CONFIG.bpm = true;
  CONFIG.key = true;
  CONFIG.camelot = true;
  CONFIG.recommendations = true;

  // Main playlist tracklist with native Spotify BPM column.
  const main = document.createElement('main');
  const list = document.createElement('div');
  list.className = 'main-trackList-indexable';
  const header = document.createElement('div');
  header.setAttribute('role', 'row');
  const bpmCol = document.createElement('div');
  bpmCol.setAttribute('role', 'columnheader');
  bpmCol.textContent = 'BPM';
  header.appendChild(bpmCol);
  list.appendChild(header);

  const mainRow = document.createElement('div');
  mainRow.setAttribute('role', 'row');
  const link1 = document.createElement('a');
  link1.href = '/track/partial1';
  mainRow.appendChild(link1);
  list.appendChild(mainRow);
  main.appendChild(list);

  // Separate recommendations section.
  const recSection = document.createElement('div');
  recSection.setAttribute('data-testid', 'recommended-track');
  const recRow = document.createElement('div');
  recRow.setAttribute('role', 'row');
  const link2 = document.createElement('a');
  link2.href = '/track/rec1';
  recRow.appendChild(link2);
  recSection.appendChild(recRow);
  document.body.append(main, recSection);

  const queuedIds: string[] = [];
  setQueueTrackInfo((id) => queuedIds.push(id));

  trackDb.partial1 = {
    v: 6,
    source: 'audio-attributes-v2',
    partial: true,
    fetchedAt: Date.now() - PARTIAL_RETRY_MS - 1000,
    key: 9,
    mode: 0,
    tempo: 126,
  };
  trackDb.rec1 = { v: 6, source: 'audio-features', key: 4, mode: 0, tempo: 128 };
  t.after(() => {
    delete trackDb.partial1;
    delete trackDb.rec1;
    setQueueTrackInfo(() => {});
  });

  addInfoToTrack(mainRow, false, {
    syncGrid: false,
    mixing: true,
    trackUri: 'spotify:track:partial1',
  });
  const widthBeforeRec = effectiveColumnWidth(140);
  assert.ok(widthBeforeRec < 140, 'native mixing view caps column width');

  // Rendering a recommendation row must NOT clobber mixingHidesBpm for the main playlist!
  addInfoToTrack(recRow, true, { syncGrid: false, mixing: false, trackUri: 'spotify:track:rec1' });
  assert.equal(
    effectiveColumnWidth(140),
    widthBeforeRec,
    'recommendation row must not clobber mixingHidesBpm',
  );

  // Partial track upgrade queued once immediately, suppressed within PARTIAL_RETRY_MS, retried after.
  assert.deepEqual(queuedIds, ['partial1']);
  addInfoToTrack(mainRow, false, {
    syncGrid: false,
    mixing: true,
    trackUri: 'spotify:track:partial1',
  });
  assert.deepEqual(queuedIds, ['partial1']);

  const origNow = Date.now;
  try {
    Date.now = () => origNow() + PARTIAL_RETRY_MS + 5000;
    addInfoToTrack(mainRow, false, {
      syncGrid: false,
      mixing: true,
      trackUri: 'spotify:track:partial1',
    });
    assert.deepEqual(queuedIds, ['partial1', 'partial1']);
  } finally {
    Date.now = origNow;
  }
});

test('TrackCoverThumb resets failed error state when cover prop changes to a new URL', async (t) => {
  const { document } = installDomEnv(t);
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);

  await act(async () => {
    root.render(React.createElement(TrackCoverThumb, { cover: 'https://i.scdn.co/image/bad' }));
  });
  const img1 = host.querySelector('img.crate-cover') as HTMLImageElement;
  assert.ok(img1);

  await act(async () => {
    img1.dispatchEvent(new Event('error'));
  });
  assert.ok(host.querySelector('.crate-cover--fallback'), 'fallback renders after image error');

  await act(async () => {
    root.render(React.createElement(TrackCoverThumb, { cover: 'https://i.scdn.co/image/good' }));
  });
  const img2 = host.querySelector('img.crate-cover') as HTMLImageElement;
  assert.ok(img2, 'new valid cover URL clears stale failed state');
  assert.equal(img2.src, 'https://i.scdn.co/image/good');

  await act(async () => {
    root.unmount();
  });
});

test('ExportMenuButton supports ArrowDown/ArrowUp/Escape keyboard navigation and filter.ts yields Escape to it', async (t) => {
  const { document, win } = installDomEnv(t);
  initKeyFilter();
  setFilter('8A');

  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  const tracks = [
    { id: 't1', uri: 'spotify:track:t1', title: 'Track', artist: 'DJ', tempo: 126, camelot: '8A' },
  ];

  await act(async () => {
    root.render(
      React.createElement(ExportMenuButton, { tracks, setName: 'Test Set', bridgeReady: false }),
    );
  });

  const trigger = host.querySelector('[data-crate-focus="export-menu"]') as HTMLButtonElement;
  assert.ok(trigger);

  await act(async () => {
    trigger.dispatchEvent(
      new win.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }) as any,
    );
  });
  const menu = host.querySelector('.crate-export-menu') as HTMLElement;
  assert.equal(menu.hidden, false, 'ArrowDown opens export menu');

  // Escape closes the export menu without clearing the active key filter underneath!
  await act(async () => {
    document.dispatchEvent(
      new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }) as any,
    );
  });
  assert.equal(menu.hidden, true);
  assert.equal(getActiveFilter(), '8A', 'filter stays active while closing open Export menu');

  // Second Escape with no blocking overlay clears the filter.
  document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }) as any);
  assert.equal(getActiveFilter(), null);

  await act(async () => {
    root.unmount();
  });
});

test('isRecorderPlatformSupported skips macOS/Linux and initTransitionRecorder returns no-op on macOS', (t) => {
  assert.equal(isRecorderPlatformSupported({ platform: 'MacIntel' }), false);
  assert.equal(isRecorderPlatformSupported({ platform: 'Linux x86_64' }), false);
  assert.equal(isRecorderPlatformSupported({ platform: 'Win32' }), true);
  assert.equal(isRecorderPlatformSupported({ userAgentData: { platform: 'Windows' } }), true);

  const { document } = installDomEnv(t);
  let observerCreated = false;
  const PrevMO = globalThis.MutationObserver;
  globalThis.MutationObserver = class {
    constructor() {
      observerCreated = true;
    }
    observe() {}
    disconnect() {}
  } as any;
  const prevNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { platform: 'MacIntel' },
  });
  t.after(() => {
    globalThis.MutationObserver = PrevMO;
    if (prevNav) Object.defineProperty(globalThis, 'navigator', prevNav);
  });

  const dispose = initTransitionRecorder();
  assert.equal(observerCreated, false, 'must not attach MutationObserver on macOS');
  assert.ok(document);
  dispose();
});

test('useDrawerLibraryStatus does not refetch on reorder or subset filter', async (t) => {
  const { document } = installDomEnv(t);
  let jobsFetches = 0;
  let rbFetches = 0;

  globalThis.fetch = (async (input: any) => {
    const url = String(input);
    if (url.endsWith('/health')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, version: '2.3.2', decisions_available: false }),
      };
    }
    if (url.includes('/jobs')) {
      jobsFetches += 1;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          jobs: [
            {
              status: 'downloaded',
              saved_locally: true,
              url: 'https://open.spotify.com/track/a1',
              file: '/m/a1.flac',
            },
          ],
        }),
      };
    }
    if (url.endsWith('/rekordbox/match')) {
      rbFetches += 1;
      return { ok: true, status: 200, json: async () => ({ matches: {} }) };
    }
    throw new Error(`Unexpected fetch: ${url}`);
  }) as any;

  const ac = new AbortController();
  t.after(() => ac.abort());

  function Harness({ tracks }: { tracks: any[] }) {
    const { ownedLocations } = useDrawerLibraryStatus(tracks, ac.signal, false);
    return React.createElement('div', { 'data-owned': ownedLocations.size });
  }

  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);

  const tA = { id: 'a1', uri: 'spotify:track:a1', title: 'A', artist: 'DJ' };
  const tB = { id: 'b2', uri: 'spotify:track:b2', title: 'B', artist: 'DJ' };

  await act(async () => {
    root.render(React.createElement(Harness, { tracks: [tA, tB] }));
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 15));
  });
  assert.equal(jobsFetches, 1);
  assert.equal(rbFetches, 1);
  assert.equal(host.firstElementChild?.getAttribute('data-owned'), '1');

  // Reorder tracks -> zero new bridge requests.
  await act(async () => {
    root.render(React.createElement(Harness, { tracks: [tB, tA] }));
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 250));
  });
  assert.equal(jobsFetches, 1, 'reordering tracks must not refetch /jobs');
  assert.equal(rbFetches, 1, 'reordering tracks must not refetch /rekordbox/match');

  // Filter down to a subset of already-checked tracks -> zero new bridge requests.
  await act(async () => {
    root.render(React.createElement(Harness, { tracks: [tA] }));
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 250));
  });
  assert.equal(jobsFetches, 1, 'filtering to an already-checked subset must not refetch /jobs');
  assert.equal(rbFetches, 1);

  await act(async () => {
    root.unmount();
  });
});

test('idb.preload uses bounded openCursor when available instead of unbounded getAll', async (t) => {
  const prevDb = idb.db;
  const prevInit = idb.initPromise;
  const prevIdb = (globalThis as any).indexedDB;
  let getAllCalled = false;
  let cursorSteps = 0;

  (globalThis as any).indexedDB = {};

  const entries = [
    { id: 'cur1', val: { v: 6, source: 'audio-features', key: 1, mode: 1, tempo: 125 } },
    { id: 'cur2', val: { v: 6, source: 'audio-features', key: 2, mode: 0, tempo: 128 } },
  ];

  idb.db = {
    objectStoreNames: { contains: (name: string) => name === 'tracks' },
    transaction: () => ({
      onabort: null,
      objectStore: () => ({
        getAll: () => {
          getAllCalled = true;
          throw new Error('getAll should not be called when openCursor exists');
        },
        openCursor: () => {
          const req: any = { result: null, onsuccess: null, onerror: null };
          let idx = 0;
          const step = () => {
            queueMicrotask(() => {
              if (idx < entries.length) {
                cursorSteps += 1;
                const val = entries[idx++];
                req.result = { value: val, continue: step };
              } else {
                req.result = null;
              }
              req.onsuccess?.({ target: req });
            });
          };
          step();
          return req;
        },
      }),
    }),
  } as any;
  idb.initPromise = Promise.resolve();

  t.after(() => {
    idb.db = prevDb;
    idb.initPromise = prevInit;
    (globalThis as any).indexedDB = prevIdb;
    delete trackDb.cur1;
    delete trackDb.cur2;
  });

  const loaded = await idb.preload();
  assert.equal(getAllCalled, false);
  assert.equal(cursorSteps, 2);
  assert.equal(loaded, 2);
  assert.equal(trackDb.cur1?.tempo, 125);
  assert.equal(trackDb.cur2?.tempo, 128);
});
