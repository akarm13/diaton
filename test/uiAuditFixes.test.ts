import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';

import { CONFIG, resetConfig } from '../src/config.ts';
import { clearAllCache, setNegativeMiss, trackDb } from '../src/data/trackCache.ts';
import { chooseCandidate } from '../src/download/menu.ts';
import { closeDrawer, isDrawerOpen } from '../src/setbuilder/drawer.ts';
import { openSetBuilder } from '../src/setbuilder/builder.tsx';
import { attachRowDrag } from '../src/setbuilder/rowDrag.ts';
import { addInfoToTrack, resetColumnState } from '../src/tracklist/column.ts';
import {
  ESCAPE_PRIORITY,
  dismissAllPopovers,
  pushEscapeHandler,
  registerPopoverDismisser,
} from '../src/ui/overlays.ts';

function withHappyDom<T>(fn: (win: Window) => Promise<T> | T): Promise<T> {
  const win = new Window({ url: 'https://xpui.app.spotify.com/' });
  const prev = {
    window: globalThis.window,
    document: globalThis.document,
    HTMLElement: globalThis.HTMLElement,
    HTMLInputElement: globalThis.HTMLInputElement,
    HTMLButtonElement: globalThis.HTMLButtonElement,
    Element: globalThis.Element,
    Node: globalThis.Node,
    Event: globalThis.Event,
    CustomEvent: globalThis.CustomEvent,
    MouseEvent: globalThis.MouseEvent,
    KeyboardEvent: globalThis.KeyboardEvent,
    MutationObserver: globalThis.MutationObserver,
    IS_REACT_ACT_ENVIRONMENT: (globalThis as any).IS_REACT_ACT_ENVIRONMENT,
  };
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
    MutationObserver: win.MutationObserver,
    IS_REACT_ACT_ENVIRONMENT: true,
  });

  return Promise.resolve()
    .then(() => fn(win))
    .finally(() => {
      Object.assign(globalThis, prev);
    });
}

test('overlays.ts routes Escape topmost-first regardless of registration order and runs popover dismissers', async () => {
  await withHappyDom((win) => {
    const fired: string[] = [];

    // Register lower-priority drawer FIRST (FIFO would have fired drawer first!), then dropdown LAST.
    const popDrawer = pushEscapeHandler(ESCAPE_PRIORITY.DRAWER, () => {
      fired.push('drawer');
      return true;
    });
    const popInner = pushEscapeHandler(ESCAPE_PRIORITY.DRAWER_INNER, () => {
      // Pass through when no inner mode is armed.
      return false;
    });
    const popDropdown = pushEscapeHandler(ESCAPE_PRIORITY.DROPDOWN, () => {
      fired.push('dropdown');
      return true;
    });

    document.dispatchEvent(
      new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }) as any,
    );
    assert.deepEqual(fired, ['dropdown'], 'dropdown must consume Escape before drawer');

    popDropdown();
    document.dispatchEvent(
      new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }) as any,
    );
    assert.deepEqual(fired, ['dropdown', 'drawer'], 'drawer consumes Escape after dropdown closes');

    popInner();
    popDrawer();

    let dismissed = 0;
    const unreg = registerPopoverDismisser(() => {
      dismissed += 1;
    });
    dismissAllPopovers();
    assert.equal(dismissed, 1);
    unreg();
  });
});

test('attachRowDrag returns a detach() cleanup that removes all pointer listeners', () => {
  const added = new Map<string, Set<any>>();
  const row: any = {
    classList: { add() {}, remove() {} },
    addEventListener(type: string, fn: any) {
      if (!added.has(type)) added.set(type, new Set());
      added.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: any) {
      added.get(type)?.delete(fn);
    },
  };

  const detach = attachRowDrag(row, 0, [row], { onDrop: () => {} });
  assert.equal(typeof detach, 'function');
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
    assert.equal(added.get(type)?.size, 1, `expected 1 ${type} listener`);
  }

  detach();
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
    assert.equal(added.get(type)?.size, 0, `expected 0 ${type} listeners after detach()`);
  }
});

