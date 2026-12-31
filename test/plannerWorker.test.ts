import assert from 'node:assert/strict';
import test from 'node:test';
import { Worker } from 'node:worker_threads';
import { build } from 'esbuild';
import { plannerWorker } from '../scripts/planner-worker.mjs';
import { createPlannerSession } from '../src/setbuilder/plannerSession.ts';
import { runPlan } from '../src/setbuilder/plannerWorker.ts';
import { sequencePlan } from '../src/setbuilder/sequencePlan.ts';

const pool = Array.from({ length: 260 }, (_, i) => ({
  uri: 'spotify:track:' + i,
  tempo: 105 + (i % 40),
  camelot: 1 + (i % 12) + 'A',
  artist: String(i % 30),
}));

test('the bundled worker returns the same plan and stale jobs cannot overwrite a newer request', async (t) => {
  const bundle = await build({
    entryPoints: ['src/setbuilder/workerSource.ts'],
    plugins: [plannerWorker],
    format: 'esm',
    bundle: true,
    write: false,
  });
  const { workerSource } = await import(
    'data:text/javascript,' + encodeURIComponent(bundle.outputFiles[0].text)
  );
  assert.ok(workerSource);
  const worker = new Worker(
    `
    const {parentPort} = require('node:worker_threads');
    const self = {postMessage: (data) => parentPort.postMessage(data)};
    ${workerSource}
    parentPort.on('message', (data)=>self.onmessage({data}));
  `,
    { eval: true },
  );
  t.after(() => worker.terminate());
  const session = createPlannerSession(pool, { deferAt: 250, startUri: pool[0].uri });
  const first = session.getState().pending;
  const current = session.setArc('wave').pending;
  assert.ok(first && current);
  assert.equal(session.completePlan(first, sequencePlan(first)), false);
  const result = await new Promise<any>((resolve, reject) => {
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.postMessage(current);
  });
  assert.deepEqual(result, sequencePlan(current));
  assert.equal(session.completePlan(current, result), true);
  assert.equal(session.getState().pending, null);
  assert.equal(session.getState().ordered[0].uri, pool[0].uri);
  assert.equal(session.getState().ordered.length, pool.length);
});

test('planner falls back without workers, respects time limits and skips cancelled work', async () => {
  const session = createPlannerSession(pool, { deferAt: 1, targetMinutes: 30 });
  const request = session.getState().pending;
  const result = await runPlan(request, new AbortController().signal);
  assert.ok(result.subsetExcludedCount > 0);
  assert.equal(result.order.length + result.subsetExcludedCount, pool.length);
  await assert.rejects(runPlan(request, AbortSignal.abort()), { name: 'AbortError' });
});
