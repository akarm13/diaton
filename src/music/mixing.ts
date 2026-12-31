/**
 * Harmonic and tempo mixing rules, as numbers.
 *
 * Pure: no DOM, no config, no Spicetify. Everything the filter, Now Playing, and set builder decide
 * comes through here, so there is one definition of "mixes with" rather than several that drift.
 */

import { camelotFromKey, compatibleKeys, normalizeCamelot, tempoFactorTag } from './theory.ts';

// Log-distance midpoints between 0.5×, 1× and 2×. Keep 1× for ties.
const TEMPO_FACTOR_BOUNDARY = 2 ** (0.5 + 5e-13);
const HALF_DOUBLE_PENALTY = 0.96;
const TIME_SIGNATURE_PENALTY = 0.12;

function parse(code) {
  const normalized = normalizeCamelot(code);
  if (!normalized) return null;
  return { number: parseInt(normalized, 10), letter: normalized.slice(-1) };
}

function resolveCamelot(track) {
  if (!track || typeof track !== 'object') return null;
  return normalizeCamelot(track.camelot) ?? camelotFromKey(track.key, track.mode);
}

/** A track's key as wheel number and letter, or null when it has none. */
function parseTrack(track) {
  const code = resolveCamelot(track);
  return code ? { number: parseInt(code, 10), letter: code.slice(-1) } : null;
}

function validBpm(bpm) {
  return typeof bpm === 'number' && Number.isFinite(bpm) && bpm > 0;
}

function matchTempo(aBpm, bBpm) {
  if (!validBpm(aBpm) || !validBpm(bBpm)) return null;

  const raw = bBpm / aBpm;
  const bestFactor = raw > TEMPO_FACTOR_BOUNDARY ? 0.5 : raw < 1 / TEMPO_FACTOR_BOUNDARY ? 2 : 1;
  const bestRatio = raw * bestFactor;
  return {
    factor: bestFactor,
    ratio: bestRatio,
    // Remove floating-point noise at inclusive boundaries (e.g. 106 / 100 gives 6.000000000000005%).
    pitchPct: Math.round((bestRatio - 1) * 1e12) / 1e10,
  };
}

/**
 * Closest effective tempo ratio `(bBpm * factor) / aBpm` across `1×`, `2×`, and `0.5×`.
 *
 * Returns `1` when `64` BPM matches `128` BPM (`factor = 2`) or `128` matches `64` (`factor = 0.5`),
 * and `null` when either BPM is missing or non-positive.
 */
export function effectiveTempoRatio(aBpm, bBpm) {
  const match = matchTempo(aBpm, bBpm);
  return match ? match.ratio : null;
}

/**
 * Signed pitch-shift percentage from `aBpm` to `bBpm`, supporting half/double-time (`0.5×`/`1×`/`2×`).
 *
 * Positive means `bBpm` is faster than `aBpm`; negative means slower; `0` for exact or half/double
 * matches (e.g. `64` <-> `128`). Returns `null` when either BPM is invalid.
 */
export function pitchPercent(aBpm, bBpm) {
  const match = matchTempo(aBpm, bBpm);
  return match ? match.pitchPct : null;
}

/** Codes adjacent to `code` on the wheel, in the order a DJ would try them. */
export function mixableSet(code) {
  const normalized = normalizeCamelot(code);
  if (!normalized) return [];

  const neighbours = compatibleKeys(normalized);
  if (!neighbours) return [];
  return [normalized, ...neighbours.adjacent, neighbours.relative, neighbours.energy];
}

/**
 * True when two keys mix. Unknown keys never match. This is the one definition of "mixes with":
 * the filter dims by it and `assessTransition` grants its top level by it.
 */
export function mixesWith(fromCode, toCode) {
  const set = mixableSet(fromCode);
  const target = normalizeCamelot(toCode);
  if (set.length === 0 || !target) return false;
  return set.includes(target);
}

function isParallelMoodSwitch(a, b, cw) {
  return (
    (a.letter === 'A' && b.letter === 'B' && cw === 3) ||
    (a.letter === 'B' && b.letter === 'A' && cw === 9)
  );
}

/**
 * How good a harmonic pairing is, 0..1, for ranking rather than filtering.
 *
 * Same key beats relative beats ±1 beats ±2 energy moves beats preferred asymmetric diagonal
 * (B→A +1, A→B −1) beats parallel major/minor mood switch beats reverse diagonal beats diagonal ±2
 * beats +7 semitone boost; tritone sits at the bottom.
 */
