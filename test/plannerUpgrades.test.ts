import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';

import { createArcGraph } from '../src/setbuilder/arcGraph.ts';
import { createBuilderSession } from '../src/setbuilder/builder.tsx';
import {
  clearBuilderDraft,
  clearPlannerDraft,
  loadBuilderDraft,
  loadPlannerDraft,
  resetMemoryDraftsForTests,
  saveBuilderDraft,
  savePlannerDraft,
} from '../src/setbuilder/drafts.ts';
import { createPlannerSession } from '../src/setbuilder/plannerSession.ts';
import { findBridgeCandidates, toCandidate } from '../src/setbuilder/sequencer.ts';

const makeTrack = (id: string, key: number, mode: number, tempo: number, energy = 75) =>
  toCandidate({
    uri: `spotify:track:${id}`,
    id,
    title: `Track ${id}`,
    artist: `Artist ${id}`,
    key,
    mode,
    tempo,
    energy,
  })!;

test('findBridgeCandidates and plannerSession.bridgeSeam resolve a 2-hop harmonic & tempo clash', () => {
  // 8A (Am, key 9, mode 0) @ 124 BPM -> 2A (E♭m, key 3, mode 0) @ 124 BPM is a tritone key clash.
  //Wait: 8A -> 10A (Bm, key 11, mode 0) @ 132 BPM clashes on tempo (+6.5% + +2 steps -> workable or clash at 136 BPM: +9.7% > 8%).
  // Use 8A @ 122 BPM -> 10A @ 134 BPM (+9.8% tempo clash), bridged cleanly by 9A (Em, key 4, mode 0) @ 128 BPM (+4.9%, +4.7%, +1 -> +1)!
  const trackA = makeTrack('A', 9, 0, 122, 65); // 8A, 122 BPM
  const trackC = makeTrack('C', 11, 0, 134, 85); // 10A, 134 BPM (clashes directly with A: +9.8% pitch)
  const bridgeGood = makeTrack('B_good', 4, 0, 128, 75); // 9A, 128 BPM (clean +1 / +4.9% on both hops!)
  const bridgeBad = makeTrack('B_bad', 3, 0, 155, 90); // 2A, 155 BPM (tritone & tempo clash)

  const candidates = findBridgeCandidates(trackA, trackC, [trackA, trackC, bridgeBad, bridgeGood]);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].track.uri, bridgeGood.uri);
  assert.equal(candidates[0].left.level, 'great');
  assert.equal(candidates[0].right.level, 'great');

  // Verify plannerSession.bridgeSeam eliminates the clash in-place.
  const session = createPlannerSession([trackA, trackC], { startUri: trackA.uri });
  assert.equal(session.getState().analysis.roughIndices.length, 1, 'direct A->C clashes');

  const suggestions = session.suggestBridges(1, [bridgeGood, bridgeBad]);
  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].track.uri, bridgeGood.uri);

  const after = session.bridgeSeam(1, bridgeGood);
  assert.deepEqual(
    after.ordered.map((t: any) => t.uri),
    [trackA.uri, bridgeGood.uri, trackC.uri],
  );
  assert.equal(after.analysis.roughIndices.length, 0, 'bridged A->B->C has zero clashes');
  assert.equal(after.manual, true);
});

test('a bridge cannot shift a locked slot and excluded tracks survive draft restore', async () => {
  const tracks = [
    makeTrack('a', 9, 0, 122),
    makeTrack('c', 11, 0, 134),
    makeTrack('lock', 6, 0, 133),
    makeTrack('b', 4, 0, 128),
  ];
  const planner = createPlannerSession(tracks);
  planner.restoreDraft({
    orderedUris: tracks.map((t) => t.uri),
    lockedUris: [tracks[2].uri],
    manual: true,
  });
  assert.deepEqual(planner.suggestBridges(1), []);
  assert.deepEqual(planner.bridgeSeam(1, tracks[3]).ordered, tracks);
  const pool = [
    makeTrack('p', 9, 0, 124),
    makeTrack('q', 4, 0, 125),
    makeTrack('out', 3, 0, 99),
    makeTrack('r', 4, 0, 126),
  ];
  const saved = createPlannerSession(pool).toggleExcludeOutliers();
  assert.equal(saved.excludedCount, 1);
  await savePlannerDraft('exclusions', saved);
  const restored = createPlannerSession(pool);
  restored.restoreDraft(await loadPlannerDraft('exclusions'));
  assert.equal(restored.reorder().ordered.length, 3);
  assert.equal(restored.toggleExcludeOutliers().ordered.length, 4);
});

