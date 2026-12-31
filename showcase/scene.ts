/**
 * Renders one showcase scene, chosen by the URL hash, out of Diaton's real components: the cells,
 * chips, popover, set-builder drawer and player capsule are the shipping code, fed demo data.
 */
import './stub.ts';
import { PLAYLIST, TRACKS, uriOf } from './demo.ts';
import { initStyles } from '../src/ui/styles.ts';
import { renderCell } from '../src/tracklist/column.ts';
import { initKeyPopover } from '../src/ui/popover.ts';
import { setFilter } from '../src/tracklist/filter.ts';
import { openTransitionRadio } from '../src/transition/radio.tsx';
import { openSetBuilder } from '../src/setbuilder/builder.tsx';
import { mountNowPlaying, updateNowPlayingWidget } from '../src/player/nowPlaying.ts';
import { createChip } from '../src/ui/chip.ts';
import { CACHE_SCHEMA_VERSION, trackDb } from '../src/data/trackCache.ts';
import { camelotFromKey, keyName } from '../src/music/theory.ts';
import { MARK_SVG } from '../src/ui/icon.ts';
import { SettingsDialog, openSettings } from '../src/ui/settings.tsx';
import { VERSION } from '../src/version.ts';

function h(tag: string, className = '', text?: string) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

const art = ([a, b]: [string, string]) => `linear-gradient(135deg, ${a}, ${b})`;

function seedCache() {
  for (const track of TRACKS) {
    trackDb[track.id] = {
      v: CACHE_SCHEMA_VERSION,
      source: 'audio-attributes-v2',
      key: track.key,
      mode: track.mode,
      tempo: track.tempo,
      // Both analyses, in agreement: a record without them would send the popover to the network.
      keySource: 'attributes',
      tempoSource: 'attributes',
      altKey: track.key,
      altMode: track.mode,
      altTempo: track.tempo,
      energy: track.energy,
      danceability: 70,
      popularity: 50,
      release_date: '2026',
      time_signature: 4,
    };
  }
}

function tracklist() {
  const page = h('div', 'sc-page');

  const head = h('header', 'sc-head');
  const cover = h('div', 'sc-cover');
  cover.style.background = art(PLAYLIST.art);
  const meta = h('div', 'sc-head__meta');
  meta.append(
    h('span', 'sc-eyebrow', 'Playlist'),
    h('h1', 'sc-title', PLAYLIST.title),
    h('span', 'sc-sub', `${PLAYLIST.owner} · ${TRACKS.length} songs`),
  );
  head.append(cover, meta);
  page.appendChild(head);

  const grid = h('div', 'sc-grid');
  const header = h('div', 'sc-row sc-row--header');
  header.append(h('span', 'sc-num', '#'), h('span', '', 'Title'), h('span', 'sc-album', 'Album'));
  const crateHead = h('div', 'crateHeaderCol');
  crateHead.appendChild(h('span', 'crateheader', 'Diaton'));
  header.append(crateHead, h('span', 'sc-dur', '⏱'));
  grid.appendChild(header);

  TRACKS.forEach((track, index) => {
    const row = h('div', 'sc-row');
    row.dataset.crateUri = uriOf(track);

    const title = h('div', 'sc-track');
    const thumb = h('div', 'sc-thumb');
    thumb.style.background = art(track.art);
    const text = h('div', 'sc-track__text');
    text.append(
      h('span', 'sc-track__title', track.title),
      h('span', 'sc-track__artist', track.artist),
    );
    title.append(thumb, text);

    const cell = h('div', 'crateCell crateSeparateCol');
    cell.appendChild(renderCell(trackDb[track.id], true, { trackUri: uriOf(track) }));

    row.append(
      h('span', 'sc-num', String(index + 1)),
      title,
      h('span', 'sc-album', track.album),
      cell,
      h('span', 'sc-dur', track.duration),
    );
    grid.appendChild(row);
  });

  page.appendChild(grid);
  return page;
}