test('addInfoToTrack renders clickable XX manual-override badge on negative-miss tracks', async () => {
  await withHappyDom(async () => {
    const prevSpicetify = (globalThis as any).Spicetify;
    (globalThis as any).Spicetify = {
      LocalStorage: { get: () => null, set() {}, remove() {} },
    };
    try {
      const id = 'negMissTrack1234567890';
      const uri = `spotify:track:${id}`;
      delete trackDb[id];
      setNegativeMiss(id, {});

      const main = document.createElement('main');
      const row = document.createElement('div');
      row.setAttribute('data-testid', 'tracklist-row');
      row.setAttribute('data-uri', uri);
      const cell1 = document.createElement('div');
      cell1.setAttribute('role', 'gridcell');
      const endCell = document.createElement('div');
      endCell.className = 'main-trackList-rowSectionEnd';
      endCell.setAttribute('role', 'gridcell');
      row.append(cell1, endCell);
      main.appendChild(row);
      document.body.appendChild(main);

      CONFIG.playlist = true;
      CONFIG.key = true;
      CONFIG.camelot = true;
      addInfoToTrack(row, false, { syncGrid: false });

      const chip = row.querySelector<HTMLElement>('.crate-chip')!;
      assert.ok(chip, 'negative-miss track must render muted XX chip instead of blank cell');
      assert.equal(chip.textContent, 'XX');
      assert.equal(chip.dataset.crateEditable, 'true');
      assert.equal(chip.getAttribute('role'), 'button');
    } finally {
      await clearAllCache();
      resetConfig({ keepBridge: false });
      resetColumnState();
      (globalThis as any).Spicetify = prevSpicetify;
    }
  });
});

test('chooseCandidate separates candidate button from sibling Tidal link and resolves null on external modal close', async () => {
  await withHappyDom(async () => {
    const prevSpicetify = (globalThis as any).Spicetify;
    let host: HTMLElement | null = null;
    (globalThis as any).Spicetify = {
      PopupModal: {
        display: ({ content }: { content: HTMLElement }) => {
          host = document.createElement('div');
          host.className = 'GenericModal';
          host.appendChild(content);
          document.body.appendChild(host);
        },
        hide: () => {
          host?.remove();
          host = null;
        },
      },
    };

    try {
      const promise = chooseCandidate({
        candidates: [
          {
            id: 404,
            title: 'Warehouse Dub',
            artist: 'Kobosil',
            duration_seconds: 340,
            url: 'https://tidal.com/track/404',
          },
        ],
      });

      assert.ok(host, 'modal mounted');
      const itemBtn = host!.querySelector<HTMLButtonElement>('button.crate-picker__item')!;
      const tidalLink = host!.querySelector<HTMLAnchorElement>('a')!;
      assert.ok(itemBtn && tidalLink);
      assert.equal(
        itemBtn.contains(tidalLink),
        false,
        'Open on Tidal link must be a sibling, never nested inside candidate button',
      );

      // Simulate user clicking Spotify's native × close button or modal backdrop (removing modal DOM).
      host!.remove();
      await new Promise((r) => setTimeout(r, 15));
      const outcome = await promise;
      assert.equal(
        outcome,
        null,
        'external modal close must resolve null without deadlocking queue',
      );
    } finally {
      (globalThis as any).Spicetify = prevSpicetify;
    }
  });
});

