import {
  assessTransition,
  meterOf,
  mixableSet,
  pitchPercent,
  transitionRank,
} from '../music/mixing.ts';
import { tempoFactorTag } from '../music/theory.ts';
import { artistPenalty } from './sequencer.ts';

/**
 * Pure stateful Set Builder session:
 * - Supports append-at-tail AND mid-set branching/insertion (`setBranchAnchor`) with dual-neighbor
 *   transition scoring when inserting between two existing tracks.
 * - Supports full trail editing: drag/keyboard reordering (`move`, `moveBy`), removing any track
 *   including track 1 when 2+ tracks exist (`removeAt`), swapping any slot including seed track 1
 *   (`replaceAt`), and multi-step `undo()` across picks, removals, swaps, and reorders.
 * - Computes fast 2-hop clean onward mix counts (`onwardCount`) via 24-key sorted BPM buckets so
 *   0-exit harmonic/tempo dead-ends are flagged and gently demoted in larger pools.
 * - Supports combinable quick suggestion filters (`clean`, `same-key`, `energy-up`, `tight-bpm`,
 *   `has-exits`) alongside text search.
 */

export const MAX_SUGGESTIONS = 12;
export const UI_SUGGESTION_BATCH = 50;

export const BIAS_OPTIONS = [
  { id: 'steady', label: 'Steady' },
  { id: 'build', label: 'Build' },
  { id: 'cooldown', label: 'Cool down' },
] as const;

export type BuilderBias = (typeof BIAS_OPTIONS)[number]['id'];

export const SUGGEST_FILTER_OPTIONS = [
  { id: 'clean', label: 'Clean only', title: 'Compatible key and within ±6% BPM' },
  { id: 'same-key', label: 'Same key', title: 'Exact Camelot code match' },
  { id: 'energy-up', label: '+Energy', title: 'Higher energy than the current anchor' },
  { id: 'tight-bpm', label: '±3% BPM', title: 'Tight tempo match within ±3%' },
  { id: 'has-exits', label: 'No dead-ends', title: 'At least 1 clean onward mix in pool' },
] as const;

export type SuggestFilterId = (typeof SUGGEST_FILTER_OPTIONS)[number]['id'];

const DEAD_END_MIN_POOL = 4;
const DEAD_END_ZERO_PENALTY = 0.08;
const DEAD_END_ONE_PENALTY = 0.03;
const TEMPO_FACTORS = [1, 2, 0.5] as const;
const CLEAN_PITCH_PCT = 6;

export function formatPitchDelta(fromTempo?: number | null, toTempo?: number | null): string {
  const pct = pitchPercent(fromTempo, toTempo);
  if (pct == null) return '';
  const rounded = Math.round(pct * 10) / 10 || 0;
  // A true minus sign, as in the moves ("−1"), not a hyphen.
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '';
  const assessment = assessTransition({ tempo: fromTempo }, { tempo: toTempo });
  return `${sign}${Math.abs(rounded)}%${tempoFactorTag(assessment.tempoFactor)}`;
}