export function mixScore(fromCode, toCode) {
  return keyFitOf(parse(fromCode), parse(toCode));
}

function keyFitOf(a, b) {
  if (!a || !b) return 0;

  const cw = (b.number - a.number + 12) % 12;
  const diff = Math.min(cw, 12 - cw);
  const sameLetter = a.letter === b.letter;

  if (diff === 0 && sameLetter) return 1;
  if (diff === 0) return 0.9;
  if (sameLetter && diff === 1) return 0.85;
  if (sameLetter && diff === 2) return 0.7;
  if (
    (a.letter === 'B' && b.letter === 'A' && cw === 1) ||
    (a.letter === 'A' && b.letter === 'B' && cw === 11)
  ) {
    return 0.65;
  }
  if (isParallelMoodSwitch(a, b, cw)) return 0.55;
  if (!sameLetter && diff === 1) return 0.48;
  if (!sameLetter && diff === 2) return 0.45;
  if (sameLetter && cw === 7) return 0.35;
  if (diff === 3) return 0.3;
  if (diff === 4) return 0.22;
  if (diff === 5) return 0.18;
  return 0.1;
}

/**
 * Weights for ranking. Key dominates, tempo is second, and energy breaks ties or steers an arc.
 */
export const SUGGESTION_WEIGHTS = { key: 0.6, tempo: 0.25, energy: 0.15 };

function tempoScore(fromTempo, toTempo, { pitchWindow = 6, maxPitch = 10 }: any = {}) {
  const match = matchTempo(fromTempo, toTempo);
  if (!match) return 0.5;

  const absPct = Math.abs(match.pitchPct);
  let score = 0;
  if (absPct === 0) {
    score = 1;
  } else if (absPct <= pitchWindow) {
    // 1.0 at 0% down to 0.35 at the ~1-semitone (±6%) threshold.
    score = 1 - 0.65 * (absPct / pitchWindow);
  } else if (absPct < maxPitch) {
    // Graceful falloff from 0.35 down to 0 across (pitchWindow..maxPitch].
    score = 0.35 * (1 - (absPct - pitchWindow) / (maxPitch - pitchWindow));
  }

  if (match.factor !== 1) score *= HALF_DOUBLE_PENALTY;
  return Math.max(0, Math.min(1, score));
}

export function harmonicBiasBonus(a, b, bias) {
  if (bias !== 'build' && bias !== 'cooldown') return 0;
  if (!a || !b || a.letter !== b.letter) return 0;

  const cw = (b.number - a.number + 12) % 12;
  if (bias === 'build' && (cw === 1 || cw === 2 || cw === 7)) return 0.04;
  if (bias === 'cooldown' && (cw === 11 || cw === 10)) return 0.04;
  return 0;
}

export function energyScore(fromEnergy, toEnergy, bias) {
  if (
    typeof fromEnergy !== 'number' ||
    !Number.isFinite(fromEnergy) ||
    typeof toEnergy !== 'number' ||
    !Number.isFinite(toEnergy)
  ) {
    return 0.5;
  }

  const delta = toEnergy - fromEnergy;
  if (bias === 'build') {
    return Math.max(0, 1 - Math.abs(delta - 10) / 100);
  }
  if (bias === 'cooldown') {
    return Math.max(0, 1 - Math.abs(delta + 10) / 100);
  }
  return Math.max(0, 1 - Math.abs(delta) / 100);
}

/** A track's time signature as a whole number of beats, or null when Spotify gave none. */
export function meterOf(track) {
  const raw = track?.time_signature ?? track?.timeSignature;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.round(raw) : null;
}

function hasTimeSignatureMismatch(from, candidate) {
  const a = meterOf(from);
  const b = meterOf(candidate);
  return a !== null && b !== null && a !== b;
}

/**
 * Everything `suggestScore` reads from a track, worked out once. Ordering a long list scores the
 * same tracks against each other hundreds of thousands of times, and parsing the key again for
 * every pair was most of that time. `scorePrepared` on two of these is `suggestScore` on the tracks.
 */
