import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';

const win = new Window({ url: 'https://xpui.app.spotify.com/' });
Object.assign(globalThis, {
  window: win,
  document: win.document,
  HTMLElement: win.HTMLElement,
  HTMLInputElement: win.HTMLInputElement,
  HTMLSelectElement: win.HTMLSelectElement,
  HTMLButtonElement: win.HTMLButtonElement,
  HTMLDetailsElement: win.HTMLDetailsElement,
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
type Root = import('react-dom/client').Root;

const storage = new Map<string, string>();
const notifications: Array<{ message: string; isError: boolean }> = [];
let clipboardWriteImpl: (text: string) => Promise<void> = async () => {};
Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: {
    clipboard: {
      writeText: (text: string) => clipboardWriteImpl(text),
    },
  },
});

let activeRoot: Root | null = null;
let modalHost: HTMLElement | null = null;
let modalTitle = '';
let modalHiddenCount = 0;

(globalThis as any).Spicetify = {
  React,
  ReactDOM: { createRoot },
  Platform: { version: '1.2.60.564' },
  LocalStorage: {
    get: (k: string) => storage.get(k) ?? null,
    set: (k: string, v: string) => storage.set(k, v),
    remove: (k: string) => storage.delete(k),
  },
  showNotification: (message: string, isError = false) => {
    notifications.push({ message: String(message), isError: Boolean(isError) });
  },
  PopupModal: {
    display: ({ title, content }: { title: string; content: any }) => {
      activeRoot?.unmount();
      modalHost?.remove();
      modalTitle = title;
      modalHost = document.createElement('div');
      modalHost.id = 'test-modal-host';
      document.body.appendChild(modalHost);
      activeRoot = createRoot(modalHost);
      activeRoot.render(content);
    },
    hide: () => {
      modalHiddenCount += 1;
      activeRoot?.unmount();
      activeRoot = null;
      modalHost?.remove();
      modalHost = null;
    },
  },
};

const { CONFIG, DEFAULTS, loadConfig } = await import('../src/config.ts');
const { recordSourceError, resetHealth } = await import('../src/data/health.ts');
const { trackDb } = await import('../src/data/trackCache.ts');
const { VERSION } = await import('../src/version.ts');
const { openSettings } = await import('../src/ui/settings.tsx');

function resetTestEnv() {
  if (activeRoot) {
    act(() => {
      activeRoot?.unmount();
    });
    activeRoot = null;
  }
  modalHost?.remove();
  modalHost = null;
  modalTitle = '';
  modalHiddenCount = 0;
  notifications.length = 0;
  storage.clear();
  loadConfig();
  resetHealth();
  clipboardWriteImpl = async () => {};
}

async function flushAsync() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 15));
  });
}

