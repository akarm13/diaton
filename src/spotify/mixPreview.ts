import { isPlaylistUri } from './uri.ts';

// Spotify's desktop Mix editor owns the audio, transition recipe and saved playback context.
// These APIs are version-dependent and are not in Spicetify's public type definitions.
interface Recipe {
  preset?: { id: number; type?: number; volumeStyleOverride?: { id: number } };
  isPresetIdOverride?: boolean;
  overlap?: {
    trackAUri: string;
    trackBUri: string;
    durationMs: number;
    isBeatmatched: boolean;
    durationBars?: number;
    speedB?: number;
  };
}

interface Candidates {
  autoTransition?: Recipe | null;
  beatmatchedCandidate?: Recipe | null;
  beatmatchOverrideAllowed?: boolean;
}

interface PreviewEvent {
  status: 'idle' | 'loading' | 'playing' | 'paused' | 'error';
  trackAUri?: string;
  trackBUri?: string;
}

interface MixingAPI {
  getAutoTransitionCandidatesForTrackPair?(a: string, b: string): Promise<Candidates>;
  getAutoTransitionForTrackPair?(a: string, b: string): Promise<Recipe | null>;
  playTransitionPreview(recipe: Recipe, context: string, a: string, b: string): Promise<void>;
  cleanupTransitionPreview(): Promise<void>;
  subscribeToPreviewState(cb: (event: PreviewEvent) => void): () => void;
  getTransitionPreviewState?(): PreviewEvent;
  isTransitionPreviewActive?(): boolean;
}

export type MixPhase = 'loading' | 'beatmatched' | 'crossfade' | 'returning';

export class MixUnavailable extends Error {}

// Spotify's Mix preset IDs. A beatmatched grid can still be paired with Simple Cut,
// Reverb Cut, Riser Cut, Reverb Riser Cut or Echo Cut. Select Fade on the preview
// copy in that case, without mutating Spotify's cached recipe or saving anything.
const FADE_PRESET = 1;
const CUT_PRESETS = new Set([11, 12, 13, 14, 15]);
const CUT_VOLUME_STYLE = 1;

function withFade(recipe: Recipe): Recipe {
  const preset = recipe.preset;
  if (
    !preset ||
    (!CUT_PRESETS.has(preset.id) && preset.volumeStyleOverride?.id !== CUT_VOLUME_STYLE)
  ) {
    return recipe;
  }
  return {
    ...recipe,
    isPresetIdOverride: true,
    preset: { id: FADE_PRESET, type: preset.type ?? 0 },
  };
}

export function isNativePreview(item: any): boolean {
  const flag = item?.metadata?.is_transition_preview;
  return (
    flag === 'true' ||
    flag === true ||
    /^(automix_preview_[ab]_|preview_[12]$)/.test(item?.uid ?? '')
  );
}

function chooseMix(
  { autoTransition: auto, beatmatchedCandidate, beatmatchOverrideAllowed }: Candidates,
  a: string,
  b: string,
) {
  const usable = (recipe?: Recipe | null) => {
    const o = recipe?.overlap;
    if (
      !o ||
      o.trackAUri !== a ||
      o.trackBUri !== b ||
      !recipe.preset ||
      !Number.isInteger(recipe.preset.id) ||
      recipe.preset.id <= 0 ||
      !Number.isFinite(o.durationMs) ||
      o.durationMs <= 0
    )
      return null;
    // Use the same beat grid requirements as Spotify's Beatmatch toggle.
    const { durationBars = 0, speedB = 0 } = o;
    if (
      o.isBeatmatched &&
      (!Number.isInteger(durationBars) ||
        durationBars <= 0 ||
        !Number.isFinite(speedB) ||
        speedB <= 0)
    )
      return null;
    return { recipe, overlap: o };
  };
  const ranked = usable(auto);
  if (ranked?.overlap.isBeatmatched || beatmatchOverrideAllowed === false) return ranked;
  const alternate = usable(beatmatchedCandidate);
  return alternate?.overlap.isBeatmatched ? alternate : ranked;
}

function ensureAvailable(api: MixingAPI, player: any) {
  const status = api.getTransitionPreviewState?.()?.status;
  if (
    (status && status !== 'idle' && status !== 'error') ||
    api.isTransitionPreviewActive?.() ||
    isNativePreview(player?.data?.item)
  ) {
    throw new MixUnavailable('Finish the current Spotify Mix preview first.');
  }
}

function snapshot(player: any) {
  const data = player?.data;
  return {
    uri: data?.item?.uri,
    uid: data?.item?.uid,
    context: data?.context?.uri,
    position: data?.item ? (player.getProgress?.() ?? data.positionAsOfTimestamp) : null,
    playing: data?.item
      ? (player.isPlaying?.() ?? (data.isPaused == null ? null : !data.isPaused))
      : null,
  };
}

