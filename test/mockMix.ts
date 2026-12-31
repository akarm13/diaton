export function recipe(a: string, b: string, matched = true) {
  return {
    overlap: {
      trackAUri: a,
      trackBUri: b,
      durationMs: 8400,
      isBeatmatched: matched,
      durationBars: matched ? 4 : 0,
      speedB: matched ? 1.03 : 1,
    },
    preset: { id: 1 },
  };
}

// Like Spotify's Mix editor, subscribers get an immediate initial event and play()
// resolves when playback is requested, before the final idle event.
export function mockMix() {
  const listeners = new Set<(event: any) => void>();
  let state: any = { status: 'idle' };
  const events: any[] = [];
  function emit(status: string, trackAUri?: string, trackBUri?: string) {
    state = { status, trackAUri, trackBUri };
    listeners.forEach((fn) => fn(state));
  }
  const api = {
    getAutoTransitionCandidatesForTrackPair: async (a: string, b: string): Promise<any> => ({
      autoTransition: recipe(a, b, false),
      beatmatchedCandidate: recipe(a, b),
      beatmatchOverrideAllowed: true,
    }),
    getTransitionPreviewState: () => state,
    subscribeToPreviewState(cb: (event: any) => void) {
      listeners.add(cb);
      cb(state);
      return () => listeners.delete(cb);
    },
    async playTransitionPreview(mix: any, context: string, a: string, b: string) {
      events.push({ mix, context, a, b });
      emit('loading', a, b);
      emit('playing', a, b);
    },
    async cleanupTransitionPreview() {
      events.push('cleanup');
      emit('idle');
    },
  };
  return { api, emit, listeners, events };
}