function lowerBound(arr: number[], target: number): number {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (arr[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function upperBound(arr: number[], target: number): number {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (arr[mid] <= target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Pre-buckets unpicked candidates into 24 sorted BPM arrays by Camelot code so counting clean
 * onward mixes (`mixesWith` + `±6%` across `1× / 2× / 0.5×`) takes ~O(log N) per candidate.
 */
function buildOnwardIndex(candidates: any[]) {
  const buckets = new Map<string, Map<number | null, number[]>>();
  for (const c of candidates) {
    if (!c?.camelot || !Number.isFinite(c.tempo) || c.tempo <= 0) continue;
    const meter = meterOf(c);
    let meters = buckets.get(c.camelot);
    if (!meters) buckets.set(c.camelot, (meters = new Map()));
    let values = meters.get(meter);
    if (!values) meters.set(meter, (values = []));
    values.push(c.tempo);
  }
  for (const meters of buckets.values()) {
    for (const values of meters.values()) values.sort((a, b) => a - b);
  }

  return function countCleanOnward(candidate: any): number {
    const code = typeof candidate?.camelot === 'string' ? candidate.camelot : '';
    const tempo = candidate?.tempo;
    if (!code || typeof tempo !== 'number' || !Number.isFinite(tempo) || tempo <= 0) return 0;

    const compatCodes = mixableSet(code);
    if (compatCodes.length === 0) return 0;

    const minEffective = tempo * (1 - CLEAN_PITCH_PCT / 100) - 1e-9;
    const maxEffective = tempo * (1 + CLEAN_PITCH_PCT / 100) + 1e-9;

    const meter = meterOf(candidate);
    let total = 0;
    for (const targetCode of compatCodes) {
      if (!targetCode) continue;
      const meters = buckets.get(targetCode);
      if (!meters) continue;
      for (const [other, arr] of meters) {
        if (meter != null && other != null && meter !== other) continue;
        // Disjoint windows, so half/double time never double-counts a track.
        for (const factor of TEMPO_FACTORS) {
          total += upperBound(arr, maxEffective / factor) - lowerBound(arr, minEffective / factor);
        }
      }
    }
    // The candidate always appears in its own 1x bucket.
    return Math.max(0, total - 1);
  };
}

interface HistoryEntry {
  picked: any[];
  branchUri: string | null;
  undoneTrack: any | null;
  queuedUriToRemove: string | null;
}

export interface SuggestionQueryOptions {
  query?: string;
  swapIndex?: number | null;
  filters?: Iterable<SuggestFilterId> | SuggestFilterId[] | null;
}

export function createBuilderSession(
  anchor: any,
  allCandidates: any[],
  { maxSuggestions = MAX_SUGGESTIONS }: { maxSuggestions?: number } = {},
) {
  let pool = Array.isArray(allCandidates) ? allCandidates.slice() : [];
  const picked: any[] = anchor ? [anchor] : [];
  let bias: BuilderBias = 'steady';
  let shown = maxSuggestions;
  // null means anchor follows the tail of `picked`; a track URI branches/inserts right after it.
  let branchUri: string | null = null;
  const activeFilters = new Set<SuggestFilterId>();
  const history: HistoryEntry[] = [];
  type Ranked = {
    candidate: any;
    score: number;
    onwardCount: number;
    rank: number;
    search: string;
  };
  let cached: { previous: any; next: any; bias: BuilderBias; scores: Ranked[] } | null = null;

  const visitedSet = () => new Set(picked.map((track) => track.uri));
  const unpicked = () => {
    const visited = visitedSet();
    return pool.filter((candidate) => candidate?.uri && !visited.has(candidate.uri));
  };

  const resolveAnchorIndex = (): number => {
    if (picked.length === 0) return -1;
    if (branchUri) {
      const idx = picked.findIndex((t) => t.uri === branchUri);
      if (idx >= 0 && idx < picked.length - 1) return idx;
      // If branchUri is at the tail (or no longer exists), normalize back to tail mode.
      branchUri = null;
    }
    return picked.length - 1;
  };

  const recordHistory = (undoneTrack: any = null, queuedUriToRemove: string | null = null) => {
    cached = null;
    history.push({
      picked: picked.slice(),
      branchUri,
      undoneTrack,
      queuedUriToRemove,
    });
  };

  function neighbors(swapIndex?: number | null) {
    if (swapIndex != null && picked[swapIndex] && picked.length > 1) {
      return { previous: picked[swapIndex - 1], next: picked[swapIndex + 1] };
    }
    const idx = resolveAnchorIndex();
    return { previous: picked[idx], next: picked[idx + 1] };
  }

  // Scores depend on the two neighbors, the bias and the set of available tracks.
  // Keep just the last ranking so typing, paging and toggling filters don't rescore the pool.
  const scorePool = (previous, next) => {
    if (cached && cached.previous === previous && cached.next === next && cached.bias === bias)
      return cached.scores;
    const candidates = unpicked();
    const guard = candidates.length >= DEAD_END_MIN_POOL && !next;
    const countOnward = buildOnwardIndex(candidates);
    const scores: Ranked[] = [];
    for (const candidate of candidates) {
      const from = previous ?? candidate;
      const to = previous ? candidate : next;
      const left = assessTransition(from, to, { bias });
      const right = previous && next ? assessTransition(candidate, next, { bias }) : null;
      const rank = Math.min(transitionRank(left.level), transitionRank(right?.level ?? left.level));
      const onwardCount = countOnward(candidate);
      let score = left.score - artistPenalty(from, to);
      if (right) score = 0.6 * score + 0.4 * (right.score - artistPenalty(candidate, next));
      if (guard && onwardCount < 2)
        score -= onwardCount === 0 ? DEAD_END_ZERO_PENALTY : DEAD_END_ONE_PENALTY;
      const search = [candidate.title, candidate.artist, candidate.camelot].join(' ').toLowerCase();
      scores.push({ candidate, score, onwardCount, rank, search });
    }
    scores.sort((a, b) => b.rank - a.rank || b.score - a.score);
    cached = { previous, next, bias, scores };
    return scores;
  };

  const tight = (a, b) => Math.abs(pitchPercent(a.tempo, b.tempo) ?? Infinity) <= 3;
  const rank = (input: string | SuggestionQueryOptions = '') => {
    const { q, filterSet } = normalizeQueryOptions(input, activeFilters);
    const { previous, next } = neighbors(typeof input === 'string' ? null : input?.swapIndex);
    if (!previous && !next) return { rows: [], total: 0, totalUnpicked: 0 };
    const scores = scorePool(previous, next);
    const guard = scores.length >= DEAD_END_MIN_POOL && !next;
    const scored =
      !q && !filterSet.size
        ? scores
        : scores.filter(({ candidate, rank, onwardCount, search }) => {
            if (q && !search.includes(q)) return false;
            if (filterSet.has('clean') && rank < transitionRank('great')) return false;
            if (filterSet.has('has-exits') && onwardCount === 0) return false;
            // Inserts and replacements must qualify on both new transitions. An opener has only a right side.
            const from = previous ?? candidate;
            const to = previous ? candidate : next;
            if (
              filterSet.has('energy-up') &&
              !(
                Number.isFinite(from.energy) &&
                Number.isFinite(to.energy) &&
                to.energy > from.energy
              )
            )
              return false;
            if (
              filterSet.has('same-key') &&
              (from.camelot !== to.camelot || (next && candidate.camelot !== next.camelot))
            )
              return false;
            if (
              filterSet.has('tight-bpm') &&
              (!tight(from, to) || (previous && next && !tight(candidate, next)))
            )
              return false;
            return true;
          });
    const rows = scored.slice(0, shown).map(({ candidate, score, onwardCount, rank }) => {
      const from = previous ?? candidate;
      const to = previous ? candidate : next;
      const fit = assessTransition(from, to);
      const right = previous && next ? assessTransition(candidate, next) : null;
      return {
        ...candidate,
        score,
        rank,
        onwardCount,
        isDeadEnd: guard && onwardCount === 0,
        move: fit.move,
        level: fit.level,
        pitch: formatPitchDelta(from.tempo, to.tempo),
        nextFit: right
          ? { level: right.level, move: right.move, targetCamelot: next.camelot }
          : null,
      };
    });
    return { rows, total: scored.length, totalUnpicked: scores.length };
  };

  return {
    neighbors,
    suggestionPage: rank,
    getPicked() {
      return picked.slice();
    },
    getPool() {
      return pool.slice();
    },
    getAnchorIndex() {
      return resolveAnchorIndex();
    },
    isBranching() {
      const idx = resolveAnchorIndex();
      return idx >= 0 && idx < picked.length - 1;
    },
    getBranchUri() {
      resolveAnchorIndex();
      return branchUri;
    },
    /**
     * Select any track in `Your set` as the active anchor for branching / mid-set insertion.
     * Passing `null`, an unknown URI, or the tail track URI returns to normal append-at-end mode.
     */
    setBranchAnchor(uri: string | null) {
      if (!uri) {
        branchUri = null;
      } else {
        const idx = picked.findIndex((t) => t.uri === uri);
        branchUri = idx >= 0 && idx < picked.length - 1 ? uri : null;
      }
      shown = maxSuggestions;
      return this.currentAnchor();
    },
    currentAnchor() {
      const idx = resolveAnchorIndex();
      return idx >= 0 ? (picked[idx] ?? null) : null;
    },
    nextNeighbor() {
      const idx = resolveAnchorIndex();
      return idx >= 0 && idx + 1 < picked.length ? (picked[idx + 1] ?? null) : null;
    },
    getBias() {
      return bias;
    },
    setBias(nextBias: string) {
      if (BIAS_OPTIONS.some((opt) => opt.id === nextBias)) {
        bias = nextBias as BuilderBias;
        shown = maxSuggestions;
      }
      return bias;
    },
    getFilters(): SuggestFilterId[] {
      return Array.from(activeFilters);
    },
    toggleFilter(filterId: SuggestFilterId): SuggestFilterId[] {
      if (SUGGEST_FILTER_OPTIONS.some((f) => f.id === filterId)) {
        if (activeFilters.has(filterId)) activeFilters.delete(filterId);
        else activeFilters.add(filterId);
        shown = maxSuggestions;
      }
      return Array.from(activeFilters);
    },
    clearFilters() {
      if (activeFilters.size > 0) {
        activeFilters.clear();
        shown = maxSuggestions;
      }
    },
    /** Rank a different set of candidates (or combined multi-crate pool). The set so far is untouched. */
    setPool(candidates: any[] | null | undefined) {
      cached = null;
      pool = Array.isArray(candidates) ? candidates.slice() : [];
      shown = maxSuggestions;
    },
    canUndo() {
      return history.length > 0;
    },
    /**
     * Insert `track` right after the active anchor (tail by default, or mid-set when branching).
     */
    pick(track: any) {
      if (!track?.uri || visitedSet().has(track.uri)) return false;
      recordHistory(track, track.uri);
      if (picked.length === 0) {
        picked.push(track);
        branchUri = null;
      } else {
        const idx = resolveAnchorIndex();
        const insertAt = idx + 1;
        picked.splice(insertAt, 0, track);
        // Keep chaining mid-set when branching; return to tail mode if inserted at the end.
        branchUri = insertAt < picked.length - 1 ? track.uri : null;
      }
      shown = maxSuggestions;
      return true;
    },
    /**
     * Replace a track at `index` (including `index === 0` to swap the seed/opener track!).
     */
    replaceAt(index: number, track: any) {
      if (!track?.uri || index < 0 || index >= picked.length) return null;
      const existingIdx = picked.findIndex((t) => t.uri === track.uri);
      if (existingIdx >= 0 && existingIdx !== index) return null;
      if (existingIdx === index) return picked[index];
      const previous = picked[index];
      recordHistory(track, track.uri);
      picked[index] = track;
      if (branchUri === previous?.uri) {
        branchUri = index < picked.length - 1 ? track.uri : null;
      }
      shown = maxSuggestions;
      return previous ?? null;
    },
    /**
     * Reorder a track inside `Your set` from `fromIndex` to `toIndex` (drag-and-drop or keyboard).
     */
    move(fromIndex: number, toIndex: number): boolean {
      if (
        picked.length <= 1 ||
        fromIndex < 0 ||
        fromIndex >= picked.length ||
        toIndex < 0 ||
        toIndex >= picked.length ||
        fromIndex === toIndex
      ) {
        return false;
      }
      recordHistory(picked[fromIndex], null);
      const [moved] = picked.splice(fromIndex, 1);
      picked.splice(toIndex, 0, moved);
      resolveAnchorIndex();
      shown = maxSuggestions;
      return true;
    },
    /**
     * Move `uri` up (`delta = -1`) or down (`delta = +1`) by one slot.
     */
    moveBy(uri: string, delta: number): number {
      const from = picked.findIndex((t) => t.uri === uri);
      if (from < 0) return -1;
      const to = from + delta;
      if (to < 0 || to >= picked.length) return -1;
      return this.move(from, to) ? to : -1;
    },
    /**
     * Undo the most recent mutation (pick, removal, seed swap, or reorder).
     * Returns the undone track (e.g. the track removed when undoing a pick) or `null` if empty.
     */
    undo() {
      const entry = history.pop();
      if (!entry) return null;
      cached = null;
      const currentSnapshot = picked.slice();
      picked.length = 0;
      picked.push(...entry.picked);
      branchUri = entry.branchUri;
      resolveAnchorIndex();
      shown = maxSuggestions;
      const fallback = currentSnapshot[currentSnapshot.length - 1] ?? picked[0] ?? null;
      const undone = entry.undoneTrack ?? fallback;
      if (undone && typeof undone === 'object') {
        return entry.queuedUriToRemove
          ? { ...undone, _unqueuedUri: entry.queuedUriToRemove }
          : undone;
      }
      return undone;
    },
    /**
     * Remove a track at `index` from `Your set`. Any track (including `index === 0`!) can be
     * removed whenever `picked.length > 1`; only the sole remaining track cannot be deleted.
     */
    removeAt(index: number) {
      if (picked.length <= 1 || index < 0 || index >= picked.length) return null;
      const target = picked[index];
      recordHistory(target, null);
      const [removed] = picked.splice(index, 1);
      if (branchUri === removed?.uri) {
        branchUri = index - 1 >= 0 && index - 1 < picked.length - 1 ? picked[index - 1].uri : null;
      }
      resolveAnchorIndex();
      shown = maxSuggestions;
      return removed ?? null;
    },
    restoreDraft(tracks: any[], nextBias?: string) {
      if (!Array.isArray(tracks) || tracks.length < 2) return false;
      const byUri = new Map<string, any>();
      for (const track of tracks) {
        if (track?.uri && !byUri.has(track.uri)) byUri.set(track.uri, track);
      }
      const deduped = Array.from(byUri.values());
      if (deduped.length < 2) return false;
      cached = null;
      picked.length = 0;
      picked.push(...deduped);
      history.length = 0;
      branchUri = null;
      if (nextBias && BIAS_OPTIONS.some((opt) => opt.id === nextBias)) {
        bias = nextBias as BuilderBias;
      }
      shown = maxSuggestions;
      return true;
    },
    /** Total unpicked candidates before text/pill filtering. */
    unpickedCount() {
      return picked.length > 0 ? unpicked().length : 0;
    },
    suggestionCount(input: string | SuggestionQueryOptions = '') {
      return rank(input).total;
    },
    moreCount(input: string | SuggestionQueryOptions = '') {
      return Math.max(0, Math.min(maxSuggestions, rank(input).total - shown));
    },
    showMore(input: string | SuggestionQueryOptions = '', total = rank(input).total) {
      if (total > shown) shown += maxSuggestions;
      return shown;
    },
    suggestions(input: string | SuggestionQueryOptions = '') {
      return rank(input).rows;
    },
  };
}

function normalizeQueryOptions(
  queryOrOptions: string | SuggestionQueryOptions,
  sessionFilters: ReadonlySet<SuggestFilterId>,
): { q: string; filterSet: ReadonlySet<SuggestFilterId> } {
  if (typeof queryOrOptions === 'string' || queryOrOptions == null) {
    return {
      q: String(queryOrOptions || '')
        .trim()
        .toLowerCase(),
      filterSet: sessionFilters,
    };
  }
  const q = String(queryOrOptions.query || '')
    .trim()
    .toLowerCase();
  const filterSet =
    queryOrOptions.filters != null ? new Set(queryOrOptions.filters) : sessionFilters;
  return { q, filterSet };
}