test('settings.tsx: tabs, keyboard roving focus, live preview reactivity, dependent rows, and width clamping', async () => {
  resetTestEnv();
  globalThis.fetch = (async () => {
    throw new Error('offline');
  }) as any;

  let configEvents = 0;
  const onCfg = () => {
    configEvents += 1;
  };
  document.addEventListener('crate-config-changed', onCfg);

  try {
    await act(async () => {
      openSettings();
    });

    assert.equal(modalTitle, `Diaton v${VERSION}`);
    assert.ok(modalHost);

    // 1. Tablist ARIA and ArrowRight / ArrowLeft roving focus.
    const tabs = Array.from(modalHost.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    assert.equal(tabs.length, 3);
    assert.deepEqual(
      tabs.map((t) => t.textContent?.trim()),
      ['Display & Fields', 'Downloads', 'Status & Reset'],
    );
    assert.equal(tabs[0].getAttribute('aria-selected'), 'true');
    assert.equal(tabs[1].getAttribute('aria-selected'), 'false');

    await act(async () => {
      tabs[0].dispatchEvent(
        new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }) as any,
      );
    });
    assert.equal(tabs[1].getAttribute('aria-selected'), 'true');
    assert.equal(modalHost.querySelector<HTMLElement>('#crate-panel-downloads')?.hidden, false);
    assert.equal(modalHost.querySelector<HTMLElement>('#crate-panel-display')?.hidden, true);

    await act(async () => {
      tabs[1].dispatchEvent(
        new win.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }) as any,
      );
    });
    assert.equal(tabs[0].getAttribute('aria-selected'), 'true');

    // 2. Live preview reacts immediately to switches, segmented choice, and extra metadata.
    const previewCell = () => modalHost!.querySelector('.crate-preview__cell')!;
    assert.match(previewCell().textContent || '', /F♯m \(11A\)\?/);
    assert.match(previewCell().textContent || '', /128 BPM/);
    assert.ok(previewCell().querySelector('.crate-chip--filled'));

    const switchByLabel = (label: string) =>
      modalHost!.querySelector<HTMLButtonElement>(`[role="switch"][aria-label="${label}"]`)!;

    // Turn off "Mark uncertain keys" -> "?" disappears, and button DOM identity stays mounted.
    const uncertainSwitch = switchByLabel('Mark uncertain keys');
    await act(async () => {
      uncertainSwitch.click();
    });
    assert.equal(switchByLabel('Mark uncertain keys'), uncertainSwitch);
    assert.equal(CONFIG.keyConfidence, false);
    assert.equal(previewCell().querySelector('.crate-chip__mark'), null);
    assert.ok(configEvents >= 1);

    // Segmented "Key badge style" -> Tinted.
    const badgeGroup = modalHost.querySelector(
      '[role="radiogroup"][aria-label="Key badge style"]',
    )!;
    const radios = Array.from(badgeGroup.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
    await act(async () => {
      radios[1].click();
    });
    assert.equal(CONFIG.chipStyle, 'tinted');
    assert.ok(previewCell().querySelector('.crate-chip--tinted'));

    // Turn on Energy & Year -> second line appears with middot.
    await act(async () => {
      switchByLabel('Energy').click();
      switchByLabel('Year').click();
    });
    assert.equal(previewCell().querySelector('.crate-meta')?.textContent, 'E 82·2025');

    // Turn off Key, Camelot, BPM, Energy, Year -> "No fields selected".
    await act(async () => {
      switchByLabel('Key').click();
      switchByLabel('Camelot notation').click();
      switchByLabel('BPM').click();
      switchByLabel('Energy').click();
      switchByLabel('Year').click();
    });
    assert.equal(previewCell().textContent, 'No fields selected');

    // 3. Dependent row disabling and Column width clamping.
    const widthInput = modalHost.querySelector<HTMLInputElement>(
      'input[aria-label="Column width"]',
    )!;
    assert.equal(widthInput.value, String(DEFAULTS.columnWidth));

    widthInput.value = '999';
    await act(async () => {
      widthInput.dispatchEvent(
        new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }) as any,
      );
    });
    assert.equal(CONFIG.columnWidth, 400);
    assert.equal(widthInput.value, '400');

    await act(async () => {
      switchByLabel('Show Diaton in playlists').click();
    });
    assert.equal(CONFIG.playlist, false);
    const separateSwitch = switchByLabel('Give Diaton its own column');
    const separateRow = separateSwitch.closest('.crate-row')!;
    const widthRowEl = widthInput.closest('.crate-row')!;
    assert.ok(separateRow.classList.contains('crate-row--disabled'));
    assert.ok(widthRowEl.classList.contains('crate-row--disabled'));
    assert.equal(separateSwitch.disabled, true, 'disabled switch must carry native disabled attr');
    assert.equal(widthInput.disabled, true, 'disabled width input must carry native disabled attr');
  } finally {
    document.removeEventListener('crate-config-changed', onCfg);
    resetTestEnv();
  }
});

test('settings.tsx: health banner jumps to Status & Reset, copies diagnostics, clears cache, and resets settings', async () => {
  resetTestEnv();
  globalThis.fetch = (async () => {
    throw new Error('offline');
  }) as any;

  // Trip a rate-limit warning so the health banner and status tab dot appear.
  recordSourceError('extendedMetadata', { status: 429 }, Date.now() + 60_000);
  trackDb.cachedTrack1 = { key: 4, mode: 1, tempo: 128 };

  let copiedText = '';
  clipboardWriteImpl = async (text: string) => {
    copiedText = text;
  };

  await act(async () => {
    openSettings();
  });

  const banner = modalHost!.querySelector('.crate-health-banner');
  assert.ok(banner, 'health warning banner should render when a source is rate-limited');
  assert.ok(modalHost!.querySelector('.crate-tab__dot'), 'Status tab badge dot should render');

  // Clicking Details switches straight to Status & Reset.
  const detailsBtn = banner!.querySelector('button')!;
  await act(async () => {
    detailsBtn.click();
  });
  assert.equal(modalHost!.querySelector<HTMLElement>('#crate-panel-status')?.hidden, false);

  // Copy diagnostics writes text; on clipboard error it reveals the selectable <pre> fallback.
  const copyBtn = modalHost!.querySelector<HTMLButtonElement>(
    'button[aria-label^="Copy diagnostics"]',
  )!;
  await act(async () => {
    copyBtn.click();
  });
  assert.match(copiedText, /Diaton/);
  assert.equal(copyBtn.textContent, 'Copied');

  clipboardWriteImpl = async () => {
    throw new Error('clipboard denied');
  };
  await act(async () => {
    copyBtn.click();
  });
  assert.equal(copyBtn.textContent, 'Select and copy');
  assert.ok(modalHost!.querySelector('.crate-health__text')?.textContent?.includes('Diaton'));

  // Clear cached track data.
  const clearBtn = Array.from(
    modalHost!.querySelectorAll<HTMLButtonElement>('#crate-panel-status button'),
  ).find((b) => b.textContent === 'Clear')!;
  await act(async () => {
    clearBtn.click();
  });
  await flushAsync();
  assert.equal(trackDb.cachedTrack1, undefined);

  // 2-step Reset: Reset display keeps bridge endpoint & token; Reset all wipes them.
  CONFIG.key = false;
  CONFIG.endpoint = 'https://bridge.example.ts.net:8446';
  CONFIG.token = 'keep-me';

  const findStatusBtn = (txt: string) =>
    Array.from(modalHost!.querySelectorAll<HTMLButtonElement>('#crate-panel-status button')).find(
      (b) => b.textContent === txt,
    );

  await act(async () => {
    findStatusBtn('Reset')!.click();
  });
  assert.ok(findStatusBtn('Reset display'));
  assert.ok(findStatusBtn('Reset all'));
  assert.ok(findStatusBtn('Cancel'));

  await act(async () => {
    findStatusBtn('Reset display')!.click();
  });
  assert.equal(CONFIG.key, true);
  assert.equal(CONFIG.endpoint, 'https://bridge.example.ts.net:8446');
  assert.equal(CONFIG.token, 'keep-me');
  assert.equal(modalHiddenCount, 1);

  // Reopen and run Reset all.
  await act(async () => {
    openSettings({ section: 'status' });
  });
  await act(async () => {
    findStatusBtn('Reset')!.click();
  });
  await act(async () => {
    findStatusBtn('Reset all')!.click();
  });
  assert.equal(CONFIG.endpoint, '');
  assert.equal(CONFIG.token, '');
  assert.equal(modalHiddenCount, 2);

  resetTestEnv();
});

