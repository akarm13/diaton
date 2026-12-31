import { hash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import manifest from '../manifest.json' with { type: 'json' };

// Marketplace rewrites raw GitHub URLs to jsDelivr, using .xyz if .net is unavailable.
// Purging before the origin updates risks caching the previous release all over again.
export async function refreshMarketplace({
  repository = process.env.GITHUB_REPOSITORY,
  sha256 = process.env.BUNDLE_SHA256,
  request = fetch,
  wait = sleep,
} = {}) {
  const origin = manifest[0].main;
  if (origin !== `https://raw.githubusercontent.com/${repository}/dist/diaton.js`) {
    throw new Error('Marketplace manifest does not point to this repository’s dist bundle');
  }
  if (!/^[a-f0-9]{64}$/.test(sha256)) throw new Error('Missing or invalid release SHA-256');
  const path = `/gh/${repository}@dist/diaton.js`;

  async function get(url) {
    const response = await request(url, { signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
    return response;
  }

  async function verify(base, attempts, delay, { marketplace = false } = {}) {
    for (let i = 1; i <= attempts; i++) {
      // Marketplace appends Date.now() on each load. Retry as a fresh launch would.
      const url = marketplace ? `${base}?time=${Date.now()}` : base;
      try {
        const response = await get(url);
        const actual = hash('sha256', new Uint8Array(await response.arrayBuffer()));
        if (actual !== sha256) throw new Error(`Expected ${sha256}, received ${actual}`);
        console.log(`Verified ${url} (${actual})`);
        return;
      } catch (error) {
        if (i === attempts) throw new Error(`Could not verify ${url}`, { cause: error });
        console.log(`Waiting for ${url} (${i}/${attempts}). ${error.message}`);
        await wait(delay);
      }
    }
  }

  // GitHub raw files can be cached for five minutes.
  await verify(origin, 13, 30_000);

  // Send one targeted purge. Even a successful HTTP response can report throttling.
  // The actual bytes on both mirrors determine whether the refresh succeeded.
  try {
    const response = await get(`https://purge.jsdelivr.net${path}`);
    const result = await response.json();
    const entry = result.paths?.[path];
    const providers = Object.values(entry?.providers ?? {});
    if (entry?.throttled) {
      console.warn('::warning::jsDelivr throttled the purge. Checking both mirrors.');
    } else if (result.status !== 'finished' || !providers.length || providers.includes(false)) {
      console.warn('::warning::jsDelivr did not confirm a full purge. Checking both mirrors.');
    } else {
      console.log(`Purged ${path}`);
    }
  } catch (error) {
    console.warn(`::warning::jsDelivr purge failed. ${error.message}`);
  }

  const primary = `https://cdn.jsdelivr.net${path}`;
  const fallback = `https://cdn.jsdelivr.xyz${path}`;
  await Promise.all([
    verify(primary, 9, 15_000),
    verify(primary, 9, 15_000, { marketplace: true }),
    verify(fallback, 9, 15_000, { marketplace: true }),
  ]);

  // The .xyz proxy can keep an older copy of the bare URL after a successful purge.
  // Report that separately once both actual Marketplace requests passed verification.
  try {
    await verify(fallback, 1, 0);
  } catch (error) {
    console.warn(`::warning::Bare fallback URL: ${error.message}. ${error.cause?.message}`);
  }
}

if (import.meta.main) await refreshMarketplace();
