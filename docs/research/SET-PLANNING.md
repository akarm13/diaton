# Better transitions and DJ sets in Diaton

**Recommendation** — Make the transition between two tracks the place to audition, compare and
repair a set. Start with a short list of transitions worth hearing. Keep the rest of the running
order intact unless the listener chooses a change. Once a pair sounds right, let the listener
[share a transition](#phase-4-share-a-transition) from that same row.

This is a research note for [Diaton v2.5.0](../../CHANGELOG.md), based on the source at
`913610f`, Spicetify 2.47.0 and Spotify desktop 1.3.14.3042 on Windows. The desktop menu and
playlist were inspected directly. The API notes below come from the installed client code and
Diaton's preview implementation. No experiments were toggled, songs played for testing, native
recipes written or playlists modified. Mac behavior and the sound of individual mixes remain
untested.

## What Spotify already provides

[Mixed Playlists](https://support.spotify.com/us/article/mixed-playlists/) gives Premium listeners
Auto transitions and an editor for individual pairs on desktop and mobile. The editor handles
volume, EQ and effects. Editing needs a connection. Spotify says playback over Spotify Connect
uses ordinary playlist playback, so a successful local preview cannot guarantee a mix on a
remote speaker. [Smart Reorder](https://newsroom.spotify.com/2026-02-25/smart-reorder-playlist-mixing/)
already sequences by key and BPM. [Spotify Radio](https://support.spotify.com/us/article/spotify-radio/)
is a source of related tracks. The gap for Diaton is choosing _where_ a song fits, preserving
the important moments and explaining what changes if you move it.

### Experiments observed

In Spotify, open the profile menu → **Experimental features** and search for `mix` or
`transition`. These values describe this installation. They can differ by account, build and OS.

| Internal name                                                                                                                | Observed | Meaning for Diaton                                                                                              |
| ---------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------- |
| `enableBackendAutoTransition`                                                                                                | On       | Spotify may have a different automatic transition for a playlist pair than for two standalone tracks.           |
| `transitionRowInteractionVariant`                                                                                            | `EDIT`   | Clicking a native transition row opens editing on this configuration. Leave the native click alone.             |
| `enableMixCompatibleTrackBadge`                                                                                              | Off      | The description concerns track subtitles. Its presence does not establish a recommendation or pair-ranking API. |
| `enableTransitionPeekNavigation`                                                                                             | Off      | Adjacent-pair navigation is experimental. Offer previous and next review controls in Diaton independently.      |
| `enableWaveformPreviewColumn`                                                                                                | On       | The mixed playlist already shows waveform, key and BPM columns.                                                 |
| `enablePlaylistMixingLoopHalving`, `enablePlaylistMixingCurveShapePresets`, `enablePlaylistMixingVirtualizedCanvasWaveforms` | On       | Editor affordances. Keep the native editor responsible for the timeline and curves.                             |
| `enableMixingDjController`                                                                                                   | Off      | Hardware controls are unrelated to transition ranking.                                                          |

Neither the `discovery` nor `reorder` search exposed a dedicated transition discovery switch
or public Smart Reorder method. This only describes the inspected build. The Automix playback
setting, playlist Mix editor and Song Radio are distinct features.

[Spicetify's experimental menu](https://github.com/spicetify/cli/blob/v2.47.0/jsHelper/expFeatures.js)
uses remote configuration and local overrides. The flag values are useful for diagnostics.
Feature-detect the methods on each client instead of changing users' flags. The
[Spicetify Platform documentation](https://spicetify.app/docs/development/api-wrapper/methods/platform)
warns that client internals can change. Avoid a dependency on public Audio Analysis or
Recommendations access given [Spotify's API restrictions](https://developer.spotify.com/blog/2024-11-27-changes-to-the-web-api).

### A read-only capability check

This snippet is for a Spicetify extension context. It reads selected menu values from
Spicetify's local cache and checks method presence. The cache can be absent or stale.
A positive result doesn't prove the current account, device or pair can use the feature.

```js
const flags = [
  'enableBackendAutoTransition',
  'enableMixCompatibleTrackBadge',
  'transitionRowInteractionVariant',
  'enableTransitionPeekNavigation',
  'enableWaveformPreviewColumn',
];
try {
  const menu = JSON.parse(localStorage.getItem('spicetify-exp-features') || '{}');
  console.table(flags.map((name) => ({ name, cached: menu?.[name]?.value ?? 'unknown' })));
} catch {
  console.info('Experimental menu cache unavailable');
}
const mix = globalThis.Spicetify?.Platform?.PlaylistMixingAPI;
const names = [
  'getAutoTransitionCandidatesForTrackPair',
  'getAutoTransitionForTrackPair',
  'getComposedTransitionForTrackPair',
  'getCustomTransitionForTrackPair',
  'getBackendAutoTransitionForTrackPair',
  'playTransitionPreview',
  'getTransitionPreviewState',
  'getTransitionPreviewProgress',
  'subscribeToPreviewState',
  'cleanupTransitionPreview',
];
console.table(names.map((name) => ({ name, available: typeof mix?.[name] === 'function' })));
```

**Version check.** The live **Diaton settings** dialog explicitly showed **v2.5.0**. An older
manually configured Windows bundle labeled v2.3.2 remains in Extensions and the applied app
folder. That older file contains the Hear mix label but lacks the native preview calls.
Use the settings heading to identify the running version. The two files on disk alone would
have given the wrong answer.

## Where the current code disagrees

| Area                                                        | Current behavior                                                                                                                                                                                                 | Practical consequence                                                                                                                                                                                      |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Transition Radio](../../src/transition/recommendations.ts) | Ranks directional pairs by verdict, score and artist penalty. Ideal requires a close key move, tempo within 2% after half/double adjustment, matching known meters and no flagged analysis conflicts.            | Ideal is a musical prediction. It cannot promise that Spotify can beatmatch that pair.                                                                                                                     |
| [Discovery](../../src/transition/sources.ts)                | Ranks a list, cached analyses, library source or [the selected song’s station](../../src/spotify/contextTracks.ts). [Radio](../../src/transition/radio.tsx) starts with ten visible results.                     | Keep the responsive local shortlist. A Spotify station supplies candidates, Diaton evaluates the fit.                                                                                                      |
| [Set Builder](../../src/setbuilder/builderSession.ts)       | Checks both neighbors when inserting, considers onward options at the tail and penalizes artist repeats. Optional [Smart rank](../../src/setbuilder/builder.tsx) reranks up to 15 suggestions within their tier. | Reuse two-sided checks. Only rerank where extra data is available.                                                                                                                                         |
| [Set Planner](../../src/setbuilder/sequencer.ts)            | Multiple starts, greedy ordering and local swaps, reversals and relocations. Classic weights key, tempo and energy at 60/25/15. A shaped set gives the arc 45% of the combined score before artist penalties.    | A higher mean can hide a poor changeover. The optimized pair calculation also skips the optional vocal density and subgenre adjustment in [suggestions](../../src/music/mixing.ts).                        |
| [Panel](../../src/setbuilder/setlist.tsx)                   | A zero clash count produces “every transition mixes.” Only clashes offer repairs. The first 250 tracks are editable.                                                                                             | Workable pairs disappear from the summary, as can problems past row 250. Provide a complete review list even when the tracklist is virtualized.                                                            |
| [Hear mix](../../src/spotify/mixPreview.ts)                 | Looks up the pair on demand, prefers a permitted beatmatched candidate, and can replace a cut with a fade on a preview copy. Cleans up the preview and restores playback when it still owns it.                  | The audition can differ from Spotify Auto and from a saved custom edit. [Queue and Save](../../src/setbuilder/spotifyActions.ts) currently pass track URIs. They do not persist the auditioned transition. |

## Three reproducible findings

Run `node docs/research/set-plans.mjs` with Node 24 from the repository root. The
[experiment](set-plans.mjs) uses the actual planning and ranking functions. It runs offline with
fictional tracks from the showcase and generated metadata. All verdicts below are predictions.

### 1. The best bridge can simply move the clash

Start with **Glasshouse → Undertow → Velvet Static → Tidal Lock → Afterimage**.
In the current [planner session](../../src/setbuilder/plannerSession.ts), request a bridge for the
last pair. Both top choices give two good connections at the destination.

| Bridge, in current rank order | What happens at the old position           | Whole set after the move       |
| ----------------------------- | ------------------------------------------ | ------------------------------ |
| Undertow                      | Glasshouse → Velvet Static becomes a clash | 1 clash, 1 workable, 2 clean   |
| Velvet Static                 | Undertow → Tidal Lock becomes ideal        | 0 clashes, 0 workable, 4 clean |

The [bridge finder](../../src/setbuilder/sequencer.ts) compares the two new transitions at the
destination. It doesn't score the gap left by removing a track from its original spot. Prefer
Velvet Static here. For each move, simulate the resulting order, compare the changed edges in
both locations, enforce locks and time limits, and show the net change before applying. For an
unused candidate from another list, include the extra runtime instead of a removal cost.

### 2. Half-time can put a high-energy song at the start of a warm-up

The ten-track Warm-up → Peak demo opens with **Afterimage** at 64 BPM. The first four energy
values fall from 72 to 66 to 62 to 58. Pair scoring recognizes a 128 BPM pulse, while the arc
uses the raw tempo range. The planner reports no clashes despite three Workable transitions.

Using 128 for that track in a temporary ordering copy, then restoring the original numbers for
all verdicts, yields **one** Workable transition. Afterimage moves to position nine. The original
objective drops from 0.857 to 0.806. The trade-off in this one example needs a listening test.
Offer a per-track pulse choice when the neighboring pulse and the
listener support it. Keep the raw BPM visible and preserve manual corrections.

### 3. A limited repair pass can improve the weakest transitions

64 deterministic synthetic pools × three shapes, 24 tracks each. Each uses 4/4, random keys,
120–136 BPM, energy 45–90 and 16 possible artist labels. The opener, twelfth position and
closer stay fixed. Compare the current Classic order with the best of zero or one additional
swap. Require at least as many clean pairs, no additional adjacent artist repeats and an
absolute drop of at most 0.01 in the current objective. Minimize clashes, then maximize clean
pairs, then break ties with the original score.

| Shape          | Plans with fewer clashes | Clashes before → after | Clean pairs before → after |
| -------------- | -----------------------: | ---------------------: | -------------------------: |
| Smooth         |                  19 / 64 |              142 → 123 |              1,009 → 1,038 |
| Warm-up → Peak |                  23 / 64 |              204 → 180 |                  886 → 910 |
| Wave           |                  28 / 64 |              194 → 164 |                  924 → 961 |
| **Total**      |             **70 / 192** |          **540 → 467** |          **2,819 → 2,909** |

That is **13.5% fewer flagged clashes** across 4,416 transitions. The average objective cost
was about 0.0023. The test optimizes Diaton's own metric and reuses pools across shapes. It
cannot establish listener preference. In production, restrict the search to weak transitions
and recompute only affected edges, positions and artist windows in the worker.

Two smaller checks are in the script. Giving both demo songs high vocal density reduces
suggestion score by 0.08 while the Smooth plan score stays unchanged. The runtime estimator
also subtracts 30 seconds from the single 6:12 demo track. Charge overlap once per actual
join, use measured timing where available and label other durations as estimates.

## Design the set around the transitions

| Decision                       | Reference                                                                                                      | Interaction                                                                                                                                                                                                                                                  |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Keep the playlist visible      | Spotify desktop’s Queue and native Mix rows, observed on Windows                                               | Reuse Diaton’s resizable right panel. Show cover, title, artist, key and tempo on compact rows. Keep the bottom player visible.                                                                                                                              |
| Put the decision between songs | [Spotify’s transition editor](https://support.spotify.com/us/article/mixed-playlists/) and the current planner | Use a labeled transition control with a short reason. Expand only the selected pair. Replace the small shuffle-like preview icon with **Hear mix** on the active row.                                                                                        |
| Cut visual noise               | [Diaton's design system](../DESIGN.md) and the live mixed playlist                                             | Use the client font and theme tokens. Green marks the main action or playback, amber flags a review. Keep text and icons for every status. Where Spotify already shows key and BPM, let users collapse the duplicate Diaton key into the transition control. |
| Preserve momentum              | Spotify’s adjacent-pair controls and Diaton's [existing drawer](../../src/setbuilder/drawer.ts)                | **Next to review** advances to the next weak pair, keeps focus on the action and supports keyboard navigation. Keep less-used controls under Options.                                                                                                        |

1. **Start from a song or a playlist.** Choose a direction, length and one shape. Optionally pin
   the opener, peak track or closer. A peak pin is a proposed shortcut for a position lock.
   Keep the current **Build a set** and **Order this list as a set** entry points.
2. **Review exceptions first.** The summary counts clashes, Workable pairs and missing data
   separately. Keep musical fit, Spotify's available playback mode and the listener's approval
   separate. An Ideal pair may only support a crossfade. An intentional cut may sound excellent.
3. **Compare a repair.** Select a join → **Find a bridge**. Start with the set, then offer
   library sources or Spotify Song Radio explicitly. Rank both sides and the gap. Show the
   displaced pair, the new length and any repeated artist. Let the listener compare the
   original and proposed joins with the same lead-in, then **Apply** or **Keep original**.
4. **Keep what sounds good.** A transition lock preserves adjacency and direction, including
   later reorders. Existing position locks alone cannot guarantee this. Use an indivisible
   block and reject incompatible pins with a visible explanation. Undo restores the prior draft.
5. **Save with clear expectations.** Offer **Save order as new playlist** and **Open in Spotify
   Mix** as separate actions. Until playback parity is verified, guide users to turn on Mix and
   review edits in Spotify. Never silently replace a custom transition or turn Mix on for everyone.

### Native inspection without playback

- Separate lookup and validation from preview in [mixPreview.ts](../../src/spotify/mixPreview.ts).
  For a proposed A → B, inspect `getAutoTransitionCandidatesForTrackPair` or the older
  `getAutoTransitionForTrackPair`. Keep the auto recipe distinct from any permitted beatmatched
  alternative. Report beatmatch availability, validated bars or milliseconds, crossfade only,
  or unchecked. Treat timeouts as unknown and keep the original musical rating.
- For an existing adjacent pair, the inspected client implements
  `getComposedTransitionForTrackPair` with playlist URI, both track URIs and context including
  row UIDs and item speeds. It also has custom and backend lookups. Verify those signatures on
  real clients first. Use the [raw playlist snapshot](../../src/spotify/contextTracks.ts) for
  occurrence identity and revision. Read speeds separately when available. Only claim
  **As saved** when the exact occurrences and composed recipe have been verified. Play that
  recipe unmodified. Put any forced fade under a separate **Try a blend** choice.
- Probe the selected pair first, then at most the first five visible choices on demand,
  with two lookups in flight as a starting budget. Deduplicate by ordered pair and speed,
  plus playlist revision and row UIDs for saved mixes. Drop stale results on source, direction
  or draft changes. Recheck changed neighbors after a move. A 2,000-track source would have
  3,998,000 possible directed pairs. Keep native calls out of the optimizer.
- Never play just to check availability. Only an explicit audition should invoke playback.
  Keep existing preview cleanup, pause restoration and manual song-change priority. Test
  unsupported clients, restricted accounts, offline mode, remote playback, duplicate songs,
  custom transitions, delayed replies and cancellation. A failed optional lookup must leave the
  planner usable.

### What to listen for

Track order and transition timing are different decisions. [Bittner et al.](https://archives.ismir.net/ismir2017/paper/000086.pdf)
evaluated sequencing and transitions separately. [Vande Veire and De Bie](https://link.springer.com/article/10.1186/s13636-018-0134-8)
show why phrase boundaries and downbeats matter in drum and bass. [Pioneer DJ’s genre guide](https://blog.pioneerdj.com/djtips/we-uncover-the-mixing-techniques-behind-every-major-genre/)
describes how house and techno DJs build tension through layering and timed bass changes.

For house or techno, audition the bass handoff, whether two lead vocals collide and whether
the next phrase lands naturally. Try 8- or 16-bar overlaps when supported, with a short cut
available for a deliberate reset. A bar count alone cannot verify phrase alignment. Lead into
a peak, give it room, then let the energy dip before the next climb. Keep space for surprising
choices that the listener has approved.

### Order of work and acceptance tests

1. Fix the bridge ranking and summary first. Add regression tests for the five-track example,
   zero clashes with Workable pairs, half-time openings, one-track duration, duplicate entries,
   pinned blocks and rejected edits. Make the Radio and planner pair calculations consistent.
2. Add read-only native checks, the review panel and a reversible swap. Confirm the number of
   lookups stays bounded on long lists and no preview starts from scrolling. Screen reader and
   keyboard users should be able to review, compare and undo without hover.
3. Run a blinded, randomized listening comparison of current order, repaired order and Spotify
   Smart Reorder where available, using the same pool and playback device. Separate short
   three-track comparisons from full-set pacing. Record preferences, ties, listener-requested
   skips, kept repairs, time to an acceptable set and whether saved playback matches the preview.
   Include slow tracks, vocals, fast cuts and missing analyses. Treat any queue mutation during
   browsing, lost user edit or incorrect playback restoration as a regression regardless of taste.
4. **Share a transition.** Start with a silent, phone-ready Story from one approved pair. Add
   measured waveforms for creator-supplied material. Check the exported file on Windows and
   macOS, then inspect it in the iOS and Android Story composers before release. Keep sharing
   independent of the native recorder and playback.

## Phase 4. Share a transition

**Use Spotify to hear the mix. Give Diaton its own visual language for sharing.** A friend
watching on mute should be able to name both tracks and point to the moment the second takes
over. Keep the familiar playlist controls inside Spotify. Bring the [Marketplace sleeve](../../showcase/sleeve.ts)
to life in the video.

![Two portrait studies of Glasshouse into Tidal Lock. Orange and violet ribbons intersect on the left. Two rows of peaks meet at a fixed playhead on the right.](story-directions.jpg)

Start with **Ribbons** on the left. Offer **Waveforms** on the right for a DJ who wants to
show what the audio is doing. These are frames from silent motion studies with [fictional showcase
tracks](../../showcase/demo.ts). The peaks in this design study are illustrative. A released
waveform view needs measured peaks. Both studies use the same eight-bar overlap, with one bar
before and one after. Each decoded to 581 frames at 30 fps, about 19.37 seconds at 1080 × 1920.
No Spotify media was used. Instagram upload and phone playback have yet to be tested.

**[Watch the title reveal](handoff.webp)** or compare it with the [ambient Ribbons study](ribbons-loop.webp).
The new preview shows the moment the listener is waiting for. The second song has already
entered the mix by the time it takes the lead. This silent example uses a 124 BPM demo clock.

### From finding a mix to sharing it

1. In **Transition Radio**, **Set Builder** or **Set Planner**, choose **Share transition** beside
   **Hear mix** on the selected pair. The native Mix editor can offer the same action when the
   exact pair is identifiable. A draft works without first creating a playlist, opening the
   native editor or starting playback.
2. Show a muted, scrubbable vertical preview. Start with both titles and artists visible. Label the
   source **Draft**, **Audition** or **As saved** in the editor, outside the video. If the
   audition used a different fade, say so. Offer **Ribbons** and, when supported, **Waveforms**.
   Keep timing, sound, credit and an optional sticker guide under **Adjust**.
3. Choose **Save Story** → **Show in Finder** or **Show in Explorer**. On Mac, the user can
   [AirDrop the MP4](https://support.apple.com/guide/mac-help/mh35868/mac) to their iPhone and
   add it from Photos. Leave space for a link sticker. Offer
   **Copy playlist link** separately for a confirmed shareable saved mix. For a draft, offer
   **Copy track names**. Never publish a playlist to make a draft shareable.
4. Keep listening simple for the recipient. [Spotify supports playlist links](https://support.spotify.com/us/article/share-from-spotify/).
   Include the pair and its position in optional copyable text so friends can find the join.
   A playlist link opens the playlist. No documented link to replay a temporary two-track
   audition was found. Spotify's [own Instagram integration](https://newsroom.spotify.com/2025-08-21/spotify-takes-instagram-sharing-to-the-next-level-with-audio-previews-and-real-time-listening-notes/)
   provides a snippet for a shared song. That serves a different purpose from hearing a custom join.

### What to reuse and what breaks

The [current recorder](../../src/transition/recorder.ts) already offers 9:16 and Wide. Its entry
point looks for English **Save** and **Edit transition** labels and skips macOS. The
[helper](../../helper/recorder.py) captures a Windows desktop rectangle and system output.
The [Story template](../../helper/story_design.py) draws the surrounding artwork, titles, key
and tempo. FFmpeg places the captured strip into a 1080 × 584 window. The helper samples green
pixels once per second to estimate a moving crop on wide inputs. If it cannot find the waveform,
the extension falls back to the entire panel. The desktop capture can include an unrelated
window, and system audio can include notification sounds.

Run `python docs/research/story-probe.py` from the repo root in the helper environment with
Pillow, FFmpeg and ffprobe. This [offline probe](story-probe.py) sends a five-second synthetic
1400 × 320 strip through the current finalizer with no desktop or audio capture.

| Test input                   | Observed Story result on Windows        | Release check                                                   |
| ---------------------------- | --------------------------------------- | --------------------------------------------------------------- |
| Moving lime line             | In view for 150 of 150 frames           | The handoff stays visible.                                      |
| Identical motion, white line | In view for 82 of 150 frames            | A change of color cannot move the playhead off screen.          |
| Simulated missing Pillow     | 1400 × 320 MP4 despite requesting Story | Check the layout before saving. Offer a still or a clear error. |

The white line tests the fallback. It does not establish that Spotify has changed its color.
The helper reports `story_available`, but the extension checks only `available`. When Pillow
is unavailable the finalizer reaches its landscape path. Keep native capture out of the new
export flow, even as a fallback.

### Where the moving graphic comes from

| Option                                    | What it gives the viewer                                                     | Decision                                                                                                                                     |
| ----------------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Spotify's visible waveform                | Familiar editor view, including native effects                               | Keep it in the editor. Cropping loses context, depends on zoom and display, and excludes Mac in the current implementation.                  |
| Draw Spotify's underlying bands ourselves | Potentially sharper detail and independent colors                            | Research only. The client uses internal data that may be missing or change. Access and permission to redistribute are separate questions.    |
| Diaton ribbons                            | Two colored paths, a fixed center marker and one unmistakable change of lead | Ship first. Can use a creator-chosen cue or a simple untimed animation when timing is unknown.                                               |
| Diaton waveforms                          | Audio detail from local material the creator can share                       | Add second. A finished mix gives one measured trace. Two aligned sources can support two traces. Never infer separate decks from one master. |

In this desktop build, `dwp-panel-section.js` requests `BEATS` and `THREEBAND_WAVEFORMS`
separately. The playlist component in `9243.js` handles `lows`, `mids`, `highs` and
`sampleWindowSizeMs`. The flags above govern display. They do not establish a supported export
interface. [Hear mix](../../src/spotify/mixPreview.ts) validates direction, overlap duration and,
for beatmatching, bars and speed. Those values alone cannot reconstruct a waveform, locate a
bass swap or prove where the vocals end.

**Sound and artwork.** Default to original graphics and a silent file. Offer a local, creator-supplied
mix cleared for sharing with video when the user wants the actual transition audible. For a
Spotify-only pair, let the user add music in Instagram where available, or share a Spotify link.
A music sticker will not reproduce the two-track edit. Don't automatically reuse Spotify audio,
cover art or waveform data in a public export. Allow editable credits and creator-owned sleeves.
[Spotify’s User Guidelines](https://www.spotify.com/us/legal/user-guidelines/) restrict unauthorized
recording and redistribution. The [Developer Policy](https://developer.spotify.com/policy) also
limits audiovisual synchronization and mixing for Spotify Platform integrations.
[Instagram's music library](https://help.instagram.com/402084904469945/) varies by account and use.

### Timing the countdown and reveal

**The native preview has a clock. The musical handoff is a separate choice.** In Spotify
1.3.14.3042 for Windows, the player behind `Spicetify.Platform.PlaylistMixingAPI` has
`getTransitionPreviewProgress()`. In the installed `xpui-modules.js`, it returns the active
side, position, timestamp, playing and buffering flags, and the overlap supplied to the preview.
It can return null outside a recognized preview. The overlap contains track-relative
`startAMs` and `startBMs`, plus `durationMs`. It may also carry bar count, beatmatch and speed
information. The [Spicetify Platform interface](https://spicetify.app/docs/development/api-wrapper/methods/platform)
is internal. Check each client at runtime.

This read-only snapshot reports the last player sample. Run inside a Spicetify extension
context during an existing Mix preview. A negative offset means the lead-in is still playing.

```js
const api = globalThis.Spicetify?.Platform?.PlaylistMixingAPI;
const sample = api?.getTransitionPreviewProgress?.();
const overlap = sample?.overlap;
const side = sample?.currentTrack;
const start =
  side === 'track_a' ? overlap?.startAMs : side === 'track_b' ? overlap?.startBMs : null;
if (Number.isFinite(start) && Number.isFinite(sample?.positionMs) && overlap?.durationMs > 0) {
  console.table({
    side,
    elapsedAtSampleMs: sample.positionMs - start,
    durationMs: overlap.durationMs,
    bars: overlap.durationBars,
    timestamp: sample.timestamp,
    playing: sample.isPlaying,
    buffering: sample.isBuffering,
  });
} else {
  console.info('No usable Mix preview sample');
}
```

- **Anchor to playback.** The native editor in `dwp-panel-section.js` subtracts A's start from
  A's position or maps B back to the same timeline using B's start. It accounts for sample age
  and advances between events using a monotonic clock. Keep a continuous A anchor through a
  normal track switch. Re-anchor on seek or resume. Freeze during pause or buffering and stop
  on a pair change. Some native state notifications are debounced by 200 ms. The
  [recorder's 250 ms title polling](../../src/transition/recorder.ts) is also too coarse to
  trigger the reveal. Never start a countdown from the button click or a song-change event.
- **Choose the cue.** No universal drop or handoff timestamp appeared in the preview response.
  A cut point or a clear volume or bass crossover can suggest a cue if the relevant curves
  are available. [Spotify permits separate volume, EQ and effect edits](https://support.spotify.com/us/article/mixed-playlists/).
  Use the exact auditioned recipe, including [Hear mix's preview-only fade](../../src/spotify/mixPreview.ts).
  Allow a manual mark. For a four-beat count, use the previous four verified beat positions.
  Validate speed changes, loops and nonuniform beat spacing before enabling the count.
- **Render against the final timeline.** For an approved local mix, map the cue to that file's
  timeline, account for trimming and render the reveal at the nearest frame. A Spotify player
  timestamp alone cannot establish the offset in a separate audio file.

**Offline check.** I exercised the installed progress getter with synthetic player states,
then applied the editor's timing calculation at normal speed. A at 187,700 ms with a 180,000 ms
start and a 42 ms old playing sample gave 7,742 ms. B at 8,742 ms with a 1,000 ms start gave
the same value. Paused and buffering samples stayed fixed. This checks timeline arithmetic.

#### Live Ribbons test on Windows

I ran a temporary Ribbons overlay beside Spotify's Mix editor on Windows with Spotify
1.3.14.3042 and Spicetify 2.47.0. The saved mix had 16 beatmatched bars at 130 BPM,
normal track speeds and a 29,538 ms overlap. I chose the visible bass swap at the start of
bar nine as the handoff. This choice applies to this transition only. Spotify switched its
track label within the first 150 ms of the overlap, over 14 seconds before that cue.

With 64 evenly spaced beats, the count starts at 12,922.875 ms. Each beat takes 461.53125 ms.
The two passes below used the editor's moving playhead. Each entry measures how far the
first frame displaying that cue had crossed its target on the editor timeline.

| Cue                    | Target from overlap start | First pass |   Repeat |
| ---------------------- | ------------------------: | ---------: | -------: |
| 4                      |               12,922.9 ms |    +8.0 ms |  +7.2 ms |
| 3                      |               13,384.4 ms |   +11.8 ms | +11.1 ms |
| 2                      |               13,845.9 ms |    +1.8 ms |  +1.0 ms |
| 1                      |               14,307.5 ms |    +5.6 ms | +11.6 ms |
| Title and ribbon split |               14,769.0 ms |    +2.4 ms |  +1.6 ms |

**Clock choice.** An earlier pass extrapolated from the A-side player sample. It stayed
19.6 ms behind the editor. With the editor visible, the overlay instead observed changes to
`--playhead-position` on `[data-testid="transition-playhead"]` and used the percentage of
the overlap for each draw. Both hooks are internal. Keep the progress getter as a fallback
and check for pause, buffering and pair changes. The playhead does not identify the musical cue.

**Output check.** I compared the title's draw timestamp with the strongest nearby rise on
Spotify's Windows session peak meter. The first meter check was inconclusive. With a revised
check, the draw came 49 ms before the rise on the repeat. On a separate pass with a 40 ms
visual delay, it came about 11 ms after the rise. The same rise stood out across 15, 35, 60
and 95 ms comparison windows. No audio was recorded. The
[Windows meter](https://learn.microsoft.com/en-us/windows/win32/api/endpointvolume/nf-endpointvolume-iaudiometerinformation-getpeakvalue)
reports a previous device period. These measurements cannot establish when light reached the
viewer or sound reached their ears.

**Design decision.** Use one clock for the ribbons, count and title. Offer an optional local
preview timing adjustment. Leave it at zero by default and keep it out of the exported timeline.
Measure additional transitions, variable speed, other output devices and macOS before choosing
defaults for wider use.

### Make the transition readable on a phone

Let the listener scrub to the moment the new song takes over and choose **Mark handoff**.
Preview from one bar before the mark. Let them nudge by a beat, hide the count or clear the
mark. The example uses the first beat of bar five. Never assume the midpoint is the musical cue.

| Time in the full study | What the viewer sees                                                                     |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| 0.00 s                 | Glasshouse leads in orange. Tidal Lock is marked **Up next**.                            |
| 1.94 s                 | The violet ribbon enters. **Mixing in** shows that the overlap has started.              |
| 7.74 s                 | Four beats before the handoff, a small record counts down in beats.                      |
| 9.68 s                 | The lights meet. The ribbons part to frame **Now playing** and the new title and artist. |
| 17.42 s                | The outgoing ribbon disappears. Tidal Lock has the last bar to itself.                   |

- **Lead-in.** Open on the outgoing track, already in motion. Keep its orange label upright,
  highlight the artist and leave the incoming violet record visible. No logo intro.
- **Handoff.** Use a single soft highlight at the chosen cue. Count down only with a verified
  beat grid or creator-supplied timing. A cut switches immediately. A free crossfade can use a
  manually placed cue without a count. With only a duration, keep the ribbons moving and let
  the title change when the overlap ends.
- **Landing.** Hold the new title for a bar where possible, then settle it beside the record.
  Keep key and BPM upright. Leave the lower background open for a sticker. Hide unknown values.
  In low-motion mode, keep both names still and change only their emphasis and playback labels.
- **Timing.** Prefer a supplied timeline, including speed changes. At constant 124 BPM in 4/4,
  ten bars take `10 × 4 × 60 / 124 = 19.35 s`. At 100 BPM they take 24 s. Trim the lead-in
  first for a short excerpt, then offer **Highlight** or **Full transition**. Show the actual
  range and duration. Preserve the landing and never speed up the music to make it fit.

### Delivery and validation

[Meta’s mobile sharing interface](https://developers.facebook.com/documentation/instagram-platform/sharing-to-stories)
specifies up to 20 seconds for a background video on iOS and Android and requires an app ID.
Its iOS guidance recommends staying under 50 MB. Use these as **Highlight** targets for a
portable file. Desktop export needs no Instagram login. The separate
[Story publishing API](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media)
lists 3–60 seconds and 100 MB for Stories. These are two different integrations. Neither sets a
universal limit on a manual camera-roll upload.

1. **Build the visual first.** Reuse the [design tokens](../DESIGN.md#story-card-916-export)
   and FFmpeg encoding path. Split the render capability from Windows capture. Accept a local
   snapshot of the ordered pair, timing source, cue, optional grid, approved assets and style.
   Freeze the chosen preview version so a different Auto result cannot silently replace it.
   Preview at reduced resolution, then render offline using frame number divided by frame rate.
   Skip recording, playback and network requests. Offer an image or copyable credits without
   a video-capable helper.
2. **Add measured audio detail.** With permission to use the local sources, decode the selected
   window once and cache min/max values per time bin, following the
   [BBC audiowaveform approach](https://github.com/bbc/audiowaveform/blob/master/README.md).
   Align each source to the exported timeline before drawing. Retain the original supplied mix
   as the sound reference. Show separate frequency colors only if the bands were measured.
3. **Validate the file.** Target 1080 × 1920 progressive H.264, square pixels, 30 fps, 4:2:0,
   closed GOP and MP4 with the index first and no edit lists. Cap video at 10 Mb/s. For an
   approved soundtrack, use 48 kHz stereo AAC at 128 kb/s for the Meta profile. The current
   helper uses 192 kb/s. Check actual dimensions, duration, size and stream count. Compare a
   synthetic cue against the encoded playhead at the start, middle and end within one frame.
4. **Validate the experience.** Stress-test key text with the [Meta Stories ad overlay
   guide](https://en-gb.facebook.com/business/ads-guide/update/video/instagram-story/outcome-engagement/instagram)
   of roughly 14% top, 35% bottom and 6% on either side. This is an ad guide. Confirm organic
   framing in both phone composers with stickers, long names, Unicode, muted playback and
   recompression. Ask viewers to identify both songs and the handoff before comparing designs.
5. **Protect the session.** Cancel cleanly, remove partial files and leave the queue and playback
   alone. Test repeated track occurrences, missing timing, lost helper, no encoder and offline
   mode on Windows and Mac. Share only the chosen MP4 or still. Keep paths, private links,
   helper sidecars and account data local. No automatic uploads.
