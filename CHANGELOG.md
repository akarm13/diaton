# Changelog

## v2.7.0

### Transition Stories

Open **Ribbons** in Spotify Mix, play the transition once and select **Export Story**.
Pick **Ribbons**, **Eclipse** or **Press**. Each style remembers its own countdown switch.
Turn it off for a visual cue. Stop playback to compare the looks with a silent replay.

Use the suggested length or enter 4–120 seconds. The local helper saves a vertical
1080 × 1920 MP4 at 60 fps to its Clips folder. Four-second batches keep memory usage
independent of the number of video frames.

Leave the video silent or use **Add mix** to select an audio file you can share. Set **Handoff
in file** to the incoming song's cue in seconds. Diaton aligns the animation to that point,
independently of the live preview delay. Story export uses Diaton Helper 2.7.0 and FFmpeg
on the same computer. It doesn't record Spotify playback.

### Playback bar

The current key and tempo share the first row. The next key and mix verdict sit beneath
them and adapt to the available width. Diaton hides the queue verdict while Spotify
previews a Mix transition from a different context.

## v2.6.0

### Ribbons in Spotify Mix

Open a transition in a mixed playlist and choose **Ribbons** beside the editor controls.
Play the transition to see a live vertical preview. On a beatmatched grid, the ribbons count
down four beats and part as the incoming title takes over. Free fades skip the countdown.

- The cue starts halfway through the overlap. Use **Mark** during playback or move the cue
  with **−** and **+**. The reset arrow restores the midpoint.
- Adjust **Delay** to compensate for your display or audio output. Positive values move the
  animation later. Only this timing preference is saved.
- Ribbons follows Spotify's preview without changing the saved mix or recording audio.
  It works independently of the optional recording helper.

## v2.5.0

### Hear mix with Spotify Mix

Right-click a song, choose **Find transitions**, then click **Hear mix** to preview a transition with Spotify’s native Mix engine. You can also preview adjacent songs in Set Builder and Set Planner.

- Diaton prefers a beatmatched crossfade. **Crossfade only** means Spotify can blend the songs but can’t match their beats.
- When the preview ends, you cancel it, or you close the drawer, Diaton returns to your previous listening position. Paused music stays paused. If you choose another song, that choice takes priority.
- If your Spotify client or the song pair doesn’t support a Mix preview, Diaton tells you and leaves playback alone.

Hear mix works without the optional helper. This release also refreshes both Marketplace mirrors automatically.

## v2.4.0

### Transition Radio

Right-click a song and choose **Find transitions** to see how it fits with Now Playing. Choose **Into this song** or **After this song** to rank tracks in either direction. If the two songs clash, Diaton can suggest a bridge.

Under **Find in**, choose **Spotify Song Radio** to search the selected song’s station. You can also use the current list, your analyzed tracks, Liked Songs or a playlist. **Explore** follows a suggestion and **Back** returns to the previous song. Browsing leaves playback and your queue alone.

### Fixes and performance

