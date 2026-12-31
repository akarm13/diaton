// Offline comparison for SET-PLANNING.md. Run with Node 24 from the repo root.
// Only the project’s fictional showcase tracks and seeded synthetic metadata are used.
import assert from 'node:assert/strict';
import { TRACKS, uriOf } from '../../showcase/demo.ts';
import { suggestScore } from '../../src/music/mixing.ts';
import { createPlannerSession } from '../../src/setbuilder/plannerSession.ts';
import { describeTransition } from '../../src/transition/recommendations.ts';
import {
  artistPenalty,
  estimateSetDurationMs,
  orderSet,
  scoreOrder,
  scoreSeams,
  toCandidate,
} from '../../src/setbuilder/sequencer.ts';

const demo = TRACKS.map((t) => ({
  ...toCandidate({ ...t, uri: uriOf(t) }),
  duration_ms: t.duration.split(':').reduce((a, b) => a * 60 + Number(b), 0) * 1000,
  time_signature: 4, // Match showcase/scene.ts.
}));
const arc = 'warmup-peak';
const current = orderSet(demo, { arc });
// An explicit hypothesis about this one example. Preserve original metadata for every verdict.
const alternate = orderSet(
  demo.map((t) => (t.tempo === 64 ? { ...t, tempo: 128 } : t)),
  { arc },
).map((t) => demo.find((original) => original.uri === t.uri));

function check(tracks, opts) {
  const { seams, roughIndices } = scoreSeams(tracks);
  return {
    clashes: roughIndices.length,
    clean: seams.filter((s) => s.level === 'great').length,
    repeats: seams.filter((s) => artistPenalty(s.from, s.to) > 0).length,
    score: scoreOrder(tracks, opts),
  };
}

for (const [label, plan] of [
  ['Current', current],
  ['128 for ordering only', alternate],
]) {
  console.log(label, check(plan, { arc }));
  console.table(
    plan.map((t, i) => {
      const transition = i ? describeTransition(plan[i - 1], t) : null;
      return {
        title: t.title,
        bpm: t.tempo,
        key: t.camelot,
        energy: t.energy,
        incoming: transition?.verdict ?? '',
        move: transition?.details ?? '',
      };
    }),
  );
}

const [a, b] = demo;
// Exercise the shipping draft, suggestion and application paths. This edits a local JS array only.
const five = [0, 5, 6, 1, 9].map((i) => demo[i]);
const session = createPlannerSession(five);
const draft = { orderedUris: five.map((track) => track.uri) };
session.restoreDraft(draft);
const suggestions = session.suggestBridges(4);
for (const suggestion of [null, ...suggestions]) {
  session.restoreDraft(draft);
  const plan = suggestion ? session.bridgeSeam(4, suggestion.track).ordered : five;
  assert.deepEqual(plan.map((t) => t.uri).sort(), draft.orderedUris.slice().sort());
  console.log('Bridge', suggestion?.track.title ?? 'original order', check(plan, {}));
  console.table(
    plan.map((t, i) => {
      const transition = i ? describeTransition(plan[i - 1], t) : null;
      return {
        title: t.title,
        key: t.camelot,
        tempo: t.tempo,
        incoming: transition?.verdict ?? '',
        move: transition?.details ?? '',
      };
    }),
  );
}

for (const vocalDensity of [0, 4]) {
  const pair = [a, b].map((t) => ({ ...t, vocalDensity }));
  console.log({ vocalDensity, suggestion: suggestScore(...pair), planner: scoreOrder(pair) });
}
console.log('Single track in seconds', {
  actual: a.duration_ms / 1000,
  estimated: estimateSetDurationMs([a]) / 1000,
});

// Small exhaustive comparison only. A production search should re-score changed neighbours.
function tryOneSwap(order, opts) {
  const base = check(order, opts);
  let best = base;
  const locked = new Set([0, 11, order.length - 1]);
  const candidate = order.slice();
  for (let i = 1; i < order.length - 2; i++) {
    if (locked.has(i)) continue;
    for (let j = i + 1; j < order.length - 1; j++) {
      if (locked.has(j)) continue;
      [candidate[i], candidate[j]] = [candidate[j], candidate[i]];
      const test = check(candidate, opts);
      [candidate[i], candidate[j]] = [candidate[j], candidate[i]];
      if (test.score < base.score - 0.01 || test.repeats > base.repeats || test.clean < base.clean)
        continue;
      if (
        test.clashes < best.clashes ||
        (test.clashes === best.clashes &&
          (test.clean > best.clean || (test.clean === best.clean && test.score > best.score)))
      )
        best = test;
    }
  }
  assert.deepEqual(candidate, order);
  return { base, best };
}

let seed = 250;
function draw(n) {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return Math.floor((seed / 2 ** 32) * n);
}
const results = {};
for (let sample = 0; sample < 64; sample++) {
  const pool = Array.from({ length: 24 }, (_, i) => ({
    uri: 'demo-' + i,
    artist: 'Artist ' + draw(16),
    key: draw(12),
    mode: draw(2),
    tempo: 120 + draw(17),
    energy: 45 + draw(46),
    time_signature: 4,
  }));
  for (const shape of ['smooth', 'warmup-peak', 'wave']) {
    const opts = {
      arc: shape,
      constraints: {
        startUri: pool[0].uri,
        endUri: pool[23].uri,
        fixed: [{ uri: pool[11].uri, index: 11 }],
      },
    };
    const order = orderSet(pool, opts);
    for (const i of [0, 11, 23]) assert.equal(order[i].uri, pool[i].uri);
    const { base, best } = tryOneSwap(order, opts);
    const counts = (results[shape] ??= {
      cases: 0,
      fewerClashes: 0,
      before: 0,
      after: 0,
      cleanBefore: 0,
      cleanAfter: 0,
      scoreCost: 0,
    });
    counts.cases++;
    counts.fewerClashes += Number(best.clashes < base.clashes);
    counts.before += base.clashes;
    counts.after += best.clashes;
    counts.cleanBefore += base.clean;
    counts.cleanAfter += best.clean;
    counts.scoreCost += base.score - best.score;
  }
}
for (const row of Object.values(results)) row.scoreCost = (row.scoreCost / row.cases).toFixed(5);
console.table(results);
