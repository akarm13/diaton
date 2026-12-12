import assert from 'node:assert/strict';
import test from 'node:test';

import { getRowTrackMeta } from '../src/tracklist/rows.ts';
import { fetchTrackDetails } from '../src/spotify/contextTracks.ts';

test('getRowTrackMeta reads title, artist, album, and duration from React fiber before DOM', () => {
  const row = {
    __reactFiber$abc: {
      memoizedProps: {
        item: {
          uri: 'spotify:track:7hQqHnorvdMvkXlNoLgqCV',
          name: 'Duri (Wild Mix)',
          artists: [{ name: 'Artist A' }, { name: 'Artist B' }],
          album: { name: 'Night EP' },
          duration: { milliseconds: 245000 },
        },
      },
    },
    querySelector: () => null,
    querySelectorAll: () => [],
  };

  assert.deepEqual(getRowTrackMeta(row), {
    title: 'Duri (Wild Mix)',
    artist: 'Artist A, Artist B',
    album: 'Night EP',
    duration_ms: 245000,
  });
});

test('getRowTrackMeta falls back to .main-trackList-rowTitle when row has no track anchor', () => {
  const row = {
    querySelector: (selector: string) => {
      if (selector === '.main-trackList-rowTitle') return { textContent: '  Afterhours  ' };
      return null;
    },
    querySelectorAll: (selector: string) => {
      if (selector === 'a[href*="/artist/"]') return [{ textContent: 'Bicep' }];
      return [];
    },
  };

  assert.deepEqual(getRowTrackMeta(row), {
    title: 'Afterhours',
    artist: 'Bicep',
    album: '',
    duration_ms: null,
  });
});

test('fetchTrackDetails resolves unnamed track URIs from Spotify Web API', async (t) => {
  const prev = (globalThis as any).Spicetify;
  t.after(() => {
    (globalThis as any).Spicetify = prev;
  });

  const requestedUrls: string[] = [];
  (globalThis as any).Spicetify = {
    CosmosAsync: {
      get: async (url: string) => {
        requestedUrls.push(url);
        return {
          tracks: [
            {
              id: '7hQqHnorvdMvkXlNoLgqCV',
              name: 'Actual Track Name',
              artists: [{ name: 'Real Artist' }],
              album: { name: 'Real Album' },
              duration_ms: 210000,
            },
          ],
        };
      },
    },
  };

  const map = await fetchTrackDetails(['spotify:track:7hQqHnorvdMvkXlNoLgqCV']);
  assert.equal(requestedUrls.length, 1);
  assert.match(requestedUrls[0], /7hQqHnorvdMvkXlNoLgqCV/);
  assert.deepEqual(map.get('spotify:track:7hQqHnorvdMvkXlNoLgqCV'), {
    title: 'Actual Track Name',
    artist: 'Real Artist',
    album: 'Real Album',
    duration_ms: 210000,
  });
});