- Fixed Set Builder ranking, filters, swaps and preview direction. Insertions and replacements check both neighbors. Follow Now Playing ignores stale lookups, and manual playback changes cancel pending transition cuts.
- Kept manual key and BPM corrections when clearing the cache. Protected pending drafts, planner exclusions and locked positions. Playlist Undo checks for later edits, including changes to order alone.
- Bounded the pair score cache, moved large plans into a web worker where supported, and deferred bridge searches until a clash is opened.
- Fixed inclusive tempo boundaries, key-only filter toggling, off-page track lookups, missing BPM verdicts and caching of incomplete playlists.
- Fixed duplicate menus when the local extension and Marketplace copy load together. Song Radio understands Spotify’s desktop station response, and cached matches load titles, artists and covers in batches.
- Fixed Windows helper file writes that could corrupt binary data. [Update the optional helper](https://github.com/akarm13/diaton/blob/v2.4.0/docs/HELPER.md#updating) to get this fix. Transition Radio works without the helper.

## v2.3.2

### Security hardening, reliability fixes & hot-path speedups

- Hardened `diaton-helper` and frontend download surfaces: confined `POST /decisions/profile` to audio inside `download_root` (plus Rekordbox `master.db` tracks in local mode only), restricted `/rekordbox/*` routes to local mode with directory-confined XML writes, restricted Story Card cover-art fetches to Spotify and Tidal HTTPS CDNs with redirect validation, tightened IPv6 `Host` parsing, escaped Windows `.vbs` startup script arguments, and validated Tidal version-picker links to `https://*.tidal.com`.
- Fixed local helper history and matching correctness: disabled the 6-hour job TTL in local mode (`job_ttl_seconds=0`) so `On disk` badges and export file links persist alongside downloaded files, fixed `Prefer Extended & Club Mixes` so it searches and upgrades past ISRC Radio Edits when an Extended or Club Mix exists, forwarded Rekordbox `genre`/`rating`/`#MyTag` metadata and cached Gemini DJ profiles into Rekordbox XML exports, synced manual Key/BPM edits into cached Set Builder and Set Planner lists immediately, recovered crashed `'in-progress'` playlist reorders as undoable, and stopped background `ffmpeg`/WASAPI capture if `Edit transition` closes or `ffmpeg` exits early.
- Eliminated bridge, DOM, and startup overhead: batched `track_profiles` SQLite lookups (`?include_profiles=0` for ownership scans), deduplicated and cached Set Builder/Planner ownership lookups so row drags and filter typing stop issuing redundant helper requests, skipped mounting the transition recorder `MutationObserver` on macOS and Linux, omitted `Content-Type: application/json` on bodyless helper calls, awaited `initTrackDb()` with a bounded `openCursor()` preload, and moved WASAPI WAV writes off PortAudio's real-time callback onto a lock-free `SimpleQueue`.
- Fixed tracklist, React drawer, and helper edge cases: prevented recommendation rows from clobbering native Mix column widths, restored `PARTIAL_RETRY_MS` retries on partial track records, reset `TrackCoverThumb` fallback state when cover URLs update, added keyboard navigation and timer cleanup to `ExportMenuButton`, unified key-filter `Escape` handling with the overlay stack, bounded filename stems and DASH repeat counts, guarded `DELETE /jobs/<id>` against active downloads, removed unused legacy imperative helpers, and enabled `strictNullChecks`, `strictPropertyInitialization`, and `noImplicitReturns`.

## v2.3.1

### Zero-shift Settings modal & pill layout stability

- Locked Diaton's Settings modal frame inside Spicetify's `generic-modal` (`600px × 680px` viewport-clamped container), pinned the tab bar above a dedicated scrollable `.crate-settings-body` with `scrollbar-gutter: stable`, and pre-warmed `Downloads` status on modal open so switching between `Display & Fields`, `Downloads`, and `Status & Reset` never resizes, re-centers, or shifts horizontally.
- Kept pill `font-weight` constant across inactive and active states on Settings tabs, segmented radio controls, Set Builder/Planner filter pills, and Header Popover BPM presets so clicking pills never changes glyph width or reflows adjacent controls.
- Stabilized `LivePreviewStrip`, `SelectRow` format hints, `HeaderFilterPanel` width, and in-place `Downloads` re-checks so toggling extra fields, switching formats, or refreshing jobs never collapses cards or jumps form rows.

## v2.3.0

### Live download progress bar, cover art, On disk badges & React Set Planner

- Added a live Spotify-green download progress bar (`0–100%` determinate fill + indeterminate pulse fallback), stage telemetry (`Matching on Tidal`, `Downloading`, `Converting audio`, `Tagging metadata`), `MB / MB` transfer readouts, and active tracklist row highlighting across the floating download pill and drawer footer, driven by in-memory byte and DASH segment callbacks in `diaton-helper` with zero SQLite write thrashing.
- Migrated Set Planner (`src/setbuilder/setlist.tsx`) to `Spicetify.React`, adding `36×36` album cover art thumbnails, `On disk` local ownership badges (matching `~/Music/Diaton` and Rekordbox `master.db`), `Download N missing` filtering (`All on disk` when complete), 1-click `Hear mix` seam transition previews, and a compact `Export ▾` popover menu shared with Set Builder so drawer footers drop from 3 rows to 2.
- Aligned sticky Settings tabs to Spotify's `#282828` modal backdrop, gated Set Builder's `Smart rank` button on `decisions_available: true`, surfaced optional helper capabilities (`Rekordbox library`, `Transition recorder`, `Smart rank AI`) in `Settings → Downloads`, and gated `Edit transition` recorder controls on active platform capture support.
- Promoted `pillow`, `pyrekordbox`, and Windows `pyaudiowpatch` into default `diaton-helper` dependencies so standard `uv tool install` upgrades never strip Story Card, Rekordbox, or WASAPI loopback support, added Windows support to `diaton-helper restart`, and guarded `sys.stderr` writes for windowless `pythonw.exe` hosts.

## v2.2.0

### Transition recorder, Rekordbox 6/7 bridge & Gemini Decision 1 ranking

- Added a one-click `● Record` control and `9:16` / `Wide` layout toggle inside Spotify's `Edit transition` dialog, capturing live waveform video and desktop loopback audio via `diaton-helper` into a `1080×1920` Story Card or landscape MP4 with Track A/B sleeves, Camelot key chips, preset details, and automatic end-of-preview stop.
- Added a read-only Pioneer Rekordbox 6/7 `master.db` bridge (`pyrekordbox`) and `Sync to Rekordbox` export action in Set Builder and Set Planner, matching tracks by ISRC or normalized artist and title while enriching `rekordbox.xml` with `Genre`, `Grouping`, `Rating`, and `#MyTag` comments.
- Added optional `gemini-decision-1` DJ audio profiling, Tidal candidate disambiguation, `Smart rank` (`0.65` harmonic/tempo score + `0.35` vibe fit with `· Drop swap` tags) in Set Builder, and a `Prefer Extended & Club Mixes` toggle in `Settings → Downloads`.

### Native Spotify Encore typography & panel layout

- Upgraded Diaton Settings, Set Builder, and Set Planner to Spotify Encore Desktop typography and proportions (`14px` body and controls, `15px` row labels and track titles, `16px` sentence-case section headings, `20px` panel titles, `40×22` switches, `500px` default drawer width, and `#121212` docked panel framing) while preserving compact `12px–13px` inline tracklist cells.
- Converted Settings tabs, drawer quick filters, energy direction controls, and searchable dropdown triggers to Encore pill styling, removed row-by-row horizontal divider clutter in Settings, and kept all quick filters and export links on single-row horizontal bars so 5+ suggestion rows stay visible above the fold.

## v2.1.2

### Parallel download engine & extension latency fixes

- Replaced the single-connection `tiddl` CLI stream download in `diaton-helper` with an in-process 16-connection HTTP `Range` and 16-way concurrent MPEG-DASH downloader (`tiddl` CLI retained as fallback), cutting ~25–35 MB lossless/transcoded downloads from ~75–105 seconds down to ~9–14 seconds against Tidal's per-socket stream pacing.
- Switched `AIFF`, `WAV`, and `MP3` source fetches from 24-bit/192 kHz DASH (`max`) to 16-bit/44.1 kHz lossless (`high`), skipped redundant `ffmpeg` remuxing on native `.flac` streams, embedded `640×640` album cover art concurrently during the audio transfer, and included remix/version tags in output filenames.
- Fixed right-click download metadata extraction to read track titles and durations from Spotify's React fiber when rows omit `<a href="/track/...">` links, restoring track titles in the download progress pill and non-ISRC Tidal search queries.
- Lowered local helper job polling from `2,000 ms` to `150 ms` initial / `350 ms` steady, parallelized 100-track crate metadata enrichment (`3` concurrent batches) with LRU-eviction-safe batch resolution, and added `[hidden] { display: none !important; }` so hidden button controls never stay visible on the completed download pill.

## v2.1.1

### Overlay coordination, tracklist alignment & popovers

- Added a shared capture-phase `Escape` and auto-dismiss stack across the header filter popover, scale popover, custom dropdowns, version picker modal, settings modal, and drawer so topmost overlays dismiss first without closing the drawer underneath or getting stuck open.
- Aligned the `Diaton ⌄` column header flush-left above track badges, dynamically widened the column in Spotify Mix view (`96–140px`) so written + Camelot uncertain badges (`F♯m (11A) ?`) fit without clipping, kept Now Playing badges visible below `1620px`, and enabled manual overrides on `XX` miss chips.
- Widened the 24-key header filter popover with `Minor` / `Major` row tags, a `145–160` BPM preset, active key and BPM details on `Match Now Playing`, readable dimmed non-neighbor keys, and a quiet `½× / 2×` toggle, plus dark-stroked piano dots, a 7-column scale note grid, an edit-mode hover lock, and a themed key dropdown in the scale popover.

### Set Builder, Set Planner, Downloads & WCAG 2.2 AA polish

- Expanded suggestion title space in Set Builder, preserved combined multi-crate pools across `Suggest from` switches (`+ Pool`), fixed `Undo` queue truncation on newly added tracks, kept `Hear mix` stop controls and filter pills pinned while scrolling, and added `Queue set` plus editable playlist names before saving in both Set Builder and Set Planner.
- Fixed Tidal version-picker modal backdrop/`×` dismissal so the download queue never stalls, kept failed download progress pills visible until dismissed, replaced the native `<select>` in `Settings → Downloads` with a themed dark dropdown, and upgraded control borders, switch tracks, danger colors, keyboard resize grips, and SVG arc-graph nodes to WCAG 2.2 AA.

## v2.1.0

### Set Builder & Set Planner upgrades

- Migrated Set Builder and Diaton Settings to `Spicetify.React` JSX with zero bundled React runtime bytes and minified stylesheet injection.
- Unlocked full editing in Set Builder's `Your set` trail: drag-and-drop or `Alt+↑`/`Alt+↓` reordering, seed track replacement and removal, multi-step undo, and clicking any earlier track to branch and insert tracks mid-set with dual-neighbor harmonic scoring.
- Added persistent multi-playlist crate pools (`+ Pool` and crate toggle chips that stay warm across drawer closes and route changes) plus a `Follow Now Playing` live DJ co-pilot toggle that ignores short audition previews.
- Added 2-hop clean onward mix counts (`N next`, flagging and demoting `0 next` harmonic/tempo dead-ends), energy and duration badges on suggestion rows, and combinable 1-click mix filter pills (`Clean only`, `Same key`, `+Energy`, `±3% BPM`, `No dead-ends`).
- Added 1-click `Hear mix` outro-to-drop transition previews (~8s outgoing outro into incoming drop at ~35%), drop-point track auditioning with `−15s` / `+30s` scrub controls, persistent IndexedDB drafts for Set Builder and Set Planner, an interactive SVG BPM/energy/clash arc graph, and 1-click 2-hop harmonic clash bridging in Set Planner.

### Tracklist filtering, manual key/BPM overrides & quality gates

- Added an interactive Diaton column-header popover with a 24-key Camelot wheel picker, BPM range presets and custom min/max bounds (`½× / 2×` aware), `Match Now Playing`, and 1-click `Order this list as a set`.
- Added inline manual Camelot key and BPM overrides (including clickable `XX` unknown badges) with an 8-tap sliding-median Tap Tempo calculator persisted across metadata refreshes.
- Added headless Chrome E2E UI smoke tests across 5 scenes in CI and enabled strict TypeScript compiler checks across `src/`, `test/`, and `showcase/`.

## v2.0.1

### Set Builder & Drawer UX fixes

- **Searchable dark dropdown (`Suggest from`):** Replaced the native `<select>` (which rendered unreadable white-on-white OS popups on Windows Chromium/CEF) with a custom `@floating-ui/dom` dark dropdown featuring instant playlist search, keyboard navigation, and active checkmark. Also added `color-scheme: dark` and explicit `<option>` colors across native selects.
- **Track names on Artist, Search & Track pages:** Extracted title, artist, album, and duration directly from each row's React fiber (`getRowTrackMeta`) with resilient DOM fallbacks and automatic Spotify Web API batch resolution (`fetchTrackDetails`) so Set Builder never displays raw `spotify:track:` URIs.
- **Docked, wider, resizable drawer:** Dynamically docks below Spotify's top global bar (clearing Windows `_ □ ×` caption buttons) and above the player bar, widens default layout to `480px` with a left-edge drag resize handle, combines Energy + Suggest From into one compact toolbar, and bounds Your Set trail height so Suggestions own the viewport.
- **Seamless scroll-to-load & inline filter:** Replaced manual `Show X more` clicking with a 50-row initial window + automatic infinite scroll loading and an inline suggestion filter box.
- **Spotify-native typography:** Synced Spotify's live `--encore-body-font-stack` / `--encore-title-font-stack` from `.encore-dark-theme` onto `:root` and upgraded track title/metadata font sizing.

## v2.0.0

### Performance & zero-jump layout stability

- Eliminated per-scroll global DOM scans, horizontal `endMinWidth` ratcheting, redundant forced
  reflows, and idle filter sweeps across virtualized tracklists, recommendations, and grid layout
  coordination.
- Split header and row grid templates, scoped `styleWatcher` to direct container/header mutations
  with disconnected-node pruning, and guarded `ResizeObserver` callbacks against sub-pixel jitter.
- Fixed Now Playing `(+)` Save button overlap at narrow window widths with responsive container
  rules, prevented Set Builder / Set Planner scroll-position resets on updates, overlaid Set Planner
  row tools on hover without shifting track titles, and decoupled footer-only download/reorder
  status updates from full body re-renders.
- Added bounded `maxWait` + early-flush batching to metadata lookups, global React fiber key
  caching, microtask-coalesced observer callbacks, and dynamic floating pill bottom clearance.

### UI, IA & workflow improvements

- Reorganized **Diaton settings** into three focused tabs (**Display & Fields** with a live badge
  preview strip and configurable BPM pitch-tolerance window, **Downloads**, and **Status & Reset**).
- Added per-track `×` removal, total runtime & seam summary, and one-click **Refine in Planner**
  handoff in Set Builder, plus active format labels on download buttons (`Download (FLAC)`, etc.).

### Architecture modernization & library adoption

- Flattened the repository to the root and moved `crate/bridge/` → `helper/` (`#subdirectory=helper`
  for `uv tool install`).
- Replaced deprecated `spicetify-creator` + `esbuild@0.14` with direct `esbuild@0.25`
  (`scripts/build.mjs`), real CSS stylesheets (`src/styles/`), and official Spicetify TypeScript
  declarations (`src/types/spicetify-globals.d.ts`).
- Adopted `@floating-ui/dom` for smart scale-popover placement/flipping/viewport clamping, `idb` for
  folder-handle persistence, and a canonical `Spicetify.URI` wrapper (`src/spotify/uri.ts`).
- Decomposed monolithic `settings.ts` and `setlist.ts` into focused modules and unified SVG icons.

## v1.2.1

### Per-track format submenu

- Turned right-click **Download track** into a nested submenu (**Download track → FLAC (Hi-Res / Max) / FLAC (16-bit CD) / AIFF (16-bit CDJ) / WAV (16-bit PCM) / MP3 (320 kbps) / AAC / M4A (320 kbps)**) so you can choose a format per track (or selection) without changing your default format in settings.
- Kept readiness caching scoped by whether the chosen format requires `ffmpeg`, so picking MP3/WAV/AIFF after a FLAC download still verifies `ffmpeg`.

## v1.2.0

### Multi-format download selector

- Replaced the 2-option FLAC/AIFF toggle in **Diaton settings → Downloads** with a format dropdown
  supporting 6 quality/format presets: **FLAC (Hi-Res / Max)**, **FLAC (16-bit CD)**,
  **AIFF (16-bit CDJ)**, **WAV (16-bit PCM)**, **MP3 (320 kbps)**, and **AAC / M4A (320 kbps)**,
  with per-format hint text and kbps display for lossy downloads.
- Updated `diaton-helper` (`v1.2.0`) to pass format-matched `--track-quality` (`max`, `high`,
  `normal`) to `tiddl`, transcode AIFF/WAV/MP3 via `ffmpeg`, reuse existing files per format, and
  write DJ metadata tags (`BPM`, `INITIALKEY`, `COMMENT`, `ISRC`) across FLAC, AIFF, WAV, MP3, and
  M4A.
- Updated repository references from `akarm13/spicetify-extensions` to `akarm13/diaton`.

## v1.1.3

### Scroll smoothness and startup reliability

- Preloaded persisted IndexedDB track metadata into memory at startup so previously seen tracks
  render their key and BPM badges immediately as you scroll instead of waiting on a delayed
  viewport batch pass.
- Eliminated redundant inline style resets and grid relayout churn in `column.ts`, anchored
  `.crateCell` directly before `.main-trackList-rowSectionEnd` (even when Mix-mode rows append
  full-width transition bars), and synchronized header and row grids together without header-only
  width jumps.
- Prevented a same-version remote Marketplace bundle from tearing down and flashing an already
  loaded local `diaton.js` install, and added the active Diaton version to the **Diaton settings**
  modal title.

## v1.1.2

### Key accuracy and cache refresh

- Fixed `AUDIO_ATTRIBUTES_V2` protobuf key decoding (`MODE_MINOR = 1`, `MODE_MAJOR = 2`, preferring
  Spotify's Camelot code directly) so minor tracks are no longer shifted to their parallel major
  (+3 steps on the Camelot wheel), eliminating false `key clash` warnings and incorrect `?`
  uncertainty marks.
- Bumped the local track cache schema to v6 so previously cached minor keys re-resolve cleanly once.

### Virtualized tracklist scroll stability

- Mounted `.crateCell` slots, stamped the cached `grid-template-columns` template, and rendered
  cached track chips synchronously in a pre-paint microtask so scrolling through virtualized
  playlists no longer shifts columns or wraps rows onto two lines.
- Stopped `GridCoordinator`'s style observer from triggering full-table relayouts on unrelated
  virtualizer style mutations and latched column measurements per tracklist so rows stay still
  while scrolling.

### Now Playing Next Up fixes

- Skipped Spotify queue delimiters, `spotify:meta:*` items, and hidden entries when finding the
  upcoming track, cleared Next Up when the next track has no key data, removed redundant DOM clears
  in `renderMeta`, and added `overflow: hidden` to the Now Playing card wrapper.

## v1.1.1

### Layout and button fixes

- Made the Now Playing key, BPM, and Next Up readout shrink progressively inside Spotify's left
  player bar slot so the song title, artist, key badge, and Spotify's Add/Like button stay visible
  without getting cut off on narrower windows.
- Fixed Set Planner and Set Builder footer button wrapping, stacked the reorder confirmation and
  conflict banners vertically so action buttons stay inside the drawer, and sized the Options
  segmented buttons to fit their labels without ellipsis cutoff.
- Added `-webkit-app-region: no-drag` to the drawer, key popover, and floating download pill so
  Spotify Desktop's top window drag bar does not intercept clicks on the drawer close button.
- Synced inline download progress and Cancel into the Set Builder footer so long download labels no
  longer overflow the footer button.

### Live Spotify playlist reorder fixes

- Updated playlist edit-permission checks to read Spotify Desktop's `canEditItems` and collaborator
  metadata fields so collaborative playlists are recognized as editable.
- Preferred Spotify Desktop's native `PlaylistAPI.move` for in-place playlist reordering so changes
  reflect immediately on screen, with a fallback to `CosmosAsync.put` (`/items`, then `/tracks` on 404) and `PlaylistAPI.resync`.

## v1.1.0

### How far to trust a key

- Diaton keeps both of Spotify's analyses of a track instead of discarding one. The key popover
  says whether they agree, or what the other one says: the relative key (same notes), a fifth away
  (a common mix-up), or a different key altogether.
- A key the two analyses really disagree about gets a small `?` on its badge, in the track list and
  the player bar. **Behaviour → Mark uncertain keys** turns it off.
- Tempo is kept to one decimal. The popover shows it (`127.6 BPM · 63.8 half-time`), pitch and the
  ±6% window are worked out from it, and CSV exports carry it. Rows still show a whole number, and
  file tags still get one.
- Cached tracks re-resolve once after this update, to pick up the second reading and the decimal.

### A set planner you can edit

- Drag a row, or press Alt+↑ / Alt+↓ on it, to move a track. Transitions and the clash count are
  re-scored as you go.
- **Start here** and **End here** pin the ends of the set, and **Lock in place** holds a track
  where it is. Pinned and locked tracks keep their position through every re-order.
- Once you have moved something, your order is left alone until you press **Re-order**. Queue, Save,
  Export and Copy all use the order on screen.
- Three new arcs join Smooth, Warm-up → Peak, and Peak → Cooldown: Wave, Staircase, and Tempo ramp.
  Each arc chip shows its curve shape, and the drawer header shows approximate runtime and BPM span.
- A collapsed Options bar holds harmonic style (Classic, Dynamic, or Tempo-first), set length (All,
  30m, 60m, or 90m), artist spacing (Off, No repeats, or Spread), and mood direction (Dark → Bright
  or Bright → Dark, enabled when at least half of the tracks have mood data). Changing an option
  while you have a hand-made order leaves that order alone until you press **Re-order**.
- On editable playlists, **Reorder this playlist** applies the planned order in place after an
  inline confirmation that notes any unanalyzed items moving to the end. Moves can be cancelled
  mid-run, keep track `added_at` metadata intact, and store a local undo entry so **Undo reorder**
  can restore the previous order (or save it as a backup playlist if the playlist was edited in the
  meantime).

### Build a set from more than this page

- **Suggest from** lets the set builder draw on Liked Songs or any of your playlists. Nothing loads
  until you press **Load**; there is a progress count and a **Cancel**, and sources longer than
  2,000 tracks are read up to that many.
- **Show more** reveals further suggestions, twelve at a time.

### Better ordering

- The planner tries several starting tracks and keeps the best order, where it used to build from
  one and could get stuck. It is also faster: 1,000 tracks order in about a quarter of a second.
- The same artist back to back counts slightly against a pairing, in the planner and the builder.
- Diagonal Camelot moves now score the preferred harmonic direction ahead of the reverse direction,
  and the Spread artist-spacing option separates repeated artists across a four-track window while
  adapting automatically when one artist makes up a large share of the list.
- A time-signature mismatch no longer overrides a good key and tempo match. Spotify's time
  signatures are unreliable, so on its own a mismatch now reads "check the meter" at the workable
  level, and makes a clash only when the key or tempo is also a poor fit.

### Knowing when something is wrong

- **Settings → Status** says whether key data is working and, when it is not, why: Spotify is
  limiting requests, its data could not be reached, or Diaton could not recognise the tracks on the
  page. **Copy diagnostics** copies a short summary for a bug report, with no track names or tokens.
- If Diaton cannot recognise any track on a page of ten or more, it says so once, since that means
  Spotify has changed its layout and the column would otherwise just be blank.

### A helper that keeps up

- Diaton checks the download helper's version. When the helper is older than Diaton needs, the
  Downloads checklist says so and gives the two commands to update and restart it, and the first
  download of a session mentions it. Downloads are not blocked.
- The install and update commands fetch the helper for the same release as the extension, not
  whatever is newest in the repository.
- New `diaton-helper restart` restarts the helper after an update, and `diaton-helper status` says
  when the running helper is older than the installed one.
- Multi-track downloads from the right-click menu and the set planner share one appendable queue
  with a floating status pill showing `Downloading X of Y (Z left)` and a **Cancel** button. While
  the set planner drawer is open, the same status moves into the drawer footer, and multi-track
  runs suppress per-track queued and saved notifications in favour of one final summary.

## v1.0.3

### Keyboard and screen readers

- Tab now moves past a key badge. Closing the popover put focus back on the badge, which opened the
  popover again, so the only way on was Escape, and Escape had the same loop.
- The set builder and planner panels take focus when they open and keep it on the control you used
  after each change, instead of dropping it to the page. Progress and the clash count are announced.

### The filter and Next Up agree

- A −2 move is "workable" everywhere. Next Up called it a good mix while the filter dimmed the same
  track; both now use the list the popover shows under "Mixes with".
- The number in the column header is the count for the whole list, read in the background. It used
  to count only the few dozen rows on screen and changed as you scrolled. Until the list is read,
  and on pages that cannot be listed, there is no number.
- A row reused for a podcast episode or a local file no longer stays dimmed.

### Build a set

- **Undo** takes the track back out of Spotify's queue as well as out of the set.
- Ordering a long list no longer freezes Spotify: 120 tracks took over a second and now take about
  30 ms, for the same quality of order.

### Key and tempo data

- Diaton backs off for a minute or more when Spotify rate-limits track details, as it already did
  for the older analysis source, and stops sending requests into the limit while you scroll.
- Now Playing and the set builder no longer come up empty when you change page while their track
  was still loading as part of the list's batch.
- The reading the key popover fetches is kept, so the row shows it too and it is not fetched again
  on every hover. The popover's note about where a key came from is right when only the tempo came
  from Spotify's mixing data.
- Playlists whose track at position 201 (or 401, ...) is also their first track load in full.
- Memory is released for playlists you have left, and expired "no data" records are removed from
  the cache.
- If Diaton cannot start it says so, and one failed menu no longer stops the column from loading.

### Downloads

- Starting the helper twice no longer disturbs a download in progress: the second copy exits with
  a message and touches nothing.
- **Sign in to Tidal** cannot hang for good when tiddl prints nothing; it gives up after 20 seconds
  and can be tried again.
- A FLAC request after an AIFF one returns a FLAC, and a track is no longer matched to a file whose
  Tidal ID merely contains its own.
- An AIFF download no longer leaves the FLAC it was made from beside it, where Rekordbox imported
  both. A FLAC you had downloaded before is kept, and an AIFF you already have is not replaced.
- AIFF tags are written as ID3v2.3, which Rekordbox and older CDJs read reliably.
- Diaton waits while a download is making progress, up to 20 minutes, instead of reporting a
  failure after five while the helper carried on. Fetching a finished file allows ten minutes.
- A token left in settings from a remote bridge is no longer sent to the local helper, and a
  download link from the bridge is used only if it is a web link.
- The helper no longer logs every status poll, and a malformed token or an unread request body can
  no longer upset the connection.
- The systemd and Docker instructions in [docs/BRIDGE.md](docs/BRIDGE.md) now work as written.

## v1.0.2

### Nothing goes missing without a word

- A network blip no longer blanks rows for a day. A request that failed used to be remembered as
  "Spotify has no data for this track" for 24 hours, across restarts. Only a real "no data" answer
  is remembered now, and a failed track is asked about again the next time it is on screen.
- An expired Spotify token pauses the older analysis source for a minute, not until you restart
  Spotify, and a token that is not there yet at startup no longer counts as a refusal.
- A track that resolved while one of Spotify's sources was unreachable, and so has key and tempo
  but no energy, is fetched again after ten minutes and no longer stays half-filled.
- **Order this list as a set** says how many tracks it left out because Spotify has no key or BPM
  for them, and lists them. They used to disappear from the saved playlist and the exports.
- Lists longer than 5,000 tracks keep every track in the set builder. The oldest ones were being
  dropped while the last ones loaded.

### Exports that open where you take them

- **Rekordbox XML** and **M3U8** point at the files the download helper saved, wherever it has
  them. Rekordbox XML no longer writes a Spotify link as a file location: a track with no file is
  listed with its name, key and BPM. Each export says how many tracks it could link.
- **CSV** opens correctly in Excel: `F♯m` and titles outside ASCII are no longer garbled, and a
  title that starts with `=`, `+`, `-` or `@` is written as text (with a leading apostrophe) and
  cannot run as a formula.
- Control characters in a title or artist no longer reach an export, where they made the XML
  invalid.

### Downloads

- Asking for a track you already have no longer rewrites its tags. Only empty fields are filled,
  so a comment, key or BPM you edited by hand stays.
- A different remix of the same track is no longer downloaded in place of the one you asked for,
  and neither is an acapella, demo, clean or mono version. Diaton asks you to pick. A lone search
  result is also turned down when its length is more than five seconds off.
- The helper's job list takes `?limit=` (up to 1,000), which the exports use to find your files.
  Update the helper to get more than the last 50 downloads linked.

## v1.0.1

### A calmer Next Up and a clearer key popover

- Next Up no longer looks like an error. It shows the next key as a small badge and an icon for the
  fit, a green check, a grey level or an amber triangle, with the reason in muted text, instead of
  red words.
- The key popover shows the scale on a one-octave keyboard, with each note marked in the key's
  colour and the tonic ringed, above the spelled notes and a copy button.
- "Mixes with" names each neighbour by its move (−1, +1, relative, +2 energy) and its key, and a
  click shows the tracks that mix with it.
- One primary action, **Show matches**, beside **Build a set**; the accuracy note is one line.

### The same key Spotify shows

- Key and tempo now come from Spotify's mixing data first, the analysis its own Mix view shows, so
  Diaton's column agrees with Spotify's Key column. The older audio-features data still fills gaps
  and supplies energy and the other descriptors. Cached tracks re-resolve once.

### Build a set

- Three labelled parts: your set, the energy direction, suggestions.
- Each suggestion shows the title over the fit icon, the move and the artist, with BPM and pitch in
  an aligned column. Adding is a quiet ⊕ button instead of a green pill on every row.
- Moves use the popover's words everywhere ("+2 energy", "−1"), and pitch uses a true minus sign.

### Fixes

- The two dividers in the player bar are the same height. As borders they took the height of their
  own group, so the one beside the BPM came out shorter than the one beside Next Up.
- The key badge in the player bar no longer flashes. It redraws only when what it shows changes,
  and fades in once per track, not on every queue update; track-list cells fade in once too.
- The download helper's login agent finds Homebrew's ffmpeg, so AIFF works when the helper starts at
  login. Run `diaton-helper autostart on` once to update an existing install.

## v1.0.0

Initial release of Diaton.

### Tracklist column and scale popover

- Shows written key, Camelot code, and BPM in every Spotify track row (`Am (8A) · 124 BPM`) using the Mixed In Key colour wheel.
- Supports separate-column or docked placement, adjustable column width (80–400 px), eight optional metadata fields, three badge styles (filled, tinted, dot), and automatic stand-down when Spotify's native BPM/Key columns are visible.
- Hovering or focusing any key badge opens the scale popover with diatonic seven-note spelling (`F♯ major` spells `E♯`), Copy notes, half-time/double-time tempo readings, relative key, compatible keys, +2 energy boost, and a note on Spotify's key estimate accuracy.

### Harmonic filtering, set builder, and sequencer

- Click a key badge to dim clashing tracks (harmonic compatibility plus ±6% BPM including half/double time); Shift-click filters by key alone; Esc clears.
- Right-click a track to open the Set Builder drawer ranked by key fit (60%), tempo (25%), and energy (15%) with **Steady**, **Build**, and **Cool down** steering, non-interrupting **Add**, **Preview**, **Undo**, **Save as new playlist**, and export to **M3U8**, **Rekordbox XML**, or **CSV**.
- Right-click a playlist or selection to sequence tracks in **Smooth**, **Warm-up → Peak**, or **Peak → Cooldown** curves without modifying the source playlist.

### Player bar and lossless downloads

- Player bar displays the active track's key and BPM alongside Next Up compatibility (`good mix`, `workable`, or specific clash reason).
- Optional local download helper (`diaton-helper`) and remote bridge support right-click lossless FLAC and CDJ-safe AIFF downloads matched via ISRC on Tidal, tagged with key and BPM for Rekordbox and Serato.

### Data, privacy, and live settings

- Reads Spotify's `audio-features` with `AUDIO_ATTRIBUTES_V2` fallback, caches locally in bounded LRU memory and IndexedDB with 24-hour negative-miss TTL, and backs off on rate limits.
- Five settings sections (Display, Fields, Behaviour, Downloads, Maintenance) apply immediately with no reload.