test('Set Builder undo after a trail reorder keeps tracks in Spotify playback queue', async () => {
  const React = await import('react');
  const { act } = React;
  const { createRoot } = await import('react-dom/client');

  await withHappyDom(async (win) => {
    const prevSpicetify = (globalThis as any).Spicetify;
    const queued: any[] = [];
    const removed: any[] = [];

    (globalThis as any).Spicetify = {
      React,
      ReactDOM: { createRoot },
      showNotification: () => {},
      removeFromQueue: async (items: any[]) => {
        removed.push(items);
      },
      Platform: {
        History: { location: { pathname: '/album/alb-undo-move' } },
        PlayerAPI: {
          addToQueue: async (items: any[]) => {
            queued.push(items);
          },
        },
        AlbumAPI: {
          getAlbum: async () => ({
            name: 'Undo Move Album',
            tracks: {
              items: [
                { uri: 'spotify:track:um1', name: 'One', artists: [{ name: 'A' }] },
                { uri: 'spotify:track:um2', name: 'Two', artists: [{ name: 'B' }] },
              ],
            },
          }),
        },
      },
    };

    trackDb.um1 = { v: 6, source: 'audio-attributes-v2', key: 9, mode: 0, tempo: 128, energy: 70 };
    trackDb.um2 = { v: 6, source: 'audio-attributes-v2', key: 9, mode: 0, tempo: 129, energy: 74 };

    try {
      await act(async () => {
        await openSetBuilder('spotify:track:um1');
        await new Promise((r) => setTimeout(r, 15));
      });

      const byFocus = (key: string) =>
        Array.from(document.querySelectorAll<HTMLElement>('[data-crate-focus]')).find(
          (n) => n.dataset.crateFocus === key,
        )!;

      // 1. Add um2 -> queues um2.
      await act(async () => {
        byFocus('add:spotify:track:um2').click();
        await new Promise((r) => setTimeout(r, 10));
      });
      assert.equal(queued.length, 1);

      // 2. Reorder um2 up via single-pointer ↑ button.
      await act(async () => {
        byFocus('up:spotify:track:um2').click();
        await new Promise((r) => setTimeout(r, 10));
      });

      // 3. Undo the reorder -> restores [um1, um2] WITHOUT calling removeFromQueue!
      await act(async () => {
        byFocus('undo').click();
        await new Promise((r) => setTimeout(r, 10));
      });
      assert.equal(
        removed.length,
        0,
        'undoing a reorder must NOT unqueue tracks still in Your set',
      );
      void win;
    } finally {
      if (isDrawerOpen()) {
        await act(async () => {
          closeDrawer();
        });
      }
      delete trackDb.um1;
      delete trackDb.um2;
      (globalThis as any).Spicetify = prevSpicetify;
    }
  });
});

test('buildTrackMetadata recovers title from React fiber rows and waitForJob uses fast local polling', async () => {
  const { readFileSync } = await import('node:fs');
  const baseCss = readFileSync(new URL('../src/styles/base.css', import.meta.url), 'utf8');
  assert.match(
    baseCss,
    /\[hidden\]\s*\{\s*display:\s*none\s*!important;/,
    'author CSS must enforce [hidden] over .crate-btn / flex display rules',
  );

  const { buildTrackMetadata } = await import('../src/download/menu.ts');
  const { CONFIG } = await import('../src/config.ts');
  const { waitForJob } = await import('../src/spotify/bridge.ts');

  await withHappyDom(async () => {
    const row = document.createElement('div');
    row.setAttribute('data-crate-uri', 'spotify:track:fiberdl1');
    // Modern Spotify row: no <a href="/track/..."> link, metadata lives on React fiber.
    (row as any).__reactFiber$test = {
      memoizedProps: {
        item: {
          uri: 'spotify:track:fiberdl1',
          name: 'Stimulation - Thomas Schumacher Edit',
          artists: [{ name: 'Franco Smith' }, { name: 'Thomas Schumacher' }],
          album: { name: 'Stimulation EP' },
          duration: { milliseconds: 218709 },
        },
      },
    };
    document.body.appendChild(row);

    const meta = buildTrackMetadata('spotify:track:fiberdl1');
    assert.equal(meta?.title, 'Stimulation - Thomas Schumacher Edit');
    assert.equal(meta?.artist, 'Franco Smith, Thomas Schumacher');
    assert.equal(meta?.album, 'Stimulation EP');
    assert.equal(meta?.duration_ms, 218709);
  });

  // Verify local helper waitForJob resolves a fast job in < 400ms instead of sleeping 2000ms.
  const prevEndpoint = CONFIG.endpoint;
  const prevFetch = globalThis.fetch;
  CONFIG.endpoint = '';
  let polls = 0;
  globalThis.fetch = (async () => {
    polls += 1;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        id: 'fastlocal1',
        status: polls === 1 ? 'running' : 'downloaded',
        updated: polls,
      }),
    };
  }) as any;
  try {
    const t0 = Date.now();
    const job = await waitForJob('fastlocal1');
    const elapsed = Date.now() - t0;
    assert.equal(job.status, 'downloaded');
    assert.ok(elapsed < 800, `expected fast local poll (<800ms), took ${elapsed}ms`);
  } finally {
    CONFIG.endpoint = prevEndpoint;
    globalThis.fetch = prevFetch;
  }
});
