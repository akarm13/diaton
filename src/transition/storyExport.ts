import { ribbonRequest } from '../spotify/bridge.ts';
import {
  BATCH_FRAMES,
  renderFrames,
  SAMPLE_RATE,
  STORY_FPS,
  storyWindow,
  type StoryFrames,
  type StoryPlan,
} from './ribbonFrames.ts';
import { workerSource } from './ribbonWorkerSource.ts';

export type StorySource = Pick<StoryPlan, 'tracks' | 'grid' | 'cueMs' | 'style' | 'countdown'>;

/** A window from a file explicitly picked on this computer. The helper receives only
 * the selected section as headerless stereo PCM, never a filename or a device ID. */
export function audioWindow(buffer: AudioBuffer, start: number, frames: number) {
  const samples = (frames * SAMPLE_RATE) / STORY_FPS;
  const first = Math.round(start * SAMPLE_RATE);
  if (
    buffer.sampleRate !== SAMPLE_RATE ||
    buffer.numberOfChannels < 1 ||
    buffer.numberOfChannels > 2 ||
    !Number.isInteger(first) ||
    first < 0 ||
    first + samples > buffer.length
  )
    throw new Error('Choose a mono or stereo file long enough for the clip.');
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels === 1 ? left : buffer.getChannelData(1);
  const out = new DataView(new ArrayBuffer(samples * 4));
  const sample = (v: number) => Math.max(-32768, Math.min(32767, Math.round(v * 32768)));
  for (let i = 0; i < samples; i++) {
    out.setInt16(i * 4, sample(left[i + first]), true);
    out.setInt16(i * 4 + 2, sample(right[i + first]), true);
  }
  return out.buffer;
}

export function makeStoryUpload(
  plan: StoryPlan,
  frames: StoryFrames,
  pcm?: ArrayBuffer,
  batch?: { total: number; offset: number; session: string },
) {
  const header =
    JSON.stringify({
      format: batch ? 'ribbons-2' : 'ribbons-1',
      ...batch,
      ...(plan.style
        ? {
            style: plan.style,
            countdown:
              plan.countdown !== false &&
              plan.grid.beatMs > 0 &&
              plan.cueMs >= 4 * plan.grid.beatMs,
          }
        : {}),
      from: plan.tracks[0].title.slice(0, 120),
      to: plan.tracks[1].title.slice(0, 120),
      audio: Boolean(pcm),
      sizes: frames.sizes,
    }) + '\n';
  return new Blob([header, ...(pcm ? [pcm] : []), frames.jpeg], {
    type: 'application/octet-stream',
  });
}

async function renderOffline(
  plan: StoryPlan,
  progress: (count: number) => void,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  if (!workerSource || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined')
    return renderFrames(plan, progress, signal);
  const url = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
  let worker: Worker | undefined;
  let began = false;
  let onAbort: () => void = () => {};
  try {
    worker = new Worker(url);
    const runner = worker;
    return await new Promise<StoryFrames>((resolve, reject) => {
      onAbort = () => reject(signal.reason);
      signal.addEventListener('abort', onAbort, { once: true });
      runner.onerror = (event) => {
        event.preventDefault();
        reject(new Error(event.message || 'Story renderer stopped.'));
      };
      runner.onmessage = ({ data }) => {
        if (data.error) reject(new Error(data.error));
        else if (data.result) resolve(data.result);
        else if (data.done) {
          began = true;
          progress(data.done);
        }
      };
      runner.postMessage(plan);
    });
  } catch (error) {
    if (signal.aborted || began) throw error;
    // A few Spotify builds disallow blob workers or lack the offscreen canvas API.
    worker?.terminate();
    return renderFrames(plan, progress, signal);
  } finally {
    signal.removeEventListener('abort', onAbort);
    worker?.terminate();
    URL.revokeObjectURL(url);
  }
}

export async function exportStory(
  source: StorySource,
  seconds: number,
  audio: AudioBuffer | undefined,
  fileCue: number | undefined,
  progress: (message: string, encoding: boolean) => void,
  signal: AbortSignal,
) {
  const { frames, reveal, start } = storyWindow(seconds, audio?.duration, fileCue);
  const plan = { ...source, frames, reveal };
  progress('Checking local helper…', false);
  const status = await ribbonRequest('status', signal);
  if (status.ribbons === undefined)
    throw new Error('Update Diaton Helper to 2.7.0 or later and restart it.');
  if (!status.ribbons)
    throw new Error('Story export requires FFmpeg and Pillow in the local helper.');
  if (seconds > (status.story_max_seconds ?? 30))
    throw new Error('Update Diaton Helper and restart it to export longer Stories.');
  signal.throwIfAborted();
  const pcm = audio ? audioWindow(audio, start, frames) : undefined;
  // Old local helpers expect a single upload. Current helpers encode each short
  // batch before accepting the next, so a two-minute export never buffers two minutes of JPEGs.
  const chunked = Boolean(status.story_max_seconds) && frames > BATCH_FRAMES;
  const step = chunked ? BATCH_FRAMES : frames;
  let session = '';
  try {
    progress('Rendering 0%', false);
    for (let offset = 0; offset < frames; offset += step) {
      const length = Math.min(step, frames - offset);
      const last = offset + length === frames;
      const video = await renderOffline(
        { ...plan, offset, frames: length },
        (count) =>
          progress('Rendering ' + Math.floor((100 * (offset + count)) / frames) + '%', false),
        signal,
      );
      signal.throwIfAborted();
      if (last) progress('Saving MP4…', true);
      const body = makeStoryUpload(
        plan,
        video,
        offset === 0 ? pcm : undefined,
        chunked ? { total: frames, offset, session } : undefined,
      );
      // Finish an in-flight batch even after Cancel so the first response returns
      // its cleanup token. Aborting that request would strand the job until timeout.
      const saved = await ribbonRequest('ribbons', undefined, body);
      if (last) {
        if (!saved.file || saved.frames !== frames || saved.audio !== Boolean(audio))
          throw new Error('Could not verify the saved Story.');
        session = '';
        return String(saved.file);
      }
      if (
        !saved.session ||
        (session && session !== saved.session) ||
        saved.received !== offset + length
      )
        throw new Error('The local helper did not confirm the Story frames.');
      session = saved.session;
      signal.throwIfAborted();
    }
    throw new Error('No Story frames to export.');
  } finally {
    if (session)
      await ribbonRequest('cancel-story', undefined, JSON.stringify({ session })).catch(() => {});
  }
}