export function prepareTrack(track) {
  const clubEnergy =
    typeof track?.clubEnergy === 'number' && Number.isFinite(track.clubEnergy)
      ? track.clubEnergy
      : null;
  const vocalDensity =
    typeof track?.vocalDensity === 'number' && Number.isFinite(track.vocalDensity)
      ? track.vocalDensity
      : null;
  const subgenre =
    typeof track?.subgenre === 'string' && track.subgenre.trim()
      ? track.subgenre.trim().toLowerCase()
      : null;
  const setRole =
    typeof track?.setRole === 'string' && track.setRole.trim()
      ? track.setRole.trim().toLowerCase()
      : null;
  return {
    key: parseTrack(track),
    tempo: track?.tempo,
    energy: track?.energy ?? clubEnergy,
    clubEnergy,
    vocalDensity,
    subgenre,
    setRole,
    meter: meterOf(track),
  };
}

/**
 * Pure vibe compatibility adjustment when both tracks carry DJ profile attributes.
 * Returns 0 when either track lacks profile fields so legacy tracks score identically.
 */
export function vibeAdjustment(fromPrepared, toPrepared) {
  if (!fromPrepared || !toPrepared) return 0;
  let delta = 0;
  if (
    fromPrepared.vocalDensity !== null &&
    toPrepared.vocalDensity !== null &&
    fromPrepared.vocalDensity >= 2.5 &&
    toPrepared.vocalDensity >= 2.5
  ) {
    delta -= 0.08;
  }
  if (
    fromPrepared.subgenre &&
    toPrepared.subgenre &&
    fromPrepared.subgenre === toPrepared.subgenre
  ) {
    delta += 0.05;
  }
  return delta;
}

/**
 * Position-invariant pair components for two tracks already passed through `prepareTrack`.
 * Lets the sequencer cache key, tempo, and meter fits once per pair and recombine them under
 * different harmonic styles and arc slopes.
 */
export function scoreComponents(
  fromPrepared,
  toPrepared,
  { pitchWindow = 6, maxPitch = 10 }: any = {},
) {
  return {
    keyBase: keyFitOf(fromPrepared.key, toPrepared.key),
    tempo: tempoScore(fromPrepared.tempo, toPrepared.tempo, { pitchWindow, maxPitch }),
    meterPenalty:
      fromPrepared.meter !== null &&
      toPrepared.meter !== null &&
      fromPrepared.meter !== toPrepared.meter
        ? TIME_SIGNATURE_PENALTY
        : 0,
  };
}

/** `suggestScore` for two tracks already passed through `prepareTrack`. */
export function scorePrepared(
  from,
  candidate,
  { pitchWindow = 6, maxPitch = 10, bias = 'steady' }: any = {},
) {
  const key = Math.min(
    1,
    keyFitOf(from.key, candidate.key) + harmonicBiasBonus(from.key, candidate.key, bias),
  );
  const tempo = tempoScore(from.tempo, candidate.tempo, { pitchWindow, maxPitch });
  const energy = energyScore(from.energy, candidate.energy, bias);

  const w = SUGGESTION_WEIGHTS;
  let total = key * w.key + tempo * w.tempo + energy * w.energy;
  if (from.meter !== null && candidate.meter !== null && from.meter !== candidate.meter) {
    total = Math.max(0, total - TIME_SIGNATURE_PENALTY);
  }
  const vibe = vibeAdjustment(from, candidate);
  if (vibe !== 0) {
    total = Math.max(0, Math.min(1, total + vibe));
  }
  return total;
}

/**
 * Ranking for the set builder and sequencer: key fit dominates, then percentage pitch-shift
 * (half/double-time aware), then energy (optionally biased for build/cooldown), with a light
 * penalty on mismatched time signatures (e.g. 3/4 vs 4/4).
 */
export function suggestScore(from, candidate, options: any = {}) {
  return scorePrepared(prepareTrack(from), prepareTrack(candidate), options);
}

/** Human-readable DJ transition move label with clean signed steps. */
export function describeMove(fromCode, toCode) {
  const a = parse(fromCode);
  const b = parse(toCode);
  if (!a || !b) return 'unknown key';

  const cw = (b.number - a.number + 12) % 12;
  const sameLetter = a.letter === b.letter;

  // The same words everywhere a move is named (popover, drawers, Next Up), with a true minus sign.
  if (cw === 0 && sameLetter) return 'same key';
  if (cw === 0) return 'relative';
  if (sameLetter && cw === 1) return '+1';
  if (sameLetter && cw === 11) return '−1';
  if (sameLetter && cw === 2) return '+2 energy';
  if (sameLetter && cw === 10) return '−2 energy';
  if (!sameLetter && cw === 1) return 'diagonal +1';
  if (!sameLetter && cw === 11) return 'diagonal −1';
  if (isParallelMoodSwitch(a, b, cw)) return 'mood switch';
  if (sameLetter && cw === 7) return 'semitone boost (+7)';

  const signed = cw <= 6 ? cw : cw - 12;
  const stepText = `${signed > 0 ? '+' : '−'}${Math.abs(signed)}`;
  return sameLetter ? `${stepText} steps` : `diagonal ${stepText}`;
}