function playerBar() {
  const bar = h('footer', 'sc-player');
  const widget = h('div', 'sc-np');
  widget.dataset.testid = 'now-playing-widget';
  const cover = h('div', 'sc-np__cover');
  cover.style.background = art(TRACKS[0].art);
  const info = h('div', 'main-trackInfo-container sc-np__info');
  info.append(
    h('span', 'sc-track__title', TRACKS[0].title),
    h('span', 'sc-track__artist', TRACKS[0].artist),
  );
  widget.append(cover, info);

  const controls = h('div', 'sc-controls');
  controls.append(h('span', 'sc-ctl'), h('span', 'sc-ctl sc-ctl--play'), h('span', 'sc-ctl'));
  const progress = h('div', 'sc-progress');
  progress.appendChild(h('span', 'sc-progress__fill'));
  const centre = h('div', 'sc-centre');
  centre.append(controls, progress);

  bar.append(widget, centre, h('div', 'sc-right'));
  return { bar, widget };
}

function app({ withPlayer = true } = {}) {
  const shell = h('div', 'sc-app');
  const side = h('nav', 'sc-side');
  for (let i = 0; i < 6; i += 1) {
    const tile = h('span', 'sc-side__tile');
    tile.style.background = art(TRACKS[(i * 3) % TRACKS.length].art);
    side.appendChild(tile);
  }
  const main = h('main', 'sc-main');
  main.appendChild(tracklist());
  shell.append(side, main);
  document.body.appendChild(shell);

  if (withPlayer) {
    const { bar, widget } = playerBar();
    document.body.appendChild(bar);
    mountNowPlaying(widget);
    return updateNowPlayingWidget();
  }
  return Promise.resolve();
}

function markNode(className: string) {
  const node = h('div', className);
  node.innerHTML = MARK_SVG;
  return node;
}

function chipStack() {
  const stack = h('div', 'sc-preview__stack');
  for (const index of [0, 1, 2, 6]) {
    const track = TRACKS[index];
    const code = camelotFromKey(track.key, track.mode);
    const line = h('div', 'sc-preview__line');
    line.append(
      createChip(code, `${keyName(track.key, track.mode)} (${code})`),
      h('span', 'sc-preview__bpm', `${track.tempo} BPM`),
    );
    stack.appendChild(line);
  }
  return stack;
}

/** The marketplace card: square, read at thumbnail size, so few and large elements. */
function preview() {
  document.body.classList.add('sc-preview-body');
  const card = h('div', 'sc-preview');
  const lockup = h('div', 'sc-lockup');
  lockup.append(markNode('sc-lockup__mark'), h('div', 'sc-preview__mark', 'Diaton'));
  card.append(lockup, h('div', 'sc-preview__tag', 'Know what mixes next'), chipStack());
  document.body.appendChild(card);
}

/** The app icon on its tile, 512 px with transparent corners. */
function icon() {
  document.body.classList.add('sc-icon-body');
  const tile = h('div', 'sc-icon');
  tile.appendChild(markNode('sc-icon__mark'));
  document.body.appendChild(tile);
}

/**
 * GitHub's social preview as a product shot: the real tracklist, cell, filter and popover at 1.6×
 * on Spotify's own dark, cropped off the right and bottom edges, with the name and one line beside
 * it. Laid out at 800 × 400 and captured at 3.2× so it lands at 2560 × 1280.
 */
async function productSocial() {
  document.body.classList.add('sc-product-body');
  const card = h('div', 'sc-product');

  const brand = h('div', 'sc-product__brand');
  brand.append(
    h('div', 'sc-product__name', 'Diaton'),
    h('p', 'sc-product__line', 'Key and tempo in every Spotify playlist, and what mixes next.'),
  );
  const meta = h('div', 'sc-product__meta', 'Spicetify extension');

  const shot = h('div', 'sc-product__shot');
  const page = tracklist();
  page.querySelector('.sc-head')?.remove();
  shot.appendChild(page);

  const { bar, widget } = playerBar();
  bar.classList.add('sc-product__player');

  card.append(brand, meta, shot, bar);
  document.body.appendChild(card);

  mountNowPlaying(widget);
  await updateNowPlayingWidget();
  // 9A, so the shot shows both sides of the filter: rows 1-2 mix, 8B and 7A below them dim.
  setFilter('9A');
}

