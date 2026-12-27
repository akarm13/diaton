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

function demoArtDataUri([c1, c2]: [string, string]): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="72" height="72" fill="url(#g)"/><circle cx="36" cy="36" r="17" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1.5"/><circle cx="36" cy="36" r="4" fill="rgba(0,0,0,0.28)"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const contents = TRACKS.map((track) => ({
  uri: uriOf(track),
  name: track.title,
  artists: [{ name: track.artist }],
  album: { name: track.album, images: [{ url: demoArtDataUri(track.art), width: 72, height: 72 }] },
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