/**
 * Full transition assessment between two tracks for Now Playing ("Next Up") and Set Planner seams.
 */
export function assessTransition(
  from,
  to,
  { bias = 'steady', detailed = false }: { bias?: string; detailed?: boolean } = {},
) {
  const fromCode = resolveCamelot(from);
  const toCode = resolveCamelot(to);
  const move = describeMove(fromCode, toCode);
  const tempoMatch = matchTempo(from?.tempo, to?.tempo);
  const pitchPct = tempoMatch ? Math.round(tempoMatch.pitchPct * 10) / 10 : null;
  const tempoFactor = tempoMatch ? tempoMatch.factor : null;
  const score = suggestScore(from, to, { bias });

  let level;
  // What to look at: the key, the tempo, or the meter. Set on every clash, and on a transition
  // that is only held back by its meter.
  let reason: 'key' | 'tempo' | 'meter' | null = null;
  const meterMismatch = hasTimeSignatureMismatch(from, to);
  if (!fromCode || !toCode || !tempoMatch) {
    level = 'unknown';
  } else {
    const keyFit = mixScore(fromCode, toCode);
    const absPct = Math.abs(tempoMatch.pitchPct);
    // "Good mix" is exactly what the filter keeps and the popover lists under "Mixes with": the
    // same key, ±1, the relative and +2. A −2 drop ranks as high as +2 but is not on that list,
    // so it reads as workable here instead of being praised in Next Up and dimmed in the list.
    const clean = mixesWith(fromCode, toCode) && absPct <= 6;

    if (keyFit < 0.45 || absPct > 8) {
      // A key or tempo that clashes is the thing to name, whatever the meter says.
      level = 'clash';
      reason = keyFit < 0.45 ? 'key' : 'tempo';
    } else if (meterMismatch) {
      // Spotify's time signature is noisy: it reports 3 or 5 for plenty of 4/4 tracks. So a
      // different meter on its own never condemns a transition that is otherwise a good mix; it
      // holds it at workable and asks the user to check. It only tips a transition into a clash
      // when the key or the tempo was already no better than workable.
      level = clean ? 'ok' : 'clash';
      reason = 'meter';
    } else {
      level = clean ? 'great' : 'ok';
    }
  }

  const parts = [detailed && (move === '+1' || move === '−1') ? move + ' on the wheel' : move];
  if (!tempoMatch) parts.push('BPM unavailable');
  if (pitchPct !== null) {
    const sign = pitchPct > 0 ? '+' : '';
    const factorTag = tempoFactorTag(tempoFactor);
    parts.push(`${sign}${pitchPct}%${detailed ? ' tempo' : ''}${factorTag}`);
  }
  if (meterMismatch) {
    // Worded as something to check, not a fact: see the note on the meter above.
    parts.push(`check the meter (${meterOf(from)}/4→${meterOf(to)}/4)`);
  }

  return {
    level,
    reason,
    score,
    move,
    pitchPct,
    tempoFactor,
    summary: parts.join(' · '),
  };
}

/** A weighted score breaks ties within a verdict. It cannot promote a clash above a clean mix. */
export function transitionRank(level: string): number {
  return level === 'great' ? 3 : level === 'ok' ? 2 : level === 'clash' ? 1 : 0;
}

const LEVEL_WORD = {
  great: 'good mix',
  ok: 'workable',
  clash: 'clash',
};
const CLASH_WORD = {
  meter: 'meter clash',
  key: 'key clash',
  tempo: 'tempo clash',
};
const CHECK_METER_WORD = 'check the meter';

/**
 * A transition in words, for Next Up and the set planner's seams: "good mix", "workable", or what
 * clashes ("key clash", "tempo clash", "meter clash"). A transition that would be a good mix but
 * for a different time signature reads "check the meter": it sits at the workable level, and the
 * words say what to do about it. A lone glyph ("!", "~") explained nothing.
 */
export function transitionWord(assessment) {
  if (!assessment) return '';
  if (assessment.level === 'clash') return CLASH_WORD[assessment.reason] || LEVEL_WORD.clash;
  if (assessment.level === 'ok' && assessment.reason === 'meter') return CHECK_METER_WORD;
  return LEVEL_WORD[assessment.level] || '';
}