test('settings.tsx: Downloads tab renders setup checklist, recent jobs, format selector, and insecure HTTP bridge warning', async () => {
  resetTestEnv();

  let retriedId = '';
  let deletedId = '';
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input);
    const method = init?.method || 'GET';
    if (url.endsWith('/health')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          version: VERSION,
          mode: 'local',
          tiddl_available: true,
          tidal_signed_in: true,
          ffmpeg_available: true,
          download_root: '/Users/dj/Music/Diaton',
        }),
      };
    }
    if (method === 'GET' && (url.endsWith('/') || url.includes('/jobs'))) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          jobs: [
            {
              id: 'a'.repeat(32),
              status: 'downloaded',
              file: '/Users/dj/Music/Diaton/Artist - Track [1].flac',
              saved_locally: true,
            },
            {
              id: 'b'.repeat(32),
              status: 'error',
              file: '/Users/dj/Music/Diaton/Broken [2].flac',
              saved_locally: false,
            },
          ],
        }),
      };
    }
    if (method === 'POST' && url.endsWith('/retry')) {
      retriedId = url.split('/jobs/')[1].split('/')[0];
      return { ok: true, status: 202, json: async () => ({ ok: true }) };
    }
    if (method === 'DELETE' && url.includes('/jobs/')) {
      deletedId = url.split('/jobs/')[1].split('?')[0];
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }
    throw new Error(`Unexpected fetch: ${method} ${url}`);
  }) as any;

  await act(async () => {
    openSettings({ section: 'downloads' });
  });
  await flushAsync();

  const panel = modalHost!.querySelector('#crate-panel-downloads')!;
  assert.equal((panel as HTMLElement).hidden, false);
  assert.match(panel.querySelector('.crate-setup__title')?.textContent || '', /Ready to download/);
  assert.match(panel.textContent || '', /Files are saved to \/Users\/dj\/Music\/Diaton/);

  // Recent jobs rendered with Show, Retry, Delete buttons.
  const jobRows = panel.querySelectorAll('.crate-download');
  assert.equal(jobRows.length, 2);
  assert.ok(jobRows[0].querySelector('button[aria-label^="Show "]'));

  const retryBtn = Array.from(jobRows[1].querySelectorAll('button')).find(
    (b) => b.textContent === 'Retry',
  )!;
  await act(async () => {
    retryBtn.click();
  });
  await flushAsync();
  assert.equal(retriedId, 'b'.repeat(32));

  const deleteBtn = panel
    .querySelectorAll('.crate-download')[0]
    .querySelector<HTMLButtonElement>('button[aria-label^="Delete job"]')!;
  await act(async () => {
    deleteBtn.click();
  });
  await flushAsync();
  assert.equal(deletedId, 'a'.repeat(32));

  // Changing format dropdown updates CONFIG.downloadFormat and per-format hint.
  const select = panel.querySelector<HTMLElement>('[aria-label="Download format"]')!;
  await act(async () => {
    (select as any).value = 'aiff';
    select.dispatchEvent(new win.Event('change', { bubbles: true }) as any);
  });
  await flushAsync();
  assert.equal(CONFIG.downloadFormat, 'aiff');
  assert.match(select.closest('.crate-row')?.textContent || '', /Pioneer\/Rekordbox CDJs/);

  // Committing an insecure non-loopback HTTP Bridge URL reveals .crate-warning.
  const urlInput = panel.querySelector<HTMLInputElement>('input[aria-label="Bridge URL"]')!;
  urlInput.value = 'http://remote.example.com:8787/';
  await act(async () => {
    urlInput.dispatchEvent(
      new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }) as any,
    );
  });
  await flushAsync();
  assert.equal(CONFIG.endpoint, 'http://remote.example.com:8787');
  assert.ok(panel.querySelector('.crate-warning'), 'HTTP remote endpoint must show warning');

  resetTestEnv();
});
