import type { RibbonPair } from './ribbonArt.ts';
import { createStoryArt, type StoryLook } from './storyArt.ts';
import { ribbonFrame, type RibbonGrid } from './ribbonClock.ts';

export const STORY_FPS = 60;
export const SAMPLE_RATE = 48000;
export const MAX_STORY_SECONDS = 120;
export const BATCH_FRAMES = STORY_FPS * 4;
const MAX_FRAMES_BYTES = 360 * 1024 * 1024;

export interface StoryPlan extends StoryLook {
  tracks: RibbonPair;
  grid: RibbonGrid;
  cueMs: number;
  frames: number;
  reveal: number;
  /** Absolute timeline index of this batch, including its first frame. */
  offset?: number;
}

/** Cover the overlap plus two bars of context on each side. Unmetered fades
 * use two seconds per side. Never suggest more than the supplied mix contains. */
export function suggestedLength(grid: RibbonGrid, available = Infinity) {
  const room = grid.beatMs ? 8 * grid.beatMs : 2000;
  const seconds = Math.ceil((grid.durationMs + room * 2) / 1000);
  return Math.min(MAX_STORY_SECONDS, Math.floor(available), Math.max(8, seconds));
}

/** Center the handoff where possible. At file edges shift the window instead of padding audio. */
export function storyWindow(seconds: number, audioSeconds?: number, fileCue?: number) {
  if (!Number.isInteger(seconds) || seconds < 4 || seconds > MAX_STORY_SECONDS)
    throw new Error('Choose a length from 4 to ' + MAX_STORY_SECONDS + ' seconds.');
  const frames = seconds * STORY_FPS;
  if (audioSeconds === undefined) return { frames, reveal: frames / 2, start: 0 };
  if (!Number.isFinite(audioSeconds) || audioSeconds < seconds)
    throw new Error('Choose a shorter clip or a longer audio file.');
  const cue = fileCue ?? audioSeconds / 2;
  if (!Number.isFinite(cue) || cue < 0 || cue >= audioSeconds)
    throw new Error('Set the handoff within the audio file.');
  const start = Math.min(Math.max(cue - seconds / 2, 0), audioSeconds - seconds);
  const reveal = Math.min(frames - 1, Math.round((cue - start) * STORY_FPS));
  return { frames, reveal, start };
}

export function frameAt(plan: StoryPlan, index: number) {
  const position = plan.cueMs + ((index + (plan.offset ?? 0) - plan.reveal) * 1000) / STORY_FPS;
  const frame = ribbonFrame(plan.grid, position, plan.cueMs);
  if (plan.countdown === false) frame.count = 0;
  return frame;
}

export interface StoryFrames {
  jpeg: Blob;
  sizes: number[];
}

async function jpeg(canvas: HTMLCanvasElement | OffscreenCanvas, quality: number): Promise<Blob> {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type: 'image/jpeg', quality });
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (data) => (data ? resolve(data) : reject(new Error('Could not encode a story frame.'))),
      'image/jpeg',
      quality,
    ),
  );
}

/** Render at deterministic timestamps, independent of the preview FPS and local display delay. */
export async function renderFrames(
  plan: StoryPlan,
  progress: (frames: number) => void,
  signal?: AbortSignal,
): Promise<StoryFrames> {
  const art =
    typeof document === 'undefined'
      ? createStoryArt(
          plan.tracks,
          plan.style,
          (width, height) => new OffscreenCanvas(width, height),
        )
      : createStoryArt(plan.tracks, plan.style, (width, height) =>
          Object.assign(document.createElement('canvas'), { width, height }),
        );
  let bytes = 0;
  let quality = 0.94;
  const parts: Blob[] = [];
  for (let index = 0; index < plan.frames; index++) {
    signal?.throwIfAborted();
    art.draw(frameAt(plan, index));
    // Use the bytes still available per frame. Detailed frames at 0.94 can exceed
    // 400 KB, while a 30-second Story has about 210 KB per frame. Re-encode that
    // frame before appending it, then keep the fitted quality for subsequent frames.
    const allowance = Math.floor((MAX_FRAMES_BYTES - bytes) / (plan.frames - index));
    let part = await jpeg(art.canvas, quality);
    while (part.size > allowance && quality > 0.5) {
      signal?.throwIfAborted();
      quality = Math.max(0.5, quality - 0.02);
      part = await jpeg(art.canvas, quality);
    }
    bytes += part.size;
    if (bytes > MAX_FRAMES_BYTES)
      throw new Error('This export is too large. Choose a shorter clip.');
    parts.push(part);
    if (parts.length % 12 === 0) progress(parts.length);
  }
  return { jpeg: new Blob(parts), sizes: parts.map((p) => p.size) };
}
