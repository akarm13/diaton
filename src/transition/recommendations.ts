import {
  assessTransition,
  meterOf,
  pitchPercent,
  transitionRank,
  transitionWord,
} from '../music/mixing.ts';
import { classifyKeyReadings, classifyTempoReadings } from '../music/theory.ts';
import { artistPenalty } from '../setbuilder/sequencer.ts';

export type Direction = 'into' | 'after';
export type Verdict = 'Ideal' | 'Compatible' | 'Workable' | 'Clash' | 'Unknown';

function uncertain(track) {
  return (
    track?.keySource !== 'user' &&
    classifyKeyReadings(track?.key, track?.mode, track?.altKey, track?.altMode) === 'other'
  );
}

function uncertainTempo(track) {
  return (
    track?.tempoSource !== 'user' &&
    classifyTempoReadings(track?.tempo, track?.altTempo) === 'other'
  );
}

/** "Ideal" is a stricter subset of the same clean transitions used by the filter and planner. */
export function describeTransition(from, to) {
  const fit = assessTransition(from, to, { detailed: true });
  const checkKey = uncertain(from) || uncertain(to);
  const checkTempo = uncertainTempo(from) || uncertainTempo(to);
  let verdict: Verdict;
  if (fit.level === 'great') {
    const close = ['same key', 'relative', '+1', '−1'].includes(fit.move);
    const ideal =
      close &&
      !checkKey &&
      !checkTempo &&
      meterOf(from) != null &&
      meterOf(to) != null &&
      Math.abs(pitchPercent(from.tempo, to.tempo)!) <= 2;
    verdict = ideal ? 'Ideal' : 'Compatible';
  } else if (fit.level === 'ok') verdict = 'Workable';
  else if (fit.level === 'clash') verdict = 'Clash';
  else verdict = 'Unknown';
  const details = [
    fit.level === 'clash' ? transitionWord(fit) : '',
    fit.summary,
    checkKey ? 'verify key' : '',
    checkTempo ? 'verify BPM' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return {
    verdict,
    details,
    rank: verdict === 'Ideal' ? 4 : transitionRank(fit.level),
    score: fit.score - artistPenalty(from, to),
  };
}

export function rankTransitions(
  anchor,
  pool: any[],
  direction: Direction,
  playingUri?: string | null,
) {
  const seen = new Set([anchor.uri]);
  // The current → selected connection already has its own section.
  if (direction === 'into' && playingUri) seen.add(playingUri);
  const matches: { track: any; fit: ReturnType<typeof describeTransition> }[] = [];
  for (const track of pool) {
    if (!track?.uri || seen.has(track.uri)) continue;
    seen.add(track.uri);
    const fit =
      direction === 'into' ? describeTransition(track, anchor) : describeTransition(anchor, track);
    if (fit.rank >= transitionRank('ok')) matches.push({ track, fit });
  }
  return matches.sort((a, b) => b.fit.rank - a.fit.rank || b.fit.score - a.fit.score);
}