// Timers only: under headless Chrome's virtual clock, requestAnimationFrame can stop firing once
// nothing is animating, which would leave the scene unfinished.
async function settle(ms = 400) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function verifyModalStability() {
  // Mount Spicetify's exact <generic-modal> wrapper & CSS (including a 15px non-overlay scrollbar
  // like Windows CEF) and verify zero bounding-box shift across tabs, pills, and live-preview toggles.
  const style = document.createElement('style');
  style.textContent = `
    generic-modal :where(.GenericModal__overlay) { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; overflow: hidden; background: rgba(0, 0, 0, .7); }
    generic-modal :where(.spicetify-popup) { display: flex; max-height: calc(100vh - 64px); border-radius: 8px; overflow: hidden; }
    generic-modal .main-trackCreditsModal-container { display: flex; flex-direction: column; width: 524px; max-width: 100%; min-height: 0; border-radius: 8px; color: #fff; background-color: #282828; }
    generic-modal .main-trackCreditsModal-header { display: flex; flex: 0 0 auto; align-items: center; justify-content: space-between; gap: 16px; padding: 24px; }
    generic-modal .main-trackCreditsModal-mainSection { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 0 24px 24px; }
    generic-modal .crate-settings-body::-webkit-scrollbar { width: 15px; background: #1e1e1e; }
    generic-modal .crate-settings-body::-webkit-scrollbar-thumb { background: #555; }
  `;
  document.head.appendChild(style);

  (globalThis as any).showcaseHelper = {
    health: {
      ok: true,
      version: VERSION,
      mode: 'local',
      tiddl_available: true,
      tidal_signed_in: true,
      ffmpeg_available: true,
      download_root: '/Users/you/Music/Diaton',
    },
    jobs: [
      {
        id: 'a'.repeat(32),
        status: 'downloaded',
        file: `/Users/you/Music/Diaton/${TRACKS[0].artist} - ${TRACKS[0].title} [1].flac`,
        saved_locally: true,
      },
    ],
  };

  const gm = document.createElement('generic-modal');
  gm.innerHTML = `
    <div class="GenericModal__overlay" style="z-index: 100;">
      <div class="GenericModal spicetify-popup" tabindex="-1" role="dialog" aria-modal="true">
        <div class="spicetify-popup-container main-trackCreditsModal-container">
          <div class="spicetify-popup-header main-trackCreditsModal-header">
            <h1 class="spicetify-popup-title">Diaton v${VERSION}</h1>
          </div>
          <div class="spicetify-popup-content main-trackCreditsModal-mainSection">
            <main class="main-trackCreditsModal-originalCredits"></main>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(gm);
  const main = gm.querySelector('main')!;
  const root = (globalThis as any).Spicetify.ReactDOM.createRoot(main);
  root.render((globalThis as any).Spicetify.React.createElement(SettingsDialog));
  await settle(500);

  const rectSnap = (el: Element) => {
    const r = el.getBoundingClientRect();
    return {
      x: Math.round(r.x * 100) / 100,
      y: Math.round(r.y * 100) / 100,
      w: Math.round(r.width * 100) / 100,
      h: Math.round(r.height * 100) / 100,
    };
  };
  const sameRect = (
    a: ReturnType<typeof rectSnap>,
    b: ReturnType<typeof rectSnap>,
    label: string,
  ) => {
    if (
      Math.abs(a.x - b.x) > 0.5 ||
      Math.abs(a.y - b.y) > 0.5 ||
      Math.abs(a.w - b.w) > 0.5 ||
      Math.abs(a.h - b.h) > 0.5
    ) {
      throw new Error(`Layout shift on ${label}: ${JSON.stringify(a)} -> ${JSON.stringify(b)}`);
    }
  };

  const container = gm.querySelector<HTMLElement>('.spicetify-popup-container')!;
  const body = gm.querySelector<HTMLElement>('.crate-settings-body')!;
  const tabs = Array.from(gm.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const baseModal = rectSnap(container);
  const baseTabs = tabs.map(rectSnap);
  const baseBodyClientW = body.clientWidth;

  // 1. Segmented pill clicks & LivePreviewStrip field toggles inside Display & Fields
  const preview = gm.querySelector<HTMLElement>('.crate-preview')!;
  const basePreview = rectSnap(preview);
  const radios = Array.from(
    gm.querySelectorAll<HTMLButtonElement>(
      '[role="radiogroup"][aria-label="BPM filter window"] [role="radio"]',
    ),
  );
  const baseRadios = radios.map(rectSnap);
  radios[3].click(); // "Key only"
  await settle(60);
  radios.forEach((btn, idx) => sameRect(baseRadios[idx], rectSnap(btn), `BPM pill ${idx}`));

  const energySwitch = gm.querySelector<HTMLButtonElement>('[role="switch"][aria-label="Energy"]')!;
  energySwitch.click();
  await settle(60);
  sameRect(basePreview, rectSnap(preview), 'LivePreviewStrip');

  // 2. Switch across all 3 top tab pills and verify 0px modal, tab, or scrollbar-gutter shift
  for (const tabIndex of [1, 2, 0]) {
    tabs[tabIndex].click();
    await settle(120);
    sameRect(baseModal, rectSnap(container), `modal container on tab ${tabIndex}`);
    tabs.forEach((t, idx) =>
      sameRect(baseTabs[idx], rectSnap(t), `tab pill ${idx} on tab ${tabIndex}`),
    );
    if (body.clientWidth !== baseBodyClientW) {
      throw new Error(
        `Scrollbar gutter shift on tab ${tabIndex}: ${baseBodyClientW} -> ${body.clientWidth}`,
      );
    }
  }
  document.body.dataset.stabilityOk = 'true';
}

async function run() {
  initStyles();
  seedCache();
  const scene = location.hash.slice(1) || 'tracklist';
  document.body.dataset.scene = scene;

  if (scene === 'preview') {
    preview();
  } else if (scene === 'setup' || scene === 'setup-ready') {
    await app({ withPlayer: false });
    if (scene === 'setup-ready') {
      (globalThis as any).showcaseHelper = {
        health: {
          ok: true,
          // The helper that ships with this build, so the checklist shows the up-to-date state.
          version: VERSION,
          mode: 'local',
          tiddl_available: true,
          tidal_signed_in: true,
          ffmpeg_available: true,
          download_root: '/Users/you/Music/Diaton',
        },
        jobs: [
          {
            id: 'a'.repeat(32),
            status: 'downloaded',
            file: `/Users/you/Music/Diaton/${TRACKS[0].artist} - ${TRACKS[0].title} [1].flac`,
            saved_locally: true,
          },
          {
            id: 'b'.repeat(32),
            status: 'exists',
            file: `/Users/you/Music/Diaton/${TRACKS[2].artist} - ${TRACKS[2].title} [2].flac`,
            saved_locally: true,
          },
        ],
      };
    }
    openSettings({ section: 'downloads' });
    await settle(800);
  } else if (scene === 'icon') {
    icon();
  } else if (scene === 'social') {
    await productSocial();
  } else if (scene === 'popover') {
    await app();
    initKeyPopover();
    await settle();
    // Headless Chrome never gives an unfocused page focus, so open it the way a hover does.
    const chip = document.querySelectorAll('.sc-row .crate-chip[data-camelot]')[2];
    chip.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
  } else if (scene === 'filter') {
    await app();
    setFilter('8A');
  } else if (scene === 'radio') {
    await app();
    openTransitionRadio(uriOf(TRACKS[1]));
  } else if (scene === 'builder') {
    await app();
    await openSetBuilder(uriOf(TRACKS[0]));
  } else if (scene === 'modal-stability') {
    await verifyModalStability();
  } else if (scene === 'nowplaying') {
    await app();
  } else {
    await app();
  }

  await settle();
  document.body.dataset.ready = 'true';
}

run().catch((error) => {
  document.body.dataset.error = String(error?.stack || error);
  console.error(error);
});