test('builder and planner drafts persist, reload, restore session state, and clear cleanly', async () => {
  resetMemoryDraftsForTests();
  const t1 = makeTrack('d1', 9, 0, 124);
  const t2 = makeTrack('d2', 4, 0, 126);
  const t3 = makeTrack('d3', 11, 0, 128);

  // 1-track builder state does not persist a draft.
  await saveBuilderDraft({ anchorUri: t1.uri, pickedUris: [t1.uri], bias: 'steady' });
  assert.equal(await loadBuilderDraft(), null);

  // Multi-track builder trail persists and restores into createBuilderSession.
  await saveBuilderDraft({
    anchorUri: t1.uri,
    pickedUris: [t1.uri, t2.uri, t3.uri],
    bias: 'build',
  });
  const loadedBuilder = await loadBuilderDraft();
  assert.ok(loadedBuilder);
  assert.deepEqual(loadedBuilder.pickedUris, [t1.uri, t2.uri, t3.uri]);
  assert.equal(loadedBuilder.bias, 'build');

  const bSession = createBuilderSession(t1, [t1, t2, t3]);
  assert.equal(bSession.restoreDraft([t1, t2, t3], loadedBuilder.bias), true);
  assert.equal(bSession.getPicked().length, 3);
  assert.equal(bSession.getBias(), 'build');

  await clearBuilderDraft();
  assert.equal(await loadBuilderDraft(), null);

  // Planner draft persists custom order, locks, pins, and arc options, and restores cleanly.
  const pSession = createPlannerSession([t1, t2, t3]);
  pSession.setArc('warmup-peak');
  pSession.setStart(t2.uri);
  pSession.toggleLock(t3.uri);
  await savePlannerDraft('spotify:playlist:testDraftPl', pSession.getState());

  const loadedPlan = await loadPlannerDraft('spotify:playlist:testDraftPl');
  assert.ok(loadedPlan);
  assert.equal(loadedPlan.arc, 'warmup-peak');
  assert.equal(loadedPlan.startUri, t2.uri);
  assert.deepEqual(loadedPlan.lockedUris, [t3.uri]);

  const freshPlanner = createPlannerSession([t1, t2, t3]);
  const restoredState = freshPlanner.restoreDraft(loadedPlan);
  assert.equal(restoredState.arc, 'warmup-peak');
  assert.equal(restoredState.startUri, t2.uri);
  assert.equal(restoredState.lockedUris.has(t3.uri), true);
  assert.equal(restoredState.ordered[0].uri, t2.uri);

  await clearPlannerDraft('spotify:playlist:testDraftPl');
  assert.equal(await loadPlannerDraft('spotify:playlist:testDraftPl'), null);
});

test('createArcGraph renders SVG BPM polyline, shaded energy curve, clash marker, and click callback', () => {
  const win = new Window();
  const prevDoc = globalThis.document;
  globalThis.document = win.document as any;

  try {
    const t1 = makeTrack('g1', 9, 0, 122, 60);
    const t2 = makeTrack('g2', 3, 0, 136, 90);
    const t3 = makeTrack('g3', 4, 0, 128, 75);
    const seams = [{ level: 'clash' }, { level: 'great' }];

    const clicked: number[] = [];
    const graph = createArcGraph([t1, t2, t3], seams, {
      onSelectTrack: (_t, idx) => clicked.push(idx),
    });
    assert.ok(graph);
    assert.match(graph.textContent || '', /122–136 BPM · 1 clash/);
    assert.ok(graph.querySelector('.crate-arc-graph__bpm'));
    assert.ok(graph.querySelector('.crate-arc-graph__energy'));
    const clashDot = graph.querySelector('.crate-arc-graph__dot--clash')!;
    assert.ok(clashDot, 'clash transition dot should be highlighted');

    clashDot.dispatchEvent(new win.Event('click', { bubbles: true }) as any);
    assert.deepEqual(clicked, [1]);
  } finally {
    globalThis.document = prevDoc;
  }
});
