import assert from 'node:assert/strict';
import test from 'node:test';

import { getRowTrackMeta } from '../src/tracklist/rows.ts';
import { fetchTrackDetails } from '../src/spotify/contextTracks.ts';
import {
  writeMessageField,
  writeStringField,
  writeBytesField,
  writeSint32Field,
} from '../src/spotify/wire.ts';

test('desktop display metadata resolves cached songs in batches and only falls back for gaps', async (t) => {
  const previous = (globalThis as any).Spicetify;
  t.after(() => {
    (globalThis as any).Spicetify = previous;
  });
  const fallback: string[] = [];
  (globalThis as any).Spicetify = {
    Platform: { AuthorizationAPI: { getState: () => ({ token: { accessToken: 'stub' } }) } },
    CosmosAsync: {
      get: async (url) => {
        fallback.push(url);
        return { tracks: [{ id: 'other', name: 'Other' }] };
      },
    },
  };
  const uri = 'spotify:track:first';
  const out: number[] = [];
  writeMessageField(
    3,
    (entry) => {
      writeStringField(2, uri, entry);
      writeMessageField(
        3,
        (payload) =>
          writeMessageField(
            2,
            (track) => {
              writeStringField(2, 'Title', track);
              writeMessageField(
                3,
                (album) => {
                  writeStringField(2, 'EP', album);
                  writeMessageField(
                    17,
                    (group) =>
                      writeMessageField(
                        1,
                        (image) => writeBytesField(1, new Uint8Array(20).fill(10), image),
                        group,
                      ),
                    album,
                  );
                },
                track,
              );
              for (const name of ['One', 'Two'])
                writeMessageField(4, (artist) => writeStringField(2, name, artist), track);
              writeSint32Field(7, 123000, track);
            },
            payload,
          ),
        entry,
      );
    },
    out,
  );
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(Uint8Array.from(out)));
  const map = await fetchTrackDetails([uri, uri, 'spotify:track:other']);
  assert.equal(fetch.mock.callCount(), 1);
  assert.deepEqual(map.get(uri), {
    title: 'Title',
    artist: 'One, Two',
    album: 'EP',
    duration_ms: 123000,
    cover: 'https://i.scdn.co/image/' + '0a'.repeat(20),
  });
  assert.deepEqual(fallback, ['https://api.spotify.com/v1/tracks?ids=other']);
  assert.equal(map.get('spotify:track:other')?.title, 'Other');
  const ctl = new AbortController();
  fetch.mock.mockImplementation(async () => {
    ctl.abort();
    throw ctl.signal.reason;
  });
  await assert.rejects(fetchTrackDetails([uri], { signal: ctl.signal }), { name: 'AbortError' });
  assert.equal(fallback.length, 1);
});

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
