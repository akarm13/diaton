import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import test from 'node:test';
import { refreshMarketplace } from '../scripts/refresh-marketplace.mjs';

const repository = 'akarm13/diaton';
const origin = 'https://raw.githubusercontent.com/akarm13/diaton/dist/diaton.js';
const path = '/gh/akarm13/diaton@dist/diaton.js';
const purge = 'https://purge.jsdelivr.net' + path;
const primary = 'https://cdn.jsdelivr.net' + path;
const fallback = 'https://cdn.jsdelivr.xyz' + path;
const primaryLoad = primary + '?time=1700000000000';
const fallbackLoad = fallback + '?time=1700000000000';
const build = 'new extension';
const sha256 = hash('sha256', build);

function simulate(t, respond) {
  const calls: string[] = [];
  const clock = t.mock.method(Date, 'now', () => 1700000000000);
  const warnings = t.mock.method(console, 'warn', () => {});
  t.mock.method(console, 'log', () => {});
  const run = () =>
    refreshMarketplace({
      repository,
      sha256,
      wait: async () => {},
      request: async (url, { signal }) => {
        assert.ok(signal instanceof AbortSignal);
        calls.push(url);
        return respond(url);
      },
    });
  return { run, calls, warnings, clock };
}

test('waits for GitHub before one purge, then checks both mirrors until the bytes match', async (t) => {
  let oldOrigin = true;
  let oldMirror = true;
  const { run, calls, warnings, clock } = simulate(t, (url) => {
    if (url === origin && oldOrigin) {
      oldOrigin = false;
      return new Response('previous release');
    }
    if (url === purge)
      return Response.json({
        status: 'finished',
        paths: { [path]: { throttled: false, providers: { CF: true, FY: true } } },
      });
    if (url === fallbackLoad && oldMirror) {
      oldMirror = false;
      clock.mock.mockImplementation(() => 1700000015000);
      return new Response('stale mirror');
    }
    return new Response(build);
  });
  await run();
  assert.deepEqual(calls, [
    origin,
    origin,
    purge,
    primary,
    primaryLoad,
    fallbackLoad,
    fallback + '?time=1700000015000',
    fallback,
  ]);
  assert.equal(warnings.mock.callCount(), 0);
});

test('a stale GitHub origin never triggers a purge', async (t) => {
  const { run, calls } = simulate(t, () => new Response('previous release'));
  await assert.rejects(run(), /Could not verify https:\/\/raw\.githubusercontent\.com/);
  assert.ok(calls.length > 1 && calls.every((url) => url === origin));
});

test('a throttled purge and a stale fallback mirror fail the refresh even when the primary is fresh', async (t) => {
  const { run, calls, warnings } = simulate(t, (url) => {
    if (url === purge)
      return Response.json({ status: 'finished', paths: { [path]: { throttled: true } } });
    return new Response(url === fallbackLoad ? 'old extension' : build);
  });
  await assert.rejects(run(), /Could not verify https:\/\/cdn\.jsdelivr\.xyz/);
  assert.equal(calls.filter((url) => url === purge).length, 1);
  assert.match(warnings.mock.calls[0].arguments[0], /throttled/);
});

test('a purge outage warns but a retry with fresh copies on both mirrors succeeds', async (t) => {
  const { run, calls, warnings } = simulate(t, (url) =>
    url === purge ? new Response(null, { status: 503 }) : new Response(build),
  );
  await run();
  assert.deepEqual(calls, [origin, purge, primary, primaryLoad, fallbackLoad, fallback]);
  assert.match(warnings.mock.calls[0].arguments[0], /503/);
});

test('an old bare .xyz URL warns only after both Marketplace requests match the release', async (t) => {
  const { run, calls, warnings } = simulate(t, (url) => {
    if (url === purge)
      return Response.json({ status: 'finished', paths: { [path]: { providers: { cf: true } } } });
    return new Response(url === fallback ? 'cached' : build);
  });
  await run();
  assert.deepEqual(calls, [origin, purge, primary, primaryLoad, fallbackLoad, fallback]);
  assert.equal(warnings.mock.callCount(), 1);
  assert.match(warnings.mock.calls[0].arguments[0], /Bare fallback URL.*cdn\.jsdelivr\.xyz/);
});

test('both primary URLs have to match the published bytes', async (t) => {
  for (const stale of [primary, primaryLoad]) {
    await t.test(stale, async (child) => {
      const { run } = simulate(child, (url) => {
        if (url === purge)
          return Response.json({
            status: 'finished',
            paths: { [path]: { providers: { cf: true } } },
          });
        return new Response(url === stale ? 'cached' : build);
      });
      await assert.rejects(run(), /Could not verify https:\/\/cdn\.jsdelivr\.net/);
    });
  }
});

test('refuses to purge another repository or run with a missing digest', async () => {
  const request = async () => assert.fail('unexpected network request');
  await assert.rejects(
    refreshMarketplace({ repository: 'another/repo', sha256, request }),
    /manifest/,
  );
  await assert.rejects(refreshMarketplace({ repository, sha256: '', request }), /SHA-256/);
});
