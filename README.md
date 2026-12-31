<a id="diaton"></a>![Diaton — Hear what mixes next. Two records labeled 8A at 124 BPM and 9A at 125 BPM.](img/marketplace-cover.png)

# Diaton for Spotify

Diaton is a Spicetify extension for Spotify desktop. See key and BPM in your playlists, hear how
two tracks blend, or turn a playlist into a DJ set.

[Install](#install) · [Hear a mix](#transition-radio) · [Match keys](#key-and-tempo-in-every-row) · [Plan a set](#build-a-set) · [Code](#development)

## Install

<a id="spicetify-marketplace"></a>
In [Spicetify Marketplace](https://spicetify.app/docs/getting-started#marketplace), choose
**Extensions**, search for **Diaton** and click **Install**. Open a playlist to see the new badges.

<details>
<summary>Manual setup, removal and Crate upgrades</summary>

### Manually

Download [diaton.js](https://github.com/akarm13/diaton/releases/latest/download/diaton.js) from
the [latest release](https://github.com/akarm13/diaton/releases/latest). Copy it to your
Spicetify extensions folder.

| Platform        | Folder                            |
| --------------- | --------------------------------- |
| Linux and macOS | `~/.config/spicetify/Extensions/` |
| Windows         | `%appdata%\spicetify\Extensions\` |

Enable the extension with these commands.

```sh
spicetify config extensions diaton.js
spicetify apply
```

To remove a manual install or switch to Marketplace, disable the local copy first.

```sh
spicetify config extensions diaton.js-
spicetify apply
```

**Upgrading from Crate?** Diaton was called Crate through version 3.1.0. Your settings and cached
track data carry over. Before enabling Diaton, run `spicetify config extensions crate.js-`
(`crate.mjs-` for 3.0.x) and apply the change to avoid loading both copies.

</details>

<a id="what-it-does"></a>

## Transition Radio

Play a song, right-click another and choose **Find transitions**. Click **Hear mix** to preview
the crossfade with Spotify Mix. When it ends, you’re back where you left off.

![Transition Radio rates Glasshouse into Tidal Lock as Ideal and offers Hear mix and Queue song.](img/marketplace-radio.png)

**Why did this pair get an Ideal rating?** Glasshouse is in A minor at 124 BPM. Tidal Lock is in
E minor at 125 BPM. That’s one step on the Camelot wheel and a tempo change of just 0.8%.

Choose **Into this song** to find openers or **After this song** to find what could follow.
Try **Find in → Spotify Song Radio** to rank tracks from the song’s station when available.
Browsing leaves your queue alone.

<details>
<summary>How Diaton rates a transition</summary>

When both songs are already in memory, the menu shows how the current track fits the selected one.
The drawer explains the key change, tempo difference, half-time or double-time match and any
time signature warning. Direction matters. A two-step lift becomes a two-step drop in reverse.

| Rating         | What it means                                                                                                                             |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Ideal**      | Same key, relative key or one step on the wheel, within 2% tempo. Both time signatures are known and match, with no conflicting readings. |
| **Compatible** | Another clean match within 6% tempo, accounting for half and double time.                                                                 |
| **Workable**   | The change is more noticeable. Try **Hear mix** before queuing.                                                                           |
| **Clash**      | Check the key, tempo or time signature. Diaton may suggest a bridge track that fits both songs.                                           |
| **Unknown**    | Key or tempo data is missing.                                                                                                             |

[See the full list of ranked tracks](img/transition-radio.png)

</details>

<details>
<summary>Song sources and queue controls</summary>

Start with **This list**, search **All analyzed tracks** on your device, or choose Liked Songs
or another playlist. Diaton reads up to 2,000 tracks from each additional playlist or Liked Songs.
It only requests a Spotify Song Radio station when you select that source.

**Explore** makes a suggestion your new reference track. **Back** takes you to the previous one.
**Queue song** adds the selected track. If Diaton suggests a bridge, **Queue both** adds the bridge
first and the selected song second.

</details>

<details>
<summary>Beatmatching and playback after a preview</summary>

Diaton asks Spotify for a beatmatched crossfade. **Crossfade only** means Spotify can overlap the
tracks but can’t align their beats. If the pair or your Spotify client doesn’t support previews,
Diaton lets you know and leaves playback alone.

When the preview ends, you cancel it or you close the drawer, Spotify returns to your previous
position. Paused music stays paused. If you choose a different song, that choice takes priority.
**Hear mix** also works between adjacent tracks in Set Builder and Set Planner.

</details>

## Transition Stories

In a mixed playlist, open the transition between two songs and choose **Ribbons**.
Play the preview to sync the animation. Use **Mark** or **− / +** to time the incoming
title. Try **Ribbons**, **Eclipse** or **Press**. Turn off **Countdown** for light trails,
aligning orbits or interlocking print plates. Each style remembers your choice.

Choose **Export Story** for a vertical 1080p MP4. Use the suggested length or enter
4–120 seconds. Keep it silent or use **Add mix** to sync a local audio file you can
share. Export needs the [local helper and FFmpeg](docs/HELPER.md#export-a-transition-story).
You can stop Spotify playback before exporting.

## Key and tempo in every row

Hover over a key badge or focus it with the keyboard to see the scale and matching keys.
For **Glasshouse**, the badge reads **Am (8A)**. Look one step clockwise and you’ll find
**Em (9A)**, the key of **Tidal Lock**.

![The Camelot wheel highlights 8A and 9A beside Diaton’s A minor popover, which lists E minor as the +1 move.](img/readme-wheel.png)

**Click a badge** to dim tracks that clash in key or fall outside the default ±6% tempo window.
Use <kbd>Shift</kbd> + click to match by key alone. Press <kbd>Esc</kbd> to clear the filter.

<details>
<summary>Key details, filters and manual edits</summary>

### Filter by what mixes

The column header shows the active filter and the number of matches. Diaton accounts for half and
double time, so a 62 BPM track can match a 124 BPM track. Change the tolerance in
**Diaton settings → Display & Fields → BPM filter window**.

The badge colors follow the Mixed In Key wheel. The popover shows the full key, tempo to one
decimal place and an alternate reading like `127.6 BPM · 63.8 half-time`. Copy the scale notes
from the keyboard or choose one of four moves. From 8A, these are 7A and 9A (neighbors),
8B (relative major) and 10A (+2 energy). Click a key to see what mixes with it.

Use **Show matches** to filter the current list or **Build a set** to start picking tracks.
A `?` marks a key when Spotify’s readings disagree substantially. Check the comparison in the
popover and use **Edit** to correct the key or BPM. To hide the marker, switch off
**Display & Fields → Mark uncertain keys**.

[Full playlist view](img/popover.png) · [Filtered playlist](img/filter.png) · [How harmonic mixing works](docs/HARMONIC-MIXING.md)

</details>

<details>
<summary>Up next in the player bar</summary>

### Now playing and what's next

The player bar shows the current key and tempo alongside the next track’s key. A green check
means a good mix, a gray level means workable and an amber triangle flags a clash in key, tempo
or time signature. Hover for the key move and pitch change.

![Glasshouse at 124 BPM in 8A with a good mix indicator for the next song in 9A.](img/now-playing.png)

</details>

## Build a set

Right-click a track and choose **Build a set from this track** to pick songs one by one.
To sequence a whole playlist or a selection, choose **Order this list as a set**.

![Set Planner shows a nine-track Warm-up to Peak set that climbs from 120 to 128 BPM.](img/marketplace-plan.png)

In this nine-track set, **Warm-up → Peak** takes you from 120 to 128 BPM. Drag a track to a new
spot and Diaton checks the transitions on both sides. Queue the set, save a new playlist or export
to **Rekordbox XML**, **M3U8** or **CSV**.

<details>
<summary>Picking the next track in Set Builder</summary>

Set Builder ranks tracks by key, tempo and energy. Choose **Steady**, **Build** or **Cool down**
to steer the suggestions. Tracks already in the set drop out of the results. Preview a candidate
or add it to the end of the set to queue it without interrupting playback.

Under **Suggest from**, choose Liked Songs or a playlist and press **Load** to fetch key data.
Diaton reads up to 2,000 tracks per source and flags longer lists.

![Set Builder ranks the tracks that could follow Glasshouse.](img/set-builder.png)

</details>

<details>
<summary>Set length, energy and pinned tracks</summary>

Choose **Smooth**, **Warm-up → Peak**, **Peak → Cooldown**, **Wave**, **Staircase** or
**Tempo ramp**. Open **Options** to fine-tune the plan.

| Option         | Choices                                                                     |
| -------------- | --------------------------------------------------------------------------- |
| Harmonic style | Classic, Dynamic or Tempo-first                                             |
| Set length     | All tracks, 30, 60 or 90 minutes                                            |
| Artist spacing | Off, No repeats or Spread                                                   |
| Mood           | Dark → Bright or Bright → Dark when at least half the tracks have mood data |

Use **Start here** and **End here** to pin either end or **Lock in place** to hold a track in the
middle. Drag a row or press <kbd>Alt</kbd> + <kbd>↑</kbd> or <kbd>↓</kbd> to move it. Diaton
keeps your edits until you press **Re-order**, which works around pinned and locked tracks.

The panel lists tracks it couldn’t place because they lack a key or BPM. Large sets run in a
background worker where supported.

</details>

<details>
<summary>Saving, exporting and undoing a reorder</summary>

**Save as new playlist** preserves the original. Exports include key and tempo. Where the optional
helper has a matching local file, Diaton links to it so a player or Rekordbox can load it.
The export reports how many tracks it could link and lists the others by name, key and BPM.

To change an editable playlist in place, choose **Reorder this playlist** and review the
confirmation. It flags unanalyzed items that will move to the end. You can cancel while it runs.
Diaton preserves each track’s date added and saves the previous order locally. A partially loaded
playlist can be previewed but can’t be reordered in place.

Use **Undo reorder** to restore the old order. If the playlist has changed since the reorder,
you can save the snapshot as a backup playlist instead.

</details>

## Settings

Open your profile menu and choose **Diaton settings**. Changes take effect immediately.
Use **Display & Fields** for badges, tempo tolerance, extra columns and the player bar.
**Status & Reset** lets you copy diagnostics and clear cached data while keeping manual edits.

<details>
<summary>Optional downloads and local files</summary>

### Lossless downloads (optional)

Key detection, **Hear mix** and set planning work without the helper. For downloads, you’ll need
a Tidal subscription and the [local helper](docs/HELPER.md) or a [remote bridge](docs/BRIDGE.md).

Open **Downloads** for the setup checklist, **Sign in to Tidal**, helper updates and recent jobs.
Right-click a song and choose **Download track**. Format options include Hi-Res FLAC, 16-bit FLAC,
AIFF, WAV, MP3 and AAC. The helper can tag files with key and BPM for DJ software.

Multiple selections and sets share a queue. Add more tracks while it’s running, check progress
in the floating indicator or the planner footer, or press **Cancel**.

- **Local helper** writes to `~/Music/Diaton` by default. Change it with `diaton-helper setup --dir`.
  In recent downloads, choose **Show** to open the folder.
- **Remote bridge** transfers files back to this computer. Use **Downloads folder** to choose a
  destination through the File System Access API. If Spotify’s embedded browser drops a download,
  **Copy link** gives you a signed link that works in a browser for one hour.

![The optional helper setup checklist in Diaton settings.](img/setup.png)

</details>

<details>
<summary>Data sources and local storage</summary>

### Where the data comes from

Diaton reads key and tempo from Spotify’s `AUDIO_ATTRIBUTES_V2`, the data used in Spotify’s
mixing view. The older `audio-features` endpoint fills gaps and supplies energy and other
descriptors. When both readings are available, Diaton compares them. Agreement is a useful clue,
but either reading can be wrong.

Diaton caches results locally in memory and IndexedDB. If Spotify has no data for a song,
Diaton checks again after 24 hours. It retries failed requests separately and backs off when
Spotify rate-limits requests. Track analysis uses Spotify. Optional downloads use the helper
or bridge you configure.

</details>

## Development

Use Node.js 24 to match [CI](.github/workflows/ci.yml). The extension builds from
[`src/index.ts`](src/index.ts) with esbuild and the [Spicetify types](src/types/spicetify-globals.d.ts).

```sh
npm ci
npm test
npm run build
```

<details>
<summary>Local installation, testing and screenshots</summary>

```sh
npm run typecheck           # Check TypeScript
npm run test:ui             # Run the headless Chrome smoke tests
npm run format:check        # Check formatting
npm run format              # Apply Prettier
npm run install:spicetify   # Build and copy into Spicetify’s Extensions folder
npm run watch               # Rebuild into Extensions on save
npm run assets              # Regenerate the screenshots in img/
```

The build writes a minified bundle to `dist/diaton.js`. Git ignores this file.
CI checks the build, types, formatting, unit tests, UI scenes and Python helper tests.

The [showcase](showcase/) feeds fictional tracks into Diaton’s own components.
Set `CHROME=/path/to/chrome` if needed. To rebuild just the cover, product images and card
used here and in the [Marketplace listing](MARKETPLACE.md), run

```sh
npm run assets -- preview sleeve market-radio market-wheel market-plan
```

</details>

<details>
<summary>Codebase and design decisions</summary>

[Design notes](docs/DESIGN.md) explain how the extension follows Spotify’s type, spacing and
theme colors. Keep music theory independent of the DOM, configuration and Spicetify. Use
[CSS tokens](src/styles/tokens.css) and [UI tokens](src/ui/tokens.ts) for colors, sizing,
radii and timing. Keep network requests in `spotify/` and `data/`.

```
├── src/
│   ├── index.ts, main.ts   entry point and bootstrap: renderers, menus, listeners
│   ├── config.ts           settings schema, defaults, persistence
│   ├── styles/             real CSS stylesheets (tokens.css, base.css, diaton.css)
│   ├── spotify/            everything that talks to Spotify or the helper/bridge
│   │   ├── uri.ts          Spicetify.URI wrapper for track & playlist URIs
│   │   ├── metadata.ts     audio features + extended metadata, cache v3, rate-limit backoff
│   │   ├── audioAttributes.ts  AUDIO_ATTRIBUTES_V2 key and BPM readings
│   │   ├── client.ts       extended-metadata transport, timeouts, HTTP errors
│   │   ├── wire.ts, decoders.ts, protobuf.ts  zero-dependency protobuf codec
│   │   ├── contextTracks.ts  the whole list on the page, not just the rendered rows
│   │   ├── playlistReorder.ts  reversible LIS in-place playlist reordering
│   │   ├── queue.ts        batches lookups so a viewport costs one request
│   │   └── bridge.ts       the download helper/bridge HTTP client
│   ├── data/               memory + IndexedDB cache, negative cache, health telemetry
│   ├── music/              pure music theory and transition scoring
│   │   ├── theory.ts       Camelot wheel, key spelling, scales, tempo readings
│   │   ├── mixing.ts       what mixes with what, and how well
│   │   └── format.ts       guarded key and tempo labels
│   ├── tracklist/          the column, its header, the filter, grid fitting
│   ├── player/nowPlaying.ts  the player-bar card and Next Up
│   ├── transition/         Transition Radio, track sources and directional rankings
│   ├── setbuilder/         set builder, set planner and worker, rowDrag, spotifyActions, exports
│   ├── download/           right-click download menu, progress queue, and folder picker (idb)
│   ├── ui/                 tokens, styles, icons, chip, popover (@floating-ui/dom), settings/
│   ├── types/              official Spicetify globals.d.ts + local module declarations
│   └── utils/dom.ts
├── helper/                 optional local Python download helper & remote bridge
├── scripts/                build, UI tests and Marketplace cache refresh
├── showcase/               product scenes, diagrams and screenshot capture
└── test/                   Node native unit & workflow tests
```

</details>

<details>
<summary>Releases and Marketplace cache refreshes</summary>

On a version tag, the [release workflow](.github/workflows/release.yml) publishes `diaton.js`
to the `dist` branch. Once GitHub serves the new bundle, `refresh-marketplace` purges it from
jsDelivr. The job verifies the SHA-256 of the primary URL and the timestamped URLs Marketplace
loads from both mirrors. It warns if the plain fallback URL still serves an older copy.

To refresh the latest release again, choose **Actions → Release → Run workflow** on `main`.
This leaves the release and tag intact.

</details>

<a id="license"></a>

---

[Release notes](https://github.com/akarm13/diaton/releases) · [Report a bug](https://github.com/akarm13/diaton/issues/new) · [MIT license](LICENSE)
