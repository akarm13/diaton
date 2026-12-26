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
const { createRoot } = await import('react-dom/client');

(globalThis as any).Spicetify = {
  React,
  ReactDOM: { createRoot },
  Player: { data: { item: { uri: 'spotify:track:npSeed0000000000000001' } } },
  Platform: { History: { location: { pathname: '/playlist/test' } } },
};

const { trackDb } = await import('../src/data/trackCache.ts');
const { clearFilter, getBpmRangeState, getFilterState, matchesFilter, setBpmRange } =
  await import('../src/tracklist/filter.ts');
const { closeHeaderPopover, disposeHeaderPopover, initHeaderPopover } =
  await import('../src/ui/headerPopover.tsx');

test('setBpmRange filters standalone by BPM (including half/double-time) and combines with key filters', () => {
  clearFilter();

  setBpmRange(125, 130, { halfDouble: true });
  assert.deepEqual(getBpmRangeState(), { min: 125, max: 130, halfDouble: true });

  // 128 BPM matches directly; 64 BPM matches via double-time; 140 BPM clashes.
  assert.equal(matchesFilter({ key: 9, mode: 0, tempo: 128 }), true);
  assert.equal(matchesFilter({ key: -1, mode: -1, tempo: 64 }), true);
  assert.equal(matchesFilter({ key: 9, mode: 0, tempo: 140 }), false);

  // Turning off half/double rejects 64 BPM.
  setBpmRange(125, 130, { halfDouble: false });
  assert.equal(matchesFilter({ key: 9, mode: 0, tempo: 64 }), false);

  // Swapped bounds (130, 125) normalize cleanly.
  setBpmRange(130, 125);
  assert.equal(getBpmRangeState().min, 125);
  assert.equal(getBpmRangeState().max, 130);

  clearFilter();
  assert.equal(getBpmRangeState().min, null);
  assert.equal(getBpmRangeState().max, null);
});

test('clicking .crateHeaderCol opens HeaderFilterPopover with 24-key Camelot grid, BPM presets, and Match Now Playing', async () => {
  clearFilter();
  trackDb.npSeed0000000000000001 = { key: 9, mode: 0, tempo: 128 }; // 8A

  const headerCol = document.createElement('div');
  headerCol.className = 'crateHeaderCol';
  headerCol.getBoundingClientRect = () =>
    ({ left: 500, top: 80, right: 670, bottom: 112, width: 170, height: 32 }) as DOMRect;
  const headerLabel = document.createElement('span');
  headerLabel.className = 'crateheader';
  headerLabel.textContent = 'Diaton';
  headerCol.appendChild(headerLabel);
  document.body.appendChild(headerCol);

  initHeaderPopover();
  try {
    await act(async () => {
      headerCol.dispatchEvent(new win.MouseEvent('click', { bubbles: true }) as any);
    });

    const pop = document.getElementById('crate-header-popover')!;
    assert.ok(pop && !pop.hidden, 'header popover should open on header click');

    const keyBtns = pop.querySelectorAll('.crate-hpop__key');
    assert.equal(keyBtns.length, 24, 'all 24 Camelot keys rendered');

    // Click 8A on the wheel -> filter activates on 8A and header reads "Diaton · 8A".
    const btn8A = Array.from(keyBtns).find((b) => b.textContent === '8A') as HTMLButtonElement;
    await act(async () => {
      btn8A.click();
    });
    assert.equal(getFilterState().code, '8A');
    assert.equal(headerLabel.textContent, 'Diaton · 8A');

    // Click BPM preset 126–134 -> combines key + BPM range in header.
    const presetBtn = Array.from(pop.querySelectorAll('button')).find(
      (b) => b.textContent === '126–134',
    )!;
    await act(async () => {
      presetBtn.click();
    });
    assert.equal(getBpmRangeState().min, 126);
    assert.equal(getBpmRangeState().max, 134);
    assert.equal(headerLabel.textContent, 'Diaton · 8A · 126–134 BPM');

    // Match Now Playing button toggles live player tracking.
    const npBtn = Array.from(pop.querySelectorAll('button')).find((b) =>
      b.textContent?.startsWith('Match Now Playing'),
    )!;
    await act(async () => {
      npBtn.click();
    });
    assert.equal(getFilterState().matchNowPlaying, true);

    // Clear button resets all filters.
    const clearBtn = Array.from(pop.querySelectorAll('button')).find(
      (b) => b.textContent === 'Clear',
    )!;
    await act(async () => {
      clearBtn.click();
    });
    assert.equal(getFilterState().code, null);
    assert.equal(getBpmRangeState().min, null);
    assert.equal(getFilterState().matchNowPlaying, false);
    assert.equal(headerLabel.textContent, 'Diaton');
  } finally {
    closeHeaderPopover();
    disposeHeaderPopover();
    headerCol.remove();
    clearFilter();
  }
});