type Playback = ReturnType<typeof snapshot>;
function sameItem(a: Playback, b: Playback) {
  return a.uri === b.uri && a.context === b.context && a.uid === b.uid;
}

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// Native cleanup normally returns to the exact player context on its own. Only correct a
// drift or a missed resume on the very same queue item. Never replay a URI over a manual skip.
async function restore(api: MixingAPI, player: any, original: Playback) {
  // Spotify's cleanup may resume *whatever* is paused if the original track was playing.
  // Remember a manual selection made during the preview so its pause can be preserved.
  const currentItem = player?.data?.item;
  const atEnd =
    currentItem && !isNativePreview(currentItem) && !api.isTransitionPreviewActive?.()
      ? snapshot(player)
      : null;
  const selection = atEnd?.uri && !sameItem(original, atEnd) ? atEnd : null;
  await bounded(api.cleanupTransitionPreview());
  if (!original.uri) return;
  for (let i = 0; i < 20; i++) {
    if (
      api.isTransitionPreviewActive?.() ||
      isNativePreview(player.data?.item) ||
      !player.data?.item
    ) {
      await delay(50);
      continue;
    }
    const current = snapshot(player);
    if (selection) {
      if (sameItem(selection, current) && selection.playing === false && current.playing === true) {
        player.pause?.();
      }
      return;
    }
    if (!sameItem(original, current)) return;
    if (
      Math.abs(current.position - original.position) > 500 &&
      Number.isFinite(original.position)
    ) {
      player.seek?.(Math.max(0, Math.round(original.position)));
    }
    if (original.playing === true && current.playing === false) player.play?.();
    if (original.playing === false && current.playing === true) player.pause?.();
    return;
  }
}

// Cancelling a recipe lookup is immediate. Once a play command has been sent, let it
// settle before issuing cleanup, otherwise a late preview could replace the restored track.
async function bounded<T>(work: Promise<T>, signal?: AbortSignal): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel!: () => void;
  const limit = new Promise<never>((_, reject) => {
    cancel = () => reject(signal?.reason);
    signal?.addEventListener('abort', cancel, { once: true });
    timer = setTimeout(
      () => reject(new MixUnavailable('Spotify Mix timed out. Try again.')),
      10_000,
    );
  });
  try {
    return await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}

export async function runMixPreview(
  a: string,
  b: string,
  signal: AbortSignal,
  phase: (value: MixPhase) => void,
) {
  if (signal.aborted) return;
  const { Platform, Player: player } = (globalThis as any).Spicetify ?? {};
  const api: MixingAPI = Platform?.PlaylistMixingAPI;
  if (
    typeof api?.playTransitionPreview !== 'function' ||
    typeof api.cleanupTransitionPreview !== 'function' ||
    typeof api.subscribeToPreviewState !== 'function' ||
    !(api.getAutoTransitionCandidatesForTrackPair || api.getAutoTransitionForTrackPair)
  ) {
    throw new MixUnavailable(
      'Spotify Mix previews are unavailable on this client. Try updating Spotify and Spicetify.',
    );
  }

  ensureAvailable(api, player);
  const before = snapshot(player);
  const candidates = api.getAutoTransitionCandidatesForTrackPair
    ? await bounded(api.getAutoTransitionCandidatesForTrackPair(a, b), signal)
    : { autoTransition: await bounded(api.getAutoTransitionForTrackPair!(a, b), signal) };
  if (signal.aborted) return;
  const original = snapshot(player);
  if (!sameItem(original, before) || original.playing !== before.playing) return;
  const mix = chooseMix(candidates ?? {}, a, b);
  if (!mix) throw new MixUnavailable('Spotify has no mix for these two songs. Try another pair.');
  ensureAvailable(api, player);
  const playlist = /^\/playlist\/([a-zA-Z0-9]{22})(?:\/|$)/.exec(
    Platform.History?.location?.pathname ?? '',
  );
  const context = playlist
    ? 'spotify:playlist:' + playlist[1]
    : isPlaylistUri(original.context)
      ? original.context
      : 'spotify:mixing:preview';

  let started = false;
  let live = false;
  let lost = false;
  let failed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let finish!: () => void;
  const done = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const cancel = () => {
    // Spotify ignores stop until the preview actually owns the device. If a start is
    // still in transit, wait for its first playing event or the startup timeout.
    if (live || !api.isTransitionPreviewActive || api.isTransitionPreviewActive()) finish();
  };
  const unsubscribe = api.subscribeToPreviewState((event) => {
    if (!started) return; // Subscription immediately replays the last state, usually idle.
    if ((event.trackAUri && event.trackAUri !== a) || (event.trackBUri && event.trackBUri !== b)) {
      lost = true;
      finish();
    } else if (event.status === 'error') {
      failed = true;
      finish();
    } else if (event.status === 'idle') {
      finish();
    } else if (!live && (event.status === 'playing' || event.status === 'paused')) {
      live = true;
      if (signal.aborted) return finish();
      clearTimeout(timer);
      timer = setTimeout(finish, Math.min(120_000, mix.overlap.durationMs + 12_000));
      phase(mix.overlap.isBeatmatched ? 'beatmatched' : 'crossfade');
    }
  });
  signal.addEventListener('abort', cancel, { once: true });
  try {
    started = true;
    await bounded(api.playTransitionPreview(withFade(mix.recipe), context, a, b));
    // Spotify emits idle at the natural end. Bound missing events and stalled devices.
    if (!live) timer = setTimeout(finish, 8_000);
    await done;
    if (!signal.aborted && !lost && (failed || !live)) {
      throw new MixUnavailable('Spotify couldn’t play this mix. Try playing on this computer.');
    }
  } finally {
    signal.removeEventListener('abort', cancel);
    clearTimeout(timer);
    unsubscribe();
    if (!lost) {
      phase('returning');
      await restore(api, player, original);
    }
  }
}
