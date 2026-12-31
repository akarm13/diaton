/**
 * Just enough of `Spicetify` for Diaton's real modules to run in a plain page. Imported before
 * anything from `src/`, so it is in place when those modules first read it.
 */
import * as React from 'react';
import { createPortal } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import { PLAYLIST, TRACKS, uriOf } from './demo.ts';

let modalRoot: Root | null = null;

const storage = new Map<string, string>();

// Small original covers for the featured tracks in the Marketplace walk-through.
const covers = [
  Array.from(
    { length: 9 },
    (_, i) =>
      `<rect transform="rotate(${i * 6} 36 36)" x="${7 + i * 2}" y="${7 + i * 2}" width="${58 - i * 4}" height="${58 - i * 4}" stroke="#aeffed" stroke-width="1.5" fill="none"/>`,
  ).join(''),
  '<circle cx="40" cy="29" r="19" fill="#e6d5ff"/><path fill="#261763" d="M0 42Q24 50 42 34T72 26V72H0"/><path fill="#9581ff" d="M0 48Q25 65 48 40T72 50V72H0"/>',
  '<circle cx="31" cy="34" r="23" fill="#ffc477"/><path fill="#642030" d="M0 48L18 33L26 43L52 32L72 43V72H0"/><path fill="#23182e" d="M0 34L36 54L72 44V72H0"/>',
  Array.from(
    { length: 10 },
    (_, i) =>
      `<ellipse transform="rotate(${-i * 7} 36 36)" cx="36" cy="36" rx="41" ry="13" stroke="#d9fe8e" stroke-width="1.6" fill="none"/>`,
  ).join(''),
  '<circle cx="36" cy="36" r="27" fill="#ffdf75"/><circle cx="27" cy="30" r="23" fill="#513618"/>',
];
export function demoArtDataUri([c1, c2]: [string, string], index: number): string {
  const artwork =
    (location.hash === '#market-radio' && covers[index]) ||
    '<circle cx="36" cy="36" r="17" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1.5"/><circle cx="36" cy="36" r="4" fill="rgba(0,0,0,0.28)"/>';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="72" height="72" fill="url(#g)"/>${artwork}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// Keep the half-time example in the other scenes. Use the first nine tracks for the warm-up.
const playlist = location.hash === '#market-plan' ? TRACKS.slice(0, 9) : TRACKS;
const contents = playlist.map((track, index) => ({
  uri: uriOf(track),
  name: track.title,
  duration_ms:
    track.duration.split(':').reduce((seconds, part) => seconds * 60 + Number(part), 0) * 1000,
  artists: [{ name: track.artist }],
  album: {
    name: track.album,
    images: [{ url: demoArtDataUri(track.art, index), width: 72, height: 72 }],
  },
}));

(globalThis as any).Spicetify = {
  LocalStorage: {
    get: (key: string) => storage.get(key) ?? null,
    set: (key: string, value: string) => storage.set(key, value),
    remove: (key: string) => storage.delete(key),
  },
  Platform: {
    History: { location: { pathname: `/playlist/${PLAYLIST.id}` }, listen: () => () => {} },
    PlaylistAPI: {
      getContents: async () => ({ items: contents, totalLength: contents.length }),
    },
    // Enough of a library for the set builder's "Suggest from" list to offer more than this page.
    LibraryAPI: {
      getTracks: async () => ({ items: contents, totalLength: contents.length }),
    },
    RootlistAPI: {
      getContents: async () => ({
        items: [
          { uri: `spotify:playlist:${PLAYLIST.id}`, name: PLAYLIST.title },
          { uri: 'spotify:playlist:warmup', name: 'Warm-up crate' },
        ],
      }),
    },
    PlayerAPI: {},
  },
  Player: {
    data: { item: { uri: uriOf(TRACKS[0]) } },
    addEventListener: () => {},
    removeEventListener: () => {},
  },
  Queue: { nextTracks: [{ contextTrack: { uri: uriOf(TRACKS[1]) } }] },
  showNotification: () => {},
  React,
  ReactDOM: { createRoot, createPortal },
  // A plain stand-in for the client's modal, so the settings dialog can be rendered.
  PopupModal: {
    display: ({ title, content }: { title: string; content: any }) => {
      modalRoot?.unmount();
      modalRoot = null;
      document.querySelector('.sc-modal')?.remove();
      const modal = document.createElement('div');
      modal.className = 'sc-modal';
      const card = document.createElement('div');
      card.className = 'sc-modal__card';
      const heading = document.createElement('h2');
      heading.className = 'sc-modal__title';
      heading.textContent = title;
      card.appendChild(heading);
      if (typeof Node !== 'undefined' && content instanceof Node) {
        card.appendChild(content);
      } else {
        const mount = document.createElement('div');
        card.appendChild(mount);
        modalRoot = createRoot(mount);
        modalRoot.render(content);
      }
      modal.appendChild(card);
      document.body.appendChild(modal);
    },
    hide: () => {
      modalRoot?.unmount();
      modalRoot = null;
      document.querySelector('.sc-modal')?.remove();
    },
  },
};

// The showcase never talks to Spotify: every track it shows is already in the cache. A scene can
// set `showcaseHelper` to stand in for the download helper's answers.
(globalThis as any).showcaseHelper = null;
globalThis.fetch = async (input: any) => {
  const helper = (globalThis as any).showcaseHelper;
  const url = String(input);
  if (helper && url.startsWith('http://127.0.0.1:8787/')) {
    const body = url.endsWith('/health') ? helper.health : { jobs: helper.jobs ?? [], queue: 0 };
    return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
  }
  throw new Error('showcase is offline');
};
