/** Spotify exposes this internal timing sample while the Mix editor is playing. */
export interface MixOverlap {
  trackAUri: string;
  trackBUri: string;
  startAMs: number;
  startBMs: number;
  durationMs: number;
  durationBars?: number;
  bpmA?: number;
  bpmB?: number;
  isBeatmatched?: boolean;
  itemSpeedA?: number;
  itemSpeedB?: number;
  speedB?: number;
}

export interface PreviewSample {
  currentTrack: 'track_a' | 'track_b';
  positionMs: number;
  timestamp: number;
  isPlaying: boolean;
  isBuffering: boolean;
  overlap: MixOverlap;
}

export interface RibbonGrid {
  id: string;
  durationMs: number;
  bars: number;
  beatMs: number;
}

export function ribbonGrid(o?: MixOverlap): RibbonGrid | null {
  if (!o?.trackAUri || !o.trackBUri || !Number.isFinite(o.durationMs) || o.durationMs < 100)
    return null;
  const { durationMs, durationBars = 0 } = o;
  // Mix expresses a beatmatched overlap in four-beat bars. An unmetered fade can
  // still have a visual handoff, but mustn't invent a BPM or a countdown.
  const period = durationMs / (durationBars * 4);
  const matched =
    o.isBeatmatched === true &&
    Number.isInteger(durationBars) &&
    period >= 200 &&
    period <= 1500 &&
    [o.itemSpeedA, o.itemSpeedB, o.speedB].every(
      (v) => v === undefined || (Number.isFinite(v) && v > 0),
    );
  return {
    id: [o.trackAUri, o.trackBUri, o.startAMs, o.startBMs, durationMs, durationBars, matched].join(
      '|',
    ),
    durationMs,
    bars: matched ? durationBars : 0,
    beatMs: matched ? period : 0,
  };
}

/** Keep each choice inside the mix. Marking a matched mix snaps to its closest beat. */
export function handoffMs(grid: RibbonGrid, requested: number): number {
  const { beatMs, durationMs } = grid;
  const mark = Number.isFinite(requested) ? requested : durationMs / 2;
  const step = beatMs || Math.min(100, durationMs / 4);
  const rounded = beatMs ? Math.round(mark / beatMs) * beatMs : mark;
  return Math.max(step, Math.min(durationMs - step, rounded));
}

export function ribbonFrame(grid: RibbonGrid, positionMs: number, cueMs: number) {
  const { durationMs, beatMs, bars } = grid;
  const unit = beatMs || Math.min(500, durationMs / 8);
  const beat = (positionMs - cueMs) / unit;
  return {
    beat,
    bars,
    start: -cueMs / unit,
    end: (durationMs - cueMs) / unit,
    count: beatMs > 0 && cueMs >= 4 * beatMs && beat >= -4 && beat < 0 ? Math.ceil(-beat) : 0,
  };
}

export type RibbonFrame = ReturnType<typeof ribbonFrame>;

/**
 * Map the active track back onto a single overlap timeline. Spotify's native editor
 * advances the A anchor through the normal switch to B. Only jump to B on a seek
 * or after losing the anchor (pause, buffer, changed pair, etc.).
 */
export function createPreviewClock() {
  let origin: number | null = null;
  let previousStamp = NaN;
  let previousPosition = NaN;
  let previousSide = '';
  function reset() {
    origin = null;
    previousStamp = previousPosition = NaN;
    previousSide = '';
  }
  return {
    reset,
    read(sample: PreviewSample, now = performance.now(), wall = Date.now()) {
      const { currentTrack, overlap, positionMs, timestamp } = sample;
      if (!sample.isPlaying || sample.isBuffering) {
        reset();
        return null;
      }
      if (currentTrack !== 'track_a' && currentTrack !== 'track_b') return null;
      const start = currentTrack === 'track_a' ? overlap.startAMs : overlap.startBMs;
      if (![start, positionMs, timestamp].every(Number.isFinite) || timestamp <= 0) return null;
      const offset = positionMs - start + Math.max(0, wall - timestamp);
      const changed =
        timestamp !== previousStamp ||
        positionMs !== previousPosition ||
        currentTrack !== previousSide;
      if (
        origin === null ||
        (changed && (currentTrack === 'track_a' || Math.abs(offset - (now - origin)) > 250))
      ) {
        origin = now - offset;
      }
      previousStamp = timestamp;
      previousPosition = positionMs;
      previousSide = currentTrack;
      return now - origin;
    },
  };
}
