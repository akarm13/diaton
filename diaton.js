/* Diaton v2.0.1 — https://github.com/akarm13/diaton | MIT */
(()=>{function m(e,t,r){let n=document.createElement(e);return t&&(n.className=t),r!=null&&(n.textContent=r),n}function Ga(e,t){let r=null,n=(...o)=>{r!==null&&clearTimeout(r),r=setTimeout(()=>{r=null,e(...o)},t)};return n.cancel=()=>{r!==null&&(clearTimeout(r),r=null)},n}var cc=`/* --- tracklist column ------------------------------------------------------- */

.crateCell {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  box-sizing: border-box;
  min-width: 0;
  padding: 0 var(--crate-col-px);
  flex-shrink: 0;
  z-index: 10;
}
.crateHeaderCol {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  box-sizing: border-box;
  min-width: 0;
  overflow: hidden;
  padding: 0 var(--crate-col-px);
  flex-shrink: 0;
}
.crateHeaderCol .crateheader {
  display: block;
  min-width: 0;
  max-width: 100%;
  padding-inline-end: var(--crate-s2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.crateHeaderCol[data-filter-active='true'] {
  cursor: pointer;
}
.crateHeaderCol[data-filter-active='true'] .crateheader,
.crateHeaderCol[title] .crateheader {
  color: var(--crate-text);
}
.crateHeaderCol[data-filter-active='true']:hover .crateheader {
  text-decoration: underline;
}

.crate-header-grip {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: var(--crate-s2);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: col-resize;
  user-select: none;
  touch-action: none;
}
.crate-header-grip::after {
  content: '';
  width: 2px;
  height: var(--crate-s4);
  border-radius: var(--crate-r-pill);
  background: transparent;
  transition: background-color var(--crate-dur) var(--crate-ease);
}
.crate-header-grip:hover::after,
.crate-header-grip--dragging::after,
.crate-header-grip:focus-visible::after {
  background: var(--crate-border-strong);
}
.crate-header-grip:focus-visible {
  outline: 2px solid var(--crate-text);
  outline-offset: -2px;
  border-radius: var(--crate-r-sm);
}

.crate-info {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: var(--crate-s1);
  min-width: 0;
  width: 100%;
  font-family: var(--crate-font);
  line-height: normal;
}
/* Absolute so the block that the cell centres is the key line alone. Constrained to the cell
     width so extra stats truncate cleanly with ellipsis instead of overflowing across neighbours. */
.crateCell .crate-meta {
  position: absolute;
  top: calc(100% + var(--crate-s1));
  left: 0;
  right: 0;
  max-width: 100%;
}
.crateCell .crate-info {
  align-items: flex-start;
}

.crate-top {
  display: flex;
  align-items: center;
  gap: var(--crate-col-gap);
  min-width: 0;
  max-width: 100%;
}
/* Narrower than the widest key and tempo pair (a column set below the 170px default, or the
     Recommended rows): drop " BPM" and keep the number, so no row truncates. A container query,
     so every row in the column makes the same choice. Only the separate column has a set width;
     the docked cell sizes to its content, which size containment would collapse. */
.crateSeparateCol {
  container: crate-cell / inline-size;
}
@container crate-cell (max-width: 155px) {
  .crate-bpm__unit {
    display: none;
  }
}
/* In a tight cell the tempo gives way, not the key: it truncates while the chip keeps its width. */
.crate-bpm {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: var(--crate-fs-label);
  font-weight: var(--crate-fw-regular);
  font-variant-numeric: tabular-nums;
  color: var(--crate-muted);
  white-space: nowrap;
}
.crate-meta {
  display: flex;
  align-items: center;
  font-size: var(--crate-fs-small);
  font-weight: var(--crate-fw-regular);
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
  color: var(--crate-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.crate-meta__sep {
  padding: 0 var(--crate-s1);
  opacity: 0.6;
  flex: 0 0 auto;
}
.crate-meta__item {
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

/* --- now playing ------------------------------------------------------------ */

/* One surface around the whole left cluster - art, title, artist, and Diaton's values - with no
     outline: the lifted fill is enough to group them, and a border on top of it made the cluster
     look like a widget sitting in the bar. */
.crate-np-wrap {
  display: flex;
  align-items: center;
  gap: 0;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  padding: var(--crate-s1) var(--crate-s3) var(--crate-s1) var(--crate-s1);
  border-radius: var(--crate-r-md);
  background-color: var(--crate-surface-card);
}

/* The text block takes the slack, which pushes Diaton's values to the card's right edge while
     keeping artwork and text together on the left. */
.crate-np-info {
  flex: 1 1 96px;
  min-width: 72px;
}
.crate-np-info > * {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Key, tempo, and Next Up fit in one balanced inline readout with breathing room before the
     Save/Like button. Clipped strictly inside its own flex box so text never bleeds over (+). */
.crate-np {
  display: inline-flex;
  align-items: center;
  gap: var(--crate-s2);
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  margin-inline-start: var(--crate-s2);
  margin-inline-end: var(--crate-s2);
  font-family: var(--crate-font);
}
.crate-np--left {
  margin-inline-start: var(--crate-s2);
  margin-inline-end: var(--crate-s2);
}
.crate-np-native-hidden {
  display: none !important;
}
.crate-np__key {
  display: flex;
  align-items: center;
}
/* Both dividers are one fixed-height line, centred. As borders they took the height of their own
     group, so the one beside plain text came out shorter than the one beside Next Up's badge. */
.crate-np__meta::before,
.crate-nextup::before {
  content: '';
  position: absolute;
  inset-inline-start: 0;
  top: 50%;
  width: 1px;
  height: var(--crate-fs-label);
  transform: translateY(-50%);
  background: var(--crate-border-strong);
}
.crate-np__meta {
  position: relative;
  padding-inline-start: var(--crate-s2);
  font-size: var(--crate-fs-body);
  font-weight: var(--crate-fw-regular);
  line-height: 1;
  color: var(--crate-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
/* With no tempo there is nothing to divide. */
.crate-np__meta:empty {
  display: none;
}

/* Next Up: divider, up-next icon, the next key as a small badge, a fit icon, muted words. */
.crate-nextup {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: var(--crate-s1);
  min-width: 0;
  overflow: hidden;
  padding-inline-start: var(--crate-s2);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-body);
  font-weight: var(--crate-fw-medium);
  font-variant-numeric: tabular-nums;
  line-height: 1;
  color: var(--crate-text);
  white-space: nowrap;
}
.crate-nextup:empty {
  display: none;
}
.crate-nextup__icon {
  display: inline-flex;
  flex: 0 0 auto;
  color: var(--crate-muted);
}
.crate-nextup__icon svg {
  display: block;
}
.crate-nextup--great .crate-nextup__icon--fit {
  color: var(--crate-status-ok);
}
/* A clash is a heads-up about the next track, so amber, never the error red. */
.crate-nextup--clash .crate-nextup__icon--fit {
  color: var(--crate-status-warn);
}
.crate-nextup__word {
  font-weight: var(--crate-fw-regular);
  color: var(--crate-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
@container now-playing-bar-left-container (max-width: 540px) {
  .crate-nextup__word {
    display: none;
  }
}
@container now-playing-bar-left-container (max-width: 440px) {
  .crate-np__meta {
    display: none;
  }
}
@container now-playing-bar-left-container (max-width: 340px) {
  .crate-nextup {
    display: none;
  }
}
@media (max-width: 1620px) {
  .crate-nextup__word {
    display: none;
  }
}
@media (max-width: 1260px) {
  .crate-np__meta {
    display: none;
  }
}
@media (max-width: 980px) {
  .crate-nextup {
    display: none;
  }
}

/* --- compatible-key filter ------------------------------------------------ */

/* Dim, do not hide: the tracklist is virtualized, so removing rows changes what the client thinks
     it is rendering. Opacity matches Spotify's native unavailable-row dimming so non-matching
     tracks stay legible while compatible rows and chips stand out cleanly. */
[data-crate-uri].crate-dimmed {
  opacity: var(--crate-dim-opacity);
  transition: opacity var(--crate-dur) var(--crate-ease);
}
[data-crate-uri].crate-dimmed .crate-chip {
  filter: saturate(0.35);
  transition: filter var(--crate-dur) var(--crate-ease);
}
[data-crate-uri].crate-dimmed:hover,
[data-crate-uri].crate-dimmed:focus-within {
  opacity: var(--crate-dim-hover-opacity);
}
[data-crate-uri].crate-dimmed:hover .crate-chip,
[data-crate-uri].crate-dimmed:focus-within .crate-chip {
  filter: saturate(0.75);
}

/* --- key popover ------------------------------------------------------------ */

.crate-popover {
  position: fixed;
  top: 0;
  left: 0;
  z-index: var(--crate-z-popover);
  -webkit-app-region: no-drag;
  box-sizing: border-box;
  width: max-content;
  min-width: var(--crate-popover-min-w);
  max-width: var(--crate-popover-max-w);
  max-height: calc(100vh - var(--crate-s4));
  overflow-y: auto;
  padding: var(--crate-s3);
  border: 1px solid var(--crate-border);
  border-radius: var(--crate-r-md);
  background-color: var(--crate-surface);
  color: var(--crate-text);
  box-shadow: var(--crate-shadow-2);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-body);
  line-height: 1.5;
  text-align: left;
  cursor: default;
  animation: cratePopoverIn var(--crate-dur) var(--crate-ease);
}
@keyframes cratePopoverIn {
  from {
    opacity: 0;
    transform: translateY(-2px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
.crate-popover__head {
  display: flex;
  align-items: center;
  gap: var(--crate-s2);
}
.crate-popover__heading {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.crate-popover__title {
  font-size: var(--crate-fs-label);
  font-weight: var(--crate-fw-bold);
  letter-spacing: -0.01em;
  line-height: 1.25;
}
.crate-popover__sub {
  color: var(--crate-muted);
  font-size: var(--crate-fs-small);
  font-variant-numeric: tabular-nums;
  line-height: 1.35;
}

/* Scale: a one-octave keyboard with the notes lit in the key's colour. */
.crate-popover__scale {
  margin-top: var(--crate-s3);
}
.crate-popover__keys {
  display: block;
  width: 100%;
  height: auto;
}
.crate-popover__key {
  fill: var(--crate-text);
  stroke: var(--crate-surface);
}
/* Keys outside the scale recede, so the shape of the scale shows even before the dots. */
.crate-popover__key--off {
  fill: var(--crate-muted);
  opacity: 0.45;
}
.crate-popover__black {
  fill: var(--crate-surface-sunken);
  stroke: var(--crate-surface);
}
.crate-popover__dot {
  fill: var(--crate-muted);
}
.crate-popover__dot--tonic {
  stroke: var(--crate-ink-on-text);
  stroke-width: 1.5;
}
.crate-popover__notes-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--crate-s2);
  margin-top: var(--crate-s1);
}
.crate-popover__notes {
  color: var(--crate-muted);
  font-size: var(--crate-fs-body);
  letter-spacing: 0.02em;
  word-spacing: 0.2em;
  white-space: pre;
}
.crate-btn--done {
  color: var(--crate-status-ok);
}

/* Neighbours on the wheel, each named by its move. */
.crate-popover__section {
  margin-top: var(--crate-s3);
  margin-bottom: var(--crate-s1);
  color: var(--crate-muted);
  font-size: var(--crate-fs-micro);
  font-weight: var(--crate-fw-bold);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.crate-popover__moves {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2px var(--crate-s1);
  margin: 0 calc(var(--crate-s1) * -1);
}
.crate-popover__move {
  display: flex;
  align-items: center;
  gap: var(--crate-s2);
  min-width: 0;
  padding: var(--crate-s1);
  border: 0;
  border-radius: var(--crate-r-sm);
  background: transparent;
  color: var(--crate-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.crate-popover__move:hover,
.crate-popover__move:focus-visible {
  background: var(--crate-hover);
}
.crate-popover__move:focus-visible {
  outline: 2px solid var(--crate-text);
  outline-offset: -2px;
}
.crate-popover__move .crate-chip {
  min-width: var(--crate-chip-code-w);
}
.crate-popover__move-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.25;
}
.crate-popover__move-name {
  font-size: var(--crate-fs-body);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.crate-popover__move-kind {
  color: var(--crate-muted);
  font-size: var(--crate-fs-small);
}

.crate-popover__actions {
  display: flex;
  align-items: center;
  gap: var(--crate-s2);
  margin-top: var(--crate-s3);
}
.crate-popover__actions .crate-btn {
  flex: 1 1 auto;
  gap: var(--crate-s1);
  min-height: var(--crate-btn-h-sm);
  padding: 0 var(--crate-s2);
  font-size: var(--crate-fs-body);
}
.crate-popover__note {
  display: flex;
  align-items: center;
  gap: var(--crate-s1);
  margin-top: var(--crate-s3);
  color: var(--crate-muted);
  font-size: var(--crate-fs-small);
  line-height: 1.4;
}
.crate-popover__note svg {
  flex: 0 0 auto;
}
.crate-popover__disagree {
  margin-top: var(--crate-s1);
  color: var(--crate-status-warn);
  font-size: var(--crate-fs-small);
  line-height: 1.4;
}

/* --- key confidence --------------------------------------------------------- */

/* The "?" on a badge whose two analyses disagree. It is text in the badge's own ink, so it works
     in every badge style and theme; regular weight keeps it a footnote to the key, not part of it. */
.crate-chip__mark {
  font-weight: var(--crate-fw-regular);
}
/* The dot badge spaces its dot from its label with a gap, which would push the mark away too. */
.crate-chip--dot .crate-chip__mark {
  margin-inline-start: calc(-1 * var(--crate-s1));
}
/* The popover's note can run to two sentences: what the other analysis says about the key, then
     about the tempo. One under the other, beside the icon. */
.crate-popover__note-lines {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
/* A real disagreement is the one note worth reading, so it takes the text colour. The words say
     what is wrong; the colour only stops it being skimmed past. */
.crate-popover__note--uncertain {
  color: var(--crate-text);
}

/* --- shared entrance -------------------------------------------------------- */

@keyframes crateFadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
.crate-animate {
  animation: crateFadeIn var(--crate-dur) var(--crate-ease) both;
}

/* --- settings tabs, live preview & dependent rows -------------------------- */

.crate-tabs {
  display: flex;
  gap: 2px;
  padding: 3px;
  margin-bottom: var(--crate-s4);
  border-radius: var(--crate-r-md);
  background: var(--crate-surface-segmented);
  font-family: var(--crate-font);
}
.crate-tab {
  flex: 1 1 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--crate-s1);
  min-height: var(--crate-btn-h);
  padding: 0 var(--crate-s3);
  border: 0;
  border-radius: var(--crate-r-sm);
  background: transparent;
  color: var(--crate-muted);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-body);
  font-weight: var(--crate-fw-medium);
  cursor: pointer;
  white-space: nowrap;
  transition:
    background-color var(--crate-dur) var(--crate-ease),
    color var(--crate-dur) var(--crate-ease);
}
.crate-tab:hover {
  color: var(--crate-text);
}
.crate-tab[aria-selected='true'] {
  background: var(--crate-text);
  color: var(--crate-ink-on-text);
  font-weight: var(--crate-fw-bold);
}
.crate-tab:focus-visible {
  outline: 2px solid var(--crate-text);
  outline-offset: 2px;
}
.crate-tab__dot {
  width: 6px;
  height: 6px;
  border-radius: var(--crate-r-pill);
  background: var(--crate-status-warn);
  flex: 0 0 auto;
}
.crate-tab__dot--err {
  background: var(--crate-status-err);
}
.crate-tab-panel[hidden] {
  display: none;
}
.crate-preview {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--crate-s3);
  padding: var(--crate-s3);
  margin-bottom: var(--crate-s3);
  border: 1px solid var(--crate-border);
  border-radius: var(--crate-r-md);
  background: var(--crate-surface-sunken);
  font-family: var(--crate-font);
}
.crate-preview__track {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.3;
}
.crate-preview__title {
  color: var(--crate-text);
  font-size: var(--crate-fs-label);
  font-weight: var(--crate-fw-medium);
}
.crate-preview__artist {
  color: var(--crate-muted);
  font-size: var(--crate-fs-body);
}
.crate-preview__cell {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--crate-s1);
  flex: 0 0 auto;
}
.crate-row--disabled {
  opacity: var(--crate-dim-opacity);
  pointer-events: none;
}
.crate-health-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--crate-s2);
  padding: var(--crate-s2) var(--crate-s3);
  margin-bottom: var(--crate-s3);
  border: 1px solid var(--crate-border);
  border-radius: var(--crate-r-md);
  background: var(--crate-surface-sunken);
  color: var(--crate-text);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-body);
}

/* --- settings disclosures, status & recent downloads ------------------------ */

.crate-details {
  border-bottom: 1px solid var(--crate-border);
}
.crate-details__summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: var(--crate-row-h);
  padding: var(--crate-s2) 0;
  cursor: pointer;
  color: var(--crate-muted);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-label);
  font-weight: var(--crate-fw-medium);
  list-style: none;
}
.crate-details__summary::-webkit-details-marker {
  display: none;
}
.crate-details__summary::after {
  content: '\\25B8';
  transition: transform var(--crate-dur) var(--crate-ease);
}
.crate-details[open] .crate-details__summary::after {
  transform: rotate(90deg);
}
.crate-details__summary:focus-visible {
  outline: 2px solid var(--crate-text);
  outline-offset: 2px;
  border-radius: var(--crate-r-sm);
}

.crate-status {
  margin-top: var(--crate-s1);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-body);
  line-height: 1.4;
  color: var(--crate-muted);
}
.crate-warning {
  margin-top: var(--crate-s1);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-body);
  line-height: 1.4;
  color: var(--crate-status-warn);
}

.crate-downloads {
  margin-top: var(--crate-s3);
  border-top: 1px solid var(--crate-border);
  padding-top: var(--crate-s2);
}
.crate-download {
  display: flex;
  align-items: center;
  gap: var(--crate-s2);
  min-height: var(--crate-row-h);
  padding: var(--crate-s1) 0;
  border-bottom: 1px solid var(--crate-border);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-body);
}
.crate-download:last-child {
  border-bottom: 0;
}
.crate-download__name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--crate-text);
}
.crate-download__status {
  flex: 0 0 auto;
  color: var(--crate-muted);
  text-transform: lowercase;
}
.crate-download__actions {
  display: inline-flex;
  align-items: center;
  gap: var(--crate-s1);
  flex: 0 0 auto;
}
.crate-download .crate-btn {
  min-height: var(--crate-btn-h-sm);
  padding: 0 var(--crate-s2);
  font-size: var(--crate-fs-body);
}

/* --- download setup checklist --------------------------------------------- */

.crate-setup {
  margin-top: var(--crate-s2);
  padding: var(--crate-s3);
  border: 1px solid var(--crate-border);
  border-radius: var(--crate-r-md);
  background: var(--crate-surface-sunken);
  font-family: var(--crate-font);
}
.crate-setup__title {
  font-size: var(--crate-fs-label);
  font-weight: var(--crate-fw-bold);
  color: var(--crate-text);
  margin-bottom: var(--crate-s2);
}
.crate-setup__title.crate-status--ok {
  color: var(--crate-status-ok);
}
.crate-setup__step {
  padding: var(--crate-s1) 0;
}
.crate-setup__head {
  display: flex;
  align-items: baseline;
  gap: var(--crate-s2);
  font-size: var(--crate-fs-body);
  color: var(--crate-text);
}
.crate-setup__mark {
  width: 1em;
  flex: 0 0 auto;
  text-align: center;
  color: var(--crate-status-warn);
}
.crate-setup__step--ok .crate-setup__mark {
  color: var(--crate-status-ok);
}
.crate-setup__step--ok .crate-setup__label {
  color: var(--crate-muted);
}
.crate-setup__body {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--crate-s1);
  margin: var(--crate-s1) 0 var(--crate-s2) calc(1em + var(--crate-s2));
}
.crate-setup__n {
  margin: var(--crate-s1) 0 0;
  font-size: var(--crate-fs-body);
  font-weight: var(--crate-fw-medium);
  color: var(--crate-text);
}
.crate-setup__command {
  display: flex;
  align-items: center;
  gap: var(--crate-s2);
  max-width: 100%;
}
.crate-code {
  min-width: 0;
  /* Commands wrap rather than scroll, so the whole thing is readable before it is copied. */
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  padding: var(--crate-s1) var(--crate-s2);
  border-radius: var(--crate-r-sm);
  background: var(--crate-surface-field);
  color: var(--crate-text);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: var(--crate-fs-small);
  user-select: all;
}
.crate-setup__actions {
  display: flex;
  gap: var(--crate-s2);
  margin-top: var(--crate-s2);
}
.crate-setup .crate-btn {
  min-height: var(--crate-btn-h-sm);
  padding: 0 var(--crate-s2);
  font-size: var(--crate-fs-body);
  text-decoration: none;
}
/* --- settings: status ------------------------------------------------------ */

/* Each line is a sentence that stands on its own; the mark and its colour only repeat it. */
.crate-health {
  margin-top: var(--crate-s2);
  padding: var(--crate-s3);
  border: 1px solid var(--crate-border);
  border-radius: var(--crate-r-md);
  background: var(--crate-surface-sunken);
  font-family: var(--crate-font);
}
.crate-health__line {
  display: flex;
  align-items: baseline;
  gap: var(--crate-s2);
  padding: var(--crate-s1) 0;
  font-size: var(--crate-fs-body);
  line-height: 1.4;
  color: var(--crate-text);
}
.crate-health__mark {
  width: 1em;
  flex: 0 0 auto;
  text-align: center;
  font-weight: var(--crate-fw-bold);
  color: var(--crate-muted);
}
.crate-health__line--ok .crate-health__mark {
  color: var(--crate-status-ok);
}
.crate-health__line--warn .crate-health__mark {
  color: var(--crate-status-warn);
}
.crate-health__line--err .crate-health__mark {
  color: var(--crate-status-err);
}
.crate-health__actions {
  display: flex;
  gap: var(--crate-s2);
  margin-top: var(--crate-s2);
}
.crate-health .crate-btn {
  min-height: var(--crate-btn-h-sm);
  padding: 0 var(--crate-s2);
  font-size: var(--crate-fs-body);
}
.crate-health__text {
  display: block;
  margin: var(--crate-s2) 0 0;
}
.crate-health__text[hidden] {
  display: none;
}

.crate-advanced {
  margin-top: var(--crate-s3);
  font-family: var(--crate-font);
}
.crate-advanced__summary {
  cursor: pointer;
  font-size: var(--crate-fs-body);
  color: var(--crate-muted);
}

/* --- download picker (rendered inside Spicetify's modal) -------------------- */

.crate-picker {
  display: flex;
  flex-direction: column;
  gap: var(--crate-s1);
  font-family: var(--crate-font);
}
.crate-picker__hint {
  margin: 0 0 var(--crate-s3);
  color: var(--crate-muted);
  font-size: var(--crate-fs-body);
  line-height: 1.5;
}
.crate-picker__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--crate-s3);
  min-height: var(--crate-row-h);
  padding: var(--crate-s2) var(--crate-s3);
  border: 0;
  border-radius: var(--crate-r-md);
  background: var(--crate-surface-field);
  color: var(--crate-text);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-label);
  text-align: left;
  cursor: pointer;
  transition: background-color var(--crate-dur) var(--crate-ease);
}
.crate-picker__item:hover {
  background: var(--crate-hover-strong);
}
.crate-picker__item:focus-visible {
  outline: 2px solid var(--crate-text);
  outline-offset: 2px;
}
.crate-picker__item--static {
  cursor: default;
}
.crate-picker__item--static:hover {
  background: var(--crate-surface-field);
}
.crate-picker__index {
  flex: 0 0 var(--crate-chip-min-w);
  color: var(--crate-muted);
  font-size: var(--crate-fs-body);
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.crate-picker__title {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  gap: var(--crate-s2);
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
}
/* Ellipsis only works on the element holding the text, not on the flex row around it, so a long
     title used to be cut off mid-letter ("Sodium Nights \u2014 H"). The text takes the slack and ends in
     an ellipsis instead; the badge and the index keep their width. */
.crate-picker__title > :not(.crate-chip):not(.crate-picker__index),
.crate-picker__title > div > * {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.crate-picker__title > :not(.crate-chip):not(.crate-picker__index) {
  flex: 1 1 auto;
}
/* One width for every compact badge in a list, so the titles beside 8A and 12A line up. */
.crate-drawer .crate-picker__title > .crate-chip {
  min-width: var(--crate-chip-code-w);
}
.crate-picker__meta {
  color: var(--crate-muted);
  font-size: var(--crate-fs-body);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

/* --- slide-over drawer (Set Builder & Set Planner) -------------------------- */

.crate-drawer {
  position: fixed;
  top: var(--crate-drawer-top, 0px);
  right: 0;
  bottom: var(--crate-drawer-bottom, 0px);
  width: min(var(--crate-drawer-width), 92vw);
  min-width: min(380px, 100vw);
  z-index: var(--crate-z-drawer);
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  overflow-x: hidden;
  -webkit-app-region: no-drag;
  color-scheme: dark;
  background: var(--crate-surface);
  color: var(--crate-text);
  border-left: 1px solid var(--crate-border);
  box-shadow: var(--crate-shadow-2);
  font-family: var(--crate-font);
  transform: translateX(100%);
  opacity: 0;
  pointer-events: none;
  transition:
    transform var(--crate-dur) var(--crate-ease),
    opacity var(--crate-dur) var(--crate-ease);
}
.crate-drawer--docked {
  border-top: 1px solid var(--crate-border);
  border-bottom: 1px solid var(--crate-border);
  border-radius: var(--crate-r-md) 0 0 var(--crate-r-md);
}
.crate-drawer--resizing {
  transition: none;
  user-select: none;
}
.crate-drawer__resizer {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 6px;
  cursor: ew-resize;
  z-index: 2;
  transition: background-color var(--crate-dur) var(--crate-ease);
}
.crate-drawer__resizer:hover,
.crate-drawer--resizing .crate-drawer__resizer {
  background: var(--crate-border-strong);
}
/* The panel takes focus when it opens only as a starting point for Tab; it is not a control. */
.crate-drawer:focus {
  outline: none;
}
.crate-drawer--open {
  transform: translateX(0);
  opacity: 1;
  pointer-events: auto;
}
.crate-drawer__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--crate-s2);
  padding: var(--crate-s3) var(--crate-s4);
  border-bottom: 1px solid var(--crate-border);
  flex: 0 0 auto;
}
.crate-drawer__heading {
  flex: 1 1 auto;
  min-width: 0;
}
.crate-drawer__title {
  margin: 0;
  color: var(--crate-text);
  font-family: var(--crate-font-title);
  font-size: var(--crate-fs-title);
  font-weight: var(--crate-fw-bold);
  letter-spacing: -0.015em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.crate-drawer__heading .crate-picker__hint {
  margin: 2px 0 0;
  font-size: var(--crate-fs-small);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.crate-drawer__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--crate-btn-h-sm);
  height: var(--crate-btn-h-sm);
  padding: 0;
  border: 0;
  border-radius: var(--crate-r-pill);
  background: transparent;
  color: var(--crate-muted);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-title);
  line-height: 1;
  cursor: pointer;
  flex: 0 0 auto;
  transition:
    background-color var(--crate-dur) var(--crate-ease),
    color var(--crate-dur) var(--crate-ease);
}
.crate-drawer__close:hover {
  background: var(--crate-hover);
  color: var(--crate-text);
}
.crate-drawer__close:focus-visible {
  outline: 2px solid var(--crate-text);
  outline-offset: 2px;
}
.crate-drawer__body {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: var(--crate-s3) var(--crate-s4);
  display: flex;
  flex-direction: column;
  gap: var(--crate-s3);
}
.crate-drawer__foot {
  flex: 0 0 auto;
  padding: var(--crate-s3) var(--crate-s4);
  border-top: 1px solid var(--crate-border);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--crate-s2);
  background: var(--crate-surface);
}
.crate-drawer__section {
  display: flex;
  flex-direction: column;
  gap: var(--crate-s2);
}
/* Set, direction and suggestions read as three parts, each with room above its label. */
.crate-drawer__section + .crate-drawer__section {
  margin-top: var(--crate-s3);
}
/* A column of full-width rows, like the suggestions under it, so both lists share one edge. */
.crate-drawer__trail {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--crate-s1);
  max-height: 24vh;
  overflow-y: auto;
  color: var(--crate-muted);
  font-size: var(--crate-fs-body);
  line-height: 1.4;
}
.crate-drawer__pills {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--crate-s2);
}
/* Borderless tinted pills matching Spotify's Encore preset bar (Auto / Fade / Slam). */
.crate-drawer__pill {
  display: inline-flex;
  align-items: center;
  gap: var(--crate-s1);
  min-height: var(--crate-btn-h);
  padding: 0 var(--crate-s3);
  border: 0;
  border-radius: var(--crate-r-md);
  background: var(--crate-surface-field);
  color: var(--crate-text);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-body);
  font-weight: var(--crate-fw-medium);
  cursor: pointer;
  transition:
    background-color var(--crate-dur) var(--crate-ease),
    color var(--crate-dur) var(--crate-ease);
}
.crate-drawer__pill:hover {
  background: var(--crate-hover-strong);
}
.crate-drawer__pill--active {
  background: var(--crate-text);
  color: var(--crate-ink-on-text);
  font-weight: var(--crate-fw-bold);
}
.crate-drawer__pill--active:hover {
  background: var(--crate-text);
  color: var(--crate-ink-on-text);
}
.crate-drawer__pill:focus-visible {
  outline: 2px solid var(--crate-text);
  outline-offset: 2px;
}
.crate-drawer__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--crate-s2);
}
/* Section labels: the drawer's three parts read as set, direction, suggestions. */
.crate-drawer__label {
  color: var(--crate-muted);
  font-size: var(--crate-fs-micro);
  font-weight: var(--crate-fw-bold);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.crate-btn--small {
  min-height: var(--crate-btn-h-sm);
  padding: 0 var(--crate-s2);
  font-size: var(--crate-fs-small);
}

/* Title over artist, as Spotify's own rows show a track. */
.crate-track {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.3;
}
.crate-track__title,
.crate-track__sub {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.crate-track__title {
  color: var(--crate-text);
  font-size: var(--crate-fs-label);
  font-weight: var(--crate-fw-medium);
}
.crate-track__sub {
  display: flex;
  align-items: center;
  gap: var(--crate-s1);
  color: var(--crate-muted);
  font-size: var(--crate-fs-small);
}
.crate-track__artist {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Suggestions: key, track, an aligned stats column, then quiet actions. */
/* The artist gives way first; the move only truncates once the artist is gone. */
.crate-suggest__move {
  display: inline-flex;
  flex: 0 1 auto;
  align-items: center;
  gap: 3px;
  min-width: 0;
  color: var(--crate-text);
}
.crate-suggest__move > span:last-child {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.crate-suggest__move + .crate-track__artist {
  flex: 0 1000 auto;
}
.crate-suggest__move + .crate-track__artist::before {
  content: '\xB7 ';
  color: var(--crate-muted);
}
.crate-suggest__fit {
  display: inline-flex;
  color: var(--crate-muted);
}
.crate-suggest__fit svg {
  width: 12px;
  height: 12px;
}
.crate-suggest__fit--great {
  color: var(--crate-status-ok);
}
.crate-suggest__fit--clash {
  color: var(--crate-status-warn);
}
.crate-suggest__stats {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  align-items: flex-end;
  min-width: 58px;
  font-variant-numeric: tabular-nums;
  line-height: 1.3;
}
.crate-suggest__bpm {
  color: var(--crate-text);
  font-size: var(--crate-fs-small);
}
.crate-suggest__pitch {
  color: var(--crate-muted);
  font-size: var(--crate-fs-small);
}
.crate-suggest__add:hover,
.crate-suggest__add:focus-visible {
  color: var(--crate-status-ok);
}

.crate-drawer__list {
  display: flex;
  flex-direction: column;
  gap: var(--crate-s1);
}
/* Clean borderless Spotify list rows (tinted surface on hover, elevated press on active). */
.crate-drawer__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--crate-s2);
  min-height: var(--crate-row-h);
  padding: var(--crate-s2) var(--crate-s3);
  border: 0;
  border-radius: var(--crate-r-md);
  background: transparent;
  color: var(--crate-text);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-label);
  text-align: left;
  cursor: pointer;
  transition: background-color var(--crate-dur) var(--crate-ease);
}
.crate-drawer__row:hover {
  background: var(--crate-hover);
}
.crate-drawer__row--active {
  background: var(--crate-press);
}
.crate-drawer__row:focus-visible {
  outline: 2px solid var(--crate-text);
  outline-offset: 2px;
}
.crate-drawer__seam {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--crate-s2);
  padding: 0 var(--crate-s3);
  color: var(--crate-muted);
  font-size: var(--crate-fs-small);
  font-variant-numeric: tabular-nums;
  line-height: 1.4;
}
.crate-drawer__seam--rough {
  color: var(--crate-status-err);
  font-weight: var(--crate-fw-medium);
}
.crate-drawer__actions {
  display: inline-flex;
  align-items: center;
  gap: var(--crate-s1);
  flex: 0 0 auto;
}
.crate-drawer__leftout {
  padding: var(--crate-s2) var(--crate-s3);
  color: var(--crate-muted);
  font-size: var(--crate-fs-label);
  line-height: 1.5;
}
.crate-drawer__leftout-summary {
  cursor: pointer;
}
.crate-drawer__leftout-list {
  margin: var(--crate-s1) 0 0;
  padding-left: var(--crate-s4);
}
.crate-drawer__empty {
  padding: var(--crate-s6) var(--crate-s3);
  text-align: center;
  color: var(--crate-muted);
  font-size: var(--crate-fs-label);
  line-height: 1.5;
}

/* Set planner: editable rows. Row tools overlay the right edge on hover/focus so the track title
     never shifts width as you scan down the list; what holds a row in place (start, end, lock)
     stays visible as a flag. A drag marks its row and the edge it will land on. */
.crate-plan__row {
  position: relative;
  user-select: none;
}
.crate-plan__row--dragging {
  background: var(--crate-press);
  cursor: grabbing;
}
.crate-plan__row--drop-before {
  box-shadow: 0 -2px 0 var(--crate-accent);
}
.crate-plan__row--drop-after {
  box-shadow: 0 2px 0 var(--crate-accent);
}
.crate-plan__flag {
  display: inline-flex;
  flex: 0 0 auto;
  color: var(--crate-muted);
  font-size: var(--crate-fs-micro);
  font-weight: var(--crate-fw-bold);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.crate-plan__flag:empty {
  display: none;
}
.crate-plan__tools {
  position: absolute;
  inset-inline-end: var(--crate-s2);
  top: 50%;
  transform: translateY(-50%);
  padding-inline-start: var(--crate-s2);
  border-radius: var(--crate-r-sm);
  background: var(--crate-surface);
  box-shadow: -8px 0 10px var(--crate-surface);
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--crate-dur) var(--crate-ease);
}
.crate-plan__row:hover > .crate-picker__meta,
.crate-plan__row:focus-within > .crate-picker__meta {
  opacity: 0;
}
.crate-plan__row:hover > .crate-plan__tools,
.crate-plan__row:focus-within > .crate-plan__tools {
  opacity: 1;
  pointer-events: auto;
}
.crate-plan__tool[aria-pressed='true'] {
  color: var(--crate-accent);
}
.crate-plan__notice,
.crate-source__line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--crate-s3);
  color: var(--crate-muted);
  font-size: var(--crate-fs-body);
  line-height: 1.5;
}
.crate-plan__notice {
  padding: var(--crate-s2) var(--crate-s3);
  border-radius: var(--crate-r-md);
  background: var(--crate-surface-field);
}
.crate-plan__notice > .crate-btn,
.crate-source__line > .crate-btn {
  flex: 0 0 auto;
}
/* Set builder: compact toolbar (Energy + custom searchable dark Source dropdown) & filter. */
.crate-builder__body {
  display: flex;
  flex-direction: column;
  gap: var(--crate-s3);
}
.crate-builder__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--crate-s2);
}
.crate-builder__energy {
  flex: 0 0 auto;
  gap: 2px;
  padding: 2px;
  border-radius: var(--crate-r-md);
  background: var(--crate-surface-segmented);
}
.crate-builder__energy .crate-drawer__pill {
  min-height: var(--crate-btn-h-sm);
  padding: 0 var(--crate-s2);
  border-radius: var(--crate-r-sm);
  background: transparent;
  color: var(--crate-muted);
}
.crate-builder__energy .crate-drawer__pill:hover {
  color: var(--crate-text);
  background: var(--crate-hover);
}
.crate-builder__energy .crate-drawer__pill--active,
.crate-builder__energy .crate-drawer__pill--active:hover {
  background: var(--crate-text);
  color: var(--crate-ink-on-text);
}
.crate-builder__source {
  flex: 1 1 170px;
  min-width: 0;
}
.crate-builder__filter {
  flex: 0 1 190px;
  min-width: 120px;
  height: var(--crate-btn-h-sm);
  padding: 0 var(--crate-s2);
  border: 1px solid var(--crate-border);
  border-radius: var(--crate-r-sm);
  background: var(--crate-surface-field);
  color: var(--crate-text);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-small);
  outline: none;
  transition:
    border-color var(--crate-dur) var(--crate-ease),
    background-color var(--crate-dur) var(--crate-ease);
}
.crate-builder__filter:focus {
  border-color: var(--crate-border-strong);
  background: var(--crate-hover-strong);
}
.crate-builder__filter::placeholder {
  color: var(--crate-muted);
}
.crate-builder__sentinel {
  padding: var(--crate-s3) var(--crate-s2);
  text-align: center;
  color: var(--crate-muted);
  font-size: var(--crate-fs-small);
}

/* Custom dark-themed searchable dropdown (powered by @floating-ui/dom). */
.crate-dropdown__trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--crate-s2);
  width: 100%;
  min-height: var(--crate-btn-h);
  padding: 0 var(--crate-s3);
  border: 1px solid var(--crate-border);
  border-radius: var(--crate-r-md);
  background: var(--crate-surface-field);
  color: var(--crate-text);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-body);
  font-weight: var(--crate-fw-medium);
  text-align: left;
  cursor: pointer;
  transition:
    border-color var(--crate-dur) var(--crate-ease),
    background-color var(--crate-dur) var(--crate-ease);
}
.crate-dropdown__trigger:hover {
  border-color: var(--crate-border-strong);
  background: var(--crate-hover-strong);
}
.crate-dropdown__trigger:focus-visible {
  outline: 2px solid var(--crate-text);
  outline-offset: 2px;
}
.crate-dropdown__label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.crate-dropdown__chevron {
  display: inline-flex;
  flex: 0 0 auto;
  color: var(--crate-muted);
}
.crate-dropdown__menu {
  position: fixed;
  z-index: var(--crate-z-popover);
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  overflow: hidden;
  color-scheme: dark;
  border: 1px solid var(--crate-border-strong);
  border-radius: var(--crate-r-md);
  background: var(--crate-surface);
  color: var(--crate-text);
  box-shadow: var(--crate-shadow-2);
  font-family: var(--crate-font);
}
.crate-dropdown__search-wrap {
  padding: var(--crate-s2);
  border-bottom: 1px solid var(--crate-border);
  flex: 0 0 auto;
}
.crate-dropdown__search {
  width: 100%;
  box-sizing: border-box;
  height: var(--crate-btn-h-sm);
  padding: 0 var(--crate-s2);
  border: 1px solid var(--crate-border);
  border-radius: var(--crate-r-sm);
  background: var(--crate-surface-field);
  color: var(--crate-text);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-body);
  outline: none;
}
.crate-dropdown__search:focus {
  border-color: var(--crate-border-strong);
  background: var(--crate-hover-strong);
}
.crate-dropdown__search::placeholder {
  color: var(--crate-muted);
}
.crate-dropdown__list {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: var(--crate-s1);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.crate-dropdown__option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--crate-s2);
  width: 100%;
  min-height: var(--crate-btn-h);
  padding: var(--crate-s1) var(--crate-s2);
  border: 0;
  border-radius: var(--crate-r-sm);
  background: transparent;
  color: var(--crate-text);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-body);
  text-align: left;
  cursor: pointer;
}
.crate-dropdown__option:hover,
.crate-dropdown__option--active {
  background: var(--crate-hover-strong);
}
.crate-dropdown__option--selected {
  color: var(--crate-accent);
  font-weight: var(--crate-fw-bold);
}
.crate-dropdown__option-label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.crate-dropdown__check {
  display: inline-flex;
  flex: 0 0 auto;
  width: 14px;
  color: var(--crate-accent);
}
.crate-dropdown__empty {
  padding: var(--crate-s4) var(--crate-s2);
  text-align: center;
  color: var(--crate-muted);
  font-size: var(--crate-fs-small);
}

.crate-source__select {
  width: 100%;
  min-height: var(--crate-btn-h);
  padding: 0 var(--crate-s3);
  border: 0;
  border-radius: var(--crate-r-md);
  color-scheme: dark;
  background: var(--crate-surface-field);
  color: var(--crate-text);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-body);
  cursor: pointer;
}
.crate-source__select option {
  background-color: var(--crate-surface);
  color: var(--crate-text);
}
.crate-source__select:focus-visible {
  outline: 2px solid var(--crate-text);
  outline-offset: 2px;
}
.crate-source__line > .crate-picker__meta {
  white-space: normal;
}
.crate-source__note {
  margin: 0;
  color: var(--crate-muted);
  font-size: var(--crate-fs-body);
  line-height: 1.5;
}

/* Set planner: arc glyphs, compact Options disclosure, segmented controls, and footer bars. */
.crate-plan__arc-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  line-height: 1;
}
.crate-plan__options-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--crate-s2);
  width: 100%;
  min-height: var(--crate-btn-h-sm);
  padding: var(--crate-s1) var(--crate-s3);
  border: 1px solid var(--crate-border);
  border-radius: var(--crate-r-md);
  background: var(--crate-surface-field);
  color: var(--crate-text);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-body);
  font-weight: var(--crate-fw-medium);
  text-align: left;
  cursor: pointer;
  transition:
    background-color var(--crate-dur) var(--crate-ease),
    border-color var(--crate-dur) var(--crate-ease);
}
.crate-plan__options-toggle:hover {
  background: var(--crate-hover-strong);
}
.crate-plan__options-toggle:focus-visible {
  outline: 2px solid var(--crate-text);
  outline-offset: 2px;
}
.crate-plan__options-left {
  display: flex;
  align-items: center;
  gap: var(--crate-s2);
  min-width: 0;
  overflow: hidden;
}
.crate-plan__options-title {
  flex: 0 0 auto;
  font-weight: var(--crate-fw-bold);
}
.crate-plan__options-summary {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--crate-muted);
  font-size: var(--crate-fs-small);
}
.crate-plan__options-chevron {
  flex: 0 0 auto;
  color: var(--crate-muted);
  font-size: var(--crate-fs-small);
}
.crate-plan__options-panel {
  display: flex;
  flex-direction: column;
  gap: var(--crate-s2);
  padding: var(--crate-s2) var(--crate-s3);
  border: 1px solid var(--crate-border);
  border-radius: var(--crate-r-md);
  background: var(--crate-surface-card);
}
.crate-plan__options-panel[hidden] {
  display: none;
}
.crate-plan__option-group {
  display: flex;
  flex-direction: column;
  gap: var(--crate-s1);
}
.crate-plan__option-label {
  color: var(--crate-muted);
  font-size: var(--crate-fs-micro);
  font-weight: var(--crate-fw-bold);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.crate-plan__segmented {
  display: flex;
  flex-wrap: nowrap;
  gap: 2px;
  padding: 2px;
  border-radius: var(--crate-r-md);
  background: var(--crate-surface-segmented);
}
.crate-plan__seg-btn {
  flex: 1 1 auto;
  min-width: 0;
  min-height: var(--crate-btn-h-sm);
  padding: 0 var(--crate-s2);
  border: 0;
  border-radius: var(--crate-r-sm);
  background: transparent;
  color: var(--crate-muted);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-small);
  font-weight: var(--crate-fw-medium);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  transition:
    background-color var(--crate-dur) var(--crate-ease),
    color var(--crate-dur) var(--crate-ease);
}
.crate-plan__seg-btn:hover:not(:disabled) {
  background: var(--crate-hover);
  color: var(--crate-text);
}
.crate-plan__seg-btn--active {
  background: var(--crate-text);
  color: var(--crate-ink-on-text);
  font-weight: var(--crate-fw-bold);
}
.crate-plan__seg-btn--active:hover:not(:disabled) {
  background: var(--crate-text);
  color: var(--crate-ink-on-text);
}
.crate-plan__seg-btn:disabled {
  opacity: var(--crate-dim-opacity);
  cursor: not-allowed;
}
.crate-plan__seg-btn:focus-visible {
  outline: 2px solid var(--crate-text);
  outline-offset: 1px;
}
.crate-plan__option-note {
  margin: 0;
  color: var(--crate-muted);
  font-size: var(--crate-fs-small);
  line-height: 1.4;
}
.crate-plan__foot {
  display: flex;
  flex-direction: column;
  gap: var(--crate-s2);
  width: 100%;
}
.crate-plan__foot > .crate-drawer__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--crate-s2);
  width: 100%;
}
.crate-plan__reorder-bar {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--crate-s2);
  padding: var(--crate-s2) var(--crate-s3);
  border: 1px solid var(--crate-border);
  border-radius: var(--crate-r-md);
  background: var(--crate-surface-field);
  color: var(--crate-text);
  font-size: var(--crate-fs-body);
  line-height: 1.4;
}
.crate-plan__dl-status {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--crate-s2);
  padding: var(--crate-s2) var(--crate-s3);
  border: 1px solid var(--crate-border);
  border-radius: var(--crate-r-md);
  background: var(--crate-surface-field);
  color: var(--crate-text);
  font-size: var(--crate-fs-body);
  line-height: 1.4;
}
.crate-plan__reorder-text {
  min-width: 0;
}
.crate-plan__reorder-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--crate-s2);
}
.crate-plan__dl-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1 1 auto;
}
.crate-plan__dl-counts {
  color: var(--crate-text);
  font-size: var(--crate-fs-body);
  font-weight: var(--crate-fw-bold);
  font-variant-numeric: tabular-nums;
}
.crate-plan__dl-detail {
  color: var(--crate-muted);
  font-size: var(--crate-fs-small);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* --- floating download progress pill --------------------------------------- */

.crate-dl-pill {
  position: fixed;
  right: var(--crate-s4);
  bottom: var(--crate-pill-bottom);
  z-index: var(--crate-z-pill);
  -webkit-app-region: no-drag;
  display: flex;
  align-items: center;
  gap: var(--crate-s3);
  max-width: min(360px, calc(100vw - var(--crate-s6)));
  padding: var(--crate-s2) var(--crate-s3);
  border: 1px solid var(--crate-border-strong);
  border-radius: var(--crate-r-lg);
  background: var(--crate-surface);
  color: var(--crate-text);
  box-shadow: var(--crate-shadow-2);
  font-family: var(--crate-font);
  transition:
    opacity var(--crate-dur) var(--crate-ease),
    transform var(--crate-dur) var(--crate-ease);
}
.crate-dl-pill[hidden] {
  display: none;
}
.crate-dl-pill__body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1 1 auto;
}
.crate-dl-pill__counts {
  color: var(--crate-text);
  font-size: var(--crate-fs-body);
  font-weight: var(--crate-fw-bold);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.crate-dl-pill__detail {
  color: var(--crate-muted);
  font-size: var(--crate-fs-small);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.crate-dl-pill__cancel {
  flex: 0 0 auto;
}

@media (prefers-reduced-motion: reduce) {
  .crate-animate,
  .crate-popover {
    animation: none;
  }
  [data-crate-uri].crate-dimmed,
  .crate-header-grip::after,
  .crate-details__summary::after,
  .crate-picker__item,
  .crate-drawer,
  .crate-drawer__close,
  .crate-drawer__pill,
  .crate-drawer__row,
  .crate-plan__options-toggle,
  .crate-plan__seg-btn,
  .crate-plan__tools,
  .crate-tab,
  .crate-dl-pill {
    transition: none;
  }
}
`;var lc=`:root {
  /* Type: inherit Spotify's live Encore font stack (synced at startup from .encore-dark-theme / body) */
  --crate-font: var(
    --encore-body-font-stack,
    var(
      --font-family,
      'SpotifyMixUI',
      'CircularSp',
      -apple-system,
      BlinkMacSystemFont,
      'Segoe UI',
      Roboto,
      sans-serif
    )
  );
  --crate-font-title: var(--encore-title-font-stack, 'SpotifyMixUITitle', var(--crate-font));
  --crate-fs-micro: 11px;
  --crate-fs-small: 12px;
  --crate-fs-body: 13px;
  --crate-fs-label: 14px;
  --crate-fs-title: 18px;
  --crate-fw-regular: 400;
  --crate-fw-medium: 500;
  --crate-fw-bold: 700;

  /* Colour (Encore / Spicetify theme tokens first, hardcoded fallback second) */
  --crate-text: var(--text-base, var(--spice-text, #ffffff));
  --crate-muted: var(--text-subdued, var(--spice-subtext, #b3b3b3));
  --crate-surface: var(--background-elevated-base, var(--spice-card, #1f1f1f));
  --crate-surface-sunken: var(--background-base, var(--spice-main, #121212));
  --crate-ink-on-text: var(--background-base, var(--spice-main, #121212));
  --crate-ink-on-accent: #000000;
  --crate-switch-knob: #ffffff;
  --crate-surface-field: rgba(var(--spice-rgb-text, 255, 255, 255), 0.07);
  --crate-surface-card: rgba(var(--spice-rgb-text, 255, 255, 255), 0.055);
  --crate-surface-chip-muted: rgba(var(--spice-rgb-text, 255, 255, 255), 0.1);
  --crate-surface-segmented: rgba(var(--spice-rgb-text, 255, 255, 255), 0.07);
  --crate-surface-switch: rgba(var(--spice-rgb-text, 255, 255, 255), 0.22);
  --crate-border: rgba(var(--spice-rgb-text, 255, 255, 255), 0.1);
  --crate-border-strong: rgba(var(--spice-rgb-text, 255, 255, 255), 0.22);
  --crate-hover: rgba(var(--spice-rgb-text, 255, 255, 255), 0.08);
  --crate-hover-strong: rgba(var(--spice-rgb-text, 255, 255, 255), 0.12);
  --crate-press: rgba(var(--spice-rgb-text, 255, 255, 255), 0.16);
  --crate-accent: var(--essential-bright-accent, var(--spice-button, #1ed760));
  --crate-status-ok: var(--essential-bright-accent, var(--spice-button, #1ed760));
  --crate-status-warn: var(--essential-warning, var(--spice-notification, #f59b23));
  --crate-status-err: var(--essential-negative, var(--spice-notification-error, #e91429));

  /* Space: 4 px grid */
  --crate-s1: 4px;
  --crate-s2: 8px;
  --crate-s3: 12px;
  --crate-s4: 16px;
  --crate-s5: 20px;
  --crate-s6: 24px;

  --crate-col-px: 6px;
  --crate-col-gap: 6px;

  /* Sizing */
  --crate-field-w: 260px;
  --crate-field-w-sm: 88px;
  --crate-chip-h: 20px;
  --crate-chip-h-sm: 18px;
  --crate-chip-min-w: 28px;
  /* Fits the widest compact label ("12A", "C\u266Fm") so badges in a list share one width. */
  --crate-chip-code-w: 42px;
  --crate-chip-px: 6px;
  --crate-btn-h: 32px;
  --crate-btn-h-sm: 28px;
  --crate-row-h: 44px;
  --crate-row-h-lg: 48px;
  --crate-popover-min-w: 232px;
  --crate-popover-max-w: 288px;
  --crate-drawer-width: 480px;
  --crate-drawer-top: 0px;
  --crate-drawer-bottom: 0px;
  --crate-pill-bottom: 96px;

  /* Radius */
  --crate-r-sm: 4px;
  --crate-r-md: 8px;
  --crate-r-lg: 12px;
  --crate-r-pill: 999px;

  /* Elevation */
  --crate-shadow-1: 0 2px 8px rgba(0, 0, 0, 0.35);
  --crate-shadow-2: 0 8px 24px rgba(0, 0, 0, 0.5);

  /* Opacity (matches Spotify's native unavailable/disabled row dimming) */
  --crate-dim-opacity: 0.42;
  --crate-dim-hover-opacity: 0.72;

  /* Motion */
  --crate-dur: 160ms;
  --crate-ease: cubic-bezier(0.3, 0, 0, 1);

  /* Layering */
  --crate-z-pill: 2147482850;
  --crate-z-drawer: 2147482900;
  --crate-z-popover: 2147483000;
}
`;var dc=`.crate-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  height: var(--crate-chip-h);
  min-width: var(--crate-chip-min-w);
  padding: 0 var(--crate-chip-px);
  border: 0;
  border-radius: var(--crate-r-sm);
  background: var(--crate-chip-hue, transparent);
  color: var(--crate-chip-ink, var(--crate-text));
  font-family: var(--crate-font);
  font-size: var(--crate-fs-body);
  font-weight: var(--crate-fw-bold);
  line-height: 1;
  letter-spacing: 0.01em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  /* Never narrower than its label. min-width above replaces flex's own "not below the content"
       floor, so without this a tight cell squeezes the chip and the centred label spills out of
       both sides, dark ink on a dark row: "F\u266Fm (12A)" reads as "#m (12A". */
  flex-shrink: 0;
}
.crate-chip[data-camelot],
.crate-chip[role='button'] {
  cursor: pointer;
  user-select: none;
  transition:
    transform var(--crate-dur) var(--crate-ease),
    filter var(--crate-dur) var(--crate-ease),
    box-shadow var(--crate-dur) var(--crate-ease);
}
.crate-chip[data-camelot]:hover,
.crate-chip[role='button']:hover {
  filter: brightness(1.06);
}
.crate-chip[data-camelot]:active,
.crate-chip[role='button']:active {
  transform: scale(0.96);
}
.crate-chip[aria-pressed='true'] {
  box-shadow: 0 0 0 2px var(--crate-text);
}
.crate-chip--sm {
  height: var(--crate-chip-h-sm);
  min-width: var(--crate-s6);
  padding: 0 var(--crate-s1);
  font-size: var(--crate-fs-small);
}

/* Tinted: the hue only as a wash. Quieter in a dense column, still reads as a code. */
.crate-chip--tinted {
  background: var(--crate-chip-tint, transparent);
  border: 1px solid var(--crate-chip-edge, var(--crate-border));
  color: var(--crate-text);
}

/* Dot: no fill at all, the hue reduced to a mark. For people who want the key to whisper. */
.crate-chip--dot {
  gap: var(--crate-s1);
  background: transparent;
  border: 1px solid var(--crate-border);
  color: var(--crate-text);
}
.crate-chip--dot::before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: var(--crate-r-pill);
  background: var(--crate-chip-hue, var(--crate-muted));
  box-shadow: 0 0 0 1px var(--crate-border);
  flex: 0 0 auto;
}

.crate-chip--muted {
  background: var(--crate-surface-chip-muted);
  color: var(--crate-muted);
}

.crate-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--crate-s2);
  min-height: var(--crate-btn-h);
  padding: 0 var(--crate-s3);
  border: 1px solid var(--crate-border-strong);
  border-radius: var(--crate-r-pill);
  background: transparent;
  color: var(--crate-text);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-body);
  font-weight: var(--crate-fw-bold);
  cursor: pointer;
  white-space: nowrap;
  transition:
    background-color var(--crate-dur) var(--crate-ease),
    border-color var(--crate-dur) var(--crate-ease),
    transform var(--crate-dur) var(--crate-ease);
}
.crate-btn:hover {
  background: var(--crate-hover);
  border-color: var(--crate-text);
}
.crate-btn:active {
  transform: scale(0.98);
  background: var(--crate-press);
}
.crate-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.crate-btn--primary {
  background: var(--crate-accent);
  border-color: transparent;
  color: var(--crate-ink-on-accent);
}
.crate-btn--primary:hover {
  background: var(--crate-accent);
  filter: brightness(1.08);
  border-color: transparent;
}
/* Square, icon-only: the button is as wide as it is tall. */
.crate-btn--icon {
  width: var(--crate-btn-h-sm);
  min-height: var(--crate-btn-h-sm);
  padding: 0;
}
.crate-btn--ghost {
  border-color: transparent;
  background: transparent;
  color: var(--crate-muted);
}
.crate-btn--ghost:hover {
  background: var(--crate-hover);
  border-color: transparent;
  color: var(--crate-text);
}

.crate-btn:focus-visible,
.crate-chip:focus-visible,
.crate-switch:focus-visible,
.crate-field:focus-visible {
  outline: 2px solid var(--crate-text);
  outline-offset: 2px;
}

.crate-field {
  min-height: var(--crate-btn-h);
  padding: 0 var(--crate-s3);
  border: 1px solid var(--crate-border);
  border-radius: var(--crate-r-sm);
  background: var(--crate-surface-field);
  color: var(--crate-text);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-body);
  transition:
    border-color var(--crate-dur) var(--crate-ease),
    background-color var(--crate-dur) var(--crate-ease);
}
.crate-field:hover {
  border-color: var(--crate-border-strong);
  background: var(--crate-hover-strong);
}
.crate-field::placeholder {
  color: var(--crate-muted);
}
.crate-select {
  cursor: pointer;
  padding-inline-end: var(--crate-s4);
  color-scheme: dark;
}
.crate-select option {
  background-color: var(--crate-surface);
  color: var(--crate-text);
}

/* Segmented control: matches Spotify's borderless tinted pill bar. */
.crate-segmented {
  display: inline-flex;
  gap: 2px;
  padding: 2px;
  border-radius: var(--crate-r-pill);
  background: var(--crate-surface-segmented);
}
.crate-segmented__item {
  padding: var(--crate-s1) var(--crate-s3);
  border: 0;
  border-radius: var(--crate-r-pill);
  background: transparent;
  color: var(--crate-muted);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-body);
  font-weight: var(--crate-fw-medium);
  cursor: pointer;
  transition:
    background-color var(--crate-dur) var(--crate-ease),
    color var(--crate-dur) var(--crate-ease);
}
.crate-segmented__item:hover {
  color: var(--crate-text);
}
.crate-segmented__item[aria-checked='true'] {
  background: var(--crate-text);
  color: var(--crate-ink-on-text);
  font-weight: var(--crate-fw-bold);
}
.crate-segmented__item:focus-visible {
  outline: 2px solid var(--crate-text);
  outline-offset: 2px;
}

/* Matches Spotify Encore's native toggle (green track + white circular thumb). */
.crate-switch {
  position: relative;
  width: 36px;
  height: 20px;
  padding: 0;
  border: 0;
  border-radius: var(--crate-r-pill);
  background: var(--crate-surface-switch);
  cursor: pointer;
  flex: 0 0 auto;
  transition: background-color var(--crate-dur) var(--crate-ease);
}
.crate-switch::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: var(--crate-r-pill);
  background: var(--crate-switch-knob);
  transition: transform var(--crate-dur) var(--crate-ease);
}
.crate-switch[aria-checked='true'] {
  background: var(--crate-accent);
}
.crate-switch[aria-checked='true']::after {
  transform: translateX(16px);
}

.crate-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--crate-s4);
  min-height: var(--crate-row-h-lg);
  padding: var(--crate-s2) 0;
  border-bottom: 1px solid var(--crate-border);
  font-family: var(--crate-font);
}
.crate-row:last-child {
  border-bottom: 0;
}
.crate-row__text {
  min-width: 0;
}
.crate-row__label {
  color: var(--crate-text);
  font-size: var(--crate-fs-label);
  font-weight: var(--crate-fw-regular);
}
.crate-row__hint {
  margin-top: 2px;
  color: var(--crate-muted);
  font-size: var(--crate-fs-body);
  line-height: 1.4;
}
.crate-row__control {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: var(--crate-s2);
}

.crate-section {
  margin: var(--crate-s6) 0 var(--crate-s1);
  color: var(--crate-muted);
  font-family: var(--crate-font);
  font-size: var(--crate-fs-small);
  font-weight: var(--crate-fw-bold);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.crate-section:first-child {
  margin-top: 0;
}

.crate-status--ok {
  color: var(--crate-status-ok);
}
.crate-status--warn {
  color: var(--crate-status-warn);
}
.crate-status--err {
  color: var(--crate-status-err);
}

@media (prefers-reduced-motion: reduce) {
  .crate-btn,
  .crate-btn:active,
  .crate-chip[data-camelot],
  .crate-chip[data-camelot]:active,
  .crate-segmented__item,
  .crate-field,
  .crate-switch,
  .crate-switch::after {
    transition: none;
  }
  .crate-btn:active,
  .crate-chip[data-camelot]:active {
    transform: none;
  }
}
`;var uc="crate-tokens",vp={"1A":"#7beed1","2A":"#97f1a2","3A":"#b2f288","4A":"#e4e4aa","5A":"#fac6b0","6A":"#f9b2be","7A":"#f8b2cf","8A":"#efb4ee","9A":"#e4b6fa","10A":"#c6d1fb","11A":"#a4e6f8","12A":"#5eeeed","1B":"#1aeac5","2B":"#3dec83","3B":"#87f04e","4B":"#dfca75","5B":"#f6a081","6B":"#f68997","7B":"#f582b3","8B":"#ea82d8","9B":"#cd90f4","10B":"#9fb7f4","11B":"#54d8f2","12B":"#1ce7e5"};function gc(e){let t=String(e??"").trim(),r=/^#([0-9a-f]{6})$/i.exec(t);if(!r)return null;let n=parseInt(r[1],16);return[n>>16&255,n>>8&255,n&255]}function fc(e,t){let r=gc(e);return r?`rgba(${r[0]}, ${r[1]}, ${r[2]}, ${t})`:`rgba(255, 255, 255, ${t})`}function pc(e){let t=gc(e);if(!t)return 0;let[r,n,o]=t.map(i=>{let a=i/255;return a<=.03928?a/12.92:((a+.055)/1.055)**2.4});return .2126*r+.7152*n+.0722*o}function Ya(e,t){let r=pc(e),n=pc(t),[o,i]=r>=n?[r,n]:[n,r];return(o+.05)/(i+.05)}var mc="#0a0a0a",hc="#ffffff";function xp(e){return Ya(mc,e)>=Ya(hc,e)?mc:hc}function lo(e){let t=vp[String(e??"").toUpperCase()];if(!t)return null;let r=xp(t);return{fill:t,ink:r,contrast:Ya(r,t),tint:fc(t,.16),edge:fc(t,.45)}}function _p(){return lc}function kp(){return dc}function Xa(){if(!(typeof document>"u"||typeof getComputedStyle!="function"))try{let e=document.querySelector(".encore-dark-theme")||document.querySelector(".Root__main-view")||document.body;if(!e)return;let t=getComputedStyle(e),r=t.getPropertyValue("--encore-body-font-stack")?.trim()||t.fontFamily?.trim(),n=t.getPropertyValue("--encore-title-font-stack")?.trim(),o=document.documentElement?.style;o&&r&&o.setProperty("--crate-font",r),o&&n&&o.setProperty("--crate-font-title",n)}catch{}}function yc(){let e=document.getElementById(uc);e||(e=document.createElement("style"),e.id=uc,document.head.appendChild(e)),e.textContent=_p()+`
`+kp(),Xa()}var bc="crate-styles";function Sp(){return cc}function wc(){yc();let e=document.getElementById(bc);e||(e=document.createElement("style"),e.id=bc,document.head.appendChild(e)),e.textContent=Sp()}var Ot=Math.min,Ze=Math.max,kn=Math.round,Sn=Math.floor,ut=e=>({x:e,y:e}),Ap={left:"right",right:"left",bottom:"top",top:"bottom"};function _c(e,t,r){return Ze(e,Ot(t,r))}function $r(e,t){return typeof e=="function"?e(t):e}function $t(e){return e.split("-")[0]}function Fr(e){return e.split("-")[1]}function Qa(e){return e==="x"?"y":"x"}function Za(e){return e==="y"?"height":"width"}function ft(e){let t=e[0];return t==="t"||t==="b"?"y":"x"}function Ja(e){return Qa(ft(e))}function kc(e,t,r){r===void 0&&(r=!1);let n=Fr(e),o=Ja(e),i=Za(o),a=o==="x"?n===(r?"end":"start")?"right":"left":n==="start"?"bottom":"top";return t.reference[i]>t.floating[i]&&(a=_n(a)),[a,_n(a)]}function Sc(e){let t=_n(e);return[uo(e),t,uo(t)]}function uo(e){return e.includes("start")?e.replace("start","end"):e.replace("end","start")}var vc=["left","right"],xc=["right","left"],Cp=["top","bottom"],Ep=["bottom","top"];function Tp(e,t,r){switch(e){case"top":case"bottom":return r?t?xc:vc:t?vc:xc;case"left":case"right":return t?Cp:Ep;default:return[]}}function Ac(e,t,r,n){let o=Fr(e),i=Tp($t(e),r==="start",n);return o&&(i=i.map(a=>a+"-"+o),t&&(i=i.concat(i.map(uo)))),i}function _n(e){let t=$t(e);return Ap[t]+e.slice(t.length)}function Mp(e){var t,r,n,o;return{top:(t=e.top)!=null?t:0,right:(r=e.right)!=null?r:0,bottom:(n=e.bottom)!=null?n:0,left:(o=e.left)!=null?o:0}}function Cc(e){return typeof e!="number"?Mp(e):{top:e,right:e,bottom:e,left:e}}function ir(e){let{x:t,y:r,width:n,height:o}=e;return{width:n,height:o,top:r,left:t,right:t+n,bottom:r+o,x:t,y:r}}function Ec(e,t,r){let{reference:n,floating:o}=e,i=ft(t),a=Ja(t),s=Za(a),c=$t(t),l=i==="y",d=n.x+n.width/2-o.width/2,p=n.y+n.height/2-o.height/2,u=n[s]/2-o[s]/2,f;switch(c){case"top":f={x:d,y:n.y-o.height};break;case"bottom":f={x:d,y:n.y+n.height};break;case"right":f={x:n.x+n.width,y:p};break;case"left":f={x:n.x-o.width,y:p};break;default:f={x:n.x,y:n.y}}let h=Fr(t);return h&&(f[a]+=u*(h==="end"?1:-1)*(r&&l?-1:1)),f}async function Tc(e,t){var r;t===void 0&&(t={});let{x:n,y:o,platform:i,rects:a,elements:s,strategy:c}=e,{boundary:l="clippingAncestors",rootBoundary:d="viewport",elementContext:p="floating",altBoundary:u=!1,padding:f=0}=$r(t,e),h=Cc(f),w=s[u?p==="floating"?"reference":"floating":p],y=ir(await i.getClippingRect({element:(r=await(i.isElement==null?void 0:i.isElement(w)))==null||r?w:w.contextElement||await(i.getDocumentElement==null?void 0:i.getDocumentElement(s.floating)),boundary:l,rootBoundary:d,strategy:c})),E=p==="floating"?{x:n,y:o,width:a.floating.width,height:a.floating.height}:a.reference,b=await(i.getOffsetParent==null?void 0:i.getOffsetParent(s.floating)),S=await(i.isElement==null?void 0:i.isElement(b))&&await(i.getScale==null?void 0:i.getScale(b))||{x:1,y:1},k=ir(i.convertOffsetParentRelativeRectToViewportRelativeRect?await i.convertOffsetParentRelativeRectToViewportRelativeRect({elements:s,rect:E,offsetParent:b,strategy:c}):E);return{top:(y.top-k.top+h.top)/S.y,bottom:(k.bottom-y.bottom+h.bottom)/S.y,left:(y.left-k.left+h.left)/S.x,right:(k.right-y.right+h.right)/S.x}}var Lp=50,Mc=async(e,t,r)=>{let{placement:n="bottom",strategy:o="absolute",middleware:i=[],platform:a}=r,s=a.detectOverflow?a:{...a,detectOverflow:Tc},c=await(a.isRTL==null?void 0:a.isRTL(t)),l=await a.getElementRects({reference:e,floating:t,strategy:o}),{x:d,y:p}=Ec(l,n,c),u=n,f=0,h={};for(let g=0;g<i.length;g++){let w=i[g];if(!w)continue;let{name:y,fn:E}=w,{x:b,y:S,data:k,reset:R}=await E({x:d,y:p,initialPlacement:n,placement:u,strategy:o,middlewareData:h,rects:l,platform:s,elements:{reference:e,floating:t}});d=b??d,p=S??p,h[y]={...h[y],...k},R&&f<Lp&&(f++,typeof R=="object"&&(R.placement&&(u=R.placement),R.rects&&(l=R.rects===!0?await a.getElementRects({reference:e,floating:t,strategy:o}):R.rects),{x:d,y:p}=Ec(l,u,c)),g=-1)}return{x:d,y:p,placement:u,strategy:o,middlewareData:h}};var Lc=function(e){return e===void 0&&(e={}),{name:"flip",options:e,async fn(t){var r,n;let{placement:o,middlewareData:i,rects:a,initialPlacement:s,platform:c,elements:l}=t,{mainAxis:d=!0,crossAxis:p=!0,fallbackPlacements:u,fallbackStrategy:f="bestFit",fallbackAxisSideDirection:h="none",flipAlignment:g=!0,...w}=$r(e,t);if((r=i.arrow)!=null&&r.alignmentOffset)return{};let y=$t(o),E=ft(s),b=$t(s)===s,S=await(c.isRTL==null?void 0:c.isRTL(l.floating)),k=u||(b||!g?[_n(s)]:Sc(s)),R=h!=="none";!u&&R&&k.push(...Ac(s,g,h,S));let $=[s,...k],q=await c.detectOverflow(t,w),ee=[],te=((n=i.flip)==null?void 0:n.overflows)||[];if(d&&ee.push(q[y]),p){let oe=kc(o,a,S);ee.push(q[oe[0]],q[oe[1]])}if(te=[...te,{placement:o,overflows:ee}],!ee.every(oe=>oe<=0)){var H,z;let oe=(((H=i.flip)==null?void 0:H.index)||0)+1,x=$[oe];if(x&&(!(p==="alignment"?E!==ft(x):!1)||te.every(A=>ft(A.placement)===E?A.overflows[0]>0:!0)))return{data:{index:oe,overflows:te},reset:{placement:x}};let v=(z=te.filter(W=>W.overflows[0]<=0).sort((W,A)=>W.overflows[1]-A.overflows[1])[0])==null?void 0:z.placement;if(!v)switch(f){case"bestFit":{var B;let W=(B=te.filter(A=>{if(R){let N=ft(A.placement);return N===E||N==="y"}return!0}).map(A=>[A.placement,A.overflows.filter(N=>N>0).reduce((N,_)=>N+_,0)]).sort((A,N)=>A[1]-N[1])[0])==null?void 0:B[0];W&&(v=W);break}case"initialPlacement":v=s;break}if(o!==v)return{reset:{placement:v}}}return{}}}};var Ip=new Set(["left","top"]);async function Dp(e,t){let{placement:r,platform:n,elements:o}=e,i=await(n.isRTL==null?void 0:n.isRTL(o.floating)),a=$t(r),s=Fr(r),c=ft(r)==="y",l=Ip.has(a)?-1:1,d=i&&c?-1:1,p=$r(t,e),{mainAxis:u,crossAxis:f,alignmentAxis:h}=typeof p=="number"?{mainAxis:p,crossAxis:0,alignmentAxis:null}:{mainAxis:p.mainAxis||0,crossAxis:p.crossAxis||0,alignmentAxis:p.alignmentAxis};return s&&typeof h=="number"&&(f=s==="end"?h*-1:h),c?{x:f*d,y:u*l}:{x:u*l,y:f*d}}var Ic=function(e){return e===void 0&&(e=0),{name:"offset",options:e,async fn(t){var r,n;let{x:o,y:i,placement:a,middlewareData:s}=t,c=await Dp(t,e);return a===((r=s.offset)==null?void 0:r.placement)&&(n=s.arrow)!=null&&n.alignmentOffset?{}:{x:o+c.x,y:i+c.y,data:{...c,placement:a}}}}},Dc=function(e){return e===void 0&&(e={}),{name:"shift",options:e,async fn(t){let{x:r,y:n,placement:o,platform:i}=t,{mainAxis:a=!0,crossAxis:s=!1,limiter:c={fn:E=>{let{x:b,y:S}=E;return{x:b,y:S}}},...l}=$r(e,t),d={x:r,y:n},p=await i.detectOverflow(t,l),u=ft(o),f=Qa(u),h=d[f],g=d[u],w=(E,b)=>_c(b+p[E==="y"?"top":"left"],b,b-p[E==="y"?"bottom":"right"]);a&&(h=w(f,h)),s&&(g=w(u,g));let y=c.fn({...t,[f]:h,[u]:g});return{...y,data:{x:y.x-r,y:y.y-n,enabled:{[f]:a,[u]:s}}}}}};var Rc=function(e){return e===void 0&&(e={}),{name:"size",options:e,async fn(t){let{placement:r,rects:n,platform:o,elements:i}=t,{apply:a=()=>{},...s}=$r(e,t),c=await o.detectOverflow(t,s),l=$t(r),d=Fr(r),p=ft(r)==="y",{width:u,height:f}=n.floating,h,g;l==="top"||l==="bottom"?(h=l,g=d===(await(o.isRTL==null?void 0:o.isRTL(i.floating))?"start":"end")?"left":"right"):(g=l,h=d==="end"?"top":"bottom");let w=f-c.top-c.bottom,y=u-c.left-c.right,E=Ot(f-c[h],w),b=Ot(u-c[g],y),S=t.middlewareData.shift,k=!S,R=E,$=b;S!=null&&S.enabled.x&&($=y),S!=null&&S.enabled.y&&(R=w),k&&!d&&(p?$=u-2*Ze(c.left,c.right):R=f-2*Ze(c.top,c.bottom)),await a({...t,availableWidth:$,availableHeight:R});let q=await o.getDimensions(i.floating);return u!==q.width||f!==q.height?{reset:{rects:!0}}:{}}}};function fo(){return typeof window<"u"}function cr(e){return Nc(e)?(e.nodeName||"").toLowerCase():"#document"}function Re(e){var t;return(e==null||(t=e.ownerDocument)==null?void 0:t.defaultView)||window}function pt(e){var t;return(t=(Nc(e)?e.ownerDocument:e.document)||window.document)==null?void 0:t.documentElement}function Nc(e){return fo()?e instanceof Node||e instanceof Re(e).Node:!1}function Je(e){return fo()?e instanceof Element||e instanceof Re(e).Element:!1}function kt(e){return fo()?e instanceof HTMLElement||e instanceof Re(e).HTMLElement:!1}function Pc(e){return!fo()||typeof ShadowRoot>"u"?!1:e instanceof ShadowRoot||e instanceof Re(e).ShadowRoot}function An(e){let{overflow:t,overflowX:r,overflowY:n,display:o}=et(e);return/auto|scroll|overlay|hidden|clip/.test(t+n+r)&&o!=="inline"&&o!=="contents"}function Oc(e){return/^(table|td|th)$/.test(cr(e))}function Cn(e){try{if(e.matches(":popover-open"))return!0}catch{}try{return e.matches(":modal")}catch{return!1}}var Rp=/transform|translate|scale|rotate|perspective|filter/,Pp=/paint|layout|strict|content/,sr=e=>!!e&&e!=="none",ei;function po(e){let t=Je(e)?et(e):e;return sr(t.transform)||sr(t.translate)||sr(t.scale)||sr(t.rotate)||sr(t.perspective)||!mo()&&(sr(t.backdropFilter)||sr(t.filter))||Rp.test(t.willChange||"")||Pp.test(t.contain||"")}function $c(e){let t=Ft(e);for(;kt(t)&&!Hr(t);){if(po(t))return t;if(Cn(t))return null;t=Ft(t)}return null}function mo(){return ei==null&&(ei=typeof CSS<"u"&&CSS.supports&&CSS.supports("-webkit-backdrop-filter","none")),ei}function Hr(e){return/^(html|body|#document)$/.test(cr(e))}function et(e){return Re(e).getComputedStyle(e)}function En(e){return Je(e)?{scrollLeft:e.scrollLeft,scrollTop:e.scrollTop}:{scrollLeft:e.scrollX,scrollTop:e.scrollY}}function Ft(e){if(cr(e)==="html")return e;let t=e.assignedSlot||e.parentNode||Pc(e)&&e.host||pt(e);return Pc(t)?t.host:t}function Fc(e){let t=Ft(e);return Hr(t)?(e.ownerDocument||e).body:kt(t)&&An(t)?t:Fc(t)}function Br(e,t,r){var n;t===void 0&&(t=[]),r===void 0&&(r=!0);let o=Fc(e),i=o===((n=e.ownerDocument)==null?void 0:n.body),a=Re(o);if(i){let s=ho(a);return t.concat(a,a.visualViewport||[],An(o)?o:[],s&&r?Br(s):[])}else return t.concat(o,Br(o,[],r))}function ho(e){return e.parent&&Object.getPrototypeOf(e.parent)?e.frameElement:null}function Uc(e){let t=et(e),r=parseFloat(t.width)||0,n=parseFloat(t.height)||0,o=kt(e),i=o?e.offsetWidth:r,a=o?e.offsetHeight:n,s=kn(r)!==i||kn(n)!==a;return s&&(r=i,n=a),{width:r,height:n,$:s}}function ri(e){return Je(e)?e:e.contextElement}function Ur(e){let t=ri(e);if(!kt(t))return ut(1);let r=t.getBoundingClientRect(),{width:n,height:o,$:i}=Uc(t),a=(i?kn(r.width):r.width)/n,s=(i?kn(r.height):r.height)/o;return(!a||!Number.isFinite(a))&&(a=1),(!s||!Number.isFinite(s))&&(s=1),{x:a,y:s}}var Np=ut(0);function Wc(e){let t=Re(e);return!mo()||!t.visualViewport?Np:{x:t.visualViewport.offsetLeft,y:t.visualViewport.offsetTop}}function Op(e,t,r){return t===void 0&&(t=!1),!!r&&t&&r===Re(e)}function lr(e,t,r,n){t===void 0&&(t=!1),r===void 0&&(r=!1);let o=e.getBoundingClientRect(),i=ri(e),a=ut(1);t&&(n?Je(n)&&(a=Ur(n)):a=Ur(e));let s=Op(i,r,n)?Wc(i):ut(0),c=(o.left+s.x)/a.x,l=(o.top+s.y)/a.y,d=o.width/a.x,p=o.height/a.y;if(i&&n){let u=Re(i),f=Je(n)?Re(n):n,h=u,g=ho(h);for(;g&&f!==h;){let w=Ur(g),y=g.getBoundingClientRect(),E=et(g),b=y.left+(g.clientLeft+parseFloat(E.paddingLeft))*w.x,S=y.top+(g.clientTop+parseFloat(E.paddingTop))*w.y;c*=w.x,l*=w.y,d*=w.x,p*=w.y,c+=b,l+=S,h=Re(g),g=ho(h)}}return ir({width:d,height:p,x:c,y:l})}function go(e,t){let r=En(e).scrollLeft;return t?t.left+r:lr(pt(e)).left+r}function zc(e,t){let r=e.getBoundingClientRect(),n=r.left+t.scrollLeft-go(e,r),o=r.top+t.scrollTop;return{x:n,y:o}}function $p(e){let{elements:t,rect:r,offsetParent:n,strategy:o}=e,i=o==="fixed",a=pt(n),s=t?Cn(t.floating):!1;if(n===a||s&&i)return r;let c={scrollLeft:0,scrollTop:0},l=ut(1),d=ut(0),p=kt(n);if((p||!i)&&((cr(n)!=="body"||An(a))&&(c=En(n)),p)){let f=lr(n);l=Ur(n),d.x=f.x+n.clientLeft,d.y=f.y+n.clientTop}let u=a&&!p&&!i?zc(a,c):ut(0);return{width:r.width*l.x,height:r.height*l.y,x:r.x*l.x-c.scrollLeft*l.x+d.x+u.x,y:r.y*l.y-c.scrollTop*l.y+d.y+u.y}}function Fp(e){return e.getClientRects?Array.from(e.getClientRects()):[]}function Bp(e){let t=En(e),r=e.ownerDocument.body,n=Ze(e.scrollWidth,e.clientWidth,r.scrollWidth,r.clientWidth),o=Ze(e.scrollHeight,e.clientHeight,r.scrollHeight,r.clientHeight),i=-t.scrollLeft+go(e),a=-t.scrollTop;return et(r).direction==="rtl"&&(i+=Ze(e.clientWidth,r.clientWidth)-n),{width:n,height:o,x:i,y:a}}var Hp=25;function Up(e,t,r){r===void 0&&(r="viewport");let n=r==="layoutViewport",o=Re(e),i=pt(e),a=o.visualViewport,s=i.clientWidth,c=i.clientHeight,l=0,d=0;if(a){let u=!mo()||t==="fixed";n?u||(l=-a.offsetLeft,d=-a.offsetTop):(s=a.width,c=a.height,u&&(l=a.offsetLeft,d=a.offsetTop))}if(go(i)<=0){let u=i.ownerDocument,f=u.body,h=getComputedStyle(f),g=u.compatMode==="CSS1Compat"&&parseFloat(h.marginLeft)+parseFloat(h.marginRight)||0,w=Math.abs(i.clientWidth-f.clientWidth-g),y=getComputedStyle(i).scrollbarGutter==="stable both-edges"?w/2:w;y<=Hp&&(s-=y)}return{width:s,height:c,x:l,y:d}}function Wp(e,t){let r=lr(e,!0,t==="fixed"),n=r.top+e.clientTop,o=r.left+e.clientLeft,i=Ur(e),a=e.clientWidth*i.x,s=e.clientHeight*i.y,c=o*i.x,l=n*i.y;return{width:a,height:s,x:c,y:l}}function Bc(e,t,r){let n;if(t==="viewport"||t==="layoutViewport")n=Up(e,r,t);else if(t==="document")n=Bp(pt(e));else if(Je(t))n=Wp(t,r);else{let o=Wc(e);n={x:t.x-o.x,y:t.y-o.y,width:t.width,height:t.height}}return ir(n)}function zp(e,t){let r=t.get(e);if(r)return r;let n=Br(e,[],!1).filter(s=>Je(s)&&cr(s)!=="body"),o=null,i=et(e).position==="fixed",a=i?Ft(e):e;for(;Je(a)&&!Hr(a);){let s=et(a),c=po(a),l=o?o.position:i?"fixed":"";!c&&(l==="fixed"||l==="absolute"&&s.position==="static")?n=n.filter(p=>p!==a):o=s,a=Ft(a)}return t.set(e,n),n}function jp(e){let{element:t,boundary:r,rootBoundary:n,strategy:o}=e,a=[...r==="clippingAncestors"?Cn(t)?[]:zp(t,this._c):[].concat(r),n],s=Bc(t,a[0],o),c=s.top,l=s.right,d=s.bottom,p=s.left;for(let u=1;u<a.length;u++){let f=Bc(t,a[u],o);c=Ze(f.top,c),l=Ot(f.right,l),d=Ot(f.bottom,d),p=Ze(f.left,p)}return{width:l-p,height:d-c,x:p,y:c}}function qp(e){let{width:t,height:r}=Uc(e);return{width:t,height:r}}function Kp(e,t,r){let n=kt(t),o=pt(t),i=r==="fixed",a=lr(e,!0,i,t),s={scrollLeft:0,scrollTop:0},c=ut(0);if((n||!i)&&((cr(t)!=="body"||An(o))&&(s=En(t)),n)){let u=lr(t,!0,i,t);c.x=u.x+t.clientLeft,c.y=u.y+t.clientTop}!n&&o&&(c.x=go(o));let l=o&&!n&&!i?zc(o,s):ut(0),d=a.left+s.scrollLeft-c.x-l.x,p=a.top+s.scrollTop-c.y-l.y;return{x:d,y:p,width:a.width,height:a.height}}function ti(e){return et(e).position==="static"}function Hc(e,t){if(!kt(e)||et(e).position==="fixed")return null;if(t)return t(e);let r=e.offsetParent;return pt(e)===r&&(r=r.ownerDocument.body),r}function jc(e,t){let r=Re(e);if(Cn(e))return r;if(!kt(e)){let o=Ft(e);for(;o&&!Hr(o);){if(Je(o)&&!ti(o))return o;o=Ft(o)}return r}let n=Hc(e,t);for(;n&&Oc(n)&&ti(n);)n=Hc(n,t);return n&&Hr(n)&&ti(n)&&!po(n)?r:n||$c(e)||r}var Vp=async function(e){let t=this.getOffsetParent||jc,r=this.getDimensions,n=await r(e.floating);return{reference:Kp(e.reference,await t(e.floating),e.strategy),floating:{x:0,y:0,width:n.width,height:n.height}}};function Gp(e){return et(e).direction==="rtl"}var Yp={convertOffsetParentRelativeRectToViewportRelativeRect:$p,getDocumentElement:pt,getClippingRect:jp,getOffsetParent:jc,getElementRects:Vp,getClientRects:Fp,getDimensions:qp,getScale:Ur,isElement:Je,isRTL:Gp};function qc(e,t){return e.x===t.x&&e.y===t.y&&e.width===t.width&&e.height===t.height}function Xp(e,t,r){let n=null,o,i=pt(e);function a(){var d;clearTimeout(o),(d=n)==null||d.disconnect(),n=null}function s(d,p){d===void 0&&(d=!1),p===void 0&&(p=1),a();let u=e.getBoundingClientRect(),{left:f,top:h,width:g,height:w}=u;if(d||t(),!g||!w)return;let y=Sn(h),E=Sn(i.clientWidth-(f+g)),b=Sn(i.clientHeight-(h+w)),S=Sn(f),R={rootMargin:-y+"px "+-E+"px "+-b+"px "+-S+"px",threshold:Ze(0,Ot(1,p))||1},$=!0;function q(ee){let te=ee[0].intersectionRatio;if(!qc(u,e.getBoundingClientRect()))return s();if(te!==p){if(!$)return s();te?s(!1,te):o=setTimeout(()=>{s(!1,1e-7)},1e3)}$=!1}try{n=new IntersectionObserver(q,{...R,root:i.ownerDocument})}catch{n=new IntersectionObserver(q,R)}n.observe(e)}let c=Re(e),l=()=>s(r);return c.addEventListener("resize",l),s(!0),()=>{c.removeEventListener("resize",l),a()}}function yo(e,t,r,n){n===void 0&&(n={});let{ancestorScroll:o=!0,ancestorResize:i=!0,elementResize:a=typeof ResizeObserver=="function",layoutShift:s=typeof IntersectionObserver=="function",animationFrame:c=!1}=n,l=ri(e),d=o||i?[...l?Br(l):[],...t?Br(t):[]]:[];d.forEach(y=>{o&&y.addEventListener("scroll",r),i&&y.addEventListener("resize",r)});let p=l&&s?Xp(l,r,i):null,u=-1,f=null;a&&(f=new ResizeObserver(y=>{let[E]=y;E&&E.target===l&&f&&t&&(f.unobserve(t),cancelAnimationFrame(u),u=requestAnimationFrame(()=>{var b;(b=f)==null||b.observe(t)})),r()}),l&&!c&&f.observe(l),t&&f.observe(t));let h,g=c?lr(e):null;c&&w();function w(){let y=lr(e);g&&!qc(g,y)&&r(),g=y,h=requestAnimationFrame(w)}return r(),()=>{var y;d.forEach(E=>{o&&E.removeEventListener("scroll",r),i&&E.removeEventListener("resize",r)}),p?.(),(y=f)==null||y.disconnect(),f=null,c&&cancelAnimationFrame(h)}}var bo=Ic;var wo=Dc,vo=Lc,xo=Rc;var _o=(e,t,r)=>{let n=new Map,o=r??{},i={...Yp,...o.platform,_c:n};return Mc(e,t,{...o,platform:i})};var Kc="crate-config",je={playlist:!0,separateColumn:!0,columnWidth:170,nowPlaying:!0,nowPlayingLeft:!1,recommendations:!0,key:!0,camelot:!0,bpm:!0,popularity:!1,year:!1,energy:!1,danceability:!1,acousticness:!1,instrumentalness:!1,liveness:!1,loudness:!1,speechiness:!1,valence:!1,timeSignature:!1,keyPopover:!0,chipStyle:"filled",hideWithMixing:!0,keyConfidence:!0,pitchWindow:6,endpoint:"",token:"",downloadFormat:"flac",saveToDevice:!0,openInBrowser:!0},So=80,Ao=400,Wr=[{value:"flac",label:"FLAC (Hi-Res / Max)",shortLabel:"FLAC",ext:"flac",needsFfmpeg:!1,hint:"Best lossless quality (up to 24-bit). Largest files; no ffmpeg needed."},{value:"flac16",label:"FLAC (16-bit CD)",shortLabel:"FLAC 16-bit",ext:"flac",needsFfmpeg:!1,hint:"16-bit/44.1 kHz CD-quality lossless. Smaller than Hi-Res; no ffmpeg needed."},{value:"aiff",label:"AIFF (16-bit CDJ)",shortLabel:"AIFF",ext:"aiff",needsFfmpeg:!0,hint:"16-bit/44.1 kHz AIFF for Pioneer/Rekordbox CDJs. Needs ffmpeg."},{value:"wav",label:"WAV (16-bit PCM)",shortLabel:"WAV",ext:"wav",needsFfmpeg:!0,hint:"Uncompressed 16-bit/44.1 kHz WAV for DAWs and CDJs. Needs ffmpeg."},{value:"mp3",label:"MP3 (320 kbps)",shortLabel:"MP3",ext:"mp3",needsFfmpeg:!0,hint:"320 kbps MP3. Plays everywhere with compact files. Needs ffmpeg."},{value:"m4a",label:"AAC / M4A (320 kbps)",shortLabel:"AAC (M4A)",ext:"m4a",needsFfmpeg:!1,hint:"320 kbps AAC straight from Tidal. Small files; no ffmpeg needed."}],tt=Object.fromEntries(Wr.map(e=>[e.value,e])),Qp=new Set(["filled","tinted","dot"]),Zp=new Set(Wr.map(e=>e.value)),Jp=new Set([0,3,6,8,10]),C={...je},ko=1;function Vc(){return ko}function Gc(){return ko+=1,ko}typeof document<"u"&&typeof document.addEventListener=="function"&&document.addEventListener("crate-config-changed",()=>{ko+=1});function Co(e){let t=Math.round(Number(e));return Number.isFinite(t)?Math.min(Ao,Math.max(So,t)):je.columnWidth}function em(e){let t={...je};if(e&&typeof e=="object"&&!Array.isArray(e))for(let r of Object.keys(je)){if(!(r in e))continue;let n=typeof je[r];n==="boolean"?typeof e[r]=="boolean"&&(t[r]=e[r]):n==="string"?typeof e[r]=="string"&&(t[r]=e[r]):t[r]=e[r]}return t.columnWidth=Co(t.columnWidth),t.endpoint=String(t.endpoint||"").trim().replace(/\/+$/,""),t.token=String(t.token||"").trim(),Qp.has(t.chipStyle)||(t.chipStyle=je.chipStyle),Zp.has(t.downloadFormat)||(t.downloadFormat=je.downloadFormat),Jp.has(Number(t.pitchWindow))?t.pitchWindow=Number(t.pitchWindow):t.pitchWindow=je.pitchWindow,t}function Yc(){let e=null;try{e=JSON.parse(Spicetify?.LocalStorage?.get?.(Kc)||"null")}catch{e=null}let t=em(e);for(let r of Object.keys(C))delete C[r];return Object.assign(C,t),Gc(),C}function Tn(){Gc();try{Spicetify?.LocalStorage?.set?.(Kc,JSON.stringify(C))}catch(e){console.warn("Diaton: failed to persist config",e)}}var tm=["endpoint","token","downloadFormat","saveToDevice","openInBrowser"];function ni({keepBridge:e=!0}={}){let t=e?Object.fromEntries(tm.map(r=>[r,C[r]])):{};for(let r of Object.keys(C))delete C[r];return Object.assign(C,je,t),Tn(),C}function Bt(){return!C.endpoint||!!C.token}var rm="crate-tracks",oi="dj-info-idb",Te="tracks",Ht="meta",Eo="migrated-dj-info-idb";function dr(e){return typeof e=="number"&&Number.isFinite(e)?Math.round(100*e):null}function nm(e){if(e==null||e==="")return null;let t=Number(e);return Number.isFinite(t)?Math.round(10*t)/10:null}function si(e){if(typeof e!="number"||!Number.isFinite(e)||e<=0)return null;let t=Math.round(e*10)/10;return t>0?t:null}function ai(e){if(e==null)return"";let t=String(e).trim().split("-")[0];return/^\d{4}$/.test(t)?t:""}var To=class{static fromQueries(t,r={}){return{v:6,source:"audio-features",fetchedAt:Date.now(),key:Number.isInteger(t.key)?t.key:-1,mode:t.mode===0||t.mode===1?t.mode:-1,tempo:si(t.tempo),energy:dr(t.energy),danceability:dr(t.danceability),acousticness:dr(t.acousticness),instrumentalness:dr(t.instrumentalness),liveness:dr(t.liveness),loudness:nm(t.loudness),speechiness:dr(t.speechiness),valence:dr(t.valence),time_signature:Number.isInteger(t.time_signature)&&t.time_signature>0?t.time_signature:null,popularity:Number.isFinite(r?.popularity)?r.popularity:void 0,release_date:ai(r?.release_date),isrc:r?.isrc??null,duration_ms:Number.isFinite(r?.duration_ms)&&r.duration_ms>0?r.duration_ms:null}}};function ur(e){return!!(e&&e.source==="none")}function Lo(e,t=Date.now()){return ur(e)?!Number.isFinite(e.fetchedAt)||t-e.fetchedAt>=864e5:!1}var Mn=5e3,Ue=new Map,St=new Map,ii=new Set;function Mo(e,t,r){for(e.has(t)&&e.delete(t),e.set(t,r);e.size>Mn;){let n=e.keys().next().value;if(n===void 0)break;e.delete(n)}}function Xc(e,t){if(!e.has(t))return;let r=e.get(t);return(Mn<=32||e.size>=Math.floor(Mn*.75))&&(e.delete(t),e.set(t,r)),r}function ci(e,t={}){if(!e)return;let r={v:6,source:"none",fetchedAt:Number.isFinite(t.fetchedAt)?t.fetchedAt:Date.now(),popularity:t.popularity,release_date:t.release_date??"",isrc:t.isrc??null,duration_ms:t.duration_ms??null};return Mo(St,e,r),r}function zr(e,t=Date.now()){let r=Xc(St,e);return r?Lo(r,t)?(St.delete(e),null):r:null}function Ut(e,t=Date.now()){return zr(e,t)!==null}var le=new Proxy(Object.create(null),{get(e,t){if(typeof t=="string")return Xc(Ue,t)},set(e,t,r){return typeof t!="string"?!0:r==null?(Ue.delete(t),!0):(St.delete(t),Mo(Ue,t,r),!0)},deleteProperty(e,t){return typeof t=="string"&&Ue.delete(t),!0},has(e,t){return typeof t=="string"&&Ue.has(t)},ownKeys(){return Array.from(Ue.keys())},getOwnPropertyDescriptor(e,t){if(!(typeof t!="string"||!Ue.has(t)))return{enumerable:!0,configurable:!0,writable:!0,value:Ue.get(t)}}});function Io(e){return typeof e=="function"&&ii.add(e),()=>ii.delete(e)}function Qc(e,t,r){return new Promise((n,o)=>{if(typeof indexedDB>"u"){o(new Error("IndexedDB unavailable"));return}let i;try{i=t==null?indexedDB.open(e):indexedDB.open(e,t)}catch(a){o(a);return}r&&(i.onupgradeneeded=a=>{try{r(a.target.result,a)}catch(s){o(s)}}),i.onsuccess=a=>n(a.target.result),i.onerror=a=>o(a?.target?.error||a),i.onblocked=()=>o(new Error(`IndexedDB open blocked for ${e}`))})}async function mt(){if(typeof indexedDB>"u")return null;if(ce.db)return ce.db;try{return await ce.init(),ce.db}catch{return null}}var ce={db:null,initPromise:null,reset:()=>{try{ce.db?.close?.()}catch{}ce.db=null,ce.initPromise=null},isAvailable:async()=>await mt()!==null,init:()=>ce.db?Promise.resolve():(ce.initPromise||(ce.initPromise=Qc(rm,1,e=>{e.objectStoreNames.contains(Te)||e.createObjectStore(Te,{keyPath:"id"}),e.objectStoreNames.contains(Ht)||e.createObjectStore(Ht,{keyPath:"key"})}).then(e=>{ce.db=e,e.onversionchange=()=>{try{e.close()}catch{}ce.db=null,ce.initPromise=null},e.onclose=()=>{ce.db=null,ce.initPromise=null}}).catch(e=>{throw ce.db=null,ce.initPromise=null,console.warn("Diaton: IndexedDB init failed, falling back to memory cache",e),e})),ce.initPromise),clear:async()=>{let e=await mt();if(e)try{await new Promise((t,r)=>{let n=e.transaction([Te],"readwrite"),i=n.objectStore(Te).clear();i.onsuccess=()=>t(),i.onerror=a=>r(a?.target?.error||a),n.onabort=a=>r(a?.target?.error||new Error("IDB clear aborted"))})}catch(t){console.warn("Diaton: IndexedDB clear failed",t),ce.reset()}},get:async e=>{let t=await mt();if(!t)return null;try{return await new Promise(r=>{let n=t.transaction([Te],"readonly"),i=n.objectStore(Te).get(e);i.onsuccess=()=>r(i.result?.val||null),i.onerror=()=>r(null),n.onabort=()=>r(null)})}catch(r){return console.warn("Diaton: IndexedDB get failed",r),ce.reset(),null}},getMany:async e=>{if(!e?.length)return[];let t=await mt();if(!t)return[];try{return await new Promise(r=>{let n=t.transaction([Te],"readonly"),o=n.objectStore(Te),i=[],a=0,s=!1,c=()=>{s||(s=!0,r(i))};n.onabort=c,n.onerror=c,e.forEach(l=>{let d=o.get(l);d.onsuccess=()=>{d.result?.val&&i.push({id:l,val:d.result.val}),a+=1,a===e.length&&c()},d.onerror=()=>{a+=1,a===e.length&&c()}})})}catch(r){return console.warn("Diaton: IndexedDB getMany failed",r),ce.reset(),[]}},setMany:async e=>{if(!e?.length)return!0;let t=await mt();if(!t)return!1;try{return await new Promise(r=>{let n=t.transaction([Te],"readwrite"),o=n.objectStore(Te);e.forEach(i=>o.put({id:i.id,val:i.val})),n.oncomplete=()=>r(!0),n.onerror=()=>r(!1),n.onabort=()=>r(!1)})}catch(r){return console.warn("Diaton: IndexedDB setMany failed",r),ce.reset(),!1}},deleteMany:async e=>{if(!e?.length)return!0;let t=await mt();if(!t)return!1;try{return await new Promise(r=>{let n=t.transaction([Te],"readwrite"),o=n.objectStore(Te);e.forEach(i=>o.delete(i)),n.oncomplete=()=>r(!0),n.onerror=()=>r(!1),n.onabort=()=>r(!1)})}catch(r){return console.warn("Diaton: IndexedDB deleteMany failed",r),ce.reset(),!1}},getMeta:async e=>{let t=await mt();if(!t||!t.objectStoreNames.contains(Ht))return null;try{return await new Promise(r=>{let o=t.transaction([Ht],"readonly").objectStore(Ht).get(e);o.onsuccess=()=>r(o.result??null),o.onerror=()=>r(null)})}catch{return null}},setMeta:async(e,t)=>{let r=await mt();if(!r||!r.objectStoreNames.contains(Ht))return!1;try{return await new Promise(n=>{let o=r.transaction([Ht],"readwrite");o.objectStore(Ht).put({key:e,...t}),o.oncomplete=()=>n(!0),o.onerror=()=>n(!1),o.onabort=()=>n(!1)})}catch{return!1}},preload:async()=>{let e=await mt();if(!e||!e.objectStoreNames.contains(Te))return 0;try{let t=await new Promise(o=>{let i=e.transaction([Te],"readonly"),a=i.objectStore(Te);if(typeof a.getAll!="function"){o([]);return}let s=a.getAll();s.onsuccess=()=>o(s.result||[]),s.onerror=()=>o([]),i.onabort=()=>o([])}),r=Date.now(),n=0;for(let o of t){let i=o?.id,a=o?.val;if(!(!i||!a||typeof a!="object")){if(ur(a)){!Lo(a,r)&&St.size<Mn&&!St.has(i)&&!Ue.has(i)&&Mo(St,i,a);continue}Ue.size<Mn&&!Ue.has(i)&&(St.delete(i),Mo(Ue,i,a),n+=1)}}return n}catch(t){return console.warn("Diaton: IndexedDB preload failed",t),0}}};async function om(){if(typeof indexedDB>"u"||!await mt()||(await ce.getMeta(Eo))?.done)return 0;if(typeof indexedDB.databases=="function")try{if(!(await indexedDB.databases()).some(i=>i?.name===oi))return await ce.setMeta(Eo,{done:!0,migratedAt:Date.now(),count:0}),0}catch{}let r=null;try{if(r=await Qc(oi,void 0),!r.objectStoreNames.contains(Te)){r.close(),r=null;try{indexedDB.deleteDatabase?.(oi)}catch{}return await ce.setMeta(Eo,{done:!0,migratedAt:Date.now(),count:0}),0}let o=(await new Promise((i,a)=>{let l=r.transaction([Te],"readonly").objectStore(Te).getAll();l.onsuccess=()=>i(l.result||[]),l.onerror=d=>a(d?.target?.error||d)})).filter(i=>i&&i.id&&i.val).map(i=>({id:i.id,val:i.val}));return o.length>0&&!await ce.setMany(o)?0:(await ce.setMeta(Eo,{done:!0,migratedAt:Date.now(),count:o.length}),o.length)}catch(n){return console.warn("Diaton: legacy IndexedDB migration failed",n),0}finally{try{r?.close?.()}catch{}}}function am(e){if(typeof e=="string"){let t=e.split(","),r=n=>t[n]===""||t[n]==null?null:Number(t[n]);return{key:r(0),mode:r(1),tempo:r(2),energy:r(3),danceability:r(4),popularity:r(5),release_date:ai(t[6])}}if(e&&typeof e=="object"){let t=e;return{...t,release_date:ai(t.release_date)}}return null}async function im(){let e="dj-info-tracks",t=Spicetify?.LocalStorage?.get?.(e);if(!t)return 0;try{let r=JSON.parse(t),n=Object.entries(r).map(([o,i])=>({id:o,val:am(i)})).filter(o=>o.val!==null);return n.length>0&&!await ce.setMany(n)?0:(Spicetify?.LocalStorage?.remove?.(e),n.length)}catch(r){return console.error("Diaton: local storage migration failed",r),0}}function sm(){let e=["dj-info-config","tiddl-dl-config"];for(let n of e)try{Spicetify?.LocalStorage?.get?.(n)!=null&&Spicetify.LocalStorage.remove(n)}catch{}let t=typeof globalThis.localStorage<"u"&&typeof globalThis.localStorage.key=="function"?globalThis.localStorage:typeof Spicetify?.LocalStorage?.key=="function"?Spicetify.LocalStorage:null;if(!t||!Number.isFinite(t.length))return;let r=[];for(let n=0;n<t.length;n+=1){let o=t.key(n);typeof o=="string"&&o.startsWith("djinfo-")&&o!=="dj-info-tracks"&&r.push(o)}r.forEach(n=>{try{Spicetify?.LocalStorage?.remove?.(n),t.removeItem?.(n)}catch{}})}function Zc(){return sm(),ce.init().then(()=>ce.preload()).then(()=>om()).then(()=>im()).catch(e=>{console.warn("Diaton: track DB initialization completed in memory-only mode",e)})}async function Jc(){Ue.clear(),St.clear(),await ce.clear();for(let e of ii)try{e()}catch(t){console.warn("Diaton: cache clear hook failed",t)}}var el=["C","D","E","F","G","A","B"],li={C:0,D:2,E:4,F:5,G:7,A:9,B:11},rl=[0,2,3,5,7,8,10],nl=[0,2,4,5,7,9,11],di={"1A":["A",-1],"2A":["E",-1],"3A":["B",-1],"4A":["F",0],"5A":["C",0],"6A":["G",0],"7A":["D",0],"8A":["A",0],"9A":["E",0],"10A":["B",0],"11A":["F",1],"12A":["C",1],"1B":["B",0],"2B":["F",1],"3B":["D",-1],"4B":["A",-1],"5B":["E",-1],"6B":["B",-1],"7B":["F",0],"8B":["C",0],"9B":["G",0],"10B":["D",0],"11B":["A",0],"12B":["E",0]},cm={C:0,"B#":0,"C#":1,Db:1,D:2,"D#":3,Eb:3,E:4,Fb:4,F:5,"E#":5,"F#":6,Gb:6,G:7,"G#":8,Ab:8,A:9,"A#":10,Bb:10,B:11,Cb:11};function he(e){let t=/^(\d{1,2})([AB])$/i.exec(String(e??"").trim());if(!t)return null;let r=Number(t[1]);return r<1||r>12?null:`${r}${t[2].toUpperCase()}`}function ol(e){let t=String(e??"").trim().replace(/♯/g,"#").replace(/♭/g,"b"),r=/^([A-Ga-g])([#bB]?)(?:-?\d+)?$/.exec(t);if(!r)return null;let n=r[1].toUpperCase(),o=r[2]==="B"?"b":r[2];return cm[n+o]??null}function al(e){return!Number.isInteger(e)||e===0?"":e<0?"\u266D".repeat(Math.abs(e)):"\u266F".repeat(e)}function jr(e,t){return Number.isInteger(e)&&e>=0&&e<=11&&(t===0||t===1)}function ye(e,t){return jr(e,t)?`${(7*e+(t===0?4:7))%12+1}${t===0?"A":"B"}`:null}function At(e){let t=he(e);if(!t)return null;let r=parseInt(t,10),n=t.endsWith("A")?0:1,o=n===0?4:7;return{key:7*((r-1-o+12)%12)%12,mode:n}}function il(e){let t=he(e);if(!t)return null;let r=di[t];return r[0]+al(r[1])}function Do(e){return e===2?" (double-time)":e===.5?" (half-time)":""}function Pe(e,t){let r=ye(e,t);if(!r)return"XX";let n=il(r);return n?n+(t===0?"m":""):"XX"}function Ct(e,{precise:t=!1}={}){if(!Number.isFinite(e)||e<=0)return{bpm:null,alternate:null};let r=Math.round(e);if(r<=0)return{bpm:null,alternate:null};let n=t&&!Number.isInteger(tl(e)),o=a=>n?tl(a):Math.round(a),i=o(e);return r>=120?{bpm:i,alternate:{bpm:o(e/2),label:"half-time"}}:r<90?{bpm:i,alternate:{bpm:o(e*2),label:"double-time"}}:{bpm:i,alternate:null}}function tl(e){return Math.round(e*10)/10}function Ro(e,t,r,n){let o=ye(e,t),i=ye(r,n);if(!o||!i)return"single";if(o===i)return"same";let a=parseInt(o,10),s=parseInt(i,10);if(a===s)return"relative";if(o.slice(-1)!==i.slice(-1))return"other";let c=(s-a+12)%12;return c===1||c===11?"fifth":"other"}function sl(e,t,r=1){let n=i=>typeof i=="number"&&Number.isFinite(i)&&i>0;if(!n(e)||!n(t))return"single";let o=(i,a)=>Math.abs(i-a)<=r+1e-9;return o(e,t)?"same":o(e,t/2)?"double":o(e/2,t)?"half":"other"}function ui(e){let t=he(e);if(!t)return[];let r=di[t],[n,o]=r,a=t.endsWith("A")?rl:nl,s=(li[n]+o+12)%12,c=el.indexOf(n);return a.map((l,d)=>{let p=el[(c+d)%7],f=(((s+l)%12-li[p])%12+12)%12;return f>6&&(f-=12),p+al(f)})}function cl(e){let t=he(e);if(!t)return[];let[r,n]=di[t],o=(li[r]+n+12)%12;return(t.endsWith("A")?rl:nl).map(a=>(o+a)%12)}function lm(e){let t=he(e);return t?`${parseInt(t,10)}${t.endsWith("A")?"B":"A"}`:null}function Ln(e){let t=he(e);if(!t)return null;let r=parseInt(t,10),n=t.slice(-1),o=i=>(i-1+12)%12+1;return{adjacent:[`${o(r-1)}${n}`,`${o(r+1)}${n}`],relative:lm(t),energy:`${o(r+2)}${n}`}}function fi(e){let t=he(e);if(!t)return null;let r=At(t),n=Ln(t);return{code:t,tonic:il(t),mode:r.mode===0?"minor":"major",name:Pe(r.key,r.mode),notes:ui(t),relative:n.relative,compatible:[n.adjacent[0],t,n.adjacent[1],n.relative],energy:n.energy}}var dm=["C","C\u266F","D","D\u266F","E","F","F\u266F","G","G\u266F","A","A\u266F","B"];function um(e,t,r){return jr(e,t)?r?dm[e]+(t===0?"m":""):Pe(e,t):"XX"}function ht(e,t,{showKey:r=!0,showCamelot:n=!0,useSharp:o=!1,fallback:i="XX"}={}){if(!r&&!n)return"";let a=ye(e,t);if(!a)return i;let s=um(e,t,o);return r&&n?`${s} (${a})`:n?a:s}function qe(e,{showHalfDouble:t=!1}={}){if(typeof e!="number"||!Number.isFinite(e)||e<=0)return"";let r=Ct(e);return r.bpm?t&&r.alternate?`${r.bpm} (${r.alternate.bpm}) BPM`:`${r.bpm} BPM`:""}function fm(e){if(typeof e!="number"||!Number.isFinite(e)||e<=0)return"";let{bpm:t}=Ct(e,{precise:!0});return t?String(t):""}function ll(e,{showKey:t=!0,showCamelot:r=!0}={}){let n=Ro(e?.key,e?.mode,e?.altKey,e?.altMode),o=sl(e?.tempo,e?.altTempo),i=n==="single"?"":ht(e.altKey,e.altMode,{showKey:t,showCamelot:r||!t}),a;if(n==="same")a="Spotify's two analyses agree on this key \xB7 still an estimate";else if(n==="relative"){let c=e.altMode===0?"minor":"major";a=`Spotify's other analysis says ${i}: the relative ${c}, same notes`}else n==="fifth"?a=`Spotify's other analysis says ${i}, a fifth away: a common mix-up, trust your ears`:n==="other"?a=`Spotify's other analysis says ${i}: treat this key as uncertain`:a=`Only ${e?.keySource==="attributes"?"Spotify's mixing data":e?.keySource==="features"?"Spotify's older analysis":"one of Spotify's analyses"} has a key for this track \xB7 still an estimate`;let s="";if(o==="double"||o==="half"||o==="other"){let c=o==="other"?"":`, ${o}-time`;s=`The other analysis reads the tempo as ${fm(e.altTempo)} BPM${c}`}return{keyClass:n,tempoClass:o,text:a,tempoText:s}}function rt(e){return typeof e=="number"&&Number.isFinite(e)}function qr(e,t={}){if(!e||typeof e!="object")return[];let r=[];if(t.energy&&rt(e.energy)&&r.push(`E ${Math.round(e.energy)}`),t.danceability&&rt(e.danceability)&&r.push(`D ${Math.round(e.danceability)}`),t.acousticness&&rt(e.acousticness)&&r.push(`A ${Math.round(e.acousticness)}`),t.instrumentalness&&rt(e.instrumentalness)&&r.push(`I ${Math.round(e.instrumentalness)}`),t.liveness&&rt(e.liveness)&&r.push(`L ${Math.round(e.liveness)}`),t.loudness&&rt(e.loudness)&&r.push(`dB ${Math.round(e.loudness*10)/10}`),t.speechiness&&rt(e.speechiness)&&r.push(`S ${Math.round(e.speechiness)}`),t.valence&&rt(e.valence)&&r.push(`V ${Math.round(e.valence)}`),t.timeSignature&&rt(e.time_signature)&&e.time_signature>0&&r.push(`${Math.round(e.time_signature)}/4`),t.popularity&&rt(e.popularity)&&r.push(`\u2665 ${Math.round(e.popularity)}`),t.year&&e.release_date!=null){let n=typeof e.release_date=="number"?rt(e.release_date)&&e.release_date>0?String(Math.round(e.release_date)):"":String(e.release_date).trim();n&&n!=="NaN"&&n!=="undefined"&&!n.startsWith("-")&&r.push(n)}return r}var pm=new TextEncoder,mm=new TextDecoder,Wt=0,mi=1,ke=2,hi=5;function fr(e,t,r=e.length){let n=Math.min(r,e.length);if(t<0||t>=n)return[0,n];let o=0,i=0,a=0,s=0;for(;t<n&&s<10;){let c=e[t++];if(a<28?o|=(c&127)<<a:a===28?(o|=(c&15)<<28,i|=(c&112)>>>4):i|=(c&127)<<a-32,a+=7,s+=1,(c&128)===0)return[(i>>>0)*4294967296+(o>>>0),t]}return[0,n]}function dl(e,t,r=e.length){let n=Math.min(r,e.length);if(t<0||t>=n)return[0,n];let o=0,i=0,a=0;for(;t<n&&a<10;){let s=e[t++];if(i<32&&(o|=(s&127)<<i),i+=7,a+=1,(s&128)===0)return[o|0,t]}return[0,n]}function Po(e){return e>>>1^-(e&1)}function ul(e,t,r=e.length){let n=Math.min(r,e.length);return t<0||t+8>n?[NaN,n]:[new DataView(e.buffer,e.byteOffset+t,8).getFloat64(0,!0),t+8]}function fl(e,t,r=e.length){let n=Math.min(r,e.length);return t<0||t+4>n?[NaN,n]:[new DataView(e.buffer,e.byteOffset+t,4).getFloat32(0,!0),t+4]}function $e(e,t,r=e.length){let n=Math.min(r,e.length),[o,i]=fr(e,t,n);if(i>=n||!Number.isFinite(o)||o<=0)return[i,i,i];let a=Math.min(i+o,n);return[i,a,a]}function zt(e,t,r=e.length){let[n,o,i]=$e(e,t,r);return o<=n?["",i]:[mm.decode(e.subarray(n,o)),i]}function hm(e,t,r,n=e.length){let o=Math.min(n,e.length);return t>=o?o:r===Wt?fr(e,t,o)[1]:r===mi?Math.min(t+8,o):r===ke?$e(e,t,o)[2]:r===hi?Math.min(t+4,o):o}function We(e,t,r,n){let o=Math.min(r,e.length),i=Math.max(0,t);for(;i<o;){let a=i,[s,c]=fr(e,i,o);if(c<=a||s===0)break;let l=s>>>3,d=s&7;if(l===0)break;let p=n(l,d,c,o);if(p==null&&(p=hm(e,c,d,o)),!Number.isFinite(p)||p<=a)break;i=Math.min(p,o)}}function gi(e,t){let r=Math.floor(e);if(!Number.isFinite(r)||r<0){let n=BigInt.asUintN(64,BigInt(Math.trunc(e||0)));for(;n>=0x80n;)t.push(Number(n&0x7fn|0x80n)),n>>=7n;t.push(Number(n));return}for(;r>=128;)t.push(r&127|128),r=Math.floor(r/128);t.push(r&127)}function pl(e,t,r){gi(e<<3|t,r)}function ml(e,t,r){pl(e,Wt,r),gi(t>>>0,r)}function No(e,t,r){pl(e,ke,r),gi(t.length,r);for(let n=0;n<t.length;n+=1)r.push(t[n])}function Oo(e,t,r){if(t==null)return;let n=pm.encode(String(t));No(e,n,r)}function $o(e,t,r){let n=[];t(n),No(e,n,r)}function hl(e){return Uint8Array.from(e)}function gm(e,t,r){let n="",o="";return We(e,t,r,(i,a,s,c)=>{if(a===ke&&i===1){let[l,d]=zt(e,s,c);return n=l,d}if(a===ke&&i===2){let[l,d]=zt(e,s,c);return o=l,d}}),{type:n,id:o}}function ym(e,t,r){let n=0,o=1,i=1;return We(e,t,r,(a,s,c,l)=>{if(s===Wt&&(a===1||a===2||a===3)){let[d,p]=fr(e,c,l),u=Po(d);return a===1?n=u:a===2?o=u:a===3&&(i=u),p}}),{year:n,month:o,day:i}}function bm(e,t,r){let n=null;return We(e,t,r,(o,i,a,s)=>{if(o===6&&i===ke){let[c,l,d]=$e(e,a,s);return n=ym(e,c,l),d}}),n}function wm(e,t,r){let n=null,o=null,i=null,a=null;return We(e,t,r,(s,c,l,d)=>{if(s===3&&c===ke){let[p,u,f]=$e(e,l,d);return o=bm(e,p,u),f}if(s===7&&c===Wt){let[p,u]=fr(e,l,d),f=Po(p);return f>0&&(i=f),u}if(s===8&&c===Wt){let[p,u]=fr(e,l,d),f=Po(p);return f>=0&&(n=f),u}if(s===10&&c===ke){let[p,u,f]=$e(e,l,d),h=gm(e,p,u);return h.type.toLowerCase()==="isrc"&&h.id.trim()&&(a=h.id.trim()),f}}),{popularity:n,releaseDate:o,durationMs:i,isrc:a}}function vm(e,t,r){let n=null;return We(e,t,r,(o,i,a,s)=>{if(o===2&&i===ke){let[c,l,d]=$e(e,a,s);return n={start:c,end:l},d}}),n}function gl(e,t,r){let n="",o=null;if(We(e,t,r,(s,c,l,d)=>{if(s===2&&c===ke){let[p,u]=zt(e,l,d);return n=p,u}if(s===3&&c===ke){let[p,u,f]=$e(e,l,d);return o=vm(e,p,u),f}}),!n||!o)return null;let i=n.split(":"),a=i[0]==="spotify"&&i[2]?i[2]:null;return a?{entityUri:n,id:a,start:o.start,end:o.end}:null}function xm(e,t,r,n){We(e,t,r,(o,i,a,s)=>{if(o===3&&i===ke){let[c,l,d]=$e(e,a,s),p=gl(e,c,l);return p&&n.push(p),d}})}function yi(e){if(!(e instanceof Uint8Array)||e.length===0)return[];let t=[];return We(e,0,e.length,(r,n,o,i)=>{if(r===2&&n===ke){let[a,s,c]=$e(e,o,i);return xm(e,a,s,t),c}if(r===3&&n===ke){let[a,s,c]=$e(e,o,i),l=gl(e,a,s);return l&&t.push(l),c}}),t}function yl(e){let t=yi(e),r=[];for(let n of t){let o=wm(e,n.start,n.end),i=o.releaseDate,a=i&&i.year>0?`${i.year}-${String(i.month||1).padStart(2,"0")}-${String(i.day||1).padStart(2,"0")}`:"";r.push({id:n.id,popularity:o.popularity??0,release_date:a,isrc:o.isrc,duration_ms:o.durationMs})}return r}var Fo={TRACK_V4:10,AUDIO_ATTRIBUTES_V2:222};function bl({country:e="US",catalogue:t="premium",taskId:r,entityUris:n=[],extensionKind:o}){let i=[];$o(1,a=>{e&&Oo(1,e,a),t&&Oo(2,t,a),r&&r.length>0&&No(3,r,a)},i);for(let a of n)$o(2,s=>{Oo(1,a,s),$o(2,c=>{ml(1,o,c)},s)},i);return hl(i)}var Sl="Diaton could not recognise the tracks on this page. Spotify may have changed its layout: check for a Diaton update. Diaton settings has the details.";var _i=()=>({seen:0,identified:0,fiber:0,attribute:0,link:0,unidentified:0}),wl=()=>({outcome:"unknown",at:null,until:null,status:null}),wi=new WeakMap,jt={key:"",counts:_i()},ki=!1,Si={extendedMetadata:wl(),audioFeatures:wl()};function vi(e,t,r){t!=="other"&&(e.seen+=r,t==="none"?e.unidentified+=r:(e.identified+=r,e[t]+=r))}function Al(e,t,r=""){if(!e||typeof e!="object")return;r!==jt.key&&(jt={key:r,counts:_i()});let n=wi.get(e);n&&n.page===r&&n.method===t||(n&&n.page===r&&vi(jt.counts,n.method,-1),vi(jt.counts,t,1),wi.set(e,{method:t,page:r}))}function _m(e){if(!e)return{...jt.counts};let t=_i();for(let r of e){let n=r&&typeof r=="object"?wi.get(r):null;n&&vi(t,n.method,1)}return t}function km(e=jt.counts){return e.seen>=10&&e.identified===0}function Ai(){return!ki&&km()}function Cl(e=jt.key){return e!==jt.key||!Ai()?!1:(ki=!0,!0)}function Bo(e,t=Date.now()){Si[e]={outcome:"ok",at:t,until:null,status:null}}function In(e,t,r,n=Date.now()){if(t?.name==="AbortError"||t?.code==="RATE_LIMITED")return t;let o=Number.isInteger(t?.status)?t.status:null,i=typeof r=="number"&&r>n?r:null,a=(s,c=null)=>{Si[e]={outcome:s,at:n,until:c,status:o}};if(t?.code==="NO_TOKEN")a("no-token");else if(o===429){let s=t?.retryAfterMs>0?t.retryAfterMs:6e4;a("rate-limited",i!==null&&Number.isFinite(i)?i:n+s)}else i===Number.POSITIVE_INFINITY?a("off"):o===401?a("no-token",i):a("failed");return t}function vl(e){return{...Si[e]}}var xl=(e,t)=>`${e} ${t}${e===1?"":"s"}`;function Ci(e){let t=Math.max(0,e)/1e3;if(t<60)return`${Math.max(10,Math.ceil(t/10)*10)} seconds`;let r=Math.round(t/60);return r<60?xl(r,"minute"):xl(Math.round(r/60),"hour")}function xi(e){return e<6e4?"less than a minute ago":`${Ci(e)} ago`}function Sm(e,{columnOff:t=!1}={}){let{seen:r,identified:n,unidentified:o}=e;if(r===0)return t?{level:"info",text:"Track rows: not checked, because the Diaton column is switched off under Display."}:{level:"info",text:"Track rows: none found on this page. If a tracklist is showing without Diaton's column, Spotify may have changed its layout: check for a Diaton update."};if(n===0)return{level:"err",text:r===1?"Diaton could not recognise the track on this page. Spotify may have changed its layout: check for a Diaton update.":`Diaton could not recognise any of the ${r} tracks on this page. Spotify may have changed its layout: check for a Diaton update.`};if(o>0)return{level:"warn",text:`Diaton recognised ${n} of the ${r} tracks on this page. The other ${o} ${o===1?"stays":"stay"} blank.`};let i=e.attribute+e.link;return i>0?{level:"warn",text:`Track rows: working, but ${i} of ${r} needed a fallback. Spotify may be changing its layout: check for a Diaton update if rows go blank.`}:{level:"ok",text:"Track rows: working."}}var Am={extendedMetadata:{label:"Key data",thing:"Spotify's key data",aside:"Rows fill in when it responds."},audioFeatures:{label:"Energy and the other descriptors",thing:"Spotify's audio-features data",aside:"Key and BPM do not depend on it."}};function _l(e,t,r){let{label:n,thing:o,aside:i}=Am[e],a=e==="extendedMetadata"?"":`${n}: `,s=t.at===null?0:r-t.at;switch(t.outcome){case"ok":return{level:"ok",text:`${n}: working.`};case"rate-limited":return t.until!==null&&t.until>r?{level:"warn",text:`${a}Spotify is limiting requests; Diaton will try again in about ${Ci(t.until-r)}.`}:{level:"info",text:`${a}Spotify was limiting requests. Diaton asks again as rows come into view.`};case"failed":return{level:"err",text:`${o} could not be reached (last tried ${xi(s)}). ${i}`};case"no-token":return{level:"warn",text:`${a}Diaton had no valid Spotify sign-in token for its last request (${xi(s)}). Spotify renews it by itself; rows fill in when it does.`};case"off":return{level:"info",text:e==="audioFeatures"?`${n}: Spotify has switched this source off for the session. ${i}`:`${n}: switched off for this session. Restart Spotify to try again.`};default:return{level:"info",text:`${n}: not asked for yet this session.`}}}function El({rows:e,columnOff:t=!1}={}){return{rows:_m(e),columnOff:!!t,extendedMetadata:vl("extendedMetadata"),audioFeatures:vl("audioFeatures"),layoutNoticeShown:ki}}function Ei(e,t=Date.now()){return[Sm(e.rows,{columnOff:e.columnOff}),_l("extendedMetadata",e.extendedMetadata,t),_l("audioFeatures",e.audioFeatures,t)]}function kl(e,t){if(e.outcome==="unknown")return"not asked yet";let r=[e.outcome==="off"?"switched off for the session":e.outcome];return e.status!==null&&r.push(`HTTP ${e.status}`),e.at!==null&&r.push(xi(t-e.at)),e.until!==null&&e.until>t&&Number.isFinite(e.until)&&r.push(`retry in about ${Ci(e.until-t)}`),r.join(", ")}function bi(e){let t=typeof e=="string"||typeof e=="number"?String(e).trim():"";return/^[\w.+-]{1,40}$/.test(t)?t:""}function Tl({version:e,spotifyVersion:t,helper:r,snapshot:n,now:o=Date.now()}){let{rows:i}=n,a=[`Diaton ${bi(e)||"unknown"}`,`Spotify client: ${bi(t)||"unknown"}`];if(r){let s=r.kind==="bridge"?"Remote bridge":"Download helper";a.push(`${s}: ${bi(r.version)||"version not readable"}`)}return a.push(n.columnOff&&i.seen===0?"Track rows: column switched off":`Track rows: ${i.seen} seen, ${i.identified} recognised (fiber ${i.fiber}, attribute ${i.attribute}, link ${i.link}), ${i.unidentified} not recognised`,`Key data (extended-metadata): ${kl(n.extendedMetadata,o)}`,`Audio features: ${kl(n.audioFeatures,o)}`,`Layout notice shown this session: ${n.layoutNoticeShown?"yes":"no"}`),a.join(`
`)}var Cm="https://spclient.wg.spotify.com/extended-metadata/v0/extended-metadata",Ml=15e3,Em=6e4,Dn=0;function Tm(e=Date.now()){return e<Dn}var Ll="US",Il="premium";async function Dl(){try{let e=await Spicetify.Platform.ProductStateAPI.getValues();Ll=e.country??"US",Il=e.catalogue??"premium"}catch{}}function Ti(e){if(!e)return null;let t=Number(e);if(Number.isFinite(t)&&t>=0)return t*1e3;let r=Date.parse(e);return Number.isFinite(r)?Math.max(0,r-Date.now()):null}function ze(e,t=Ml){let r=typeof AbortSignal<"u"&&typeof AbortSignal.timeout=="function"?AbortSignal.timeout(t):null;if(!e&&r)return{signal:r,cleanup:()=>{}};if(e&&r&&typeof AbortSignal.any=="function")return{signal:AbortSignal.any([e,r]),cleanup:()=>{}};let n=new AbortController,o=setTimeout(()=>n.abort(new DOMException("Timeout","TimeoutError")),t),i=()=>n.abort(e.reason);return e&&(e.aborted?(clearTimeout(o),n.abort(e.reason)):e.addEventListener("abort",i,{once:!0})),{signal:n.signal,cleanup:()=>{clearTimeout(o),e&&e.removeEventListener("abort",i)}}}function Mi(e={}){let t=Spicetify?.Platform?.AuthorizationAPI?.getState?.()?.token?.accessToken;if(!t){let n=new Error("Diaton: missing Spotify access token");throw n.code="NO_TOKEN",n}let r={Authorization:`Bearer ${t}`,...e};return Spicetify?.Platform?.version&&(r["Spotify-App-Version"]=Spicetify.Platform.version),Spicetify?.Platform?.PlatformData?.app_platform&&(r["App-Platform"]=Spicetify.Platform.PlatformData.app_platform),r}async function Ho(e,t,{signal:r,timeoutMs:n=Ml}={}){if(Tm()){let c=new Error(`extended-metadata (kind ${t}) skipped: rate-limited, retrying later`);throw c.status=429,c.code="RATE_LIMITED",c.retryAfterMs=Dn-Date.now(),c}let o=new Uint8Array(16);globalThis.crypto?.getRandomValues&&globalThis.crypto.getRandomValues(o);let i=bl({country:Ll,catalogue:Il,taskId:o,entityUris:e,extensionKind:t}),{signal:a,cleanup:s}=ze(r,n);try{let c=await fetch(Cm,{method:"POST",body:i,headers:Mi({"Content-Type":"application/protobuf"}),signal:a});if(!c.ok){let l=new Error(`extended-metadata (kind ${t}) failed with HTTP ${c.status}`);if(l.status=c.status,l.retryAfterMs=Ti(c.headers?.get?.("retry-after")),c.status===429){let d=Math.max(l.retryAfterMs||0,Em);Dn=Math.max(Dn,Date.now()+d)}throw l}return Bo("extendedMetadata"),new Uint8Array(await c.arrayBuffer())}catch(c){throw In("extendedMetadata",c,Dn)}finally{s()}}var Mm=Fo.AUDIO_ATTRIBUTES_V2,Rl=100;function Lm(e,t,r){let n="",o="";return We(e,t,r,(i,a,s,c)=>{if(i===1&&a===ke){let[l,d]=zt(e,s,c);return n=l,d}if(i===2&&a===ke){let[l,d]=zt(e,s,c);return o=l,d}}),{value:n,color:o}}function Im(e,t,r){let n="",o=null,i=null;return We(e,t,r,(a,s,c,l)=>{if(a===1&&s===ke){let[d,p]=zt(e,c,l);return n=d,p}if(a===2&&s===Wt){let[d,p]=dl(e,c,l);return o=d,p}if(a===3&&s===ke){let[d,p,u]=$e(e,c,l);return i=Lm(e,d,p),u}}),{key:n,mode:o,camelot:i}}function Dm(e,t,r){let n=null,o=null;return We(e,t,r,(i,a,s,c)=>{if(i===1&&a===mi){let[l,d]=ul(e,s,c);return Number.isFinite(l)&&l>0&&(n=l),d}if(i===1&&a===hi){let[l,d]=fl(e,s,c);return Number.isFinite(l)&&l>0&&(n=l),d}if(i===2&&a===ke){let[l,d,p]=$e(e,s,c);return o=Im(e,l,d),p}}),{bpm:n,key:o}}function Rm(e){if(!e)return null;let t=At(e.key?.camelot?.value);if(t)return t;let r=ol(e.key?.key),n=e.key?.mode,o=n===1?0:n===2?1:null;return r!==null&&o!==null?{key:r,mode:o}:null}function Pm(e){let t=yi(e),r=[];for(let n of t){let o=Dm(e,n.start,n.end),i=Number.isFinite(o.bpm)&&o.bpm>0?o.bpm:null,a=Rm(o);i===null&&!a||r.push({id:n.id,tempo:i,key:a?.key??null,mode:a?.mode??null,source:"attributes"})}return r}async function Li(e,{signal:t}={}){let r=[],n=new Set;if(!e?.length)return{entries:r,failedIds:n};for(let o=0;o<e.length;o+=Rl){let i=e.slice(o,o+Rl);if(t?.aborted){for(let a of i)n.add(a);continue}try{let a=await Ho(i.map(s=>`spotify:track:${s}`),Mm,{signal:t});r.push(...Pm(a))}catch(a){for(let s of i)n.add(s);a?.name!=="AbortError"&&a?.code!=="RATE_LIMITED"&&console.warn("Diaton: audio attributes fallback failed",a)}}return{entries:r,failedIds:n}}async function Nm(e,{signal:t}={}){return(await Li(e,{signal:t})).entries}async function Pl(e,{signal:t}={}){return e?(await Nm([e],{signal:t})).find(n=>n.id===e)??null:null}var Bl=100,Om=15e3,$m=300*1e3,Fm=60*1e3,Bm=60*1e3,Hm=600*1e3,Um=new Set([401,403,404,429]),qt=0,Kr=new Map,Nl=!1;function Wm(e=Date.now()){return e<qt}async function Hl(e){await ce.setMany(e)||Nl||(Nl=!0,console.warn("Diaton: could not save track data to IndexedDB; it is kept in memory for this session only"))}function zm(e,t){if(e===429){let r=Math.max(t||$m,Fm);qt=Math.max(qt,Date.now()+r);return}if(e===401){qt=Math.max(qt,Date.now()+Bm);return}qt=Number.POSITIVE_INFINITY}function Ol(){return qt===Number.POSITIVE_INFINITY}var Ul=(e,t)=>{let r=[];for(let n=0;n<e.length;n+=t)r.push(e.slice(n,n+t));return r};function Et(e){return!!(e&&Number.isInteger(e.key)&&e.key>=0&&e.key<=11&&(e.mode===0||e.mode===1))}function Tt(e){return!!(e&&typeof e.tempo=="number"&&Number.isFinite(e.tempo)&&e.tempo>0)}function jm(e){if(!e)return"";let t=String(e).trim().split("-")[0];return/^\d{4}$/.test(t)?t:""}var qm=["tempo","key","mode","danceability","energy","acousticness","instrumentalness","liveness","loudness","speechiness","valence","time_signature"];function Km(e,t){if(!e||e.error)return null;let r=e.audio_features?.[0]??e;if(!r||r.error)return null;let n=typeof r.tempo=="number"&&Number.isFinite(r.tempo)&&r.tempo>0,o=Number.isInteger(r.key)&&r.key>=0&&(r.mode===0||r.mode===1);if(!n&&!o&&r.tempo==null)return null;let i={id:r.id??t};for(let a of qm)i[a]=r[a];return i}async function Vm(e,{signal:t}={}){let{signal:r,cleanup:n}=ze(t,Om);try{let o=await fetch(e,{headers:Mi({Accept:"application/json"}),signal:r});if(!o.ok){let i=new Error(`GET ${e} failed with ${o.status}`);throw i.status=o.status,i.retryAfterMs=Ti(o.headers?.get?.("retry-after")),i}return o.json()}finally{n()}}async function Gm(e,{signal:t}={}){if(t?.aborted)return{features:[],answered:!1};if(Wm())return{features:[],answered:Ol()};try{let r=await Vm(`https://spclient.wg.spotify.com/audio-attributes/v1/audio-features?ids=${e.join(",")}`,{signal:t});return Bo("audioFeatures"),Array.isArray(r?.audio_features)?{features:r.audio_features.map((n,o)=>Km(n,e[o])),answered:!0}:{features:[],answered:!0}}catch(r){return r?.name==="AbortError"?{features:[],answered:!1}:Um.has(r?.status)?(zm(r.status,r.retryAfterMs),In("audioFeatures",r,qt),console.warn(`Diaton: audio-features returned ${r.status}; switching to AUDIO_ATTRIBUTES_V2`),{features:[],answered:Ol()}):(In("audioFeatures",r),console.warn("Diaton: batch audio features request failed:",r),{features:[],answered:!1})}}async function Ym(e,{signal:t}={}){let r=[],n=new Set;if(!e?.length)return{features:r,unanswered:n};for(let o of Ul(e,Bl)){let i=await Gm(o,{signal:t});if(r.push(...i.features),!i.answered)for(let a of o)n.add(a)}return{features:r,unanswered:n}}async function Xm(e,{signal:t}={}){if(!e?.length)return[];let r=Ul(e,Bl),n=[];for(let o of r){if(t?.aborted)break;let i=await Ho(o.map(a=>`spotify:track:${a}`),Fo.TRACK_V4,{signal:t});n.push(...yl(i))}return n}function pr(e,t=Date.now()){return!e||ur(e)||e.partial&&!(t-e.fetchedAt<Hm)?!1:e.v>=6?e.source==="audio-features"||e.source==="audio-attributes-v2":!1}function $l(e,t){if(!e)return null;let r=e.keySource??(e.source==="audio-features"?"features":null);if(!r)return null;let n=r===t?{key:e.key,mode:e.mode}:{key:e.altKey,mode:e.altMode};return Et(n)?n:null}function Fl(e,t){if(!e?.tempoSource)return null;let r={tempo:e.tempoSource===t?e.tempo:e.altTempo};return Tt(r)?r.tempo:null}function Wl(e,t,r,n,o,i){let a=t&&!ur(t)?t:null,s;r?(s=To.fromQueries(r,o??{}),Et(s)&&(s.keySource="features"),Tt(s)&&(s.tempoSource="features")):a?s={...a,v:6,fetchedAt:i}:s={v:6,source:"none",fetchedAt:i,key:-1,mode:-1,tempo:null,energy:null,danceability:null,acousticness:null,instrumentalness:null,liveness:null,loudness:null,speechiness:null,valence:null,time_signature:null,popularity:void 0,release_date:"",isrc:null,duration_ms:null};let c=r?s:null,l=Et(c)?{key:c.key,mode:c.mode}:$l(a,"features"),d=Et(n)?{key:n.key,mode:n.mode}:$l(a,"attributes"),p=Tt(c)?c.tempo:Fl(a,"features"),u=Tt(n)?si(n.tempo):Fl(a,"attributes");if(delete s.altKey,delete s.altMode,d?(s.key=d.key,s.mode=d.mode,s.keySource="attributes",l&&(s.altKey=l.key,s.altMode=l.mode)):l?(s.key=l.key,s.mode=l.mode,s.keySource="features"):Et(a)&&(s.key=a.key,s.mode=a.mode,delete s.keySource),delete s.altTempo,u?(s.tempo=u,s.tempoSource="attributes",p&&(s.altTempo=p)):p?(s.tempo=p,s.tempoSource="features"):Tt(a)&&(s.tempo=a.tempo,delete s.tempoSource),o){Number.isFinite(o.popularity)&&(s.popularity=o.popularity);let w=jm(o.release_date);w&&(s.release_date=w),o.isrc&&(s.isrc=o.isrc),Number.isFinite(o.duration_ms)&&o.duration_ms>0&&(s.duration_ms=o.duration_ms)}let f=Et(s),h=Tt(s);f||delete s.keySource,h||delete s.tempoSource;let g=f?s.keySource:s.tempoSource;return!f&&!h?s.source="none":g==="attributes"?s.source="audio-attributes-v2":g==="features"?s.source="audio-features":s.source=a?.source==="audio-attributes-v2"?"audio-attributes-v2":"audio-features",s.v=6,s.fetchedAt=i,s}async function Qm(e,{signal:t}={}){if(!e.length||t?.aborted)return;let[r,n,o]=await Promise.allSettled([Ym(e,{signal:t}),Xm(e,{signal:t}),Li(e,{signal:t})]);if(t?.aborted)return;let i=new Map;if(r.status==="fulfilled")for(let f of r.value.features)f?.id&&i.set(f.id,f);let a=new Map;if(n.status==="fulfilled"&&Array.isArray(n.value))for(let f of n.value)f?.id&&a.set(f.id,f);let s=new Map;if(o.status==="fulfilled")for(let f of o.value.entries)f?.id&&s.set(f.id,f);let c=f=>r.status==="fulfilled"&&!r.value.unanswered.has(f),l=f=>o.status==="fulfilled"&&!o.value.failedIds.has(f),d=n.status==="fulfilled";if(t?.aborted)return;let p=Date.now(),u=[];for(let f of e){let h=Wl(f,le[f],i.get(f)??null,s.get(f)??null,a.get(f)??null,p),g=c(f)&&l(f);if(h.source==="none"){if(!g)continue;let w=ci(f,h);u.push({id:f,val:w})}else g&&d?delete h.partial:h.partial=!0,le[f]=h,u.push({id:f,val:h})}u.length>0&&await Hl(u)}async function mr(e,{signal:t}={}){if(!e?.length)return[];let r=Array.from(new Set(e.filter(Boolean))),n=Date.now(),o=r.filter(l=>!(pr(le[l])||zr(l,n)||Kr.has(l)));if(o.length>0&&!t?.aborted){let l=await ce.getMany(o),d=[];for(let p of l)ur(p.val)?Lo(p.val,n)?d.push(p.id):ci(p.id,p.val):(pr(p.val)||!le[p.id])&&(le[p.id]=p.val);d.length>0&&await ce.deleteMany(d)}let i=[],a=[],s=[];for(let l of r){if(pr(le[l])||zr(l,n))continue;let d=Kr.get(l);d?(i.push(d),s.push(l)):a.push(l)}let c=l=>{let d=(async()=>{try{await Qm(l,{signal:t})}catch(p){p?.name!=="AbortError"&&console.error("Diaton: Error fetching batch track info:",p)}finally{for(let p of l)Kr.delete(p)}})();for(let p of l)Kr.set(p,d);return d};if(a.length>0&&!t?.aborted&&i.push(c(a)),i.length>0&&await Promise.allSettled(i),s.length>0&&!t?.aborted){let l=Date.now(),d=new Set,p=[];for(let u of s)pr(le[u])||zr(u,l)||(Kr.has(u)?d.add(Kr.get(u)):p.push(u));p.length>0&&d.add(c(p)),d.size>0&&await Promise.allSettled([...d])}return e.map(l=>le[l]??null)}async function Ii(e,{signal:t}={}){if(!e)return null;if(pr(le[e]))return le[e];if(zr(e))return null;let[r]=await mr([e],{signal:t});return r??null}async function zl(e,{signal:t}={}){if(!e)return null;let r=le[e]??null,n=await Pl(e,{signal:t}),o=r&&n&&Et(r)&&Et(n)?r.key===n.key&&r.mode===n.mode:null,i=r&&n&&Tt(r)&&Tt(n)?Math.round(Math.abs(r.tempo-n.tempo)*10)/10:null,a=le[e];if(n&&a&&!ur(a)){let s=Et(n)&&a.keySource!=="attributes",c=Tt(n)&&a.tempoSource!=="attributes";if(s||c){let l=Wl(e,a,null,n,null,Date.now());l.fetchedAt=a.fetchedAt,l.v=a.v,le[e]=l,await Hl([{id:e,val:l}])}}return{id:e,cached:r,attributes:n,keyMatches:o,tempoDiff:i}}var jl=/^spotify:track:([A-Za-z0-9_-]+)$/,Zm=/^spotify:(?:user:[^:]+:)?playlist:([A-Za-z0-9_-]+)$/,Jm=/\/track\/([A-Za-z0-9]{22})/;function ql(e){try{let t=globalThis.Spicetify?.URI;if(typeof t?.fromString=="function")return t.fromString(e)}catch{}return null}function be(e){if(typeof e!="string"||!e)return null;let t=e.trim(),r=jl.exec(t);if(r)return r[1];let n=ql(t);if(n&&n.type==="track"&&typeof n.id=="string"&&n.id)return n.id;let o=Jm.exec(t);return o?o[1]:null}function nt(e){return typeof e=="string"&&jl.test(e.trim())}function Uo(e){return typeof e=="string"&&e.trim().startsWith("spotify:local:")}function Kl(e){if(typeof e!="string"||!e)return null;let t=e.trim(),r=Zm.exec(t);if(r)return r[1];let n=ql(t);return n&&(n.type==="playlist"||n.type==="playlist-v2")&&typeof n.id=="string"&&n.id?n.id:null}var eh=[1,2,.5],th=.96,Yl=.12;function Wo(e){let t=he(e);return t?{number:parseInt(t,10),letter:t.slice(-1)}:null}function Di(e){return!e||typeof e!="object"?null:he(e.camelot)??ye(e.key,e.mode)}function rh(e){let t=Di(e);return t?{number:parseInt(t,10),letter:t.slice(-1)}:null}function Vl(e){return typeof e=="number"&&Number.isFinite(e)&&e>0}function Ri(e,t){if(!Vl(e)||!Vl(t))return null;let r=1,n=t/e,o=Math.abs(Math.log2(n));for(let i of eh){let a=t*i/e,s=Math.abs(Math.log2(a));s<o-1e-12&&(o=s,r=i,n=a)}return{factor:r,ratio:n,pitchPct:(n-1)*100}}function jo(e,t){let r=Ri(e,t);return r?r.pitchPct:null}function nh(e){let t=he(e);if(!t)return[];let r=Ln(t);return[t,...r.adjacent,r.relative,r.energy]}function Pi(e,t){let r=nh(e),n=he(t);return r.length===0||!n?!1:r.includes(n)}function Xl(e,t,r){return e.letter==="A"&&t.letter==="B"&&r===3||e.letter==="B"&&t.letter==="A"&&r===9}function oh(e,t){return Ni(Wo(e),Wo(t))}function Ni(e,t){if(!e||!t)return 0;let r=(t.number-e.number+12)%12,n=Math.min(r,12-r),o=e.letter===t.letter;return n===0&&o?1:n===0?.9:o&&n===1?.85:o&&n===2?.7:e.letter==="B"&&t.letter==="A"&&r===1||e.letter==="A"&&t.letter==="B"&&r===11?.65:Xl(e,t,r)?.55:!o&&n===1?.48:!o&&n===2?.45:o&&r===7?.35:n===3?.3:n===4?.22:n===5?.18:.1}var ah={key:.6,tempo:.25,energy:.15};function Ql(e,t,{pitchWindow:r=6,maxPitch:n=10}={}){let o=Ri(e,t);if(!o)return .5;let i=Math.abs(o.pitchPct),a=0;return i<=r?a=1-.65*(i/r):i<n&&(a=.35*(1-(i-r)/(n-r))),o.factor!==1&&(a*=th),Math.max(0,Math.min(1,a))}function Oi(e,t,r){if(r!=="build"&&r!=="cooldown"||!e||!t||e.letter!==t.letter)return 0;let n=(t.number-e.number+12)%12;return r==="build"&&(n===1||n===2||n===7)||r==="cooldown"&&(n===11||n===10)?.04:0}function $i(e,t,r){if(typeof e!="number"||!Number.isFinite(e)||typeof t!="number"||!Number.isFinite(t))return .5;let n=t-e;return r==="build"?Math.max(0,1-Math.abs(n-10)/100):r==="cooldown"?Math.max(0,1-Math.abs(n+10)/100):Math.max(0,1-Math.abs(n)/100)}function Rn(e){let t=e?.time_signature??e?.timeSignature;return typeof t=="number"&&Number.isFinite(t)&&t>0?Math.round(t):null}function ih(e,t){let r=Rn(e),n=Rn(t);return r!==null&&n!==null&&r!==n}function zo(e){return{key:rh(e),tempo:e?.tempo,energy:e?.energy,meter:Rn(e)}}function Pn(e,t,{pitchWindow:r=6,maxPitch:n=10}={}){return{keyBase:Ni(e.key,t.key),tempo:Ql(e.tempo,t.tempo,{pitchWindow:r,maxPitch:n}),meterPenalty:e.meter!==null&&t.meter!==null&&e.meter!==t.meter?Yl:0}}function sh(e,t,{pitchWindow:r=6,maxPitch:n=10,bias:o="steady"}={}){let i=Math.min(1,Ni(e.key,t.key)+Oi(e.key,t.key,o)),a=Ql(e.tempo,t.tempo,{pitchWindow:r,maxPitch:n}),s=$i(e.energy,t.energy,o),c=ah,l=i*c.key+a*c.tempo+s*c.energy;return e.meter!==null&&t.meter!==null&&e.meter!==t.meter&&(l=Math.max(0,l-Yl)),l}function Fi(e,t,r={}){return sh(zo(e),zo(t),r)}function Bi(e,t){let r=Wo(e),n=Wo(t);if(!r||!n)return"unknown key";let o=(n.number-r.number+12)%12,i=r.letter===n.letter;if(o===0&&i)return"same key";if(o===0)return"relative";if(i&&o===1)return"+1";if(i&&o===11)return"\u22121";if(i&&o===2)return"+2 energy";if(i&&o===10)return"\u22122 energy";if(!i&&o===1)return"diagonal +1";if(!i&&o===11)return"diagonal \u22121";if(Xl(r,n,o))return"mood switch";if(i&&o===7)return"semitone boost (+7)";let a=o<=6?o:o-12,s=`${a>0?"+":"\u2212"}${Math.abs(a)}`;return i?`${s} steps`:`diagonal ${s}`}function Kt(e,t){let r=Di(e),n=Di(t),o=Bi(r,n),i=Ri(e?.tempo,t?.tempo),a=i?Math.round(i.pitchPct*10)/10:null,s=i?i.factor:null,c=Fi(e,t),l,d=null,p=ih(e,t);if(!r||!n)l="unknown";else{let f=oh(r,n),h=i?Math.abs(i.pitchPct):0,g=Pi(r,n)&&(i===null||h<=6);f<.45||i!==null&&h>8?(l="clash",d=f<.45?"key":"tempo"):p?(l=g?"ok":"clash",d="meter"):l=g?"great":"ok"}let u=[o];if(a!==null){let f=a>0?"+":"",h=Do(s);u.push(`${f}${a}%${h}`)}return p&&u.push(`check the meter (${Rn(e)}/4\u2192${Rn(t)}/4)`),{level:l,reason:d,score:c,move:o,pitchPct:a,tempoFactor:s,summary:u.join(" \xB7 ")}}var Gl={great:"good mix",ok:"workable",clash:"clash"},ch={meter:"meter clash",key:"key clash",tempo:"tempo clash"},lh="check the meter";function qo(e){return e?e.level==="clash"?ch[e.reason]||Gl.clash:e.level==="ok"&&e.reason==="meter"?lh:Gl[e.level]||"":""}var Vo="spotify:track:",dh=/\/track\/([A-Za-z0-9]{22})/,Jl=6,ed=15,uh=/^spotify:(?:episode|local):/,fh='[data-testid="tracklist-row"], .main-trackList-trackListRow',ph='[data-testid="playlist-tracklist"], [data-testid="track-list"], .main-trackList-indexable',mh=1500;function hh(e){return typeof e=="string"&&e.includes(Vo)?e:null}function Zl(e){return typeof e=="string"&&uh.test(e)?e:null}var Hi=null;function td(e){if(Hi){let t=e[Hi];if(t&&typeof t=="object")return t}for(let t in e)if(t.startsWith("__reactFiber")&&e[t]&&typeof e[t]=="object")return Hi=t,e[t];for(let t of Object.keys(e)){let r=e[t];if(r&&typeof r=="object"&&("pendingProps"in r||"memoizedProps"in r))return r}return null}function gh(e,t){let r=new WeakSet,n=[{node:e,depth:0}];for(;n.length>0;){let{node:o,depth:i}=n.pop();if(i>ed||r.has(o))continue;r.add(o);let a=t(o.uri)??t(o.item?.uri)??t(o.value?.item?.uri);if(a)return a;let s=i+1;o.props&&typeof o.props=="object"&&o.props!==o&&n.push({node:o.props,depth:s});let c=o.children??o.props?.children;if(Array.isArray(c))for(let l=c.length-1;l>=0;l-=1){let d=c[l];d&&typeof d=="object"&&n.push({node:d.props&&typeof d.props=="object"?d.props:d,depth:s})}else c&&typeof c=="object"&&n.push({node:c,depth:s})}return null}function rd(e,t){if(!e||typeof e!="object")return null;let r=td(e);if(!r)return null;let n=r.return;for(let i=0;n&&i<Jl;i+=1,n=n.return){let a=n.memoizedProps,s=t(a?.uri)??t(a?.item?.uri)??t(a?.children?.props?.uri);if(s)return s}let o=r.pendingProps??r.memoizedProps;return o&&typeof o=="object"?gh(o,t):null}function yh(e){return rd(e,hh)}function Vt(e){if(!e||typeof e!="object")return null;let t=e.track&&typeof e.track=="object"?e.track:e;if(typeof t.uri!="string"||!t.uri.startsWith(Vo))return null;let n=(typeof t.name=="string"?t.name:typeof t.title=="string"?t.title:"").trim();if(!n)return null;let o=Array.isArray(t.artists)?t.artists.map(c=>typeof c=="string"?c:c?.name).filter(Boolean).join(", "):typeof t.artist=="string"?t.artist.trim():"",i=typeof t.album=="string"?t.album.trim():typeof t.album?.name=="string"?t.album.name.trim():"",a=t.duration?.milliseconds??t.duration_ms??null,s=Number.isFinite(a)&&a>0?Number(a):null;return{title:n,artist:o,album:i,duration_ms:s}}function bh(e){let t=new WeakSet,r=[{node:e,depth:0}];for(;r.length>0;){let{node:n,depth:o}=r.pop();if(o>ed||t.has(n))continue;t.add(n);let i=Vt(n)??Vt(n.item)??Vt(n.value?.item)??Vt(n.track);if(i)return i;let a=o+1;n.props&&typeof n.props=="object"&&n.props!==n&&r.push({node:n.props,depth:a});let s=n.children??n.props?.children;if(Array.isArray(s))for(let c=s.length-1;c>=0;c-=1){let l=s[c];l&&typeof l=="object"&&r.push({node:l.props&&typeof l.props=="object"?l.props:l,depth:a})}else s&&typeof s=="object"&&r.push({node:s,depth:a})}return null}function Go(e){if(!e||typeof e!="object")return null;let t=td(e);if(t){let a=t.return;for(let c=0;a&&c<Jl;c+=1,a=a.return){let l=a.memoizedProps,d=Vt(l)??Vt(l?.item)??Vt(l?.track)??Vt(l?.children?.props);if(d)return d}let s=t.pendingProps??t.memoizedProps;if(s&&typeof s=="object"){let c=bh(s);if(c)return c}}let n=(e.querySelector?.('a[href*="/track/"]')??e.querySelector?.('[data-testid="internal-track-link"]')??e.querySelector?.(".main-trackList-rowTitle")??e.querySelector?.(".standalone-ellipsis-one-line"))?.textContent?.trim()||"",o=Array.from(e.querySelectorAll?.('a[href*="/artist/"]')??[]).map(a=>a?.textContent?.trim()).filter(Boolean).join(", "),i=e.querySelector?.('a[href*="/album/"]')?.textContent?.trim()||"";return!n&&!o&&!i?null:{title:n,artist:o,album:i,duration_ms:null}}function nd(e){let t=e.getAttribute?.("data-uri")||e.getAttribute?.("data-context-item-uri");return typeof t=="string"?t:null}function wh(e){let t=yh(e);if(t)return{uri:t,method:"fiber"};let r=nd(e);if(r?.startsWith(Vo))return{uri:r,method:"attribute"};let n=e.querySelectorAll?.('a[href*="/track/"]')??[];for(let o of n){let i=o.getAttribute?.("href")?.match(dh);if(i)return{uri:`${Vo}${i[1]}`,method:"link"}}return null}function vh(e){return rd(e,Zl)!==null||Zl(nd(e))!==null||!!e.querySelector?.('a[href*="/episode/"]')?"other":!!e.matches?.(fh)||!!e.closest?.(ph)?"none":"other"}function xh(){let e=globalThis.Spicetify;return String(e?.Platform?.History?.location?.pathname??"")}var Ko=null;function _h(e){Ko!==null||!Ai()||(Ko=setTimeout(()=>{Ko=null,Cl(e)&&globalThis.Spicetify?.showNotification?.(Sl,!0,8e3)},mh),Ko?.unref?.())}function Yo(e){if(!e)return null;let t=wh(e);try{let r=xh();Al(e,t?t.method:vh(e),r),t||_h(r)}catch{}return t?t.uri:null}var od=100,ad=200,kh=100,Sh=5,Wi=2e3,id="spotify:collection:tracks",Ah=3,Xo=null,Gr=new Map;function Me(e){if(e?.aborted)throw e.reason??new DOMException("Aborted","AbortError")}function zi(e,t=""){let r=e?.track??e,n=r?.uri;if(typeof n!="string"||!n.startsWith("spotify:track:"))return null;let o=Array.isArray(r.artists)?r.artists.map(a=>a?.name).filter(Boolean).join(", "):r.artist||"",i=r.duration?.milliseconds??(Number.isFinite(r.duration_ms)?r.duration_ms:null);return{uri:n,id:n.split(":")[2],title:r.name??r.title??"",artist:o,album:r.album?.name??t??"",duration_ms:Number.isFinite(i)&&i>0?i:null}}async function ji(e,{signal:t,max:r=1/0,fromEnd:n=!1}={}){let o=[],i=0,a=null,s=null,c=!1;for(let d=0;d<kh;d+=1){Me(t);let p=await e(i,ad);Me(t);let u=p?.items??[];if(!Array.isArray(u)||u.length===0)break;let f=u.slice(0,Sh).map(g=>(g?.track??g)?.uri??null);if(d===0)a={length:u.length,head:f,items:u};else if(u.length===a.length&&f.some(Boolean)&&f.every((g,w)=>g===a.head[w])){c&&o.length===0&&(o=a.items.slice());break}let h=Number.isFinite(p?.totalLength)?p.totalLength:Number.isFinite(p?.total)?p.total:null;if(h!=null&&(s=h),d===0&&n&&h!=null&&h>r){i=h-r,c=!0;continue}if(o.push(...u),i+=u.length,o.length>=r)break;if(h!=null){if(i>=h)break}else if(u.length<ad)break}let l=o.length>r?o.slice(0,r):o;return l.total=Math.max(s??0,l.length),l}function sd(e,t){return Object.defineProperty(e,"total",{value:t.total}),Object.defineProperty(e,"capped",{value:t.total>t.length}),e}async function cd(e,t={}){let r=Spicetify?.Platform?.PlaylistAPI,n=null;if(typeof r?.getContents=="function"?n=async(i,a)=>{let s=await r.getContents(e,{offset:i,limit:a});return{items:s?.items??[],totalLength:s?.totalLength??s?.total}}:typeof r?.getPlaylist=="function"&&(n=async(i,a)=>{let s=await r.getPlaylist(e,{offset:i,limit:a}),c=s?.contents??s;return{items:c?.items??[],totalLength:c?.totalLength??c?.total}}),!n)return null;let o=await ji(n,t);return sd(o.map(i=>zi(i)).filter(Boolean),o)}async function ld(e={}){let t=Spicetify?.Platform,r=t?.LibraryAPI??t?.CollectionAPI;if(typeof r?.getTracks!="function")return null;let n=await ji(async(o,i)=>{let a=await r.getTracks({offset:o,limit:i});return Array.isArray(a)?{items:a,totalLength:a.length}:{items:a?.items??[],totalLength:a?.totalLength??a?.total}},e);return sd(n.map(o=>zi(o)).filter(Boolean),n)}async function Ch(e,{signal:t}={}){let r=Spicetify.Platform,[,n,o]=e.split("/");if(n==="playlist"&&o){let i=await cd(`spotify:playlist:${o}`,{signal:t});if(i)return i}if(n==="album"&&o&&r.AlbumAPI?.getAlbum){Me(t);let i=await r.AlbumAPI.getAlbum(`spotify:album:${o}`);Me(t);let a=i?.name??"";return(i?.tracks?.items??i?.discs?.flatMap(c=>c.tracks?.items??[])??[]).map(c=>zi(c,a)).filter(Boolean)}if(e==="/collection/tracks"){let i=await ld({signal:t});if(i)return i}return[]}function Ui(e){return typeof e!="string"||!e.trim()||e.trim().startsWith("spotify:track:")}async function Qo(e,{signal:t}={}){let r=new Map,n=[],o=new Map;for(let c of e||[]){let l=be(c);!l||o.has(l)||(o.set(l,c),n.push(l))}if(n.length===0)return r;let i=globalThis.Spicetify?.Player?.data?.item;if(i?.uri&&i?.name){let c=be(i.uri);c&&o.has(c)&&r.set(o.get(c),{title:i.name,artist:(i.artists||[]).map(l=>l?.name).filter(Boolean).join(", "),album:i.album?.name||"",duration_ms:i.duration?.milliseconds??null})}let a=n.filter(c=>!r.has(o.get(c))),s=globalThis.Spicetify?.CosmosAsync?.get;if(a.length===0||typeof s!="function")return r;for(let c=0;c<a.length;c+=50){Me(t);let l=a.slice(c,c+50);try{let d=await s(`https://api.spotify.com/v1/tracks?ids=${l.join(",")}`);for(let p of d?.tracks??[]){if(!p?.id||!p?.name)continue;let u=o.get(p.id)??`spotify:track:${p.id}`;r.set(u,{title:p.name,artist:(p.artists||[]).map(f=>f?.name).filter(Boolean).join(", "),album:p.album?.name||"",duration_ms:Number.isFinite(p.duration_ms)?p.duration_ms:null})}}catch{}}return r}function Eh(){if(typeof document>"u")return[];let e=new Set,t=[];for(let r of document.querySelectorAll("[data-crate-uri]")){let n=r.dataset.crateUri;if(!n||e.has(n))continue;e.add(n);let o=Go(r);t.push({uri:n,id:n.split(":")[2],title:o?.title||"",artist:o?.artist||"",album:o?.album||"",duration_ms:o?.duration_ms??null})}return t}async function Yr({onProgress:e,signal:t}={}){Me(t);let r=Spicetify.Platform.History.location.pathname;if(Xo?.key===r)return Xo.tracks;let n=[];try{n=await Ch(r,{signal:t})}catch(s){if(s?.name==="AbortError"||t?.aborted)throw s;console.warn("Diaton: could not read the full list, using rendered rows",s)}Me(t);let o=n.length===0;if(o){n=Eh();let s=n.filter(c=>Ui(c.title)).map(c=>c.uri);if(s.length>0){let c=await Qo(s,{signal:t});for(let l of n){let d=c.get(l.uri);d&&(Ui(l.title)&&(l.title=d.title),!l.artist&&d.artist&&(l.artist=d.artist),!l.album&&d.album&&(l.album=d.album),!l.duration_ms&&d.duration_ms&&(l.duration_ms=d.duration_ms)),Ui(l.title)&&(l.title="Untitled track")}}}let{enriched:i,settled:a}=await dd(n,{onProgress:e,signal:t});return Object.defineProperty(i,"renderedOnly",{value:o}),a&&(Xo={key:r,tracks:i}),i}async function dd(e,{onProgress:t,signal:r}={}){let n=new Set,o=e.filter(d=>n.has(d.uri)?!1:n.add(d.uri)),i=new Map;for(let d of o){let p=le[d.id];p&&i.set(d.id,p)}let a=o.map(d=>d.id).filter(d=>!i.has(d)),s=!1;for(let d=0;d<a.length;d+=od){Me(r),t?.({done:d,total:a.length});let p=a.slice(d,d+od);try{let u=await mr(p,{signal:r});p.forEach((f,h)=>{u[h]&&i.set(f,u[h])})}catch(u){if(u?.name==="AbortError"||r?.aborted)throw u;s=!0,console.warn("Diaton: metadata batch failed",u)}}Me(r),t?.({done:a.length,total:a.length});let c=o.map(d=>({...d,info:i.get(d.id)??null})),l=!s&&i.size>0&&c.every(d=>d.info||Ut(d.id));return{enriched:c,settled:l}}function ud(e,t=[],r=0){if(!Array.isArray(e)||r>8)return t;for(let n of e)Array.isArray(n?.items)?ud(n.items,t,r+1):typeof n?.uri=="string"&&n.uri.startsWith("spotify:playlist:")&&t.push({uri:n.uri,name:String(n.name||"Untitled playlist")});return t}async function fd({signal:e}={}){let t=globalThis.Spicetify?.Platform,r=typeof(t?.LibraryAPI??t?.CollectionAPI)?.getTracks=="function",n=typeof t?.PlaylistAPI?.getContents=="function"||typeof t?.PlaylistAPI?.getPlaylist=="function",o=[];r&&o.push({uri:id,name:"Liked Songs"});let i=!1;if(n&&typeof t?.RootlistAPI?.getContents=="function")try{let a=await t.RootlistAPI.getContents();if(!e?.aborted){let s=new Set;for(let c of ud(a?.items??a))s.has(c.uri)||(s.add(c.uri),o.push(c));i=!0}}catch(a){console.warn("Diaton: could not list playlists",a)}return{sources:o,liked:r,playlists:i}}async function pd(e,{onProgress:t,signal:r,cap:n=Wi}={}){Me(r);let o=Gr.get(e);if(o)return o;let i=null;if(e===id?i=await ld({signal:r,max:n}):typeof e=="string"&&e.startsWith("spotify:playlist:")&&(i=await cd(e,{signal:r,max:n,fromEnd:!0})),!i)throw new Error("This Spotify client cannot list that source");Me(r);let{enriched:a,settled:s}=await dd(i,{onProgress:t,signal:r});if(Object.defineProperty(a,"total",{value:i.total}),Object.defineProperty(a,"capped",{value:i.capped}),s)for(Gr.set(e,a);Gr.size>Ah;)Gr.delete(Gr.keys().next().value);return a}function Gt(){Xo=null,Gr.clear()}function Th(e){return e.startsWith("spotify:track:")?"track":e.startsWith("spotify:episode:")?"episode":e.startsWith("spotify:local:")?"local":"other"}async function hr(e,{signal:t}={}){if(Me(t),typeof e!="string"||!e.startsWith("spotify:playlist:"))return null;let r=globalThis.Spicetify?.Platform?.PlaylistAPI,n=typeof r?.getContents=="function",o=typeof r?.getPlaylist=="function";if(!n&&!o)return null;let i=null,a=null,s=null;typeof r.getMetadata=="function"&&(Me(t),i=await r.getMetadata(e),Me(t));let c=null;if(n?c=async(y,E)=>{let b=await r.getContents(e,{offset:y,limit:E});a==null&&b?.snapshotId!=null&&(a=b.snapshotId);let S=b?.totalLength??b?.total;return Number.isFinite(S)&&(s=S),{items:b?.items??[],totalLength:S}}:o&&(c=async(y,E)=>{let b=await r.getPlaylist(e,{offset:y,limit:E});i==null&&(i=b?.metadata??b??null);let S=b?.contents??b;a==null&&(a=S?.snapshotId??b?.snapshotId??null);let k=S?.totalLength??S?.total;return Number.isFinite(k)&&(s=k),{items:S?.items??[],totalLength:k}}),i==null&&n&&o){Me(t);let y=await r.getPlaylist(e,{offset:0,limit:1});Me(t),i=y?.metadata??y??null,a==null&&(a=y?.contents?.snapshotId??y?.snapshotId??null)}let l=await ji(c,{signal:t});Me(t);let d=new Set,p=!1,u=l.map((y,E)=>{let b=String((y?.track??y)?.uri??y?.uri??""),S=Th(b);return S==="track"&&(d.has(b)?p=!0:d.add(b)),{index:E,uid:String(y?.uid??""),uri:b,kind:S}}),f=Math.max(l.total,Number.isFinite(s)?s:0,Number.isFinite(i?.totalLength)?i.totalLength:0),h=!!(i?.collaborative||i?.isCollaborative||i?.permissions?.canCancelMembership||(i?.collaborators?.count??0)>1||(i?.collaborators?.count??0)>0&&!i?.isOwnedBySelf),g=typeof i?.canEditItems=="boolean"?!!(i.canEditItems&&(i?.canAdd??!0)&&(i?.canRemove??!0)):!!((i?.canAdd??!0)&&(i?.canRemove??!0)&&(i?.isOwnedBySelf||h)),w=i?.snapshotId??a??null;return{name:String(i?.name??""),items:u,totalLength:f,loadedCount:u.length,renderedOnly:!1,canEdit:g,collaborative:h,snapshotId:w,hasDuplicateTrackUris:p}}Io(Gt);function gr(e,t=e,r={}){let n=lo(e),i=["crate-chip",`crate-chip--${C.chipStyle||"filled"}`,n?"":"crate-chip--muted",r.small?"crate-chip--sm":""].filter(Boolean).join(" "),a=m("span",i,t);if(r.uncertain){let c=m("span","crate-chip__mark","?");c.setAttribute("aria-hidden","true"),a.appendChild(c)}n&&(a.style.setProperty("--crate-chip-hue",n.fill),a.style.setProperty("--crate-chip-ink",n.ink),a.style.setProperty("--crate-chip-tint",n.tint),a.style.setProperty("--crate-chip-edge",n.edge));let s=r.camelot??(r.interactive&&n?String(e).toUpperCase():"");return s&&(a.dataset.camelot=s),Number.isFinite(r.tempo)&&r.tempo>0&&(a.dataset.crateTempo=String(Math.round(r.tempo*10)/10)),r.source&&(a.dataset.crateSource=String(r.source)),r.uri&&(a.dataset.crateUri=String(r.uri)),r.nowPlaying&&(a.dataset.crateNowPlaying="true"),r.interactive&&s&&(a.setAttribute("role","button"),a.tabIndex=0,a.setAttribute("aria-pressed",String(!!r.pressed))),r.ariaLabel&&a.setAttribute("aria-label",r.ariaLabel),a}function Xr(e){return!C.keyConfidence||!e?!1:Ro(e.key,e.mode,e.altKey,e.altMode)==="other"}var Zo="key uncertain";function Yt(e){let t=he(e);if(!t)return"?";if(C.camelot||!C.key)return t;let r=At(t);return r?Pe(r.key,r.mode):t}function gt(e,t={}){let r=he(e)||"";return gr(C.camelot?r:"",Yt(r),t)}var Qr="crate-dimmed",Nn=6,Se=null,Ke=null,Xt=Nn,Ie=!1,On=null,Jo=null,ea=null,yr=null,Zr=null;function qi(e){let t=Number(e);return Number.isFinite(t)&&t>0?t:null}var Mh="[data-crate-uri]:not(.crate-chip)";function $n(e){return typeof document>"u"||typeof document.querySelectorAll!="function"?[]:Array.from(document.querySelectorAll(e))}function Lh(){return typeof document>"u"||typeof document.querySelector!="function"?!1:!!document.querySelector('#crate-popover:not([hidden]), .crate-drawer--open, .GenericModal, [role="dialog"]:not([hidden])')}function Jr(){return{code:Se,tempo:Ke,pitchWindow:Xt,matchNowPlaying:Ie}}function Ki(e){if(!Se)return!0;if(!e||typeof e!="object")return!1;let t=ye(e.key,e.mode);if(!t||!Pi(Se,t))return!1;if(Ke!=null){let r=jo(Ke,e.tempo);if(r===null||Math.abs(r)>Xt)return!1}return!0}function md(){let e=Number(C.pitchWindow);return Number.isFinite(e)&&e>=0?e:Nn}function wr(e,t={}){let r=e?he(e)||String(e).toUpperCase():null;if(!r)Se=null,Ke=null,Xt=md()||Nn,Ie=!!(t.keepMatchNowPlaying&&Ie);else{Se=r;let n=t.pitchWindow!==void 0?Number(t.pitchWindow):null,o=n!==null&&Number.isFinite(n)&&n>=0?n:md();o===0?(Ke=null,Xt=Nn):(Ke=qi(t.tempo),Xt=o>0?o:Nn),Ie=!!t.matchNowPlaying}na()}function Ih(e,t={}){let r=e?he(e)||String(e).toUpperCase():null;if(!r){br();return}if(t.matchNowPlaying){yd(r,t.tempo);return}let n=qi(t.tempo);!Ie&&Se===r&&Ke===n?br():wr(r,{...t,tempo:n,matchNowPlaying:!1})}function yd(e,t=null){if(Ie){br();return}let r=e?he(e)||String(e).toUpperCase():null;r&&wr(r,{tempo:t,matchNowPlaying:!0})}function ra(e,t=null){if(!Ie)return;let r=e?he(e)||String(e).toUpperCase():null;if(!r){Se=null,Ke=null,na();return}wr(r,{tempo:t,matchNowPlaying:!0})}function br({keepMatchNowPlaying:e=!1}={}){if(e&&Ie){ta();return}Ie=!1,wr(null)}function bd(){for(let e of $n(".crate-chip[data-camelot]")){let t=e.dataset?.crateNowPlaying==="true",r=Ie?t:!!(Se&&!t&&e.dataset?.camelot===Se);e.setAttribute?.("aria-pressed",String(r))}}function Dh(){if(!Se)return Ie?"Diaton \xB7 Now Playing":"Diaton";let e=["Diaton",Yt(Se)];return Ke!=null&&e.push(`\xB1${Xt}%`),ea!=null&&e.push(String(ea)),e.join(" \xB7 ")}function Rh(){try{return String(globalThis.Spicetify?.Platform?.History?.location?.pathname??"")}catch{return""}}function ta(){yr&&(yr.abort(),yr=null),Jo=null,ea=null}function Ph(){if(!Se){ta();return}let e=[Se,Ke,Xt,Rh()].join("|");if(e===Jo)return;ta(),Jo=e;let t=new AbortController;yr=t,Promise.resolve().then(()=>Yr({signal:t.signal})).then(r=>{t.signal.aborted||Jo!==e||(yr=null,!(!Array.isArray(r)||r.length===0||r.renderedOnly)&&(ea=r.filter(n=>Ki(le[n.id]??n.info)).length,Vi()))}).catch(()=>{yr===t&&(yr=null)})}function Nh(){Zr===null&&(Zr=setTimeout(()=>{Zr=null,Vi(),bd()},0))}function Vi(){let e=!!(Se||Ie),t=Dh();for(let r of $n(".crateHeaderCol .crateheader"))r.textContent!==t&&(r.textContent=t);for(let r of $n(".crateHeaderCol"))if(e){let n=Ke!=null?` within \xB1${Xt}% of ${Math.round(Ke)} BPM`:"",i=Se?`Showing tracks that mix with ${Se}${n}${Ie?" (Match Now Playing)":""}. Click header or press Esc to clear.`:"Match Now Playing active \u2014 waiting for key data. Click header or press Esc to clear.";r.title!==i&&(r.title=i),r.setAttribute?.("data-filter-active","true")}else r.removeAttribute?.("title"),r.removeAttribute?.("data-filter-active")}function wd(e){if(e){if(Se){let t=be(e.dataset?.crateUri),r=t?le[t]:null;e.classList?.toggle?.(Qr,!Ki(r))}else if(e.classList?.contains?.(Qr)&&e.classList.remove(Qr),!Ie)return;Nh()}}function na(){if(Se)for(let e of $n(Mh)){let t=e.dataset?.crateUri,r=t?t.split(":")[2]:null,n=r?le[r]:null;e.classList?.toggle?.(Qr,!Ki(n))}else for(let e of $n(`.${Qr}`))e.classList?.remove?.(Qr);Ph(),Vi(),bd()}function hd(e,{shiftKey:t=!1}={}){let r=e.dataset?.camelot;if(!r)return;let n=t?null:qi(e.dataset?.crateTempo);e.dataset?.crateNowPlaying==="true"?yd(r,n):Ih(r,{tempo:n})}function gd(){ta(),Zr!==null&&(clearTimeout(Zr),Zr=null),On&&(On.abort(),On=null)}function vd(){gd(),On=new AbortController;let{signal:e}=On;return document.addEventListener("click",t=>{let r=t.target;if(!(r instanceof Element)||r.closest("#crate-popover"))return;let n=r.closest(".crate-chip[data-camelot]");if(n){t.preventDefault(),t.stopPropagation(),hd(n,{shiftKey:t.shiftKey});return}(Se||Ie)&&!r.closest(".crate-header-grip")&&r.closest('.crateHeaderCol[data-filter-active="true"]')&&(t.preventDefault(),t.stopPropagation(),br())},{capture:!0,signal:e}),document.addEventListener("keydown",t=>{if(t.key==="Escape"&&(Se||Ie)){if(Lh())return;br();return}if(t.key!=="Enter"&&t.key!==" ")return;let r=t.target;if(!(r instanceof Element)||r.closest("#crate-popover"))return;let n=r.closest(".crate-chip[data-camelot]");n&&(t.preventDefault(),t.stopPropagation(),hd(n,{shiftKey:t.shiftKey}))},{signal:e}),gd}var Mt=(e,t=16)=>`<svg viewBox="0 0 16 16" width="${t}" height="${t}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${e}</svg>`,xd=Mt('<path d="M3.5 3.5v9l6.5-4.5z" fill="currentColor" stroke="none"/><path d="M12.5 3.5v9"/>',14),oa=Mt('<circle cx="8" cy="8" r="6.25"/><path d="M5.25 8.25l1.9 1.9 3.6-3.9"/>',14),en=Mt('<circle cx="8" cy="8" r="6.25"/><path d="M5.25 8h5.5"/>',14),aa=Mt('<path d="M8 2.25l6 10.5H2z"/><path d="M8 6.5v2.75"/><circle cx="8" cy="11.1" r="0.6" fill="currentColor" stroke="none"/>',14),_d=Mt('<rect x="5.25" y="5.25" width="8" height="8" rx="1.5"/><path d="M10.75 5.25V3.75a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h1.5"/>'),kd=Mt('<circle cx="8" cy="8" r="6.25"/><path d="M8 7.25v3.75"/><circle cx="8" cy="5" r="0.6" fill="currentColor" stroke="none"/>',12),Sd=Mt('<path d="M2.75 3.5h10.5L9.25 8.5v4l-2.5 1.25V8.5z"/>'),Ad=Mt('<path d="M2.75 4h7.5M2.75 8h7.5M2.75 12h4.5"/><path d="M12 9.75v4.5M9.75 12h4.5"/>'),Cd=Mt('<circle cx="8" cy="8" r="6.25"/><path d="M8 5.25v5.5M5.25 8h5.5"/>'),Ed='<svg viewBox="0 0 16 16" width="14" height="14" fill="currentcolor" aria-hidden="true"><path d="M4 2.6v10.8a.6.6 0 0 0 .9.5l8.6-5.4a.6.6 0 0 0 0-1L4.9 2.1a.6.6 0 0 0-.9.5Z"/></svg>',Td='<svg viewBox="0 0 16 16" width="14" height="14" fill="currentcolor" aria-hidden="true"><path d="M2 2h1.5v12H2zM5.5 2.9v10.2a.5.5 0 0 0 .78.42l7.6-5.1a.5.5 0 0 0 0-.84l-7.6-5.1a.5.5 0 0 0-.78.42Z"/></svg>',Md='<svg viewBox="0 0 16 16" width="14" height="14" fill="currentcolor" aria-hidden="true"><path d="M12.5 2H14v12h-1.5zM2 2.9v10.2a.5.5 0 0 0 .78.42l7.6-5.1a.5.5 0 0 0 0-.84l-7.6-5.1A.5.5 0 0 0 2 2.9Z"/></svg>',Gi='<svg viewBox="0 0 16 16" width="14" height="14" fill="currentcolor" aria-hidden="true"><path fill-rule="evenodd" d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2h.5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h.5ZM6 7h4V5a2 2 0 0 0-4 0v2Z"/></svg>',vr=e=>`<svg viewBox="0 0 18 12" width="16" height="11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${e}"/></svg>`;var Pd="crate-popover",Oh=220,$h='button:not([disabled]), [tabindex]:not([tabindex="-1"])',ie=null,pe=null,Fn=null,xr=null,Qt=null,tn=null,Xi=!1;function Fh(){return!ie||ie.hidden?[]:Array.from(ie.querySelectorAll($h))}function Bh(){return ie=m("div","crate-popover"),ie.id=Pd,ie.setAttribute("role","dialog"),ie.setAttribute("aria-label","Key details"),ie.tabIndex=-1,ie.hidden=!0,document.body.appendChild(ie),ie}function Hh(e){return e==="audio-attributes-v2"||e==="attributes"?"Spotify's mixing data, as in its Mix view \xB7 still an estimate":"Spotify's older estimate \xB7 about 1 in 6 keys is wrong"}function Ld(e){let t=be(e);return t&&le[t]||null}function Uh(e){return!e||e.keySource==="attributes"||Number.isInteger(e.altKey)?!1:!!e.partial||!(e.v>=6)||!e.keySource}function Id(e,t,r){if(e.textContent="",e.className="crate-popover__note",e.innerHTML=kd,!t){e.appendChild(m("span","",Hh(r)));return}let n=ll(t,{showKey:C.key,showCamelot:C.camelot});n.keyClass==="other"&&e.classList.add("crate-popover__note--uncertain");let o=m("span","crate-popover__note-lines");o.appendChild(m("span","",n.text)),n.tempoText&&o.appendChild(m("span","",n.tempoText)),e.appendChild(o)}var Wh=[0,2,4,5,7,9,11],zh=[[1,1],[3,2],[6,4],[8,5],[10,6]];function jh(e){let t=cl(e),r=new Set(t),n=t[0],o=C.camelot?lo(e)?.fill:null,i=20,a=36,s=22,c="http://www.w3.org/2000/svg",l=(f,h)=>{let g=document.createElementNS(c,f);for(let[w,y]of Object.entries(h))g.setAttribute(w,String(y));return g},d=l("svg",{viewBox:`0 0 ${i*7} ${a}`,class:"crate-popover__keys",role:"img","aria-label":`Scale on a keyboard: ${ui(e).join(", ")}`}),p=[],u=(f,h,g)=>{let w=l("circle",{cx:f,cy:h,r:g===n?3.25:2.75,class:g===n?"crate-popover__dot crate-popover__dot--tonic":"crate-popover__dot"});o&&w.setAttribute("style",`fill:${o}`),p.push(w)};Wh.forEach((f,h)=>{d.appendChild(l("rect",{x:h*i+.5,y:.5,width:i-1,height:a-1,rx:2.5,class:r.has(f)?"crate-popover__key":"crate-popover__key crate-popover__key--off"})),r.has(f)&&u(h*i+i/2,a-7,f)});for(let[f,h]of zh){let g=h*i-6.5;d.appendChild(l("rect",{x:g,y:.5,width:13,height:s,rx:2,class:"crate-popover__black"})),r.has(f)&&u(g+6.5,s-6,f)}return p.forEach(f=>d.appendChild(f)),d}function qh(e,t,r){let n=m("button","crate-btn crate-btn--ghost crate-btn--icon");return n.type="button",n.innerHTML=e,n.title=t,n.setAttribute("aria-label",t),n.addEventListener("click",o=>{o.preventDefault(),o.stopPropagation(),r(n)}),n}function ia(e,t,r){let n=fi(e),o=m("button","crate-popover__move");o.type="button";let i=n?`${n.tonic} ${n.mode}`:e;o.setAttribute("aria-label",`Show tracks that mix with ${Yt(e)}, ${t}`),o.title=`Show tracks that mix with ${Yt(e)}`;let a=m("span","crate-popover__move-text");return a.append(m("span","crate-popover__move-name",i),m("span","crate-popover__move-kind",t)),o.append(gt(e,{small:!0}),a),o.addEventListener("click",s=>{s.preventDefault(),s.stopPropagation(),wr(e,{tempo:r}),Ve()}),o}function Kh(e,t){ie.textContent="";let r=Ct(t.tempo,{precise:!0}),n=r.bpm?t.tempo:null,o=m("div","crate-popover__head"),i=m("div","crate-popover__heading");i.appendChild(m("span","crate-popover__title",`${e.tonic} ${e.mode}`)),r.bpm&&i.appendChild(m("span","crate-popover__sub",`${r.bpm} BPM${r.alternate?` \xB7 ${r.alternate.bpm} ${r.alternate.label}`:""}`)),o.append(gt(e.code),i),ie.appendChild(o);let a=m("div","crate-popover__scale"),s=m("div","crate-popover__notes-line");s.append(m("span","crate-popover__notes",e.notes.join("  ")),qh(_d,"Copy notes",async h=>{try{await navigator.clipboard.writeText(e.notes.join(" ")),h.title="Copied",h.classList.add("crate-btn--done")}catch{h.title="Copy failed"}})),a.append(jh(e.code),s),ie.appendChild(a);let c=Ln(e.code);ie.appendChild(m("div","crate-popover__section","Mixes with"));let l=m("div","crate-popover__moves");l.append(ia(c.adjacent[0],"\u22121",n),ia(c.adjacent[1],"+1",n),ia(c.relative,"relative",n),ia(c.energy,"+2 energy",n)),ie.appendChild(l);let d=m("div","crate-popover__actions"),p=m("button","crate-btn crate-btn--primary");if(p.type="button",p.innerHTML=`${Sd}<span>Show matches</span>`,p.title="Filter compatible key + BPM (Shift+click any key badge for key only)",p.addEventListener("click",h=>{h.preventDefault(),h.stopPropagation(),wr(e.code,{tempo:h.shiftKey?null:n}),Ve()}),d.appendChild(p),t.uri){let h=m("button","crate-btn");h.type="button",h.innerHTML=`${Ad}<span>Build a set</span>`,h.addEventListener("click",g=>{g.preventDefault(),g.stopPropagation(),Ve(),document.dispatchEvent(new CustomEvent("crate-open-setbuilder",{detail:{uri:t.uri}}))}),d.appendChild(h)}ie.appendChild(d);let u=m("div","crate-popover__note"),f=Ld(t.uri);if(Id(u,f,t.source),ie.appendChild(u),Uh(f)){let h=be(t.uri);if(!h)return;Qt=new AbortController;let{signal:g}=Qt,w=pe;zl(h,{signal:g}).then(()=>{if(g.aborted||!ie||ie.hidden||pe!==w)return;let y=Ld(t.uri);!y||y===f||(Id(u,y,t.source),Qi())}).catch(()=>{})}}function Qi(){if(!pe||!pe.isConnected||!ie){Ve();return}let e=pe.getBoundingClientRect();if(e.width===0||e.height===0||e.bottom<0||e.top>window.innerHeight){Ve();return}if(typeof getComputedStyle=="function"){let o=pe,i=ie;_o(o,i,{strategy:"fixed",placement:"bottom-start",middleware:[bo(6),vo({padding:8}),wo({padding:8}),xo({padding:8,apply({availableHeight:a,elements:s}){s.floating.style.maxHeight=`${Math.max(160,Math.floor(a))}px`}})]}).then(({x:a,y:s})=>{pe!==o||!i||i.hidden||(i.style.left=`${Math.round(a)}px`,i.style.top=`${Math.round(s)}px`)}).catch(()=>{});return}let t=ie.getBoundingClientRect(),r=e.bottom+6;r+t.height>window.innerHeight-8&&(r=Math.max(8,e.top-t.height-6));let n=Math.min(Math.max(8,e.left-4),Math.max(8,window.innerWidth-t.width-8));ie.style.top=`${Math.round(r)}px`,ie.style.left=`${Math.round(n)}px`}function Dd(e){let t=fi(e.dataset.camelot);t&&(clearTimeout(Fn),xr&&(xr(),xr=null),Qt&&(Qt.abort(),Qt=null),ie||Bh(),pe&&pe!==e&&(pe.removeAttribute("aria-controls"),pe.removeAttribute("aria-expanded")),pe=e,Kh(t,{tempo:Number(e.dataset.crateTempo),source:e.dataset.crateSource||"audio-features",uri:e.dataset.crateUri||""}),ie.hidden=!1,typeof getComputedStyle=="function"&&typeof ResizeObserver=="function"?xr=yo(e,ie,()=>Qi()):Qi(),e.setAttribute("aria-controls",Pd),e.setAttribute("aria-expanded","true"))}function Ve({restoreFocus:e=!1}={}){if(clearTimeout(Fn),xr&&(xr(),xr=null),Qt&&(Qt.abort(),Qt=null),!ie)return;let t=pe,r=ie.contains(document.activeElement);if(t&&(t.removeAttribute("aria-controls"),t.removeAttribute("aria-expanded")),pe=null,ie.hidden=!0,e&&r&&t?.isConnected){Xi=!0;try{t.focus()}finally{Xi=!1}}}function Rd(){clearTimeout(Fn),Fn=setTimeout(()=>Ve(),Oh)}function sa(){clearTimeout(Fn)}function Yi(e){let t=e.target;return t instanceof Element?t.closest("[data-camelot]"):null}function Nd(){if(tn)return ca;tn=new AbortController;let{signal:e}=tn;return document.addEventListener("mouseover",t=>{if(!C.keyPopover)return;let r=Yi(t);if(r){sa(),r!==pe&&Dd(r);return}if(ie&&t.target instanceof Node&&ie.contains(t.target)){sa();return}pe&&Rd()},{signal:e}),document.addEventListener("mouseout",t=>{if(!pe)return;let r=t.relatedTarget,n=Yi(t)===pe,o=ie&&t.target instanceof Node&&ie.contains(t.target);if(!n&&!o)return;let i=r instanceof Node&&ie&&ie.contains(r),a=r instanceof Node&&(r===pe||pe.contains(r));i||a?sa():Rd()},{signal:e}),document.addEventListener("focusin",t=>{if(!C.keyPopover||Xi)return;if(ie&&t.target instanceof Node&&ie.contains(t.target)){sa();return}let r=Yi(t);r&&Dd(r)},{signal:e}),document.addEventListener("focusout",t=>{if(!pe)return;let r=t.target===pe,n=ie&&t.target instanceof Node&&ie.contains(t.target);if(!r&&!n)return;let o=t.relatedTarget,i=o instanceof Node&&(o===pe||pe.contains(o)),a=o instanceof Node&&ie&&ie.contains(o);!i&&!a&&Ve()},{signal:e}),document.addEventListener("keydown",t=>{if(!(!pe||!ie||ie.hidden)){if(t.key==="Escape"){t.preventDefault(),t.stopImmediatePropagation(),Ve({restoreFocus:!0});return}if(t.key==="Tab"){let r=Fh();if(r.length===0)return;if(t.target===pe&&!t.shiftKey){t.preventDefault(),r[0].focus();return}if(t.target===r[0]&&t.shiftKey){t.preventDefault(),Ve({restoreFocus:!0});return}t.target===r[r.length-1]&&!t.shiftKey&&(t.preventDefault(),Ve({restoreFocus:!0}))}}},{capture:!0,signal:e}),window.addEventListener("blur",()=>Ve(),{signal:e}),ca}function ca(){Ve(),tn&&(tn.abort(),tn=null),ie?.remove(),ie=null}var ot="2.0.1";var Od="diaton-grid-layout-styles",an="data-diaton-layout";var Vh=['[role="listbox"]','[role="dialog"]','[role="menu"]','[role="combobox"]','[data-encore-id="popover"]','[class*="search-searchResult"]',"header"].join(", "),ns=['[data-testid="playlist-tracklist"]','[data-testid="track-list"]',".main-trackList-indexable",'[role="grid"]','[role="table"]'].join(", "),Gh=[".main-trackList-trackListHeaderRow",'[data-testid="playlist-tracklist"] [role="row"]','[data-testid="track-list"] [role="row"]','[role="grid"] [role="row"]','[role="table"] [role="row"]'].join(", "),Yh=['[data-testid="tracklist-row"]',".main-trackList-trackListRow",".main-trackList-trackListRowGrid",'[data-testid="playlist-tracklist"] [role="row"]','[data-testid="track-list"] [role="row"]','[role="grid"] [role="row"]'].join(", "),Lt=new WeakMap,nn=new Map,Zt=new Set,at=new WeakMap,$d=!1,er=!1,Hn=!1,_r=0,on=0,la=null,Bn=-1,rn=null,Jt=null;function Bd(){if($d||typeof document>"u")return;let e=document.getElementById(Od);e||(e=document.createElement("style"),e.id=Od,document.head.appendChild(e)),e.textContent=`
    .diaton-end-cell {
      display: flex !important;
      align-items: center !important;
      justify-content: flex-end !important;
      overflow: visible !important;
      min-width: max-content !important;
      justify-self: end !important;
    }
    .crateSeparateCol {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0 6px;
      box-sizing: border-box;
      justify-self: center;
      flex-shrink: 0;
      min-width: 0;
      z-index: 10;
    }
  `,$d=!0}function os(e){return typeof window>"u"?!1:!e||!e.closest("main")?!0:e.closest(Vh)!==null}function ua(e,t){let r=e.querySelector(".main-trackList-rowSectionEnd");if(r)return r;let n=t?'[role="columnheader"]':'[role="gridcell"]',o=e.querySelectorAll(`${n}:not(.crateSeparateCol)`);return o.length>0?o[o.length-1]:e.lastElementChild}function da(e=null){let t=e??(typeof document<"u"?document.querySelector?.("main")??null:null);if(!t)return[];let r=[];for(let n of t.querySelectorAll(Gh))os(n)||(n.classList.contains("main-trackList-trackListHeaderRow")||n.querySelector('[role="columnheader"]')!==null)&&r.push(n);return r}function Zi(e=null){let t=e??(typeof document<"u"?document.querySelector?.("main")??null:null);if(!t)return[];let r=[];for(let n of t.querySelectorAll(Yh))os(n)||n.classList.contains("main-trackList-trackListHeaderRow")||n.querySelector('[role="columnheader"]')!==null||(n.dataset.testid==="tracklist-row"||n.classList.contains("main-trackList-trackListRow")||n.querySelector('[role="gridcell"]')!==null)&&r.push(n);return r}function Ji(e,t){let r=[],n=0,o="";for(let a=0;a<e.length;a+=1){let s=e[a];if(s==="("||s==="["?n+=1:(s===")"||s==="]")&&(n-=1),n===0&&t(s)){let c=o.trim();c&&r.push(c),o=""}else o+=s}let i=o.trim();return i&&r.push(i),r}function Xh(e){let t=(e.match(/#[\w-]+/g)??[]).length,r=(e.match(/\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+(?:\([^)]*\))?/g)??[]).length,o=(e.replace(/#[\w-]+|\.[\w-]+|\[[^\]]*\]|::?[\w-]+(?:\([^)]*\))?/g," ").match(/(^|[\s>+~])[a-z][\w-]*/gi)??[]).length;return t*1e4+r*100+o}function Qh(e){let t=null,r=-1,n=o=>{for(let i=0;i<o.length;i+=1){let a=o[i];if(a.type===1){let s=a.style?.getPropertyValue("grid-template-columns");if(!s)continue;for(let c of Ji(a.selectorText,l=>l===",")){let l=!1;try{l=e.matches(c)}catch{l=!1}if(!l)continue;let d=Xh(c);d>=r&&(r=d,t=s)}}else if(a.cssRules){if(a.media&&!window.matchMedia(a.media.mediaText).matches)continue;n(a.cssRules)}}};for(let o of Array.from(document.styleSheets))try{n(o.cssRules)}catch{}return t}function Zh(e,t){let r=e;for(let n=0;r&&n<4;n+=1){let o=r.trim().match(/^var\(\s*(--[\w-]+)\s*(?:,([\s\S]*))?\)$/);if(!o)break;r=getComputedStyle(t).getPropertyValue(o[1]).trim()||(o[2]?o[2].trim():null)}return r}function Jh(e,t,r){let n=Ji(e,a=>/\s/.test(a)),o=n.length-1;for(;o>=0&&n[o].startsWith("[");)o-=1;if(o<0)return null;let i=o;for(;i>0&&n[i-1].startsWith("[");)i-=1;if(t>0){let a=n[o];if(a.startsWith("minmax(")&&a.endsWith(")")){let s=Ji(a.slice(7,-1),c=>c===",");if(s.length!==2)return null;n[o]=`minmax(max(${s[0]},${t}px),${s[1]})`}else n[o]=`minmax(${t}px,${a})`}return r>0&&n.splice(i,0,"[diaton]",`${r}px`),n.join(" ")}function eg(e,t,r){let n=e.trim().split(/\s+/),o=[];for(let p=0;p<n.length;p+=1)/^[\d.]+px$/.test(n[p])&&o.push(p);if(o.length<3)return null;let i=o[o.length-1],a=parseFloat(n[i]),c=Math.max(0,t-a)+r;if(c<=.5)return null;let l=o.slice(1,-1).sort((p,u)=>parseFloat(n[u])-parseFloat(n[p])),d=0;for(let p of l){let u=parseFloat(n[p]),f=Math.max(0,u-120),h=Math.min(c-d,f);if(h>0&&(n[p]=`${u-h}px`,d+=h),c-d<=.5)break}if(d<=0)return null;if(r>0){let p=Math.max(0,d-r);n[i]=`${a+p}px`,n.splice(i,0,`${r}px`)}else n[i]=`${a+d}px`;return n.join(" ")}function tg(e){let t=getComputedStyle(e).gridTemplateColumns.trim().split(/\s+/).filter(r=>/^[\d.]+px$/.test(r));return t.length>0?parseFloat(t[t.length-1]):0}function es(e,t){let r=t?.originalInline??"";r?e.style.setProperty("grid-template-columns",r):e.style.removeProperty("grid-template-columns")}function rg(e){let t=Lt.get(e);es(e,t),Lt.delete(e),e.removeAttribute(an)}function ng(e){let t=e.querySelectorAll(".crateSeparateCol").length,r=Math.max(0,e.childElementCount-t);return`${e.className}|${e.getAttribute("aria-colcount")??""}|${r}`}function og(e,t,r){let n=[];for(let s of e){let c=Lt.get(s),l=s.style.getPropertyValue("grid-template-columns");c?l&&l!==c.appliedTemplate&&(c.originalInline=l):(c={node:s,originalInline:l,appliedTemplate:"",signature:"",strategy:""},Lt.set(s,c));let d=`${t}|${r}|${c.strategy==="px"?Math.round(s.clientWidth):""}`;!er&&c.signature===d&&l===c.appliedTemplate||n.push({node:s,record:c,candidateTemplate:null,computedColumns:"",strategy:""})}if(n.length===0)return;for(let s of n)es(s.node,s.record);let o=new Map;for(let s of n){let c=s.record.originalInline||null,l=c?`inline:${c}`:ng(s.node);if(o.has(l))s.candidateTemplate=o.get(l)??null;else{c||(nn.has(l)||nn.set(l,Qh(s.node)),c=nn.get(l)??null);let d=Zh(c,s.node);s.candidateTemplate=d&&!/^\s*var\(/.test(d)?Jh(d,t,r):null,o.set(l,s.candidateTemplate)}s.candidateTemplate||(s.computedColumns=getComputedStyle(s.node).gridTemplateColumns)}let i=[];for(let s of n)s.candidateTemplate&&(s.node.style.setProperty("grid-template-columns",s.candidateTemplate,"important"),t<=0?s.strategy="css":i.push(s));let a=[];if(i.length>0){let s=new Map;for(let c of i){let l=c.candidateTemplate,d=s.get(l);d===void 0&&(d=tg(c.node)>=t-1,s.set(l,d)),d?c.strategy="css":a.push(c)}}if(a.length>0){for(let s of a)es(s.node,s.record);for(let s of a)s.computedColumns=getComputedStyle(s.node).gridTemplateColumns}for(let s of n){if(s.strategy)continue;let c=eg(s.computedColumns,t,r);c&&(s.node.style.setProperty("grid-template-columns",c,"important"),s.strategy="px")}for(let s of n){let{node:c,record:l,strategy:d}=s;l.strategy=d,l.appliedTemplate=c.style.getPropertyValue("grid-template-columns"),l.signature=`${t}|${r}|${d==="px"?Math.round(c.clientWidth):""}`,c.setAttribute(an,d||"none")}}function ts(e){return e.querySelector(".crateCell, .crateHeaderCol")!==null}function rs(e,t){if(!t.appliedTemplate)return;let r=e.style.getPropertyValue("grid-template-columns"),n=Lt.get(e);n?(r&&r!==n.appliedTemplate&&r!==t.appliedTemplate&&(n.originalInline=r),n.appliedTemplate=t.appliedTemplate,n.signature=t.signature,n.strategy=t.strategy):(n={node:e,originalInline:r!==t.appliedTemplate?r:"",appliedTemplate:t.appliedTemplate,signature:t.signature,strategy:t.strategy},Lt.set(e,n)),r!==t.appliedTemplate&&e.style.setProperty("grid-template-columns",t.appliedTemplate,"important");let o=t.strategy||"none";e.getAttribute(an)!==o&&e.setAttribute(an,o)}function Fd(e){return e?.appliedTemplate?{appliedTemplate:e.appliedTemplate,strategy:e.strategy,signature:e.signature}:null}function ag(e,t){if(typeof document>"u"||!e||!ts(e))return;Bd();let n=ua(e,t)?.parentElement;if(!n)return;let o=e.closest(ns)??document.body,i=at.get(o),a=i?t?i.header:i.row:null;if(a?.appliedTemplate){rs(n,a);return}if(!Hn&&typeof getComputedStyle=="function")try{if(getComputedStyle(n).display==="grid"){fa();return}}catch{}as()}function fa(){if(!(typeof document>"u"||Hn)){Hn=!0;try{Bd();let e=new Map,t=new Set,r=i=>{let a=i.closest(ns)??document.body,s=e.get(a);return s||(s={headerGrids:[],rowGrids:[],headerEndCell:null,widestRowEndCell:null,widestRowRank:-1,columnCells:[]},e.set(a,s)),s},n=(i,a)=>{let s=ua(i,a),c=s?.parentElement;if(!c)return;if(!ts(i)){c.hasAttribute(an)&&t.add(c);return}if(getComputedStyle(c).display!=="grid")return;let l=r(i);if(a?l.headerGrids.push(c):l.rowGrids.push(c),l.columnCells.length<10){let p=i.querySelector(".crateSeparateCol");p&&l.columnCells.push(p)}if(a){l.headerEndCell||(l.headerEndCell=s);return}let d=(s.textContent?.length??0)+s.childElementCount*10;d>l.widestRowRank&&(l.widestRowRank=d,l.widestRowEndCell=s)};for(let i of da())n(i,!0);for(let i of Zi())n(i,!1);let o=document.querySelector("main");if(o)for(let i of o.querySelectorAll(`[${an}]`))ts(i)||t.add(i);for(let i of t)rg(i);for(let[i,a]of e.entries()){er&&at.delete(i);let s=at.get(i),c=i.style?.getPropertyValue?.("--grid-template-columns")?.trim()||"",l=0;if(a.columnCells.length>0){for(let b of a.columnCells){let S=parseFloat(b.style?.width||""),k=Number.isFinite(S)&&S>0?Math.ceil(S):Math.ceil(b.getBoundingClientRect().width);l=Math.max(l,k)}l<=0&&(l=160)}let d=0;if(l===0){let b=0;a.headerEndCell&&(b=Math.max(b,Math.ceil(a.headerEndCell.getBoundingClientRect().width))),a.widestRowEndCell&&(b=Math.max(b,Math.ceil(a.widestRowEndCell.getBoundingClientRect().width))),d=!er&&s?Math.max(s.endMinWidth,b):b}let p=a.rowGrids[0]??a.headerGrids[0],u=Math.round(p?.clientWidth??0),f=a.headerGrids.length===0||!!s?.header?.appliedTemplate,h=a.rowGrids.length===0||!!s?.row?.appliedTemplate,g=s?.header?.strategy==="px"||s?.row?.strategy==="px";if(!er&&s&&f&&h&&s.nativeVar===c&&s.endMinWidth===d&&s.extraWidth===l&&(!g||Math.abs(s.clientWidth-u)<=1)){if(s.header)for(let b of a.headerGrids)rs(b,s.header);if(s.row)for(let b of a.rowGrids)rs(b,s.row);continue}let w=[...a.headerGrids,...a.rowGrids];og(w,d,l);let y=a.headerGrids.length>0?Fd(Lt.get(a.headerGrids[0])):s?.header??null,E=a.rowGrids.length>0?Fd(Lt.get(a.rowGrids[0])):s?.row??null;(y||E)&&at.set(i,{nativeVar:c,header:y,row:E,endMinWidth:d,extraWidth:l,clientWidth:u})}}finally{Hn=!1}}}function Hd(){if(typeof document>"u"||typeof window>"u")return;let e=document.querySelector("main");if(e&&(!rn&&typeof ResizeObserver=="function"&&(rn=new ResizeObserver(()=>{let t=Math.round(la?.clientWidth??0);Bn>=0&&Math.abs(t-Bn)<=1||(Bn=t,nn.clear(),at=new WeakMap,as(!0))})),rn&&la!==e&&(rn.disconnect(),Bn=Math.round(e.clientWidth??0),rn.observe(e),la=e),!Jt&&typeof MutationObserver=="function"&&(Jt=new MutationObserver(t=>{on||Hn||!t.some(n=>{let o=n.target;if(!o?.style)return!1;let i=Lt.get(o);if(i)return o.style.getPropertyValue("grid-template-columns")!==i.appliedTemplate;let a=at.get(o);return a?o.style.getPropertyValue("--grid-template-columns").trim()!==a.nativeVar:!1})||(on=requestAnimationFrame(()=>{on=0,nn.clear(),at=new WeakMap,er=!0;try{fa()}finally{er=!1}}))})),Jt)){let t=0;for(let r of Zt)r.isConnected||(t+=1);if(t>0){Jt.disconnect();for(let r of Array.from(Zt))r.isConnected?Jt.observe(r,{attributes:!0,attributeFilter:["style"]}):Zt.delete(r)}for(let r of e.querySelectorAll(ns))Zt.has(r)||(Jt.observe(r,{attributes:!0,attributeFilter:["style"]}),Zt.add(r));for(let r of da(e)){let o=ua(r,!0)?.parentElement;o&&!Zt.has(o)&&(Jt.observe(o,{attributes:!0,attributeFilter:["style"]}),Zt.add(o))}}}function as(e=!1){typeof requestAnimationFrame=="function"&&(e&&(er=!0,at=new WeakMap),Hd(),_r&&cancelAnimationFrame(_r),_r=requestAnimationFrame(()=>{_r=0;try{fa()}catch(t){console.error("Diaton: tracklist grid layout error:",t)}finally{er=!1}}))}function ig(){rn?.disconnect(),Jt?.disconnect(),Zt.clear(),_r&&typeof cancelAnimationFrame=="function"&&cancelAnimationFrame(_r),on&&typeof cancelAnimationFrame=="function"&&cancelAnimationFrame(on),_r=0,on=0,la=null,Bn=-1,at=new WeakMap}var me={isInsideSearchBarDropdown:os,getRowInsertionPoint:ua,getHeaderRows:da,getTrackRows:Zi,getAllHeaderRows:()=>da(),getAllTrackRows:()=>Zi(),syncRowGrid:ag,fitGridsNow:fa,scheduleFit:as,bindObservers:Hd,clearGroupCache:()=>{at=new WeakMap},clearSpecCache:()=>{nn.clear(),at=new WeakMap},cleanup:ig};var sg=550,cg=96,lg=5e3,dg="display:inline-flex;align-items:center;justify-content:center;min-width:110px;margin-right:14px;flex-shrink:0;z-index:10;",ug="display:inline-flex;align-items:center;justify-content:center;min-width:110px;margin-right:14px;flex-shrink:0;",ss=null,It=!1,pa=new WeakMap,sn=new Set,ma=new Set;Io(()=>{ma.clear()});function Ud(e){ss=e}function Wd(){It=!1,pa=new WeakMap,sn.clear(),ma.clear()}function zd(e=C.columnWidth){return It?Math.min(e,cg):e}var jd=()=>typeof window<"u"&&Number.isFinite(window.innerWidth)?window.innerWidth<sg:!1,fg=new Set(["bpm","key","tempo","tonalidad","tonart","tonalit\xE9","tom","\u30AD\u30FC","\u0442\u043E\u043D\u0430\u043B\u044C\u043D\u043E\u0441\u0442\u044C","\uD0A4"]);function qd(e=null){let t=me.getHeaderRows(e);if(t.length===0)return e&&pa.has(e)?pa.get(e):!1;let r=!1;for(let n of t){for(let o of n.querySelectorAll('[role="columnheader"]'))if(!o.closest(".crateHeaderCol")&&fg.has(o.textContent.trim().toLowerCase())){r=!0;break}if(r)break}return e&&pa.set(e,r),r}function pg(e=C){return!!(e.energy||e.danceability||e.acousticness||e.instrumentalness||e.liveness||e.loudness||e.speechiness||e.valence||e.timeSignature||e.popularity||e.year)}function Kd(e){return!!(e||C.key||C.camelot||pg(C))}function ha(e,t,{mixing:r=It}={}){return[e??"",t?.key??"",t?.mode??"",t?.tempo??"",t?.altKey??"",t?.altMode??"",t?.popularity??"",t?.release_date??"",t?.v??"",r?"mix":"",Vc()].join("|")}function mg(e,t){let r=e.lastElementChild;return r&&r!==t?r:null}function is(e=document){e.querySelectorAll(".crateHeaderCol, .crateCell").forEach(t=>{t.closest('[data-testid="recommended-track"]')||t.remove()})}function hg(e=document){e.querySelectorAll(".crateCell").forEach(t=>t.remove())}function ga(e,{persist:t=!0}={}){let r=Co(e);if(r==null)return null;C.columnWidth=r,t&&Tn();let n=zd(r);return document.querySelectorAll(".crateSeparateCol").forEach(o=>{o.style.width=o.style.minWidth=`${n}px`}),me.scheduleFit(!0),r}function gg(e){let t=e.querySelector(".crate-header-grip");if(!C.separateColumn){t?.remove();return}if(t)return;t=m("span","crate-header-grip"),t.setAttribute("role","separator"),t.setAttribute("aria-orientation","vertical"),t.setAttribute("aria-label","Resize Diaton column"),t.tabIndex=0;let r=!1,n=0,o=C.columnWidth,i=s=>{ga(s,{persist:!0}),document.dispatchEvent(new CustomEvent("crate-config-changed"))};t.addEventListener("pointerdown",s=>{s.button===0&&(s.preventDefault(),s.stopPropagation(),r=!0,n=s.clientX,o=C.columnWidth,t.classList.add("crate-header-grip--dragging"),t.setPointerCapture?.(s.pointerId))}),t.addEventListener("pointermove",s=>{if(!r)return;s.preventDefault();let c=Co(o+(s.clientX-n));ga(c,{persist:!1})});let a=s=>{r&&(r=!1,t.classList.remove("crate-header-grip--dragging"),t.releasePointerCapture?.(s.pointerId),i(C.columnWidth))};t.addEventListener("pointerup",a),t.addEventListener("pointercancel",a),t.addEventListener("click",s=>{s.preventDefault(),s.stopPropagation()}),t.addEventListener("dblclick",s=>{s.preventDefault(),s.stopPropagation(),i(je.columnWidth)}),t.addEventListener("keydown",s=>{s.key==="ArrowRight"?(s.preventDefault(),i(C.columnWidth+10)):s.key==="ArrowLeft"?(s.preventDefault(),i(C.columnWidth-10)):s.key==="Home"&&(s.preventDefault(),i(je.columnWidth))}),e.appendChild(t)}function Vd(e,t,r){let n=t.parentElement;if(!n)return;if(C.separateColumn){let i=t!==e&&t.parentElement===n?t:mg(n,e);e.classList.contains("crateSeparateCol")||(e.classList.add("crateSeparateCol"),e.style.cssText="");let s=r?"columnheader":"gridcell";e.getAttribute("role")!==s&&e.setAttribute("role",s);let c=`${zd(C.columnWidth)}px`;e.style.width!==c&&(e.style.width=c),e.style.minWidth!==c&&(e.style.minWidth=c),i&&(e.parentElement!==n||e.nextElementSibling!==i)&&n.insertBefore(e,i);return}e.classList.remove("crateSeparateCol"),e.removeAttribute("role");let o=r?ug:dg;e.style.cssText!==o&&(e.style.cssText=o),t.firstElementChild!==e&&t.insertBefore(e,t.firstChild)}function yg(e,t,r){let n=m("span",null,t),o=e.querySelector('[role="columnheader"] span');if(o){n.className=o.className;for(let{name:i,value:a}of Array.from(o.attributes))i!=="class"&&i!=="style"&&n.setAttribute(i,a)}else n.className="encore-text encore-text-body-small",n.style.color="var(--spice-subtext, #b3b3b3)",n.style.fontSize="12px",n.style.fontWeight="400";return r&&n.classList.add(r),n}function bg(e,{syncGrid:t=!0}={}){let r=me.getRowInsertionPoint(e,!0);if(!r)return;r.classList.add("diaton-end-cell");let n=e.querySelector(".crateHeaderCol");n||(n=m("div","crateHeaderCol"),n.appendChild(yg(e,"Diaton","crateheader"))),gg(n),Vd(n,r,!0),t&&me.syncRowGrid(e,!0)}function cs(e,{syncGrid:t=!0}={}){let r=me.getRowInsertionPoint(e,!1);if(!r)return null;r.classList.add("diaton-end-cell");let n=e.querySelector(".crateCell");return n||(n=m("div","crateCell")),Vd(n,r,!1),t&&me.syncRowGrid(e,!1),n}function wg(e,t,{trackUri:r=""}={}){let n=!!r&&!sn.has(r);if(n){if(sn.size>=lg){let s=sn.values().next().value;s!==void 0&&sn.delete(s)}sn.add(r)}let o=m("div",n?"crate-info crate-animate":"crate-info"),i=m("div","crate-top");if(C.key||C.camelot){let s=ye(e.key,e.mode),c=ht(e.key,e.mode,{showKey:C.key,showCamelot:C.camelot}),l=Jr(),d=!!(!l.matchNowPlaying&&s&&l.code===s),p=!!s&&Xr(e),u=s?`${Pe(e.key,e.mode)} (${s})`:void 0,f=gr(C.camelot&&s?s:"",c,{interactive:!!s,pressed:d,camelot:s||"",tempo:e.tempo,source:e.source||e.keySource||"audio-features",uri:r,uncertain:p,ariaLabel:p?`${u}, ${Zo}`:u});i.appendChild(f)}if(t){let s=qe(e.tempo);if(s){let c=m("span","crate-bpm");c.appendChild(m("span","crate-bpm__value",s.replace(/ BPM$/,""))),s.endsWith(" BPM")&&c.appendChild(m("span","crate-bpm__unit"," BPM")),i.appendChild(c)}}i.childElementCount>0&&o.appendChild(i);let a=qr(e,C);if(a.length>0){let s=m("div","crate-meta");a.forEach((c,l)=>{s.appendChild(m("span","crate-meta__item",c)),l<a.length-1&&s.appendChild(m("span","crate-meta__sep","\xB7"))}),o.appendChild(s)}return o}function Un(e,t=!1,{syncGrid:r=!0,mixing:n,trackUri:o}={}){if(!e||me.isInsideSearchBarDropdown(e))return;if(t||(t=e.closest?.('[data-testid="recommended-track"]')!==null),!t&&!C.playlist){e.querySelector?.(".crateCell")?.remove();return}if(t&&!C.recommendations){e.querySelector?.(".crateCell")?.remove();return}let i;if(typeof n=="boolean")i=n;else{let f=t?null:e.closest?.(Gd)??null;i=!t&&C.hideWithMixing&&qd(f)}It=i;let a=C.bpm&&!i;if(!Kd(a)){e.querySelector?.(".crateCell")?.remove();return}let s=e.querySelector?.(".crate-info")!==null,c=o!==void 0?o:Yo(e),l=Uo(c)?null:be(c);if(!c||!l){e.dataset.crateSkip=c||"non-track",s&&e.querySelector?.(".crate-info")?.remove(),delete e.dataset.crateUri,delete e.dataset.crateVer,delete e.dataset.crateQueued,e.classList?.remove?.("crate-dimmed");return}if(delete e.dataset.crateSkip,!t&&jd())return;e.dataset.crateUri=c;let d=cs(e,{syncGrid:r}),p=le[l];if(!p){s&&e.querySelector?.(".crate-info")?.remove(),Ut(l)?(e.dataset.crateVer="miss",delete e.dataset.crateQueued):(e.dataset.crateQueued=l,ss?.(l,e)),r&&me.scheduleFit();return}delete e.dataset.crateQueued,!pr(p)&&!ma.has(l)&&(ma.add(l),ss?.(l,e));let u=ha(l,p,{mixing:i});if(s&&e.dataset.crateVer===u){r&&me.scheduleFit();return}e.dataset.crateVer=u,d&&(d.textContent="",d.appendChild(wg(p,a,{trackUri:c}))),wd(e),r&&me.scheduleFit()}var Gd=["main .main-trackList-indexable",'main [data-testid="playlist-tracklist"]','main [data-testid="track-list"]','main [role="grid"]'].join(", ");function Yd(){let e=[...document.querySelectorAll(Gd)].filter(t=>!me.isInsideSearchBarDropdown(t));return e.filter(t=>!e.some(r=>r!==t&&r.contains(t)))}function Xd(e,t){if(!e)return;if(!C.playlist){is(e),me.scheduleFit(!0);return}if(jd()){is(e),me.scheduleFit(!0);return}It=C.hideWithMixing&&qd(e);let r=C.bpm&&!It;if(!Kd(r)){is(e),me.scheduleFit(!0);return}let n=me.getHeaderRows(e);for(let a of n)bg(a,{syncGrid:!1});let o=Jr();(o.code||o.matchNowPlaying||e.querySelector('.crate-dimmed, .crateHeaderCol[data-filter-active="true"]'))&&na();let i=[];for(let a of me.getTrackRows(e)){let s=a.closest('[data-testid="recommended-track"]')!==null;if(s&&!C.recommendations)continue;let c=a.querySelector(".crateCell")!==null,l=a.querySelector(".crate-info")!==null,d=Yo(a),p=be(d);if(p)a.dataset.crateSkip&&delete a.dataset.crateSkip;else if(a.dataset.crateSkip===(d||"non-track"))continue;let u=p?le[p]:null;if(c&&l&&p&&u&&a.dataset.crateUri===d&&a.dataset.crateVer===ha(p,u,{mixing:It})){i.push(a);continue}if(p&&u){Un(a,s,{syncGrid:!1,mixing:It,trackUri:d}),i.push(a);continue}if(p&&(cs(a,{syncGrid:!1}),i.push(a)),!l&&p&&(a.dataset.crateQueued===p&&!le[p]||a.dataset.crateVer==="miss"&&Ut(p)))continue;let f=be(a.dataset.crateUri),h=l&&(d&&d!==a.dataset.crateUri||f&&le[f]&&a.dataset.crateVer!==ha(f,le[f],{mixing:It}));(!a.classList.contains("crate-observed")||!l||h)&&(a.classList.add("crate-observed"),t.observe(a))}for(let a of n)me.syncRowGrid(a,!0);for(let a of i)me.syncRowGrid(a,!1)}function Qd(e,t){if(!e)return;if(!C.recommendations){hg(e);return}let r=[],n=e.querySelectorAll('[data-testid="tracklist-row"], .main-trackList-trackListRow, [role="row"]');for(let o of n){if(o.querySelector('[role="columnheader"]'))continue;let i=o.querySelector(".crateCell")!==null,a=o.querySelector(".crate-info")!==null,s=Yo(o),c=be(s);if(!c&&o.dataset.crateSkip===(s||"non-track"))continue;let l=c?le[c]:null;if(i&&a&&c&&l&&o.dataset.crateUri===s&&o.dataset.crateVer===ha(c,l,{mixing:!1})){r.push(o);continue}if(c&&l){Un(o,!0,{syncGrid:!1,mixing:!1,trackUri:s}),r.push(o);continue}c&&(cs(o,{syncGrid:!1}),r.push(o)),!(!a&&c&&o.dataset.crateQueued===c&&!le[c])&&(!a&&c&&o.dataset.crateVer==="miss"&&Ut(c)||(!o.classList.contains("crate-observed")||!a)&&(o.classList.add("crate-observed"),t.observe(o)))}for(let o of r)me.syncRowGrid(o,!1)}function ya(){Tn(),document.dispatchEvent(new CustomEvent("crate-config-changed"))}function it(e,t){let r=m("div","crate-row"),n=m("div","crate-row__text");n.appendChild(m("div","crate-row__label",e)),t&&n.appendChild(m("div","crate-row__hint",t));let o=m("div","crate-row__control");return r.append(n,o),{row:r,control:o}}function cn(e){return m("h3","crate-section",e)}function Ae(e,t,r,n){let{row:o,control:i}=it(e,t),a=m("button","crate-switch");return a.type="button",a.setAttribute("role","switch"),a.setAttribute("aria-checked",String(!!C[r])),a.setAttribute("aria-label",e),a.addEventListener("click",()=>{let s=a.getAttribute("aria-checked")!=="true";a.setAttribute("aria-checked",String(s)),C[r]=s,ya(),n?.(s)}),i.appendChild(a),o}function ls(e,t,r,n,o){let{row:i,control:a}=it(e,t),s=m("div","crate-segmented");s.setAttribute("role","radiogroup"),s.setAttribute("aria-label",e);let c=[],l=(d,p=!1)=>{let u=n[d];u&&(C[r]=u.value,c.forEach((f,h)=>{let g=h===d;f.setAttribute("aria-checked",String(g)),f.tabIndex=g?0:-1}),p&&c[d].focus(),ya(),o?.(u.value))};return n.forEach((d,p)=>{let u=C[r]===d.value,f=m("button","crate-segmented__item",d.label);f.type="button",f.setAttribute("role","radio"),f.setAttribute("aria-checked",String(u)),f.tabIndex=u?0:-1,f.addEventListener("click",()=>l(p)),f.addEventListener("keydown",h=>{h.key==="ArrowRight"||h.key==="ArrowDown"?(h.preventDefault(),l((p+1)%n.length,!0)):(h.key==="ArrowLeft"||h.key==="ArrowUp")&&(h.preventDefault(),l((p-1+n.length)%n.length,!0))}),c.push(f),s.appendChild(f)}),!c.some(d=>d.tabIndex===0)&&c[0]&&(c[0].tabIndex=0),a.appendChild(s),i}function Zd(e,t,r,n,o){let i=d=>n.find(u=>u.value===d)?.hint||t,{row:a,control:s}=it(e,i(C[r])),c=a.querySelector(".crate-row__hint"),l=m("select","crate-field crate-select");l.setAttribute("aria-label",e);for(let d of n){let p=m("option","",d.label);p.value=d.value,C[r]===d.value&&(p.selected=!0),l.appendChild(p)}return l.addEventListener("change",()=>{C[r]=l.value,c&&(c.textContent=i(l.value)),ya(),o?.(l.value)}),s.appendChild(l),a}function Jd(){let{row:e,control:t}=it("Column width",`Width of the Diaton column, ${So}\u2013${Ao} px.`),r=m("input","crate-field");r.type="number",r.min=String(So),r.max=String(Ao),r.step="1",r.value=String(C.columnWidth),r.setAttribute("aria-label","Column width"),r.style.width="var(--crate-field-w-sm)",r.style.textAlign="right";let n=()=>{let o=ga(r.value,{persist:!0});o!=null?(r.value=String(o),document.dispatchEvent(new CustomEvent("crate-config-changed"))):r.value=String(C.columnWidth)};return r.addEventListener("change",n),r.addEventListener("keydown",o=>{o.key==="Enter"&&n()}),t.appendChild(r),e}function ds(e,t,r,{password:n=!1,placeholder:o="",onChange:i}={}){let{row:a,control:s}=it(e,t),c=m("input","crate-field");return c.type=n?"password":"text",c.placeholder=o,c.value=C[r]??"",c.setAttribute("aria-label",e),c.style.width="var(--crate-field-w)",c.addEventListener("change",()=>{C[r]=n?c.value.trim():c.value.trim().replace(/\/+$/,""),ya(),i?.(C[r])}),s.appendChild(c),a}function eu(e,t,r,n){let{row:o,control:i}=it(e,t),a=m("button","crate-btn",r);return a.type="button",a.addEventListener("click",()=>n(a)),i.appendChild(a),o}function ln(e,t){let r=m("a","crate-btn crate-btn--ghost",e);return r.href=t,r.target="_blank",r.rel="noopener noreferrer",r}function dn(e){let t=m("div","crate-setup__command"),r=m("code","crate-code",e),n=m("button","crate-btn crate-btn--ghost","Copy");return n.type="button",n.setAttribute("aria-label",`Copy ${e}`),n.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(e),n.textContent="Copied"}catch{n.textContent="Select and copy"}}),t.append(r,n),t}var vg="http://127.0.0.1:8787",ou="https://github.com/akarm13/diaton/blob/main/docs/HELPER.md",au="https://github.com/akarm13/diaton/blob/main/docs/BRIDGE.md#updating",iu=`git+https://github.com/akarm13/diaton@v${ot}#subdirectory=helper`,su=`uv tool install --python 3.13 "${iu}"`,us=`uv tool install --reinstall --python 3.13 "${iu}"`,fs="diaton-helper setup",cu="diaton-helper restart",xg="1.2.0",lu="https://docs.astral.sh/uv/getting-started/installation/",du="https://ffmpeg.org/download.html",_g=2e3,kg=900*1e3,Sg=600*1e3,Ag=1200*1e3,un=15e3,Cg=600*1e3,Eg=8e3,Tg=3,uu=new Set(["localhost","127.0.0.1","::1","[::1]"]),Mg=/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;function tu(e){if(typeof e!="string")return null;let t=/^v?(\d{1,6})(?:\.(\d{1,6}))?(?:\.(\d{1,6}))?(?:[-+][0-9A-Za-z.+-]*|\.[A-Za-z][0-9A-Za-z.+-]*)?$/.exec(e.trim());return t?[Number(t[1]),Number(t[2]??0),Number(t[3]??0)]:null}function ps(e,t){let r=tu(e),n=tu(t);if(!r||!n)return null;for(let o=0;o<3;o+=1)if(r[o]!==n[o])return r[o]-n[o];return 0}function fu(e,t=xg){let r=ps(e,t),n=typeof e=="string"?e.trim():"";return r===null?{state:"unknown",ok:!1,installed:null,reported:n,needed:t}:{state:r<0?"outdated":"current",ok:r>=0,installed:n.replace(/^v/,""),reported:n,needed:t}}function ms(e,{local:t=!0,short:r=!1}={}){let n=e?.state?e:fu(e);if(n.ok)return"";let o=t?"helper":"bridge",i=t?"To update it: Diaton settings \u2192 Downloads.":'To update it, see "Updating" in docs/BRIDGE.md.';if(r){let s=n.state==="unknown"?`its version could not be read; Diaton needs ${n.needed}`:`${n.installed}; Diaton needs ${n.needed}`;return`The download ${o} is out of date (${s}). Downloads still work. ${i}`}return`${n.state==="unknown"?`The ${o}'s version could not be read, so Diaton is treating it as older than the ${n.needed} it needs.`:`The ${o} is version ${n.installed}; this version of Diaton needs ${n.needed} or newer.`} Downloads still work, but fixes in this version of Diaton need the newer ${o}.`}function yt(e=C.endpoint){return String(e||"").trim().replace(/\/+$/,"")||vg}function bt(e=C.endpoint){try{return uu.has(new URL(yt(e)).hostname.toLowerCase())}catch{return!1}}function ba(e=C.endpoint){return bt(e)?"the helper":"the bridge"}function pu(e=C.endpoint){return bt(e)?"The helper":"The bridge"}function kr(e){return`${pu()} replied ${e}`}function Dt({endpoint:e=C.endpoint,token:t=C.token,json:r=!0}={}){let n={},o=!String(e||"").trim(),i=String(t||"").trim();return i&&!o&&(n.Authorization=`Bearer ${i}`),r&&(n["Content-Type"]="application/json"),n}function ru(e){let t=Math.round(e/6e4);return`${t} minute${t===1?"":"s"}`}function Lg(e,t){return new Promise((r,n)=>{if(t?.aborted){n(t.reason??new DOMException("Aborted","AbortError"));return}let o=setTimeout(()=>{t&&t.removeEventListener("abort",i),r()},e),i=()=>{clearTimeout(o),n(t.reason??new DOMException("Aborted","AbortError"))};t&&t.addEventListener("abort",i,{once:!0})})}function Ig(e,t){return t?.aborted||!e?!1:e.status!=null?e.status>=500||e.status===408||e.status===429:!0}function hs(e){let t=String(e||"").trim();if(!t)return!1;try{let r=new URL(t);return!(r.protocol==="https:"||r.protocol==="http:"&&uu.has(r.hostname.toLowerCase()))}catch{return!0}}function mu(e){let t=String(e||"").split(":")[2];if(!t)throw new Error(`Invalid Spotify track URI: ${e}`);return`https://open.spotify.com/track/${t}`}function gs(e){return`https://tidal.com/track/${e}`}function nu(e,t="flac"){let r=String(e||"").split(/[\\/]/).pop(),n=String(r||"").replace(/[\x00-\x1f\x7f]/g,"").replace(/[<>:"/\\|?*]/g,"_").replace(/\.\.+/g,".").replace(/^[\s.]+|[\s.]+$/g,"").replace(/\s+/g," ");return n||(n=`download.${t}`),Mg.test(n)&&(n=`_${n}`),n}async function hu(e,{metadata:t,format:r,signal:n}={}){let o={url:e};t&&typeof t=="object"&&(o.metadata=t);let i=r??C.downloadFormat;i&&(o.format=i);let{signal:a,cleanup:s}=ze(n,un);try{let c=await fetch(`${yt()}/jobs`,{method:"POST",headers:Dt(),body:JSON.stringify(o),signal:a}),l=await c.json().catch(()=>({}));if(!c.ok){let d=new Error(l.error||kr(c.status));throw d.status=c.status,d}return l}finally{s()}}async function Dg(e,{signal:t}={}){let{signal:r,cleanup:n}=ze(t,un);try{let o=await fetch(`${yt()}/jobs/${encodeURIComponent(e)}`,{headers:Dt(),signal:r}),i=await o.json().catch(()=>({}));if(o.status===404){let a=new Error(`${ba()} forgot this job (restarted?)`);throw a.status=404,a}if(!o.ok){let a=new Error(i.error||kr(o.status));throw a.status=o.status,a}return i}finally{n()}}async function gu(e,{onUpdate:t,signal:r,pollIntervalMs:n=_g,timeoutMs:o=Ag,queuedTimeoutMs:i=kg,runningTimeoutMs:a=Sg,maxTransientErrors:s=Tg}={}){let c=Date.now(),l=c,d=null,p=null,u=0;for(;;){if(r?.aborted)throw r.reason??new DOMException("Aborted","AbortError");try{let w=await Dg(e,{signal:r});u=0;let y=`${w.status}@${w.updated??""}`;if(y!==d&&(d=y,l=Date.now()),w.status!==p&&(p=w.status,t&&t(w)),w.status!=="queued"&&w.status!=="running")return w}catch(w){if(!Ig(w,r)||(u+=1,u>s))throw w}let f=Date.now();if(f-c>=o)throw new Error(`still not finished after ${ru(o)}; check ${ba()}`);let h=p==="running",g=h?a:i;if(f-l>=g)throw new Error(`still ${h?"downloading":"queued"} after ${ru(g)}; check ${ba()}`);await Lg(n,r)}}async function yu(e,{signal:t}={}){let{signal:r,cleanup:n}=ze(t,un);try{let o=await fetch(`${yt()}/jobs/${encodeURIComponent(e)}/retry`,{method:"POST",headers:Dt(),signal:r}),i=await o.json().catch(()=>({}));if(!o.ok){let a=new Error(i.error||kr(o.status));throw a.status=o.status,a}return i}finally{n()}}async function Wn(e,{deleteFile:t=!1,signal:r}={}){let n=t?"?delete_file=1":"",{signal:o,cleanup:i}=ze(r,un);try{let a=await fetch(`${yt()}/jobs/${encodeURIComponent(e)}${n}`,{method:"DELETE",headers:Dt(),signal:o}),s=await a.json().catch(()=>({}));if(!a.ok){let c=new Error(s.error||kr(a.status));throw c.status=a.status,c}return s}finally{i()}}async function Rg({endpoint:e=C.endpoint,token:t=C.token,signal:r,timeoutMs:n=Eg}={}){let o=yt(e),i=String(t||"").trim();if(!bt(o)&&!i)return{ok:!1,error:"A remote bridge needs its token.",payload:null};let{signal:a,cleanup:s}=ze(r,n);try{let c=await fetch(`${o}/health`,{headers:Dt({endpoint:e,token:i,json:!1}),signal:a}),l=await c.json().catch(()=>({}));return!c.ok||!l.ok?{ok:!1,status:c.status,error:`Bridge replied ${c.status}: ${l.error||"no detail"}`,payload:l}:("music_py_exists"in l||"tiddl_available"in l)&&!(l.music_py_exists||l.tiddl_available)?{ok:!1,status:c.status,error:"Bridge is reachable, but neither music.py nor tiddl is available on the host.",payload:l}:{ok:!0,status:c.status,insecure:hs(o),payload:l}}catch(c){return{ok:!1,error:c?.name==="AbortError"||c?.name==="TimeoutError"?`${pu(o)} did not answer in time.`:`Could not reach ${ba(o)}: ${c.message}`,payload:null}}finally{s()}}function Rt(e){let t=tt[e?.format]?.ext??"flac",r=String(e?.file||"").split(/[\\/]/).pop();if(r)return nu(r,t);let n=e?.track?.title||"download";return nu(`${n}.${t}`,t)}async function ys({signal:e,limit:t}={}){let{signal:r,cleanup:n}=ze(e,un);try{let o=t?`jobs?limit=${encodeURIComponent(t)}`:"",i=await fetch(`${yt()}/${o}`,{headers:Dt(),signal:r});if(!i.ok)throw new Error(kr(i.status));return(await i.json()).jobs??[]}finally{n()}}var Pg=new Set(["downloaded","exists"]);async function bu({signal:e}={}){let t=new Map;if(!bt())return t;let r=[];try{r=await ys({signal:e,limit:1e3})}catch{return t}for(let n of r){if(!n?.saved_locally||!n.file||!Pg.has(n.status))continue;let o=/\/track\/([A-Za-z0-9]+)/.exec(String(n.url||""))?.[1];o&&!t.has(o)&&t.set(o,String(n.file))}return t}function wa(e){let t=e?.download_url;if(typeof t!="string")return null;try{let{protocol:r}=new URL(t);return r==="http:"||r==="https:"?t:null}catch{return null}}async function wu(e,{signal:t}={}){let{signal:r,cleanup:n}=ze(t,Cg);try{let o=await fetch(`${yt()}/files/${encodeURIComponent(e.id)}`,{headers:Dt({json:!1}),signal:r});if(!o.ok){let i=await o.json().catch(()=>({}));throw new Error(i.error||kr(o.status))}return{blob:await o.blob(),name:Rt(e)}}finally{n()}}var vu=null;function xu(){return vu}async function zn({format:e=C.downloadFormat,check:t=Rg}={}){let r=bt(),n=await t(),o=n.payload||{},i=!!(n.payload&&n.payload.ok),a=[{id:"helper",ok:i,label:r?"Download helper running":"Bridge reachable",detail:i?`Version ${o.version||"unknown"}`:n.error||""}],s=i?fu(o.version):null;if(i&&(vu={version:s.installed,kind:r?"helper":"bridge"}),s&&!s.ok&&a.push({id:"version",ok:!1,advisory:!0,label:r?"Helper up to date":"Bridge up to date",detail:ms(s,{local:r})}),i){a.push({id:"tiddl",ok:!!(o.tiddl_available||o.music_py_exists),label:"tiddl installed"}),a.push({id:"tidal",ok:o.tidal_signed_in!==!1,label:"Signed in to Tidal"});let l=tt[e];l?.needsFfmpeg&&a.push({id:"ffmpeg",ok:!!o.ffmpeg_available,label:`ffmpeg for ${l.shortLabel}`})}let c=a.every(l=>l.ok||l.advisory);return{local:r,reachable:i,ready:c,steps:a,version:s,outdated:!!(s&&!s.ok),folder:o.download_root||null,savesLocally:r||o.mode==="local",payload:o,error:n.ok?null:n.error}}async function _u({signal:e}={}){let{signal:t,cleanup:r}=ze(e,3e4);try{let n=await fetch(`${yt()}/auth/login`,{method:"POST",headers:Dt(),signal:t}),o=await n.json().catch(()=>({}));if(!n.ok)throw new Error(o.error||kr(n.status));return o}finally{r()}}async function ku(e,{signal:t}={}){let{signal:r,cleanup:n}=ze(t,un);try{return(await fetch(`${yt()}/jobs/${encodeURIComponent(e)}/reveal`,{method:"POST",headers:Dt(),signal:r})).ok}finally{n()}}var vs=(e,t)=>t.some(r=>e instanceof r),Su,Au;function Ng(){return Su||(Su=[IDBIndex,IDBObjectStore,IDBCursor,IDBDatabase,IDBTransaction])}function Og(){return Au||(Au=["advance","continue","continuePrimaryKey"].map(e=>IDBCursor.prototype[e]))}var xs=new WeakMap,bs=new WeakMap,va=new WeakMap;function $g(e){let t=new Promise((r,n)=>{let o=()=>{e.removeEventListener("success",i),e.removeEventListener("error",a)},i=()=>{r(Sr(e.result)),o()},a=()=>{n(e.error),o()};e.addEventListener("success",i),e.addEventListener("error",a)});return va.set(t,e),t}function Fg(e){if(xs.has(e))return;let t=new Promise((r,n)=>{let o=()=>{e.removeEventListener("complete",i),e.removeEventListener("error",a),e.removeEventListener("abort",a)},i=()=>{r(),o()},a=()=>{n(e.error||new DOMException("AbortError","AbortError")),o()};e.addEventListener("complete",i),e.addEventListener("error",a),e.addEventListener("abort",a)});xs.set(e,t)}var _s={get(e,t,r){if(e instanceof IDBTransaction){if(t==="done")return xs.get(e);if(t==="store")return r.objectStoreNames[1]?void 0:r.objectStore(r.objectStoreNames[0])}return Sr(e[t])},set(e,t,r){return e[t]=r,!0},has(e,t){return e instanceof IDBTransaction&&(t==="done"||t==="store")?!0:t in e}};function Mu(e){_s=e(_s)}function Bg(e){return Og().includes(e)?function(...t){return e.apply(ks(this),t),Sr(this.request)}:function(...t){return Sr(e.apply(ks(this),t))}}function Hg(e){return typeof e=="function"?Bg(e):(e instanceof IDBTransaction&&Fg(e),vs(e,Ng())?new Proxy(e,_s):e)}function Sr(e){if(e instanceof IDBRequest)return $g(e);if(bs.has(e))return bs.get(e);let t=Hg(e);return Object.is(t,e)||(bs.set(e,t),va.set(t,e)),t}var ks=e=>va.get(e);function Lu(e,t,{blocked:r,upgrade:n,blocking:o,terminated:i}={}){let a=indexedDB.open(e,t),s=Sr(a);return n&&a.addEventListener("upgradeneeded",c=>{n(Sr(a.result),c.oldVersion,c.newVersion,Sr(a.transaction),c)}),r&&a.addEventListener("blocked",c=>r(c.oldVersion,c.newVersion,c)),s.then(c=>{i&&c.addEventListener("close",()=>i()),o&&c.addEventListener("versionchange",l=>o(l.oldVersion,l.newVersion,l))}).catch(()=>{}),s}var Ug=["get","getKey","getAll","getAllKeys","count"],Wg=["put","add","delete","clear"],ws={};function Cu(e,t){if(!(e instanceof IDBDatabase&&!(t in e)&&typeof t=="string"))return;if(ws[t])return ws[t];let r=t.replace(/FromIndex$/,""),n=t!==r,o=Wg.includes(r);if(!(r in(n?IDBIndex:IDBObjectStore).prototype)||!(o||Ug.includes(r)))return;let i=async function(a,...s){let c=this.transaction(a,o?"readwrite":"readonly"),l=c.store;return n&&(l=l.index(s.shift())),(await Promise.all([l[r](...s),o&&c.done]))[0]};return ws[t]=i}Mu(e=>({...e,get:(t,r,n)=>Cu(t,r)||e.get(t,r,n),has:(t,r)=>!!Cu(t,r)||e.has(t,r)}));var zg=["advance","continue","continuePrimaryKey"],Eu={},Ss=new WeakMap,Iu=new WeakMap,jg={get(e,t){if(!zg.includes(t))return e[t];let r=Eu[t];return r||(r=Eu[t]=function(...n){Ss.set(this,Iu.get(this)[t](...n))}),r}};async function*qg(...e){let t=this;if(t instanceof IDBCursor||(t=await t.openCursor(...e)),!t)return;t=t;let r=new Proxy(t,jg);for(Iu.set(r,t),va.set(r,ks(t));t;)yield r,t=await(Ss.get(r)||t.continue()),Ss.delete(r)}function Tu(e,t){return t===Symbol.asyncIterator&&vs(e,[IDBIndex,IDBObjectStore,IDBCursor])||t==="iterate"&&vs(e,[IDBIndex,IDBObjectStore])}Mu(e=>({...e,get(t,r,n){return Tu(t,r)?qg:e.get(t,r,n)},has(t,r){return Tu(t,r)||e.has(t,r)}}));var Kg="crate-downloads",jn="handles",As="folder";function Du(){return typeof window<"u"&&typeof window.showDirectoryPicker=="function"}function Cs(){return Lu(Kg,1,{upgrade(e){e.objectStoreNames.contains(jn)||e.createObjectStore(jn)}})}async function Ru(){let e=await window.showDirectoryPicker({mode:"readwrite",id:"crate-downloads"}),t=await Cs();try{await t.put(jn,e,As)}finally{t.close()}return e}async function qn(){try{let e=await Cs();try{return await e.get(jn,As)??null}finally{e.close()}}catch{return null}}async function Pu(){try{let e=await Cs();try{await e.delete(jn,As)}finally{e.close()}}catch{}}async function Es(e){if(!e||typeof e.queryPermission!="function")return"stale";try{let t=await e.queryPermission({mode:"readwrite"});return t==="granted"||t==="prompt"||t==="denied"?t:"stale"}catch{return"stale"}}async function Ar(e,{request:t=!1}={}){if(!e)return!1;let r={mode:"readwrite"};try{return await e.queryPermission?.(r)==="granted"?!0:t?await e.requestPermission?.(r)==="granted":!1}catch{return!1}}async function Nu(e,t){if(!e||!t||typeof e.getFileHandle!="function")return!1;try{return await e.getFileHandle(t,{create:!1}),!0}catch{return!1}}async function Ou(e,t,r){let o=await(await e.getFileHandle(t,{create:!0})).createWritable();try{await o.write(r),await o.close()}catch(i){throw await o.abort?.().catch(()=>{}),i}}async function Gg(e){if(!e)return"none";if(typeof Es=="function")try{return await Es(e)}catch{return"prompt"}return await Ar(e,{request:!1})?"granted":"prompt"}async function xa(e){if(e.textContent="",!Bt()){e.appendChild(m("p","crate-row__hint","Add the bridge token to see downloads."));return}e.appendChild(m("p","crate-row__hint","Loading\u2026"));let t;try{t=await ys()}catch(r){e.textContent="",e.appendChild(m("p","crate-row__hint crate-status--err",`Could not list downloads: ${r.message}`));return}if(e.textContent="",t.length===0){e.appendChild(m("p","crate-row__hint","Nothing downloaded yet."));return}for(let r of t.slice(0,8)){let n=m("div","crate-download"),o=m("span","crate-download__name",Rt(r));o.title=r.file||o.textContent,n.appendChild(o);let i=m("span","crate-download__status",r.status);r.status==="failed"||r.status==="error"?i.classList.add("crate-status--err"):(r.status==="downloaded"||r.status==="exists")&&i.classList.add("crate-status--ok"),n.appendChild(i);let a=m("div","crate-download__actions");if(r.saved_locally&&r.file){let c=m("button","crate-btn","Show");c.type="button",c.setAttribute("aria-label",`Show ${Rt(r)} in its folder`),c.addEventListener("click",()=>{ku(r.id).catch(()=>{})}),a.appendChild(c)}let s=wa(r);if(s){let c=m("button","crate-btn","Copy link");c.type="button",c.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(s),c.textContent="Copied"}catch{c.textContent="Copy failed"}}),a.appendChild(c)}if(r.status==="failed"||r.status==="error"){let c=m("button","crate-btn","Retry");c.type="button",c.addEventListener("click",async()=>{c.disabled=!0,c.textContent="Retrying\u2026";try{await yu(r.id),await xa(e)}catch(l){c.disabled=!1,c.textContent="Retry",Spicetify?.showNotification?.(`Retry failed: ${l.message}`,!0)}}),a.appendChild(c)}if(r.id){let c=m("button","crate-btn crate-btn--ghost","Delete");c.type="button",c.setAttribute("aria-label",`Delete job ${Rt(r)}`),c.addEventListener("click",async()=>{c.disabled=!0;try{await Wn(r.id),await xa(e)}catch(l){c.disabled=!1,Spicetify?.showNotification?.(`Delete failed: ${l.message}`,!0)}}),a.appendChild(c)}n.appendChild(a),e.appendChild(n)}}function Yg(){let{row:e,control:t}=it("Downloads folder","Where finished files are written. Left empty, they go to the browser instead."),r=m("span","crate-row__hint"),n=m("span","crate-row__hint"),o=m("button","crate-btn","Grant");o.type="button",o.hidden=!0;let i=m("button","crate-btn","Choose");i.type="button";let a=m("button","crate-btn crate-btn--ghost","Clear");a.type="button";let s=null,c=async()=>{if(!Du()){r.textContent="Not supported by this client",n.textContent="",i.disabled=!0,o.hidden=!0,a.hidden=!0;return}if(s=await qn(),i.textContent=s?"Change":"Choose",a.hidden=!s,!s){r.textContent="Browser downloads",n.textContent="",n.className="crate-row__hint",o.hidden=!0;return}r.textContent=s.name,await Gg(s)==="granted"?(n.textContent="Granted",n.className="crate-row__hint crate-status--ok",o.hidden=!0):(n.textContent="Needs access",n.className="crate-row__hint crate-status--warn",o.hidden=!1)};return o.addEventListener("click",async()=>{if(s)try{await Ar(s,{request:!0}),await c()}catch(l){l?.name!=="AbortError"&&(r.textContent=l.message)}}),i.addEventListener("click",async()=>{try{let l=await Ru();await Ar(l,{request:!0}),await c()}catch(l){l?.name!=="AbortError"&&(r.textContent=l.message)}}),a.addEventListener("click",async()=>{await Pu(),await c()}),t.append(r,n,o,i,a),c(),e}function Xg(e,t){let r=m("div",`crate-setup__step${e.ok?" crate-setup__step--ok":""}`),n=m("div","crate-setup__head"),o=m("span","crate-setup__mark",e.ok?"\u2713":"\u2022");o.setAttribute("aria-hidden","true"),n.append(o,m("span","crate-setup__label",e.label));let i=e.ok?"done":e.advisory?"update available":"to do";return n.setAttribute("aria-label",`${e.label}: ${i}`),r.appendChild(n),!e.ok&&t&&r.appendChild(t),r}function Qg(){let e=m("div","crate-setup__body");return e.append(m("p","crate-row__hint","Spotify cannot run programs, so downloads go through a small helper on this computer. It needs uv, the Python tool installer."),m("p","crate-setup__n","1. Install uv"),ln("Get uv",lu),m("p","crate-setup__n","2. Install the helper"),dn(su),m("p","crate-setup__n","3. Sign in to Tidal and start it at login"),dn(fs)),e}function Zg(e,{intervalMs:t=3e3,timeoutMs:r=300*1e3,container:n=null}={}){let o=Date.now(),i=async()=>{if(n&&!n.isConnected)return;let a=await zn().catch(()=>null);if(n&&!n.isConnected)return;if(a?.steps.find(c=>c.id==="tidal")?.ok){e();return}Date.now()-o<r&&setTimeout(i,t)};setTimeout(i,t)}function Jg(e,t){let r=m("div","crate-setup__body"),n=m("p","crate-row__hint","Opens Tidal in your browser to approve this helper."),o=m("button","crate-btn","Sign in to Tidal");return o.type="button",o.addEventListener("click",async()=>{o.disabled=!0;try{let i=await _u();if(i.status==="signed_in"){e();return}n.textContent="Approve the sign-in in your browser. This updates on its own.";let a=ln("Open the Tidal page",i.url);n.after(a),window.open?.(i.url,"_blank","noopener"),Zg(e,{container:t})}catch(i){n.textContent=`Could not start the sign-in: ${i.message}`,n.classList.add("crate-status--err"),o.disabled=!1}}),r.append(n,o),r}function ey(e,t){let r=m("div","crate-setup__body");return r.appendChild(m("p","crate-row__hint",e.detail)),t.local?(r.append(m("p","crate-setup__n","1. Install the matching helper"),dn(us),m("p","crate-setup__n","2. Restart it, so the new version is the one running"),dn(cu),m("p","crate-row__hint","On Windows, or if you start the helper yourself, stop it and start it again instead (on Windows, signing out and back in does that). Then choose Check again.")),r):(r.append(m("p","crate-row__hint","Update it on the machine it runs on, then restart it."),ln("How to update the bridge",au)),r)}function ty(e,t,r,n){if(e.id==="helper")return t.local?Qg():m("p","crate-row__hint crate-status--err",e.detail||"No answer.");if(e.id==="version")return ey(e,t);if(e.id==="tiddl"){let o=m("div","crate-setup__body");return o.append(m("p","crate-row__hint","tiddl comes with the helper. Reinstall it:"),dn(us)),o}if(e.id==="tidal")return Jg(r,n);if(e.id==="ffmpeg"){let o=m("div","crate-setup__body"),a=tt[C.downloadFormat]?.shortLabel||"AIFF, WAV, and MP3";return o.append(m("p","crate-row__hint",`${a} is converted from FLAC with ffmpeg. FLAC and AAC (M4A) downloads work without it.`),ln("Get ffmpeg",du)),o}return null}async function Ts(e,t){e.textContent="",e.appendChild(m("p","crate-row__hint","Checking the download helper\u2026"));let r=()=>Ts(e,t),n=await zn();e.textContent="";let o=m("div",`crate-setup__title ${n.ready?"crate-status--ok":""}`,n.ready?n.outdated?`Ready to download. ${n.local?"The helper":"The bridge"} has an update.`:"Ready to download":"Set up downloads");e.appendChild(o);for(let s of n.steps)e.appendChild(Xg(s,ty(s,n,r,e)));let i=m("div","crate-setup__actions"),a=m("button","crate-btn crate-btn--ghost","Check again");a.type="button",a.addEventListener("click",r),i.append(a,ln("Setup guide",ou)),e.appendChild(i),n.ready&&n.savesLocally&&n.folder&&e.appendChild(m("p","crate-row__hint",`Files are saved to ${n.folder}`)),n.ready&&t?.()}function ry(e){let t=m("details","crate-advanced");C.endpoint&&(t.open=!0),t.appendChild(m("summary","crate-advanced__summary","Advanced: use a remote bridge"));let r=m("div","crate-warning","Non-HTTPS bridge URL sends your token in plain text. Use HTTPS or localhost.");return r.hidden=!hs(C.endpoint),t.append(m("p","crate-row__hint","Leave the URL empty to use the helper on this computer. Set it to run downloads on another machine."),ds("Bridge URL","Where the remote bridge listens.","endpoint",{placeholder:"https://host.tailnet.ts.net:8446",onChange:e}),r,ds("Token","Shared secret from the bridge host.","token",{password:!0,onChange:e})),t}function $u(){let e=m("div","crate-downloads-area"),t=()=>{e.textContent="";let r=bt(),n=m("div","crate-setup"),o=m("div","crate-downloads");e.append(n,Zd("Download format","Choose audio quality and format for downloads.","downloadFormat",Wr,()=>Ts(n,()=>xa(o)))),r?e.appendChild(it("Where files go",`The helper writes them straight into a folder on this computer. To change it, run ${fs} --dir <folder>.`).row):e.append(Ae("Also save to this device","Pull the finished file down instead of leaving it on the bridge only.","saveToDevice"),Yg()),e.appendChild(o),e.appendChild(ry(t)),Ts(n,()=>xa(o))};return t(),e}var ny={ok:"\u2713",info:"\u2022",warn:"!",err:"!"},oy=1e3;function Fu(){let e=m("div","crate-health"),t=m("div","crate-health__lines"),r=m("div","crate-health__actions"),n=m("pre","crate-code crate-health__text");n.hidden=!0;let o=()=>{let p=[];try{p=me.getAllTrackRows()}catch{}return El({rows:p,columnOff:!C.playlist})},i="",a=null,s=()=>{a=o();let p=Ei(a),u=p.map(f=>`${f.level}\0${f.text}`).join(`
`);if(u!==i){i=u,t.textContent="";for(let f of p){let h=m("div",`crate-health__line crate-health__line--${f.level}`),g=m("span","crate-health__mark",ny[f.level]);g.setAttribute("aria-hidden","true"),h.append(g,m("span","crate-health__sentence",f.text)),t.appendChild(h)}}},c=m("button","crate-btn crate-btn--ghost","Refresh");c.type="button",c.addEventListener("click",()=>s());let l=m("button","crate-btn crate-btn--ghost","Copy diagnostics");l.type="button",l.setAttribute("aria-label","Copy diagnostics: versions and this status, as plain text"),l.addEventListener("click",async()=>{let p=Tl({version:ot,spotifyVersion:Spicetify?.Platform?.version,helper:xu(),snapshot:o()});try{await navigator.clipboard.writeText(p),l.textContent="Copied",n.hidden=!0}catch{l.textContent="Select and copy",n.textContent=p,n.hidden=!1}}),r.append(c,l),e.append(t,r,n),s();let d=()=>{let p=Date.now(),u=a?.extendedMetadata,f=a?.audioFeatures;return!!(u?.until&&Number.isFinite(u.until)&&u.until>p||f?.until&&Number.isFinite(f.until)&&f.until>p)};if(d()){let p=!1,u=0,f=setInterval(()=>{e.isConnected?(p=!0,s(),d()||clearInterval(f)):(p||(u+=1)>10)&&clearInterval(f)},oy)}return{block:e,refresh:s,getLines:()=>Ei(a??o())}}function Bu(){let{row:e,control:t}=it("Reset settings","Restore display and field options to defaults. Your download settings are kept unless you choose Reset all."),r=!1,n=null,o=m("button","crate-btn","Reset");o.type="button";let i=m("button","crate-btn crate-btn--primary","Reset display");i.type="button",i.hidden=!0;let a=m("button","crate-btn","Reset all");a.type="button",a.hidden=!0;let s=m("button","crate-btn crate-btn--ghost","Cancel");s.type="button",s.hidden=!0;let c=l=>{r=l,clearTimeout(n),o.hidden=l,i.hidden=!l,a.hidden=!l,s.hidden=!l,l&&(n=setTimeout(()=>c(!1),8e3))};return o.addEventListener("click",()=>{r||c(!0)}),i.addEventListener("click",()=>{clearTimeout(n),ni({keepBridge:!0}),document.dispatchEvent(new CustomEvent("crate-config-changed")),Spicetify.PopupModal.hide(),Spicetify.showNotification("Diaton display settings reset (download settings kept)")}),a.addEventListener("click",()=>{clearTimeout(n),ni({keepBridge:!1}),document.dispatchEvent(new CustomEvent("crate-config-changed")),Spicetify.PopupModal.hide(),Spicetify.showNotification("All Diaton settings reset")}),s.addEventListener("click",()=>c(!1)),t.append(o,i,a,s),e}var Cr={key:6,mode:0,altKey:1,altMode:0,tempo:128,energy:82,popularity:74,release_date:"2025",loudness:-6.4,time_signature:4,danceability:79,acousticness:4,instrumentalness:68,liveness:12,speechiness:5,valence:61};function ay(){let e=m("div","crate-preview"),t=m("div","crate-preview__track");t.append(m("span","crate-preview__title","Live preview"),m("span","crate-preview__artist","Tracklist cell appearance"));let r=m("div","crate-preview__cell"),n=()=>{r.textContent="";let o=m("div","crate-top");if(C.key||C.camelot){let a=ye(Cr.key,Cr.mode),s=ht(Cr.key,Cr.mode,{showKey:C.key,showCamelot:C.camelot}),c=!!a&&Xr(Cr);o.appendChild(gr(C.camelot&&a?a:"",s,{interactive:!1,uncertain:c}))}if(C.bpm){let a=qe(Cr.tempo);a&&o.appendChild(m("span","crate-bpm",a))}o.childElementCount>0&&r.appendChild(o);let i=qr(Cr,C);if(i.length>0){let a=m("div","crate-meta");i.forEach((s,c)=>{a.appendChild(m("span","crate-meta__item",s)),c<i.length-1&&a.appendChild(m("span","crate-meta__sep","\xB7"))}),r.appendChild(a)}r.childElementCount===0&&r.appendChild(m("span","crate-row__hint","No fields selected"))};return n(),e.append(t,r),{card:e,update:n}}function Kn({section:e=null}={}){let t=m("div");t.style.paddingBottom="var(--crate-s3)";let r=Fu(),n=r.getLines(),o=n.some(b=>b.level==="err")?"err":n.some(b=>b.level==="warn")?"warn":"ok",i=[{id:"display",label:"Display & Fields"},{id:"downloads",label:"Downloads"},{id:"status",label:"Status & Reset",badge:o!=="ok"?o:null}],a=e==="downloads"?"downloads":e==="status"?"status":"display",s=m("div","crate-tabs");s.setAttribute("role","tablist"),s.setAttribute("aria-label","Diaton settings sections");let c={},l={},d=(b,S=!1)=>{for(let k of i){let R=k.id===b,$=l[k.id],q=c[k.id];$.setAttribute("aria-selected",String(R)),$.tabIndex=R?0:-1,q.hidden=!R}b==="status"&&r.refresh(),S&&l[b]?.focus()};if(i.forEach((b,S)=>{let k=m("button","crate-tab");if(k.type="button",k.id=`crate-tab-${b.id}`,k.setAttribute("role","tab"),k.setAttribute("aria-controls",`crate-panel-${b.id}`),k.setAttribute("aria-selected",String(b.id===a)),k.tabIndex=b.id===a?0:-1,k.appendChild(m("span","",b.label)),b.badge){let $=m("span",`crate-tab__dot${b.badge==="err"?" crate-tab__dot--err":""}`);$.setAttribute("aria-hidden","true"),k.appendChild($)}k.addEventListener("click",()=>d(b.id)),k.addEventListener("keydown",$=>{$.key==="ArrowRight"?($.preventDefault(),d(i[(S+1)%i.length].id,!0)):$.key==="ArrowLeft"&&($.preventDefault(),d(i[(S-1+i.length)%i.length].id,!0))}),l[b.id]=k,s.appendChild(k);let R=m("div","crate-tab-panel");R.id=`crate-panel-${b.id}`,R.setAttribute("role","tabpanel"),R.setAttribute("aria-labelledby",k.id),R.hidden=b.id!==a,c[b.id]=R}),t.appendChild(s),o!=="ok"){let b=n.find(S=>S.level===o);if(b){let S=m("div","crate-health-banner");S.appendChild(m("span",o==="err"?"crate-status--err":"crate-status--warn",b.text));let k=m("button","crate-btn crate-btn--ghost crate-btn--small","Details");k.type="button",k.addEventListener("click",()=>d("status",!0)),S.appendChild(k),t.appendChild(S)}}let p=ay(),u=()=>p.update(),f=Ae("Give Diaton its own column","Off docks the info at the end of the row instead.","separateColumn",()=>w()),h=Jd(),g=Ae("Now Playing on the left","Places the info before the track details.","nowPlayingLeft"),w=()=>{f.classList.toggle("crate-row--disabled",!C.playlist),h.classList.toggle("crate-row--disabled",!C.playlist||!C.separateColumn),g.classList.toggle("crate-row--disabled",!C.nowPlaying)};w();let y=[["Danceability","Deprecated by Spotify; omitted when unavailable.","danceability"],["Acousticness","Deprecated by Spotify; omitted when unavailable.","acousticness"],["Instrumentalness","Deprecated by Spotify; omitted when unavailable.","instrumentalness"],["Liveness","Deprecated by Spotify; omitted when unavailable.","liveness"],["Speechiness","Deprecated by Spotify; omitted when unavailable.","speechiness"],["Valence","Musical positivity. Deprecated by Spotify; omitted when unavailable.","valence"]],E=m("details","crate-details");E.open=y.some(([,,b])=>!!C[b]),E.appendChild(m("summary","crate-details__summary","More audio features (deprecated by Spotify)"));for(let[b,S,k]of y)E.appendChild(Ae(b,S,k,u));c.display.append(p.card,cn("Key & Tempo"),Ae("Key","Written musical key (e.g. F\u266Fm). Combine with Camelot notation below.","key",u),Ae("Camelot notation","Show the wheel code (12B) and colour the badge.","camelot",u),ls("Key badge style","How much colour the key badge carries.","chipStyle",[{value:"filled",label:"Filled"},{value:"tinted",label:"Tinted"},{value:"dot",label:"Dot"}],u),Ae("Mark uncertain keys","Add a ? to a key badge when Spotify's two analyses disagree about the key.","keyConfidence",u),Ae("BPM","Tempo in beats per minute.","bpm",u),ls("BPM filter window","Default pitch tolerance when clicking a key badge (Shift+click always filters key only).","pitchWindow",[{value:3,label:"\xB13%"},{value:6,label:"\xB16%"},{value:8,label:"\xB18%"},{value:0,label:"Key only"}]),cn("Layout & Surfaces"),Ae("Show Diaton in playlists","Adds a column with key, BPM and the fields below.","playlist",()=>w()),f,h,Ae("Hide when Spotify shows its own BPM and Key","Spotify's mixing view adds native BPM/Key columns. Diaton steps aside while they are visible.","hideWithMixing"),Ae("Show in Now Playing","Key, BPM, and Next Up fit beside the current track.","nowPlaying",()=>w()),g,Ae("Show in recommendations","Rows at the bottom of a playlist.","recommendations"),Ae("Scale popover","Hover or focus a key badge to see its scale, relative key and harmonic neighbours.","keyPopover"),cn("Extra Row Fields"),Ae("Energy","Not available on every track anymore.","energy",u),Ae("Popularity","Spotify popularity score.","popularity",u),Ae("Year","Release year.","year",u),Ae("Loudness","Average loudness in dB.","loudness",u),Ae("Time signature","Beats per bar, when Spotify reports it.","timeSignature",u),E),c.downloads.append($u()),c.status.append(cn("Status"),r.block,cn("Maintenance"),eu("Cached track data","Clears stored key/BPM data so it is fetched again.","Clear",async()=>{await Jc(),Spicetify.showNotification("Diaton cache cleared")}),Bu()),t.append(c.display,c.downloads,c.status),Spicetify.PopupModal.display({title:`Diaton v${ot}`,content:t})}var iy=100,Hu=250,sy=50,Uu=100,rr=new Map,tr=null,Vn=0,Ms=null,fn=null;function zu(e){Ms=e}function Ls(){tr!==null&&(clearTimeout(tr),tr=null),Vn=0,rr.clear(),fn?.abort(),fn=null}function cy(e){return e||((!fn||fn.signal.aborted)&&(fn=new AbortController),fn.signal)}async function Wu(e={}){if(rr.size===0)return;Vn=0;let t=new Map(rr);rr.clear();let r=[...t.keys()],n=cy(e.signal);for(let o=0;o<r.length;o+=Uu){if(n.aborted)return;await mr(r.slice(o,o+Uu),{signal:n})}if(!(n.aborted||!Ms)){for(let[o,i]of t)if(le[o])for(let a of i){if(!a?.isConnected)continue;let s=a.closest('[data-testid="recommended-track"]')!==null;Ms(a,s)}}}function ju(e,t){if(!e||Ut(e))return;rr.size===0&&(Vn=Date.now());let r=rr.get(e);r||(r=new Set,rr.set(e,r)),t&&r.add(t),tr!==null&&clearTimeout(tr);let n=Vn>0?Date.now()-Vn:0;if(rr.size>=sy||n>=Hu){tr=null,Wu();return}let o=Math.min(iy,Math.max(0,Hu-n));tr=setTimeout(()=>{tr=null,Wu()},o)}var ly=qo,dy={great:oa,ok:en,clash:aa},Is=/(?<!\d)\d{2,3}(?:\.\d+)?\s*bpm(?![a-z])/i,Ds=/^(?:1[0-2]|[1-9])[AB]$/,Qu="crate-np-native-hidden",Sa="data-crate-hidden-native",Fe=null,vt=null,we=null,wt=null,Ge=null,Pt=null,Ye=null,Yn=null,Rs=0,qu="",_a=null;function Ku(e,t,r){return!!(!e||e.nodeType!==1||e===t||e===r||e.classList?.contains("crate-np")||e.classList?.contains("crate-np-info")||typeof e.matches=="function"&&e.matches('img, [data-testid*="cover-art"], [data-testid*="CoverSlot"], [data-testid="add-button"]'))}function Vu(e,t,r){if(!e||typeof e.querySelector!="function")return!1;if(t&&typeof e.contains=="function"&&e.contains(t)||r&&typeof e.contains=="function"&&e.contains(r)||e.querySelector('[data-testid="add-button"], [data-testid*="cover-art"], [data-testid*="CoverSlot"], .crate-np, .crate-np-info'))return!0;if(typeof e.querySelectorAll=="function")for(let n of e.querySelectorAll("button")){let o=(n.textContent||"").trim();if(!Is.test(o)&&!Ds.test(o))return!0}return!1}function Gu(e){e.classList?.add(Qu),e.setAttribute?.(Sa,"true")}function Zu(e){e.classList?.remove(Qu),e.removeAttribute?.(Sa)}function ka(e=Ge){if(!(!e||typeof e.querySelectorAll!="function"))for(let t of e.querySelectorAll(`[${Sa}="true"]`))Zu(t)}function Ps(e,t=wt,r=Ye){if(!e)return;let n=new Set;function o(i){let a=i?.children?[...i.children]:[];for(let s=0;s<a.length;s+=1){let c=a[s];if(Ku(c,t,r))continue;let l=(c.textContent||"").trim();if(Is.test(l)){if(Vu(c,t,r)){o(c);continue}if(!(c.tagName==="BUTTON"&&!Is.test(l)&&!Ds.test(l))){n.add(c),Gu(c);for(let d of[a[s-1],a[s+1]]){if(!d||Ku(d,t,r)||Vu(d,t,r))continue;let p=(d.textContent||"").trim();Ds.test(p)&&(n.add(d),Gu(d))}}}}}if(o(e),typeof e.querySelectorAll=="function")for(let i of e.querySelectorAll(`[${Sa}="true"]`))n.has(i)||Zu(i)}function Ns(){Yn&&(Yn.disconnect(),Yn=null)}function uy(e){if(Ns(),!e||typeof MutationObserver!="function")return;let t=!1;Yn=new MutationObserver(r=>{if(t||!C.nowPlaying)return;r.some(o=>!Ye||o.target!==Ye&&!Ye.contains(o.target))&&(t=!0,queueMicrotask(()=>{t=!1,C.nowPlaying&&e.isConnected&&Ps(e,wt,Ye)}))}),Yn.observe(e,{childList:!0,subtree:!0,characterData:!0})}var fy=['[data-testid="now-playing-widget-v2"]','[data-testid="now-playing-widget"]',".main-nowPlayingWidget-nowPlaying"],py=['[data-testid="cover-art-container"]','[data-testid="cover-art-button"]','[data-testid="CoverSlotCollapsed__container"]'].join(", ");function Os(){let e=[];for(let t of fy)e.push(...document.querySelectorAll(t));return e.find(t=>t.getClientRects().length>0)??e[0]??null}function my(e){if(!e)return null;let t=e.querySelector(".main-trackInfo-container");if(t)return t;let r=e.querySelector(py);for(;r?.parentElement&&r.parentElement!==e;)r=r.parentElement;return r?.nextElementSibling??e.children[1]??null}function Qn(){Ns(),Pt&&Pt!==Ge&&ka(Pt),Pt=null,Ge&&(ka(Ge),Ge.classList.remove("crate-np-wrap"),Ge=null),Ye&&(Ye.remove(),Ye=null),wt&&(wt.classList.remove("crate-np-info"),wt.parentElement?.classList.remove("crate-np-wrap"),wt=null),Fe=null,vt=null,we=null}function Ju(e,t){t.classList.toggle("crate-np--left",!!C.nowPlayingLeft),C.nowPlayingLeft?e.previousElementSibling!==t&&e.before(t):e.nextElementSibling!==t&&e.after(t)}function $s(e){if(!C.nowPlaying)return Qn(),!1;let t=my(e);if(!t)return!1;let r=t.parentElement||e;Pt&&Pt!==e&&ka(Pt),Ge&&Ge!==r&&(ka(Ge),Ge.classList.remove("crate-np-wrap")),wt=t,Ge=r,Pt=e,t.classList.add("crate-np-info"),r.classList.add("crate-np-wrap");let n=e.querySelector(".crate-np");n?(Fe=n.querySelector(".crate-np__key"),vt=n.querySelector(".crate-np__meta"),we=n.querySelector(".crate-nextup"),we||(we=m("span","crate-nextup"),n.appendChild(we))):(n=m("div","crate-np"),Fe=m("span","crate-np__key"),vt=m("span","crate-np__meta"),we=m("span","crate-nextup"),n.append(Fe,vt,we)),Ye=n,Ju(t,n);let o=e||r;return Ps(o,t,n),uy(o),!0}function hy(e,t){let r=[t,e.key,e.mode,e.tempo,e.altKey,e.altMode,C.keyConfidence,C.key,C.camelot,C.chipStyle,Jr().matchNowPlaying].join("|");if(Fe.dataset.sig===r&&Fe.firstChild||(Fe.dataset.sig=r,Fe.textContent="",!C.key&&!C.camelot))return;let n=ye(e.key,e.mode),o=ht(e.key,e.mode,{showKey:C.key,showCamelot:C.camelot});if(!o)return;let i=!!n&&Xr(e),a=n?`${Pe(e.key,e.mode)} (${n})${i?`, ${Zo}`:""}`:"",s=gr(C.camelot&&n?n:"",o,{interactive:!!n,pressed:!!Jr().matchNowPlaying,camelot:n||"",tempo:e.tempo,source:e.source||e.keySource||"audio-features",uri:t,nowPlaying:!0,uncertain:i,ariaLabel:n?`${a} \u2014 click to match Now Playing`:void 0});t!==qu&&(s.classList.add("crate-animate"),qu=t),Fe.appendChild(s)}function gy(e){let t=[];if(C.bpm){let n=qe(e.tempo);n&&t.push(n)}t.push(...qr(e,C));let r=t.join(" \xB7 ");vt.textContent!==r&&(vt.textContent=r)}function Gn(){we&&(we.textContent="",we.className="crate-nextup",delete we.dataset.sig,we.removeAttribute("title"),we.removeAttribute("aria-label"))}function yy(){let e=Spicetify?.Queue?.nextTracks;if(!Array.isArray(e))return null;for(let t of e){let r=t?.contextTrack?.uri||t?.uri||null;if(!(!r||t?.contextTrack?.metadata?.hidden==="true"||t?.metadata?.hidden==="true"||r==="spotify:delimiter"||r.startsWith("spotify:meta:")))return nt(r)?r:null}return null}async function by(e,t,r){if(!we||!e)return;if(!C.key&&!C.camelot){Gn();return}let n=yy(),o=be(n);if(!o){Gn();return}let i=await Ii(o);if(t!==Rs||Spicetify?.Player?.data?.item?.uri!==r||!we||!we.isConnected)return;if(!i){Gn();return}let a=ye(i.key,i.mode),s=a?Kt(e,i):null;if(!s||s.level==="unknown"){Gn();return}let c=ly(s),l=Yt(a),d=Ct(i.tempo).bpm,p=[`Next in queue: ${l}`];d&&p.push(`${d} BPM`),p.push(c),s.summary&&p.push(s.summary);let u=p.join(" \xB7 "),f=[n,a,s.level,c,u,C.chipStyle].join("|");if(we.dataset.sig===f)return;we.dataset.sig=f,we.className=`crate-nextup crate-nextup--${s.level}`,we.textContent="";let h=m("span","crate-nextup__icon crate-nextup__icon--next");h.innerHTML=xd;let g=m("span","crate-nextup__icon crate-nextup__icon--fit");g.innerHTML=dy[s.level]||en,we.append(h,gt(a,{small:!0}),g,m("span","crate-nextup__word",c)),we.title=u,we.setAttribute("aria-label",u)}function Yu(){Fe&&(Fe.textContent="",delete Fe.dataset.sig),vt&&(vt.textContent=""),Gn()}async function Xn(){let e=++Rs;if(!C.nowPlaying){Qn();return}if(!Fe||!vt||!wt||!Ye?.isConnected){let o=Os();if(!o||!$s(o))return}else{Ju(wt,Ye);let o=Pt||Ge;o&&Ps(o,wt,Ye)}let t=Spicetify?.Player?.data?.item?.uri,r=Uo(t)?null:be(t);if(!t||!r){Yu(),ra(null,null);return}let n=await Ii(r);e!==Rs||Spicetify?.Player?.data?.item?.uri!==t||!C.nowPlaying||!Fe||!vt||(n?(hy(n,t),gy(n),ra(ye(n.key,n.mode),n.tempo),await by(n,e,t)):(Yu(),ra(null,null)))}function Xu(){Ns(),_a&&(_a(),_a=null)}function ef(){Xu();let e=()=>{Xn()},t=()=>{Xn()};Spicetify?.Player?.addEventListener?.("songchange",e);let r=Spicetify?.Platform?.PlayerAPI?._events||Spicetify?.Platform?.PlayerAPI?.getEvents?.()||null,n=!1;if(r&&typeof r.addListener=="function")try{r.addListener("queue_update",t),n=!0}catch{n=!1}return _a=()=>{try{Spicetify?.Player?.removeEventListener?.("songchange",e)}catch{}if(n&&typeof r?.removeListener=="function")try{r.removeListener("queue_update",t)}catch{}},Xu}function Bs(){return{active:!1,done:0,remaining:0,total:0,saved:0,skipped:0,failed:0,cancelled:0,currentUri:null,currentTitle:"",stage:"Idle",drawerOpen:!1}}var V=Bs(),Ne=[],Aa=new Set,Fs=!1,pn=0,ct=null,or=!1,Ca=null,nf=4e3,of=8e3,Mr=null,eo=!1,st=null,Er=null,Tr=null,nr=null;function Hs(){if(typeof DOMException<"u")return new DOMException("Aborted","AbortError");let e=new Error("Aborted");return e.name="AbortError",e}function wy(e,t){return e?.name==="AbortError"||!!t?.aborted}function vy(e,t){let r=new AbortController,n=[e,t].filter(Boolean),o=a=>{r.signal.aborted||r.abort(a.reason??Hs())},i=[];for(let a of n){if(a.aborted)return o(a),{signal:r.signal,cleanup:()=>{}};let s=()=>o(a);a.addEventListener("abort",s,{once:!0}),i.push({source:a,handler:s})}return{signal:r.signal,cleanup:()=>{for(let{source:a,handler:s}of i)a.removeEventListener("abort",s)}}}function xy(e){let t=e?.metadata?.title,r=e?.metadata?.artist;return t&&r?`${t} \u2014 ${r}`:t?String(t):r?String(r):""}function tf(e){let t=[`${e.saved} saved`];return e.skipped>0&&t.push(`${e.skipped} skipped`),e.cancelled>0&&t.push(`${e.cancelled} cancelled`),e.failed>0&&t.push(`${e.failed} failed`),t.join(", ")}function Us(){Mr!==null&&(clearTimeout(Mr),Mr=null)}function af(){return typeof document<"u"&&!!document?.body}function _y(){if(!af())return null;if(st&&st.parentNode===document.body)return st;if(st)try{st.remove()}catch{}let e=document.createElement("div");e.className="crate-dl-pill",e.setAttribute("role","status"),e.setAttribute("aria-live","polite"),e.hidden=!0;let t=document.createElement("div");t.className="crate-dl-pill__body";let r=document.createElement("span");r.className="crate-dl-pill__counts";let n=document.createElement("span");n.className="crate-dl-pill__detail",t.appendChild(r),t.appendChild(n);let o=document.createElement("button");return o.type="button",o.className="crate-btn crate-btn--ghost crate-btn--small crate-dl-pill__cancel",o.textContent="Cancel",o.addEventListener("click",()=>{ro()}),e.appendChild(t),e.appendChild(o),document.body.appendChild(e),st=e,Er=r,Tr=n,nr=o,st}function sf(){if(!af())return;let e=!V.drawerOpen&&(V.active||eo&&(V.stage==="Completed"||V.stage==="Cancelled"));if(!e&&!st)return;let t=_y();if(!(!t||!Er||!Tr||!nr)){if(V.active){let r=Math.min(V.done+1,Math.max(1,V.total));Er.textContent=`Downloading ${r} of ${V.total} (${V.remaining} left)`,Tr.textContent=V.currentTitle?`${V.stage} \xB7 ${V.currentTitle}`:V.stage,nr.hidden=!1,nr.disabled=!1}else V.stage==="Cancelled"?(Er.textContent=V.saved>0?`Downloads cancelled (${V.saved} saved)`:"Downloads cancelled",Tr.textContent=tf(V),nr.hidden=!0):V.stage==="Completed"?(Er.textContent=`Downloads complete (${V.done} of ${V.total})`,Tr.textContent=tf(V),nr.hidden=!0):(Er.textContent="",Tr.textContent="",nr.hidden=!0);if(t.hidden=!e,e)try{let n=(document.querySelector?.('[data-testid="now-playing-bar"]')??document.querySelector?.("footer"))?.getBoundingClientRect?.()?.height??0;n>0&&(t.style.bottom=`${Math.max(96,Math.round(n)+12)}px`)}catch{}}}function xt(){sf();let e=to();for(let t of Array.from(Aa))try{t(e)}catch{}}function ky(){Us(),eo=!0;let e=V.failed>0?of:nf;Mr=setTimeout(()=>{Mr=null,eo=!1,V.active||(V.stage="Idle",xt())},e),typeof Mr?.unref=="function"&&Mr.unref()}function Zn(e){e.settled||e.done<e.total||(e.settled=!0,e.resolve({saved:e.saved,skipped:e.skipped,failed:e.failed,cancelled:e.cancelled,total:e.total}))}function cf(e,t){t==="saved"?e.saved+=1:t==="skipped"?e.skipped+=1:t==="cancelled"?e.cancelled+=1:e.failed+=1,e.done+=1}function Jn(e,t){t==="saved"?V.saved+=1:t==="skipped"?V.skipped+=1:t==="cancelled"?V.cancelled+=1:V.failed+=1,V.done+=1,V.remaining=Math.max(0,V.total-V.done),cf(e,t)}function rf(){let e=or,t={saved:V.saved,skipped:V.skipped,failed:V.failed,cancelled:V.cancelled,total:V.total},r=Ca;if(V.active=!1,V.currentUri=null,V.currentTitle="",V.remaining=0,V.stage=e?"Cancelled":"Completed",ct=null,or=!1,Ca=null,ky(),xt(),r&&t.total>1)try{r(t)}catch{}}async function lf(){if(Fs)return;Fs=!0;let e=pn;try{for(;Ne.length>0&&e===pn;){let t=Ne.shift(),{item:r,batch:n,indexInBatch:o}=t;if(or||ct?.signal.aborted||n.signal?.aborted){Jn(n,"cancelled"),Ne.length===0?rf():xt(),Zn(n);continue}V.currentUri=r.uri,V.currentTitle=xy(r),V.stage="Queued",xt(),n.onProgress?.({index:o,done:n.done,total:n.total,uri:r.uri,status:"running",saved:n.saved,skipped:n.skipped,failed:n.failed,cancelled:n.cancelled});let{signal:i,cleanup:a}=vy(ct?.signal??null,n.signal??null),s="failed";try{s=await n.runner(r,{signal:i,quiet:V.total>1,getBatchTotal:()=>V.total,setStage:c=>{e===pn&&V.active&&V.currentUri===r.uri&&V.stage!==c&&(V.stage=c,xt())},setTitle:c=>{e===pn&&V.active&&V.currentUri===r.uri&&c&&(V.currentTitle=c,xt())}})}catch(c){wy(c,i)?s="cancelled":s="failed"}finally{a()}if(e!==pn){cf(n,"cancelled"),Zn(n);return}if(Jn(n,s),n.onProgress?.({index:o,done:n.done,total:n.total,uri:r.uri,status:"done",saved:n.saved,skipped:n.skipped,failed:n.failed,cancelled:n.cancelled}),n.signal?.aborted&&!or)for(let c=Ne.length-1;c>=0;c-=1)Ne[c].batch===n&&(Ne.splice(c,1),Jn(n,"cancelled"));Ne.length===0?rf():xt(),Zn(n)}}finally{Fs=!1,Ne.length>0&&lf()}}function to(){return{...V}}function Ea(e){return Aa.add(e),()=>{Aa.delete(e)}}function mn(e){let t=!!e;if(V.drawerOpen===t){sf();return}V.drawerOpen=t,xt()}function df(e,{runner:t,signal:r,onProgress:n,onSummary:o,autoHideMs:i=4e3,failedAutoHideMs:a=8e3}){let s=new Set;V.active&&V.currentUri&&s.add(V.currentUri);for(let l of Ne)s.add(l.item.uri);let c=[];for(let l of e||[])!l?.uri||s.has(l.uri)||(s.add(l.uri),c.push(l));return c.length===0?Promise.resolve({saved:0,skipped:0,failed:0,cancelled:0,total:0}):new Promise(l=>{let d={total:c.length,done:0,saved:0,skipped:0,failed:0,cancelled:0,runner:t,signal:r,onProgress:n,onSummary:o,autoHideMs:i,failedAutoHideMs:a,settled:!1,resolve:l};o&&(Ca=o),nf=i,of=a,V.active?(V.total+=c.length,V.remaining+=c.length):(Us(),eo=!1,or=!1,ct=new AbortController,V={...Bs(),active:!0,remaining:c.length,total:c.length,stage:"Queued",drawerOpen:V.drawerOpen});for(let p=0;p<c.length;p+=1)Ne.push({item:c[p],batch:d,indexInBatch:p});xt(),lf()})}function ro(){if(!V.active)return;or=!0;let e=new Set;for(;Ne.length>0;){let t=Ne.shift();Jn(t.batch,"cancelled"),e.add(t.batch)}V.stage="Cancelled",xt(),ct&&!ct.signal.aborted&&ct.abort(Hs());for(let t of e)Zn(t)}function uf(){if(pn+=1,Us(),eo=!1,V.active){or=!0;let e=new Set;for(;Ne.length>0;){let t=Ne.shift();Jn(t.batch,"cancelled"),e.add(t.batch)}ct&&!ct.signal.aborted&&ct.abort(Hs());for(let t of e)Zn(t)}else Ne.length=0;if(ct=null,or=!1,Ca=null,st)try{st.remove()}catch{}st=null,Er=null,Tr=null,nr=null,Aa.clear(),V=Bs()}var Sy=6e4,Ws={},ff=!1;async function Ay({format:e=C.downloadFormat,statusFn:t=zn,openSettingsFn:r=Kn,notifyFn:n=lt,now:o=Date.now}={}){let i=tt[e]?.needsFfmpeg?"ffmpeg":"native";if(o()-(Ws[i]||0)<Sy)return!0;let a=await t({format:e});if(a.ready)return Ws[i]=o(),i==="ffmpeg"&&(Ws.native=o()),a.outdated&&!ff&&(ff=!0,n(ms(a.version,{local:a.local,short:!0}),!0)),!0;let s=a.steps.find(c=>!c.ok&&!c.advisory);return n(a.reachable?`Downloads need one more step: ${s?.label??"setup"}`:a.local?"Downloads need the Diaton helper. Setup is in Diaton settings.":`The bridge did not answer: ${a.error||"check its URL and token"}`,!0),r({section:"downloads"}),!1}function lt(e,t=!1){typeof Spicetify<"u"&&Spicetify?.showNotification&&Spicetify.showNotification(e,t,t?6e3:4e3)}function Cy(e){if(typeof e!="number"||!Number.isFinite(e)||e<=0)return"";let t=Math.round(e/1e3*10)/10;return Number.isInteger(t)?`${t} kHz`:`${t.toFixed(1)} kHz`}function hf(e){if(!e)return"";let t=e.codec?String(e.codec).toUpperCase():"",r=e.bit_depth??e.bits_per_sample,n=r?`${r}-bit`:"",o=e.bitrate,i=!n&&typeof o=="number"&&Number.isFinite(o)&&o>0?`${Math.round(o/1e3)} kbps`:"",a=Cy(e.sample_rate_hz??e.sample_rate),s=[n||i,a].filter(Boolean).join("/");return[t,s].filter(Boolean).join(" ")}function Ey(e){if(!e)return"track";let t=e.artist||(Array.isArray(e.artists)?e.artists.join(", "):"");return e.title?t?`${e.title} \u2014 ${t}`:e.title:t||"track"}function pf(e){if(typeof e!="number"||!Number.isFinite(e)||e<0)return"";let t=Math.round(e);return`${Math.floor(t/60)}:${String(t%60).padStart(2,"0")}`}function Ty(e,t){if(typeof e!="number"||!Number.isFinite(e)||typeof t!="number"||!Number.isFinite(t)||t<=0)return null;let r=Math.round(e-t/1e3),n=r===0?"\xB10s":`${r>0?"+":""}${r}s`;return{delta:r,label:n,rough:Math.abs(r)>5}}function My(e){if(typeof document>"u"||typeof document.querySelector!="function")return null;let t=document.querySelectorAll?.("[data-crate-uri]")??[];for(let r of t){if(r?.dataset?.crateUri!==e)continue;let n=r.querySelector?.('a[href*="/track/"]')?.textContent?.trim()||"",o=Array.from(r.querySelectorAll?.('a[href*="/artist/"]')??[]).map(a=>a.textContent?.trim()).filter(Boolean),i=r.querySelector?.('a[href*="/album/"]')?.textContent?.trim()||"";return{title:n,artist:o.join(", "),album:i}}return null}function Ly(e,t,r){return e?typeof e.get=="function"?e.get(t)??e.get(r)??null:typeof e=="object"?e[t]??e[r]??null:null:null}function Iy(e,t=null){let r=be(e)||"",n=r?le[r]:null,o=Ly(t,e,r),i=!o?.title||!o?.artist?My(e):null,a={},s=o?.title||i?.title||"",c=o?.artist||i?.artist||"",l=o?.album||i?.album||"",d=o?.isrc??n?.isrc??null,p=Number.isFinite(o?.duration_ms)&&o.duration_ms>0?o.duration_ms:Number.isFinite(n?.duration_ms)&&n.duration_ms>0?n.duration_ms:null,u=Number.isFinite(n?.tempo)&&n.tempo>0?n.tempo:Number.isFinite(o?.tempo)&&o.tempo>0?o.tempo:null,f=(n?ye(n.key,n.mode):null)||o?.camelot||null,h=n&&Number.isInteger(n.key)&&n.key>=0&&(n.mode===0||n.mode===1)?Pe(n.key,n.mode):o?.name||o?.key||null,g=Number.isFinite(n?.energy)?n.energy:Number.isFinite(o?.energy)?o.energy:null,w=n?.release_date||o?.year||o?.release_date||"";return s&&(a.title=s),c&&(a.artist=c),l&&(a.album=l),d&&(a.isrc=d),p!=null&&(a.duration_ms=p),u!=null&&(a.bpm=u),h&&(a.key=h),f&&(a.camelot=f),g!=null&&(a.energy=g),w&&(a.year=String(w)),Object.keys(a).length>0?a:void 0}function Dy(e,t){let r=URL.createObjectURL(e),n=m("a");n.href=r,n.download=t,n.rel="noopener",document.body.appendChild(n),n.click(),n.remove(),setTimeout(()=>URL.revokeObjectURL(r),12e4)}async function Ry(e,{folder:t,openInBrowser:r=C.openInBrowser,signal:n,quiet:o=!1,loadFolderFn:i=qn,ensureWritableFn:a=Ar,hasFileInFolderFn:s=Nu,writeIntoFolderFn:c=Ou,fetchFileFn:l=wu,saveBlobFn:d=Dy,openUrlFn:p=f=>typeof window<"u"?window.open?.(f,"_blank","noopener"):null,notifyFn:u=lt}={}){let f=Rt(e),h=t!==void 0?t:await i();if(h&&await a(h)){if(await s(h,f))return o||u(`Skipped ${f} \u2014 already in ${h.name}.`),{method:"skipped",name:f,folder:h.name};try{let{blob:g}=await l(e,{signal:n});return await c(h,f,g),o||u(`Saved ${f} to ${h.name}.`),{method:"folder",name:f,folder:h.name}}catch(g){if(g?.name==="AbortError"||n?.aborted)throw g;console.warn("Diaton: writing to the chosen folder failed, falling back",g)}}if(r){let g=wa(e);if(g&&p(g))return o||u(`Opened in your browser \u2014 ${f} will land in its downloads folder.`),{method:"browser",name:f}}try{let{blob:g,name:w}=await l(e,{signal:n});return d(g,w),o||u(`Sent ${w} to the browser. If nothing appeared, Settings \u2192 Downloads has a link.`),{method:"blob",name:w}}catch(g){if(g?.name==="AbortError"||n?.aborted)throw g;return u(`Kept on the bridge only: ${g.message}`,!0),{method:"bridge-only",name:f,error:g}}}function Py(e,{expectedDurationMs:t=null,signal:r=null}={}){return r?.aborted?Promise.resolve(null):new Promise(n=>{let o=!1,i=()=>a(null),a=u=>{o||(o=!0,typeof document<"u"&&document.removeEventListener("keydown",s,!0),r?.removeEventListener?.("abort",i),Spicetify?.PopupModal?.hide?.(),n(u))},s=u=>{u.key==="Escape"&&(u.preventDefault(),u.stopPropagation(),a(null))},c=m("div","crate-picker"),l=Number.isFinite(t)&&t>0?` Spotify length: ${pf(t/1e3)}.`:"";c.appendChild(m("p","crate-picker__hint",`Several Tidal versions match. Pick the one to download:${l}`));for(let u of e.candidates||[]){let f=m("div","crate-picker__item");f.setAttribute("role","button"),f.tabIndex=0;let h=m("div","crate-picker__title"),g=m("span",null,u.version?`${u.title} \xB7 ${u.version}`:u.title),w=[u.artist,u.album,u.year].filter(Boolean);h.appendChild(g),w.length>0&&h.appendChild(m("span","crate-picker__meta",` \u2014 ${w.join(" \xB7 ")}`)),f.appendChild(h);let y=m("div","crate-drawer__actions"),E=u.duration_seconds??u.duration_s,b=pf(E),S=Ty(E,t),k=hf(u),R=[];b&&R.push(S?`${b} (${S.label}${S.rough?" \u26A0":""})`:b),k&&R.push(k),u.explicit&&R.push("Explicit"),R.length>0&&y.appendChild(m("span","crate-picker__meta",R.join(" \xB7 ")));let $=u.url||(u.id!=null?gs(u.id):"");if($){let ee=m("a","crate-btn crate-btn--ghost","Open on Tidal");ee.href=$,ee.target="_blank",ee.rel="noopener noreferrer",ee.addEventListener("click",te=>{te.stopPropagation()}),y.appendChild(ee)}f.appendChild(y);let q=()=>a(u.id);f.addEventListener("click",q),f.addEventListener("keydown",ee=>{(ee.key==="Enter"||ee.key===" ")&&(ee.preventDefault(),q())}),c.appendChild(f)}let d=m("div","crate-drawer__actions"),p=m("button","crate-btn crate-btn--ghost","Cancel");p.type="button",p.addEventListener("click",()=>a(null)),d.appendChild(p),c.appendChild(d),typeof document<"u"&&document.addEventListener("keydown",s,!0),r?.addEventListener?.("abort",i,{once:!0}),Spicetify.PopupModal.display({title:"Choose a version",content:c})})}async function mf(e,{folder:t,metadata:r,format:n,signal:o,deliverOpts:i,quiet:a=!1,onStage:s}={}){let l=(await hu(e,{metadata:r,format:n??C.downloadFormat,signal:o}))?.id;s?.("Queued"),a||lt(`Queued download (${String(l||"").slice(0,6)})\u2026`);let d;try{d=await gu(l,{signal:o,onUpdate:p=>{p?.status==="queued"?s?.("Queued"):p?.status==="running"?s?.("Downloading"):p?.status==="needs_selection"&&s?.("Waiting for version choice")}})}catch(p){throw(p?.name==="AbortError"||o?.aborted)&&l&&Wn(l,{deleteFile:!1}).catch(()=>{}),p}if(d.status==="downloaded"||d.status==="exists"){let p=hf(d.audio),u=Rt(d);if(Array.isArray(d.warnings)&&d.warnings.length>0&&lt(`Warning: ${d.warnings[0]}`,!0),d.saved_locally)return a||lt(d.status==="exists"?`Already in your folder: ${u}`:`Saved ${u}${p?` (${p})`:""}`),{outcome:d.status==="exists"?"skipped":"saved",job:d,delivery:{method:"local",name:u}};if(a||lt(`${d.status==="exists"?"Already on bridge":"Ready"}: ${Ey(d.track)}${p?` (${p})`:""}`),C.saveToDevice){s?.("Saving to folder");let f=await Ry(d,{folder:t,signal:o,quiet:a,...i});return{outcome:f.method==="skipped"?"skipped":"saved",job:d,delivery:f}}return{outcome:"saved",job:d,delivery:{method:"bridge-only",name:Rt(d)}}}return{outcome:d.status,job:d}}async function Ny(e,{folder:t,metadata:r,format:n,signal:o,chooseCandidateFn:i,deliverOpts:a,quiet:s=!1,onStage:c}={}){let l=await mf(mu(e),{folder:t,metadata:r,format:n,signal:o,deliverOpts:a,quiet:s,onStage:c});if(l.outcome==="saved"||l.outcome==="skipped")return l.outcome;if(l.outcome==="needs_selection"){c?.("Waiting for version choice");let p=await(i??Py)(l.job,{expectedDurationMs:r?.duration_ms??null,signal:o});if(o?.aborted)throw l.job?.id&&Wn(l.job.id,{deleteFile:!1}).catch(()=>{}),o.reason??new DOMException("Aborted","AbortError");if(p==null)return"cancelled";let u=await mf(gs(p),{folder:t,metadata:r,format:n,signal:o,deliverOpts:a,quiet:s,onStage:c});return u.outcome==="saved"||u.outcome==="skipped"?u.outcome:(lt(`Download failed: ${u.job?.error||u.outcome}`,!0),"failed")}return lt(`Download failed: ${l.job?.error||l.outcome}`,!0),"failed"}function Oy(e){let t=new Set,r=[];for(let n of e||[])nt(n)&&(t.has(n)||(t.add(n),r.push(n)));return r}async function hn(e,{format:t,onProgress:r,trackMetaMap:n,signal:o,loadFolderFn:i=qn,ensureWritableFn:a=Ar,chooseCandidateFn:s,deliverOpts:c,ensureReadyFn:l=Ay}={}){let d=t||C.downloadFormat,p={saved:0,skipped:0,failed:0,cancelled:0,total:0};if(!Bt())return lt("A remote bridge needs its token. Add it in Diaton settings.",!0),Kn({section:"downloads"}),p;if(bt()&&!await l({format:d}))return p;let u=Oy(e);if(u.length===0)return{saved:0,skipped:0,failed:0,cancelled:0,total:0};let f=null;if(C.saveToDevice&&!bt()){let g=await i();g&&await a(g,{request:!0})&&(f=g)}let h=u.map(g=>({uri:g,metadata:Iy(g,n),format:d,folder:f,chooseCandidateFn:s,deliverOpts:c}));return df(h,{signal:o,onProgress:r,runner:async(g,{signal:w,getBatchTotal:y,setStage:E})=>{try{return await Ny(g.uri,{folder:g.folder,metadata:g.metadata,format:g.format,signal:w,chooseCandidateFn:g.chooseCandidateFn,deliverOpts:g.deliverOpts,quiet:y()>1,onStage:E})}catch(b){if(b?.name==="AbortError"||w?.aborted)throw b;return lt(`Download failed: ${b.message}`,!0),"failed"}},onSummary:({saved:g,skipped:w,failed:y,cancelled:E,total:b})=>{if(b>1){let S=[`${g} saved`];w>0&&S.push(`${w} skipped`),E>0&&S.push(`${E} cancelled`),y>0&&S.push(`${y} failed`),lt(`Downloads: ${S.join(", ")} (${b} total)`)}}})}function gf(){let e=r=>Array.isArray(r)&&r.length>0&&r.every(n=>nt(n));if(typeof Spicetify?.ContextMenu?.SubMenu=="function"){let r=Wr.map(o=>new Spicetify.ContextMenu.Item(o.label,i=>{hn(i,{format:o.value})},e)),n=new Spicetify.ContextMenu.SubMenu("Download track",r,e);return n.register(),()=>{n.deregister?.()}}let t=new Spicetify.ContextMenu.Item("Download track",r=>{hn(r)},e,"download");return t.register(),()=>{t.deregister?.()}}var $y='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>',Fy='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5L6.5 11.5L12.5 4.5"/></svg>',Ta=null;function zs(){Ta?.()}function yf({id:e,focusKey:t,ariaLabel:r,options:n,value:o,searchable:i=n.length>=6,searchPlaceholder:a="Search playlists\u2026",onChange:s,signal:c}){let l=o,d=n.find(H=>H.value===l)??n[0]??null,p=m("button","crate-dropdown__trigger");p.type="button",e&&(p.id=e),t&&(p.dataset.crateFocus=t),r&&p.setAttribute("aria-label",r),p.setAttribute("aria-haspopup","listbox"),p.setAttribute("aria-expanded","false");let u=m("span","crate-dropdown__label",d?.label||""),f=m("span","crate-dropdown__chevron");f.innerHTML=$y,p.append(u,f),Object.defineProperty(p,"value",{get:()=>l,set:H=>{l=String(H??"");let z=n.find(B=>B.value===l);z&&(u.textContent=z.label)},configurable:!0}),p._options=n;let h=null,g=null,w=Math.max(0,n.findIndex(H=>H.value===l)),y=n.slice(),E=({restoreFocus:H=!1}={})=>{if(!h)return;let z=h;if(h=null,Ta===b&&(Ta=null),g?.(),g=null,typeof document<"u"&&(document.removeEventListener("pointerdown",k,!0),document.removeEventListener("keydown",ee,!0)),z.remove?.(),p.setAttribute("aria-expanded","false"),H)try{p.focus?.()}catch{}},b=()=>E({restoreFocus:!1}),S=H=>{l=H.value,u.textContent=H.label,E({restoreFocus:!0}),s(H.value)},k=H=>{if(!h)return;let z=H.target;z===p||p.contains?.(z)||h.contains?.(z)||E({restoreFocus:!1})},R=null,$=()=>{if(R){if(R.textContent="",y.length===0){R.appendChild(m("div","crate-dropdown__empty","No matching playlists"));return}w=Math.max(0,Math.min(w,y.length-1)),y.forEach((H,z)=>{let B=H.value===l,x=m("button",`crate-dropdown__option${B?" crate-dropdown__option--selected":""}${z===w?" crate-dropdown__option--active":""}`);x.type="button",x.setAttribute("role","option"),x.setAttribute("aria-selected",String(B)),x.dataset.value=H.value;let v=m("span","crate-dropdown__option-label",H.label),W=m("span","crate-dropdown__check");B&&(W.innerHTML=Fy),x.append(v,W),x.addEventListener("pointerenter",()=>{w=z;for(let A of R?.querySelectorAll?.(".crate-dropdown__option")??[])A.classList?.toggle?.("crate-dropdown__option--active",A===x)}),x.addEventListener("click",A=>{A.stopPropagation(),S(H)}),R.appendChild(x)})}},q=()=>{R?.querySelector?.(".crate-dropdown__option--active")?.scrollIntoView?.({block:"nearest"})},ee=H=>{if(h){if(H.key==="Escape"){H.preventDefault(),H.stopPropagation(),H.stopImmediatePropagation?.(),E({restoreFocus:!0});return}if(H.key==="ArrowDown"){H.preventDefault(),y.length>0&&(w=(w+1)%y.length,$(),q());return}if(H.key==="ArrowUp"){H.preventDefault(),y.length>0&&(w=(w-1+y.length)%y.length,$(),q());return}if(H.key==="Enter"){let z=y[w];z&&(H.preventDefault(),H.stopPropagation(),S(z))}}},te=()=>{if(h){E({restoreFocus:!0});return}zs(),y=n.slice(),w=Math.max(0,y.findIndex(z=>z.value===l)),h=m("div","crate-dropdown__menu"),h.setAttribute("role","presentation");let H=null;if(i){let z=m("div","crate-dropdown__search-wrap");H=m("input","crate-dropdown__search"),H.type="search",H.placeholder=a,H.setAttribute("aria-label",a),H.addEventListener("input",()=>{let B=H.value.trim().toLowerCase();y=B?n.filter(oe=>oe.label.toLowerCase().includes(B)):n.slice(),w=0,$()}),z.appendChild(H),h.appendChild(z)}if(R=m("div","crate-dropdown__list"),R.setAttribute("role","listbox"),$(),h.appendChild(R),document.body.appendChild(h),p.setAttribute("aria-expanded","true"),Ta=b,typeof p.getBoundingClientRect=="function"&&typeof window<"u"){let z=()=>{h&&_o(p,h,{placement:"bottom-start",strategy:"fixed",middleware:[bo(4),vo({padding:8}),wo({padding:8}),xo({padding:8,apply({rects:B,availableHeight:oe,elements:x}){let v=Math.max(220,Math.round(B.reference.width));Object.assign(x.floating.style,{width:`${v}px`,maxHeight:`${Math.max(160,Math.min(360,Math.floor(oe)))}px`})}})]}).then(({x:B,y:oe})=>{h&&(h.style.left=`${Math.round(B)}px`,h.style.top=`${Math.round(oe)}px`)}).catch(()=>{})};try{g=yo(p,h,z)}catch{z()}}if(document.addEventListener("pointerdown",k,!0),document.addEventListener("keydown",ee,!0),H)try{H.focus()}catch{}q()};return p.addEventListener("click",H=>{H.stopPropagation(),te()}),p.addEventListener("change",()=>{s(l)}),c?.addEventListener?.("abort",b,{once:!0}),p}var xf="crate-drawer-width",js=380,_f=760;function bf(e){if(!(typeof document>"u"||!e?.style))try{let t=0,r=document.querySelector('.Root__globalNav, [data-testid="global-nav-bar"], #global-nav-bar');if(r&&typeof r.getBoundingClientRect=="function"){let i=r.getBoundingClientRect();i.height>20&&i.bottom>0&&i.bottom<120&&(t=Math.round(i.bottom))}if(t===0){let i=document.querySelector('.Root__top-bar, .main-topBar-container, header[data-testid="topbar"]');if(i&&typeof i.getBoundingClientRect=="function"){let a=i.getBoundingClientRect();a.height>20&&a.bottom>0&&a.bottom<120&&(t=Math.round(a.bottom))}}let n=0,o=document.querySelector('[data-testid="now-playing-bar"], .Root__now-playing-bar, footer');if(o&&typeof o.getBoundingClientRect=="function"){let i=o.getBoundingClientRect();i.height>40&&i.height<160&&(n=Math.round(i.height))}e.style.setProperty("--crate-drawer-top",`${t}px`),e.style.setProperty("--crate-drawer-bottom",`${n}px`),e.classList?.toggle?.("crate-drawer--docked",t>0||n>0)}catch{}}function By(){try{let e=globalThis.localStorage?.getItem(xf),t=Number(e);if(Number.isFinite(t)&&t>=js&&t<=_f)return Math.round(t)}catch{}return null}function Hy(e){try{globalThis.localStorage?.setItem(xf,String(Math.round(e)))}catch{}}var no=null;function Ma(e,t){if(e.textContent="",t!=null){if(Array.isArray(t)){for(let r of t)r!=null&&e.appendChild(r);return}if(typeof t=="string"){e.textContent=t;return}e.appendChild(t)}}function kf(e){try{e?.focus?.()}catch{}}function wf(e){let t=typeof document<"u"?document.activeElement:null;return!t||t===e||!e.contains?.(t)?null:t.dataset?.crateFocus||""}function vf(e,t,r){if(r===null)return;let n=null;if(r){for(let o of t.querySelectorAll?.("[data-crate-focus]")??[])if(o.dataset?.crateFocus===r&&!o.disabled){n=o;break}}kf(n??e)}function La(){if(zs(),!no)return;let e=no;no=null,typeof document<"u"&&document.removeEventListener("keydown",e.onKeyDown,!0),typeof window<"u"&&typeof window.removeEventListener=="function"&&e.onResize&&window.removeEventListener("resize",e.onResize),e.root.classList?.remove("crate-drawer--open"),e.root.remove?.(),e.controller.signal.aborted||e.controller.abort(new DOMException("Drawer closed","AbortError"));try{e.onClose?.()}catch(t){console.warn("Diaton: drawer onClose handler failed",t)}if(e.previousFocus&&e.previousFocus.isConnected)try{e.previousFocus.focus()}catch{}}function Ia({title:e="",subtitle:t="",body:r=null,footer:n=null,onClose:o}={}){no&&La();let i=typeof document<"u"&&document.activeElement?document.activeElement:null,a=new AbortController,s=m("aside","crate-drawer");s.setAttribute("role","dialog"),s.setAttribute("aria-modal","false"),s.tabIndex=-1,Xa();let c=By();c&&s.style?.setProperty&&s.style.setProperty("--crate-drawer-width",`${c}px`);let l=m("div","crate-drawer__resizer");l.setAttribute("role","separator"),l.setAttribute("aria-orientation","vertical"),l.setAttribute("aria-label","Resize panel"),l.addEventListener("pointerdown",b=>{if(b.button!==0||typeof window>"u")return;b.preventDefault();let S=b.clientX,k=typeof s.getBoundingClientRect=="function"?s.getBoundingClientRect().width:c||480;s.classList?.add("crate-drawer--resizing");let R=q=>{let ee=Math.min(_f,Math.round((window.innerWidth||1280)*.82)),te=Math.max(js,Math.min(ee,Math.round(k+(S-q.clientX))));s.style?.setProperty?.("--crate-drawer-width",`${te}px`)},$=()=>{if(s.classList?.remove("crate-drawer--resizing"),window.removeEventListener("pointermove",R),window.removeEventListener("pointerup",$),typeof s.getBoundingClientRect=="function"){let q=Math.round(s.getBoundingClientRect().width);q>=js&&Hy(q)}};window.addEventListener("pointermove",R),window.addEventListener("pointerup",$)});let d=m("div","crate-drawer__head"),p=m("div","crate-drawer__heading"),u=m("h2","crate-drawer__title",e);u.id="crate-drawer-title",s.setAttribute("aria-labelledby",u.id),p.appendChild(u);let f=m("div","crate-picker__hint",t);f.setAttribute("role","status"),f.setAttribute("aria-live","polite"),f.setAttribute("aria-atomic","true"),f.hidden=!t,p.appendChild(f);let h=m("button","crate-drawer__close","\xD7");h.type="button",h.setAttribute("aria-label","Close drawer"),h.addEventListener("click",()=>La()),d.append(p,h);let g=m("div","crate-drawer__body");Ma(g,r);let w=m("div","crate-drawer__foot");Ma(w,n),w.hidden=n==null,s.append(l,d,g,w),document.body.appendChild(s),bf(s);let y=()=>bf(s);typeof window<"u"&&typeof window.addEventListener=="function"&&window.addEventListener("resize",y,{passive:!0}),s.offsetWidth,s.classList.add("crate-drawer--open"),kf(s);let E=b=>{b.key==="Escape"&&(b.preventDefault(),b.stopPropagation(),b.stopImmediatePropagation?.(),La())};return document.addEventListener("keydown",E,!0),no={root:s,controller:a,onClose:o,onKeyDown:E,onResize:y,previousFocus:i},{root:s,bodyEl:g,footerEl:w,signal:a.signal,setTitle(b){u.textContent=b??""},setSubtitle(b){f.textContent=b??"",f.hidden=!b},setBody(b){let S=wf(g),k=g.scrollTop||0;Ma(g,b),k>0&&(g.scrollTop=k),vf(s,g,S)},setFooter(b){let S=wf(w);Ma(w,b),w.hidden=b==null,vf(s,w,S)},close:La}}var Uy=12,Wy=20,Le=1e-12,dt=.1,Ks=2048,zy=.15,jy=.99,qy=21e4,Ky=9e4,Vy=18e4,Gy=4,Yy=new Set(["smooth","warmup-peak","peak-cooldown","wave","staircase","tempo-ramp"]),qs=[[0,.55],[.38,.85],[.58,.45],[.85,.98],[1,.65]],Da=0,Ra=1,Pa=2,Xy=["steady","build","cooldown"],Qy={classic:{key:.6,tempo:.25,energy:.15},dynamic:{key:.5,tempo:.3,energy:.2},"tempo-first":{key:.2,tempo:.6,energy:.2}};function Rr(e){return typeof e=="number"&&Number.isFinite(e)&&e>0}function Dr(e){return typeof e=="number"&&Number.isFinite(e)}function oo(e){return e<0?0:e>1?1:e}function Zy(e){return Yy.has(e)?e:"smooth"}function Jy(e){return e==="dynamic"||e==="tempo-first"?e:"classic"}function eb(e){return typeof e=="number"&&Number.isFinite(e)&&e>=0?Math.floor(e):1}function tb(e){return e==="dark-to-bright"||e==="bright-to-dark"?e:"off"}function Af(e,t=e){if(!e||!t)return null;let r=t.tempo??e.tempo;if(!Rr(r))return null;let n=he(t.camelot??e.camelot)??ye(t.key??e.key,t.mode??e.mode);if(!n)return null;let o=At(n),i=t.key??e.key,a=t.mode??e.mode,s=jr(i,a)?i:o.key,c=jr(i,a)?a:o.mode,l=Dr(t.energy)?t.energy:Dr(e.energy)?e.energy:null,d=Dr(t.valence)?t.valence:Dr(e.valence)?e.valence:null,p=t.time_signature??t.timeSignature??e.time_signature??e.timeSignature,u=typeof p=="number"&&Number.isFinite(p)&&p>0?Math.round(p):null,f=typeof e.uri=="string"?e.uri:"",h=e.id??(f.startsWith("spotify:track:")?f.split(":")[2]??"":"");return{uri:f,id:h,title:e.title||e.name||h,artist:e.artist||"",key:s,mode:c,name:Pe(s,c),camelot:n,tempo:r,energy:l,valence:d,time_signature:u}}function Vs(e){return(typeof e?.artist=="string"?e.artist:"").split(",")[0].trim().toLowerCase()}function rb(e,t){let r=Vs(e);return r&&r===Vs(t)?dt:0}function Cf(e,t,{bias:r="steady"}={}){return Fi(e,t,{bias:r})-rb(e,t)}function Ef(e){let t=typeof e?.duration_ms=="number"&&Number.isFinite(e.duration_ms)&&e.duration_ms>0?e.duration_ms:qy,r=t>=3e5?3e4:t>=21e4?2e4:1e4;return Math.max(Ky,t-r)}function ao(e){if(!Array.isArray(e)||e.length===0)return 0;let t=0;for(let r=0;r<e.length;r+=1)t+=Ef(e[r]);return t}function Sf(e,t,r){let n=t.length;if(n===0)return;if(n===1){let a=t[0];r[a]=oo(.75*.5+.25*e[a]);return}let o=t.slice().sort((a,s)=>e[a]-e[s]||a-s),i=0;for(;i<n;){let a=i;for(;a+1<n&&e[o[a+1]]===e[o[i]];)a+=1;let c=(i+a)*.5/(n-1);for(let l=i;l<=a;l+=1){let d=o[l];r[d]=oo(.75*c+.25*e[d])}i=a+1}}function nb(e){let t=e.length,r=new Float64Array(t),n=new Float64Array(t),o=new Float64Array(t),i=new Float64Array(t).fill(NaN),a=new Float64Array(t).fill(NaN),s=1/0,c=-1/0;for(let u=0;u<t;u+=1){let f=e[u]?.tempo;Rr(f)&&(f<s&&(s=f),f>c&&(c=f))}let l=c>s?c-s:0,d=new Array(t),p=[];for(let u=0;u<t;u+=1){d[u]=u;let f=e[u],h=Rr(f?.tempo)&&l>0?(f.tempo-s)/l:.5;r[u]=h;let g=Dr(f?.energy)?oo(f.energy/100):.5;n[u]=oo(.7*g+.3*h),Dr(f?.valence)&&(i[u]=oo(f.valence/100),p.push(u))}return Sf(n,d,o),Sf(i,p,a),{normTempo:r,intensity:o,valence:a,validValenceCount:p.length}}function ob(e){if(e<=0)return .55;if(e>=1)return .65;for(let t=1;t<qs.length;t+=1){let[r,n]=qs[t-1],[o,i]=qs[t];if(e<=o)return n+(e-r)/(o-r)*(i-n)}return .65}function ab(e,t){return e==="warmup-peak"?t:e==="peak-cooldown"?1-t:e==="wave"?ob(t):e==="staircase"?t<.25?.3:t<.5?.55:t<.75?.8:.95:e==="tempo-ramp"?t:NaN}function ib(e,t){return e==="dark-to-bright"?.15+.7*t:e==="bright-to-dark"?.85-.7*t:NaN}function sb(e,t,r){if(!e||!t||r===Da)return 0;let n=(t.number-e.number+12)%12;return r===Ra&&e.letter==="A"&&t.letter==="B"&&n===3||r===Pa&&e.letter==="B"&&t.letter==="A"&&n===9?.08:0}function cb(e,t,r,n){let o=e!=="smooth",i=new Float64Array(n),a=new Float64Array(n),s=new Int8Array(n),c=Math.max(1,n-1);for(let u=0;u<n;u+=1){let f=n>1?u/c:0;i[u]=o?ab(e,f):NaN,a[u]=t?ib(r,f):NaN}let l=Da,d=!0,p=new Int32Array(n+1);if(o&&n>1){for(let u=1;u<n;u+=1){let f=i[u]-i[u-1],h=f>.01?Ra:f<-.01?Pa:Da;s[u]=h,u===1?l=h:(h!==l&&(d=!1),p[u]=p[u-1]+(h!==s[u-1]?1:0))}p[n]=p[n-1]}return{arcTargetAt:i,moodTargetAt:a,stepBiasAt:s,biasChanges:p,uniformBias:l,isUniformBias:d}}function lb(e,t,r){let n=e.length,o=new Int32Array(n).fill(-1),i=new Map,a=[];for(let d=0;d<n;d+=1){let p=Vs(e[d]);if(!p)continue;let u=i.get(p);u===void 0&&(u=a.length,i.set(p,u),a.push(0)),o[d]=u,a[u]+=1}let s=Math.max(1,r),c=new Int32Array(a.length),l=0;for(let d=0;d<a.length;d+=1){let p=a[d],u=0;t>0&&p>1&&(t===1?u=p<s?1:0:u=Math.max(0,Math.min(t,Math.floor(s/p)-1))),c[d]=u,u>l&&(l=u)}return{artistId:o,artistWindowById:c,maxArtistW:l}}function Na(e,{arc:t="smooth",harmonicStyle:r="classic",artistWindow:n=1,moodDirection:o="off",targetLength:i=null}={}){let a=e.length,s=i!==null?i:a,c=Zy(t),l=Jy(r),d=Qy[l],p=eb(n),u=tb(o),{normTempo:f,intensity:h,valence:g,validValenceCount:w}=nb(e),y=u!=="off"&&a>0&&w*2>=a,E=c!=="smooth",b=E?.45:y?.25:0,S=l==="dynamic"?2:1,k=l==="dynamic",R=c==="tempo-ramp",{arcTargetAt:$,moodTargetAt:q,stepBiasAt:ee,biasChanges:te,uniformBias:H,isUniformBias:z}=cb(c,y,u,s),{artistId:B,artistWindowById:oe,maxArtistW:x}=lb(e,p,s),v=e.map(zo),W=new Float64Array(a),A=new Float64Array(a);for(let M=0;M<a;M+=1)W[M]=Rr(v[M].tempo)?v[M].tempo:NaN,A[M]=Dr(v[M].energy)?v[M].energy:NaN;let N=(M,O,P,I,T)=>{let L=Xy[T],J=v[M],ae=v[O],U=S*Oi(J.key,ae.key,L);k&&(U+=sb(J.key,ae.key,T));let re=Math.min(1,P+U),ne=A[M],se=A[O],fe=ne===ne&&se===se?$i(ne,se,L):.5;return re*d.key+I+fe*d.energy},_=(M,O,P)=>{let I=P.tempo*d.tempo-P.meterPenalty;if(R){let T=W[M],L=W[O];T===T&&L===L&&L<T*jy&&(I-=zy)}return I},D;if(a<=Ks&&z){let M=new Float64Array(a*a).fill(NaN);D=(O,P)=>{let I=O*a+P,T=M[I];if(T!==T){let L=Pn(v[O],v[P]);T=N(O,P,L.keyBase,_(O,P,L),H),M[I]=T}return T}}else if(a<=Ks){let M=[0,0,0];for(let T=1;T<s;T+=1)M[ee[T]]+=1;let O=Da;M[Ra]>M[O]&&(O=Ra),M[Pa]>M[O]&&(O=Pa);let P=new Float64Array(a*a).fill(NaN),I=new Map;D=(T,L,J)=>{let ae=ee[J],U=T*a+L;if(ae===O){let se=P[U];if(se!==se){let fe=Pn(v[T],v[L]);se=N(T,L,fe.keyBase,_(T,L,fe),O),P[U]=se}return se}let re=U*3+ae,ne=I.get(re);if(ne===void 0){let se=Pn(v[T],v[L]);ne=N(T,L,se.keyBase,_(T,L,se),ae),I.set(re,ne)}return ne}}else{let M=new Map;D=(O,P,I)=>{let T=O*a+P,L=M.get(T);if(L===void 0){let ae=Pn(v[O],v[P]);L={keyBase:ae.keyBase,rest:_(O,P,ae)},M.set(T,L)}let J=z?H:ee[I];return N(O,P,L.keyBase,L.rest,J)}}let K=R?f:h,Q;b===0?Q=()=>0:E&&y?Q=(M,O)=>{let P=1-Math.abs(K[M]-$[O]),I=g[M],T=I===I?1-Math.abs(I-q[O]):1;return .7*P+.3*T}:E?Q=(M,O)=>1-Math.abs(K[M]-$[O]):Q=(M,O)=>{let P=g[M];return P===P?1-Math.abs(P-q[O]):1};let X=Math.max(1,s-1),G=(1-b)/X,F=s>0?b/s:0,Z=1/X;return{n:a,m:s,tracks:e,arc:c,harmonicStyle:l,artistWindow:p,moodDirection:u,moodActive:y,hasShape:E,alphaArc:b,pairWeight:G,arcWeight:F,penaltyWeight:Z,pairAt:D,arcFit:Q,intensity:h,normTempo:f,valence:g,artistId:B,artistWindowById:oe,maxArtistW:x,isUniformBias:z,biasChanges:te}}function Tf(e,t){let r=t.length;if(r===0)return 0;if(r===1)return e.alphaArc>0?e.alphaArc*e.arcFit(t[0],0):0;let{pairAt:n,arcFit:o,alphaArc:i,pairWeight:a,arcWeight:s,penaltyWeight:c,artistId:l,artistWindowById:d,maxArtistW:p}=e,u=0;for(let h=1;h<r;h+=1)u+=n(t[h-1],t[h],h);let f=a*u;if(i>0){let h=0;for(let g=0;g<r;g+=1)h+=o(t[g],g);f+=s*h}if(p>0){let h=0;for(let g=1;g<r;g+=1){let w=l[t[g]];if(w<0)continue;let y=d[w];if(y<=0)continue;let E=y<g?y:g;for(let b=1;b<=E;b+=1)l[t[g-b]]===w&&(h+=dt*((y-b+1)/y))}f-=c*h}return f}function db(e,{arc:t="smooth",harmonicStyle:r="classic",artistWindow:n=1,moodDirection:o="off"}={}){if(!Array.isArray(e)||e.length===0)return 0;let i=Na(e,{arc:t,harmonicStyle:r,artistWindow:n,moodDirection:o}),a=new Int32Array(e.length);for(let s=0;s<e.length;s+=1)a[s]=s;return Tf(i,a)}function Mf(e,{startUri:t=null,endUri:r=null,fixed:n=null}={}){let o=e.length,i=new Int32Array(o).fill(-1),a=new Uint8Array(o),s=u=>u?e.findIndex(f=>f?.uri===u):-1,c=(u,f)=>{i[f]=u,a[u]=1},l=s(t);l>=0&&c(l,0);let d=s(r);d>=0&&!a[d]&&o>1&&c(d,o-1);let p=[];for(let u of Array.isArray(n)?n:[]){let f=s(u?.uri),h=Number(u?.index);f<0||!Number.isFinite(h)||p.push({track:f,index:Math.max(0,Math.min(o-1,Math.round(h)))})}p.sort((u,f)=>u.index-f.index||u.track-f.track);for(let{track:u,index:f}of p)if(!a[u])for(let h=0;h<o;h+=1){let g=f-h,w=f+h;if(g>=0&&i[g]<0){c(u,g);break}if(w<o&&i[w]<0){c(u,w);break}}return i}function Lf(e,t={}){if(!Array.isArray(e))return[];let r=Mf(e,t||{});return Array.from(r,n=>n>=0?e[n]:null)}function If(e){return e<=200?8:e<=400?6:e<=800?3:e<=Ks?2:1}function Df(e,t,r){let{tracks:n,arc:o,intensity:i}=e;if(t.length===0)return[];if(o==="warmup-peak"||o==="staircase")return t.slice().sort((u,f)=>i[u]-i[f]||u-f).slice(0,r);if(o==="peak-cooldown")return t.slice().sort((u,f)=>i[f]-i[u]||u-f).slice(0,r);if(o==="wave")return t.slice().sort((u,f)=>Math.abs(i[u]-.55)-Math.abs(i[f]-.55)||u-f).slice(0,r);if(o==="tempo-ramp")return t.slice().sort((u,f)=>{let h=Rr(n[u]?.tempo)?n[u].tempo:1/0,g=Rr(n[f]?.tempo)?n[f].tempo:1/0;return h-g||u-f}).slice(0,r);let a=t.filter(u=>Rr(n[u]?.tempo));if(a.length===0)return[t[0]];let s=a.slice().sort((u,f)=>n[u].tempo-n[f].tempo||u-f),c=n[s[Math.floor(s.length/2)]].tempo,l=a[0],d=1/0;for(let u of a){let f=Math.abs(n[u].tempo-c);f<d&&(d=f,l=u)}let p=[l];for(let u of[0,1,.25,.75,.5,.125,.875]){let f=s[Math.round(u*(s.length-1))];p.includes(f)||p.push(f)}return p.slice(0,r)}function Rf(e,t,r){let{n,pairAt:o,arcFit:i,alphaArc:a,pairWeight:s,arcWeight:c,penaltyWeight:l,artistId:d,artistWindowById:p,maxArtistW:u}=e,f=t.length,h=new Int32Array(f),g=new Uint8Array(n);for(let y=0;y<f;y+=1)t[y]>=0&&(g[t[y]]=1);r>=0&&(g[r]=1);let w=[];for(let y=0;y<n;y+=1)g[y]||w.push(y);for(let y=0;y<f;y+=1){if(t[y]>=0){h[y]=t[y];continue}if(y===0&&r>=0){h[0]=r;continue}let E=y>0?h[y-1]:-1,b=y+1<f?t[y+1]:-1,S=0,k=-1/0;for(let R=0;R<w.length;R+=1){let $=w[R],q=E>=0?s*o(E,$,y):0;if(a>0&&(q+=c*i($,y)),b>=0&&(q+=s*o($,b,y+1)),u>0){let ee=d[$];if(ee>=0){let te=p[ee];if(te>0){let H=te<y?te:y;for(let B=1;B<=H;B+=1)d[h[y-B]]===ee&&(q-=l*(dt*((te-B+1)/te)));let z=te<f-1-y?te:f-1-y;for(let B=1;B<=z;B+=1){let oe=t[y+B];oe>=0&&d[oe]===ee&&(q-=l*(dt*((te-B+1)/te)))}}}}q>k&&(k=q,S=R)}h[y]=w.splice(S,1)[0]}return h}function Ir(e,t,r,n){let{penaltyWeight:o,artistId:i,artistWindowById:a,maxArtistW:s}=e;if(s<=0)return 0;let c=t.length,l=r-s>0?r-s:0,d=n+s<c-1?n+s:c-1,p=0;for(let u=l+1;u<=d;u+=1){let f=i[t[u]];if(f<0)continue;let h=a[f];if(h<=0)continue;let g=u-l,w=h<g?h:g;for(let y=1;y<=w;y+=1)i[t[u-y]]===f&&(p+=dt*((h-y+1)/h))}return o*p}function Xe(e,t,r,n){let{pairAt:o,arcFit:i,alphaArc:a,pairWeight:s,arcWeight:c,maxArtistW:l}=e,d=t.length,p=r>0?r:0,u=n<d-1?n:d-1,f=0,h=p>1?p:1,g=u+1<d-1?u+1:d-1,w=0;for(let y=h;y<=g;y+=1)w+=o(t[y-1],t[y],y);if(f+=s*w,a>0){let y=0;for(let E=p;E<=u;E+=1)y+=i(t[E],E);f+=c*y}return l>0&&(f-=Ir(e,t,p,u)),f}function Lr(e,t,r){let n=t,o=r;for(;n<o;){let i=e[n];e[n]=e[o],e[o]=i,n+=1,o-=1}}function Pf(e,t,r){let n=t.length;if(n<3)return t;let o=Wy,i=n>250?5:Uy,a=e.maxArtistW,s=new Int32Array(n),c=new Int32Array(n),l=-1;for(let z=0;z<n;z+=1)r[z]>=0&&(l=z),s[z]=l;l=n;for(let z=n-1;z>=0;z-=1)r[z]>=0&&(l=z),c[z]=l;let d=z=>r[z]>=0,p=!1,u=!1,f=!1;for(let z=0;z<n&&!p;z+=1)d(z)?f=u:f?p=!0:u=!0;let{pairAt:h,arcFit:g,alphaArc:w,pairWeight:y,arcWeight:E,penaltyWeight:b,artistId:S,artistWindowById:k,isUniformBias:R,biasChanges:$}=e,q=(z,B,oe)=>{let x=y*h(z,B,oe);if(a===1){let v=S[B];v>=0&&v===S[z]&&k[v]===1&&(x-=b*dt)}return x},ee=a>1?new Float64Array(n):null,te=()=>{if(!ee)return;let z=0;ee[0]=0;for(let B=1;B<n;B+=1){let oe=S[t[B]];if(oe>=0){let x=k[oe];if(x>0){let v=x<B?x:B;for(let W=1;W<=v;W+=1)S[t[B-W]]===oe&&(z+=b*(dt*((x-W+1)/x)))}}ee[B]=z}},H=(z,B)=>{let oe=B+a<n-1?B+a:n-1;return ee[oe]-(z>0?ee[z-1]:0)};for(let z=0;z<i;z+=1){let B=!1;for(let x=0;x<n-1;x+=1){if(d(x)||d(x+1))continue;let v=Xe(e,t,x,x+1);Lr(t,x,x+1),Xe(e,t,x,x+1)>v+Le?B=!0:Lr(t,x,x+1)}ee&&te();for(let x=0;x<n-1;x+=1){if(d(x))continue;let v=Math.min(n-1,x+o,c[x]-1);if(v<x+2)continue;let W=x>1?x:1,A=v+1<n-1?v+1:n-1;if(R||$[A]===$[W]){let _=W,D=x>0?t[x-1]:-1,K=t[x],Q=h(K,t[x+1],_),X=h(t[x+1],K,_);for(let G=x+2;G<=v;G+=1){let F=t[G],Z=t[G-1];Q+=h(Z,F,_),X+=h(F,Z,_);let M=G+1<n?t[G+1]:-1,O=y*((D>=0?h(D,F,_)-h(D,K,_):0)+(M>=0?h(K,M,_)-h(F,M,_):0)+(X-Q));if(w>0){let P=0;for(let I=x;I<=G;I+=1){let T=t[I];P+=g(T,x+G-I)-g(T,I)}O+=E*P}if(a===1){let P=0;if(D>=0){let I=S[D];I>=0&&k[I]===1&&(S[F]===I&&(P+=dt),S[K]===I&&(P-=dt))}if(M>=0){let I=S[M];I>=0&&k[I]===1&&(S[K]===I&&(P+=dt),S[F]===I&&(P-=dt))}O-=b*P}else if(a>1){if(O+H(x,G)<=Le)continue;let P=Ir(e,t,x,G);Lr(t,x,G);let I=Ir(e,t,x,G);if(O-=I-P,O>Le){B=!0,te(),K=t[x],Q=0,X=0;for(let T=x+1;T<=G;T+=1)Q+=h(t[T-1],t[T],_),X+=h(t[T],t[T-1],_);continue}Lr(t,x,G);continue}if(O>Le){Lr(t,x,G),B=!0,K=t[x];let P=Q;Q=X,X=P}}continue}for(let _=x+2;_<=v;_+=1){let D=Xe(e,t,x,_);Lr(t,x,_),Xe(e,t,x,_)>D+Le?(B=!0,ee&&te()):Lr(t,x,_)}}let oe=n>250&&z>=1?1:3;for(let x=1;x<=oe;x+=1)if(!(n<=x+1))for(let v=0;v<=n-x;v+=1){if(d(v)||c[v]<v+x)continue;let W=Math.max(0,v-o,s[v]+1),A=Math.min(n-x,v+o,c[v]-x);if(W>=A)continue;let N=t[v],_=x>1?t[v+1]:0,D=x>2?t[v+2]:0,K=x===1?N:x===2?_:D,Q=W>1?W:1,X=A+x<n-1?A+x:n-1,G=R||$[X]===$[Q];if(G&&a<=1){let F=Q,Z=v>0?t[v-1]:-1,M=v+x<n?t[v+x]:-1,O=(Z>=0&&M>=0?q(Z,M,F):0)-(Z>=0?q(Z,N,F):0)-(M>=0?q(K,M,F):0),P=-1,I=Le,T=0;for(let L=v-1;L>=W;L-=1){if(w>0){let se=t[L];T+=E*(g(se,L+x)-g(se,L))}if(x===1&&L===v-1)continue;let J=L>0?t[L-1]:-1,ae=t[L],U=(J>=0?q(J,N,F):0)+q(K,ae,F)-(J>=0?q(J,ae,F):0),re=0;w>0&&(re=E*(g(N,L)-g(N,v)),x>1&&(re+=E*(g(_,L+1)-g(_,v+1))),x>2&&(re+=E*(g(D,L+2)-g(D,v+2))));let ne=O+U+T+re;ne>I&&(I=ne,P=L)}T=0;for(let L=v+1;L<=A;L+=1){if(w>0){let se=t[L+x-1];T+=E*(g(se,L-1)-g(se,L+x-1))}let J=t[L+x-1],ae=L+x<n?t[L+x]:-1,U=q(J,N,F)+(ae>=0?q(K,ae,F):0)-(ae>=0?q(J,ae,F):0),re=0;w>0&&(re=E*(g(N,L)-g(N,v)),x>1&&(re+=E*(g(_,L+1)-g(_,v+1))),x>2&&(re+=E*(g(D,L+2)-g(D,v+2))));let ne=O+U+T+re;ne>I&&(I=ne,P=L)}P>=0&&(P<v?t.copyWithin(P+x,P,v):t.copyWithin(v,v+x,P+x),t[P]=N,x>1&&(t[P+1]=_),x>2&&(t[P+2]=D),B=!0);continue}if(G&&a>1){let F=Q,Z=v>0?t[v-1]:-1,M=v+x<n?t[v+x]:-1,O=y*((Z>=0&&M>=0?h(Z,M,F):0)-(Z>=0?h(Z,N,F):0)-(M>=0?h(K,M,F):0)),P=!1,I=0;for(let T=v-1;T>=W;T-=1){if(w>0){let fe=t[T];I+=E*(g(fe,T+x)-g(fe,T))}if(x===1&&T===v-1)continue;let L=T>0?t[T-1]:-1,J=t[T],ae=y*((L>=0?h(L,N,F):0)+h(K,J,F)-(L>=0?h(L,J,F):0)),U=0;w>0&&(U=E*(g(N,T)-g(N,v)),x>1&&(U+=E*(g(_,T+1)-g(_,v+1))),x>2&&(U+=E*(g(D,T+2)-g(D,v+2))));let re=O+ae+I+U;if(re+H(T,v+x-1)<=Le)continue;let ne=Ir(e,t,T,v+x-1);t.copyWithin(T+x,T,v),t[T]=N,x>1&&(t[T+1]=_),x>2&&(t[T+2]=D);let se=Ir(e,t,T,v+x-1);if(re-(se-ne)>Le){B=!0,P=!0,te();break}t.copyWithin(T,T+x,v+x),t[v]=N,x>1&&(t[v+1]=_),x>2&&(t[v+2]=D)}if(P)continue;I=0;for(let T=v+1;T<=A;T+=1){if(w>0){let fe=t[T+x-1];I+=E*(g(fe,T-1)-g(fe,T+x-1))}let L=t[T+x-1],J=T+x<n?t[T+x]:-1,ae=y*(h(L,N,F)+(J>=0?h(K,J,F):0)-(J>=0?h(L,J,F):0)),U=0;w>0&&(U=E*(g(N,T)-g(N,v)),x>1&&(U+=E*(g(_,T+1)-g(_,v+1))),x>2&&(U+=E*(g(D,T+2)-g(D,v+2))));let re=O+ae+I+U;if(re+H(v,T+x-1)<=Le)continue;let ne=Ir(e,t,v,T+x-1);t.copyWithin(v,v+x,T+x),t[T]=N,x>1&&(t[T+1]=_),x>2&&(t[T+2]=D);let se=Ir(e,t,v,T+x-1);if(re-(se-ne)>Le){B=!0,te();break}t.copyWithin(v+x,v,T),t[v]=N,x>1&&(t[v+1]=_),x>2&&(t[v+2]=D)}continue}for(let F=W;F<=A;F+=1){if(F===v||x===1&&F===v-1)continue;let Z=F<v?F:v,M=F<v?v+x-1:F+x-1,O=Xe(e,t,Z,M);if(F<v?t.copyWithin(F+x,F,v):t.copyWithin(v,v+x,F+x),t[F]=N,x>1&&(t[F+1]=_),x>2&&(t[F+2]=D),Xe(e,t,Z,M)>O+Le){B=!0,ee&&te();break}F<v?t.copyWithin(F,F+x,v+x):t.copyWithin(v+x,v,F),t[v]=N,x>1&&(t[v+1]=_),x>2&&(t[v+2]=D)}}if(p){let x=2*a+1;for(let v=0;v<n-2;v+=1){if(d(v))continue;let W=Math.min(n-1,v+o);for(let A=v+2;A<=W;A+=1){if(d(A))continue;let N=A-v<=x,_=N?Xe(e,t,v,A):Xe(e,t,v,v)+Xe(e,t,A,A),D=t[v];t[v]=t[A],t[A]=D,(N?Xe(e,t,v,A):Xe(e,t,v,v)+Xe(e,t,A,A))>_+Le?B=!0:(t[A]=t[v],t[v]=D)}}}if(!B)break}return t}function Oa(e,{startUri:t=null,arc:r="smooth",harmonicStyle:n="classic",artistWindow:o=1,moodDirection:i="off",constraints:a=null,starts:s=null}={}){if(!Array.isArray(e)||e.length===0)return[];if(e.length===1)return e.slice();let c=e.length,l=Mf(e,{startUri:a?.startUri??t,endUri:a?.endUri??null,fixed:a?.fixed??null}),d=Na(e,{arc:r,harmonicStyle:n,artistWindow:o,moodDirection:i}),p=[-1];if(l[0]<0){let h=new Uint8Array(c);for(let y=0;y<c;y+=1)l[y]>=0&&(h[l[y]]=1);let g=[];for(let y=0;y<c;y+=1)h[y]||g.push(y);let w=Number.isFinite(s)&&s>=1?Math.floor(s):If(c);p=Df(d,g,w)}let u=null,f=-1/0;for(let h of p){let g=Pf(d,Rf(d,l,h),l),w=Tf(d,g);(u===null||w>f+Le)&&(u=g,f=w)}return Array.from(u,h=>e[h])}function gn(e,t,r,n,o){let i=new Int32Array(t).fill(-1),a=new Uint8Array(e),s=(c,l)=>{i[l]=c,a[c]=1};r>=0&&t>0&&s(r,0),n>=0&&!a[n]&&t>1&&s(n,t-1);for(let{track:c,index:l}of o){if(a[c])continue;if(t<=2){for(let f=0;f<t;f+=1)if(i[f]<0){s(c,f);break}continue}let d=1+Math.round(l/Math.max(1,e-1)*Math.max(0,t-3)),p=Math.max(1,Math.min(t-2,d)),u=!1;for(let f=0;f<=t-2;f+=1){let h=p-f,g=p+f;if(h>=1&&i[h]<0){s(c,h),u=!0;break}if(g<=t-2&&i[g]<0){s(c,g),u=!0;break}}if(!u)for(let f=0;f<t;f+=1){let h=p-f,g=p+f;if(h>=0&&i[h]<0){s(c,h);break}if(g<t&&i[g]<0){s(c,g);break}}}return i}function Nf(e,{targetMinutes:t=null,arc:r="smooth",harmonicStyle:n="classic",artistWindow:o=1,moodDirection:i="off",constraints:a=null,starts:s=null}={}){if(!Array.isArray(e)||e.length===0)return{order:[],excluded:[],overBudgetFloor:!1};let c={arc:r,harmonicStyle:n,artistWindow:o,moodDirection:i,constraints:a,starts:s};if(!Number.isFinite(t)||t<=0)return{order:Oa(e,c),excluded:[],overBudgetFloor:!1};let l=e.length,d=t*6e4,p=new Float64Array(l),u=0;for(let M=0;M<l;M+=1){let O=Ef(e[M]);p[M]=O,u+=O}let f=M=>M?e.findIndex(O=>O?.uri===M):-1,h=f(a?.startUri??null),g=f(a?.endUri??null),w=g>=0&&g!==h?g:-1,y=new Set;h>=0&&y.add(h),w>=0&&y.add(w);let E=[];for(let M of Array.isArray(a?.fixed)?a.fixed:[]){let O=f(M?.uri),P=Number(M?.index);O<0||!Number.isFinite(P)||y.has(O)||(y.add(O),E.push({track:O,index:Math.max(0,Math.min(l-1,Math.round(P)))}))}E.sort((M,O)=>M.index-O.index||M.track-O.track);let b=y.size,S=0;for(let M of y)S+=p[M];if(b>0&&S>d){let M=gn(l,b,h,w,E),O=Array.from(M,I=>e[I]),P=e.filter((I,T)=>!y.has(T));return{order:O,excluded:P,overBudgetFloor:!0}}if(u<=d)return{order:Oa(e,c),excluded:[],overBudgetFloor:!1};let k=Array.from(p).sort((M,O)=>M-O),R=k[Math.floor(k.length/2)],$=Math.min(l,Math.max(2,b)),q=Math.max($,Math.min(l,Math.round(d/R))),ee=M=>.5*(Math.abs(M-d)/Math.max(6e4,d)),te=M=>{let O=0;for(let P=0;P<M.length;P+=1)O+=p[M[P]];return O},H=M=>{let O=Array.from(M,T=>e[T]),P=db(O,{arc:r,harmonicStyle:n,artistWindow:o,moodDirection:i}),I=te(M);return{subScore:P,durMs:I,combined:P-ee(I)}},z=gn(l,q,h,w,E),B=Na(e,{arc:r,harmonicStyle:n,artistWindow:o,moodDirection:i,targetLength:q}),oe=[-1];if(z[0]<0){let M=[];for(let P=0;P<l;P+=1)y.has(P)||M.push(P);let O=Number.isFinite(s)&&s>=1?Math.floor(s):Math.min(6,If(l));oe=Df(B,M,O)}let x=[],v={subScore:-1/0,durMs:0,combined:-1/0};for(let M of oe){let O=Array.from(Rf(B,z,M)),P=H(O);(x.length===0||P.combined>v.combined+Le)&&(x=O,v=P)}for(let M=0;M<Gy;M+=1){let O=!1,P=x.length,I=gn(l,P,h,w,E),T=new Uint8Array(l);for(let L=0;L<P;L+=1)T[x[L]]=1;for(let L=0;L<P;L+=1){if(I[L]>=0)continue;let J=x[L],ae=-1,U=v;for(let re=0;re<l;re+=1){if(T[re])continue;x[L]=re;let ne=H(x);ne.combined>U.combined+Le&&(ae=re,U=ne)}ae>=0?(T[J]=0,T[ae]=1,x[L]=ae,v=U,O=!0):x[L]=J}for(let L=0;L<l;L+=1){let J=v.durMs-d,ae=Math.abs(J)<=Vy,U=x.length,re=new Uint8Array(l);for(let ne=0;ne<U;ne+=1)re[x[ne]]=1;if(J<0&&U<l){let ne=U+1,se=gn(l,ne,h,w,E),fe=x.filter(j=>!y.has(j)),de=null,ue=v,De=Math.abs(J);for(let j=0;j<l;j+=1){if(re[j])continue;let Y=v.durMs+p[j],ge=Math.abs(Y-d);if(ae&&ge>=De)continue;let xe=fe.length,Be=fe.slice();Be.splice(xe,0,j);let He=new Array(ne),_e=0;for(let Ee=0;Ee<ne;Ee+=1)He[Ee]=se[Ee]>=0?se[Ee]:Be[_e++];let Oe=H(He);(Oe.combined>ue.combined+Le||!ae&&ge<De-1e3&&Oe.combined>=ue.combined-.05)&&(de=He,ue=Oe,De=ge)}if(de){x=de,v=ue,O=!0;continue}break}if(J>0&&U>$){let ne=U-1,se=gn(l,ne,h,w,E),fe=x.filter(j=>!y.has(j)),de=null,ue=v,De=Math.abs(J);for(let j=0;j<fe.length;j+=1){let Y=fe[j],ge=v.durMs-p[Y],xe=Math.abs(ge-d);if(ae&&xe>=De)continue;let Be=fe.slice(0,j).concat(fe.slice(j+1)),He=new Array(ne),_e=0;for(let Ee=0;Ee<ne;Ee+=1)He[Ee]=se[Ee]>=0?se[Ee]:Be[_e++];let Oe=H(He);(Oe.combined>ue.combined+Le||!ae&&xe<De-1e3&&Oe.combined>=ue.combined-.05)&&(de=He,ue=Oe,De=xe)}if(de){x=de,v=ue,O=!0;continue}break}break}if(!O)break}let W=x.length,A=gn(l,W,h,w,E),N=x.map(M=>e[M]),_=new Map;for(let M=0;M<W;M+=1)_.set(x[M],M);let D=new Int32Array(W).fill(-1);for(let M=0;M<W;M+=1)A[M]>=0&&(D[M]=_.get(A[M]));let K=Na(N,{arc:r,harmonicStyle:n,artistWindow:o,moodDirection:i}),Q=new Int32Array(W);for(let M=0;M<W;M+=1)Q[M]=M;let X=Pf(K,Q,D),G=Array.from(X,M=>N[M]),F=new Set(x),Z=e.filter((M,O)=>!F.has(O));return{order:G,excluded:Z,overBudgetFloor:!1}}function Of(e){if(!Array.isArray(e)||e.length<2)return{totalScore:0,averageScore:0,seams:[],roughIndices:[],outlierIndices:[]};let t=[],r=[],n=0;for(let i=1;i<e.length;i+=1){let a=Kt(e[i-1],e[i]);n+=a.score,t.push({index:i,fromIndex:i-1,toIndex:i,from:e[i-1],to:e[i],...a}),a.level==="clash"&&r.push(i)}let o=[];for(let i=0;i<e.length;i+=1){let a=i>0?t[i-1]:null,s=i<e.length-1?t[i]:null,c=[a,s].filter(Boolean);c.length>0&&c.every(l=>l.level==="clash")&&o.push(i)}return{totalScore:n,averageScore:n/t.length,seams:t,roughIndices:r,outlierIndices:o}}var $a=250,ub="reorder-history:",fb=10,pb=3;function Gs(e){return`${ub}${e}`}function yn(e){if(e?.aborted)throw e.reason??new DOMException("Aborted","AbortError")}function mb(e,t){return new Promise((r,n)=>{if(t?.aborted){n(t.reason??new DOMException("Aborted","AbortError"));return}let o=()=>{clearTimeout(i),n(t?.reason??new DOMException("Aborted","AbortError"))},i=setTimeout(()=>{t?.removeEventListener?.("abort",o),r()},e);t?.addEventListener?.("abort",o,{once:!0})})}function $f(e){let t=Kl(e);if(!t)throw new Error("Invalid playlist URI");return t}function hb(e){let t=e.length;if(t===0)return[];let r=[],n=new Int32Array(t).fill(-1);for(let a=0;a<t;a+=1){let s=e[a],c=0,l=r.length;for(;c<l;){let d=c+l>>1;e[r[d]]<s?c=d+1:l=d}c>0&&(n[a]=r[c-1]),r[c]=a}let o=[],i=r[r.length-1];for(;i!==-1;)o.push(i),i=n[i];return o.reverse(),o}function Ba(e,t){if(!Array.isArray(e)||!Array.isArray(t))throw new Error("currentUids and targetUids must be arrays");if(e.length!==t.length)throw new Error("currentUids and targetUids must have the same length");let r=e.length;if(r<=1)return[];let n=new Map;for(let d=0;d<r;d+=1){let p=t[d];if(n.has(p))throw new Error("targetUids must contain unique UIDs");n.set(p,d)}let o=new Array(r),i=new Set;for(let d=0;d<r;d+=1){let p=e[d],u=n.get(p);if(u===void 0||i.has(p))throw new Error("currentUids and targetUids must contain the same unique UIDs");i.add(p),o[d]=u}let a=hb(o);if(a.length===r)return[];let s=new Set;for(let d of a)s.add(e[d]);let c=e.slice(),l=[];for(let d=0;d<r;d+=1){let p=t[d];if(s.has(p))continue;let u=c.indexOf(p),f=1;for(;d+f<r&&u+f<r&&c[u+f]===t[d+f]&&!s.has(t[d+f]);)f+=1;let h=c.slice(u,u+f);c.splice(u,f);let g=d===0?0:c.indexOf(t[d-1])+1;if(c.splice(g,0,...h),g!==u){let w=g<=u?g:g+f;l.push({uids:h,range_start:u,range_length:f,insert_before:w})}for(let w of h)s.add(w);d+=f-1}return l}function Ff(e,t){let r=Array.isArray(e)?e:[],n=Array.isArray(t)?t:[],o=new Map;for(let c of r){let l=String(c?.uri??"");(c?.kind==="track"||c?.kind==null&&l.startsWith("spotify:track:"))&&c?.uid&&!o.has(l)&&o.set(l,String(c.uid))}let i=new Set,a=[];for(let c of n){let l=o.get(c);l&&!i.has(l)&&(i.add(l),a.push(l))}let s=[];for(let c of r){let l=String(c?.uid??"");l&&!i.has(l)&&(i.add(l),s.push(l))}return{targetUids:[...a,...s],sequencedCount:a.length,trailingUnsequencedCount:s.length}}function Ys({isPlaylist:e,snapshot:t,setLength:r="all",excludeOutliers:n=!1,moveCount:o=0,idbAvailable:i=!0}){return e?t?t.canEdit?t.renderedOnly||t.loadedCount!==t.totalLength?{ok:!1,reason:"Full playlist contents could not be loaded"}:!Array.isArray(t.items)||t.items.some(a=>!a?.uid)?{ok:!1,reason:"Playlist items are missing unique IDs"}:t.hasDuplicateTrackUris?{ok:!1,reason:"Playlist contains duplicate tracks"}:r!=="all"?{ok:!1,reason:"Set length must be All to reorder in place"}:n?{ok:!1,reason:"Disable Exclude outliers to reorder in place"}:o>$a?{ok:!1,reason:`Requires ${o} moves (max ${$a}); use Save as new playlist`}:i?{ok:!0,reason:null}:{ok:!1,reason:"Local undo storage (IndexedDB) is unavailable"}:{ok:!1,reason:"You do not have permission to edit this playlist"}:{ok:!1,reason:"Playlist snapshot unavailable"}:{ok:!1,reason:"Only available on a single playlist view"}}async function Pr(e){if(!e)return null;let t=await ce.getMeta(Gs(e));return(Array.isArray(t?.entries)?t.entries:[]).find(n=>n?.status==="applied"||n?.status==="interrupted")??null}async function Fa(e,t,r){let n=Gs(e),o=await ce.getMeta(n),a=(Array.isArray(o?.entries)?o.entries:[]).map(s=>s?.id===t?{...s,...r}:s);return ce.setMeta(n,{entries:a})}async function gb(e,t,r){let n=globalThis.Spicetify,o=n?.Platform?.PlaylistAPI,i=`spotify:playlist:${e}`;if(r&&typeof o?.move=="function")return await o.move(i,r.uids.map(d=>({uid:d})),r.location),{snapshot_id:t.snapshot_id??null};let a=n?.CosmosAsync;if(typeof a?.put!="function")throw new Error("Spicetify.CosmosAsync.put is unavailable");let s={range_start:t.range_start,insert_before:t.insert_before,range_length:t.range_length};t.snapshot_id!=null&&(s.snapshot_id=t.snapshot_id);let c=encodeURIComponent(e),l;try{l=await a.put(`https://api.spotify.com/v1/playlists/${c}/items`,s)}catch(d){if(d?.status===404)l=await a.put(`https://api.spotify.com/v1/playlists/${c}/tracks`,s);else throw d}try{await o?.resync?.(i)}catch{}return l}async function Bf(e,t,r,{moveTransport:n,onProgress:o,signal:i,initialUids:a}={}){let s=typeof n=="function"?n:null,c=r??null,l=Array.isArray(a)?a.slice():null,d=0;for(let p=0;p<t.length;p+=1){yn(i),o?.({done:p,total:t.length});let u=t[p],f=l?{uids:u.uids,location:u.insert_before<=0?{before:"start"}:u.insert_before>=l.length?{after:"end"}:{before:{uid:l[u.insert_before]}}}:null,h=0;for(;;){yn(i);try{let g={range_start:u.range_start,insert_before:u.insert_before,range_length:u.range_length,snapshot_id:c},w=s?await s(e,g):await gb(e,g,f);w?.snapshot_id!=null&&(c=w.snapshot_id);break}catch(g){if(g?.status===429&&h<pb){h+=1;let w=g?.headers?.["retry-after"]??g?.headers?.["Retry-After"]??g?.retryAfter,y=Number(w)*1e3||2e3;await mb(y,i);continue}throw g}}if(l){let g=l.slice(u.range_start,u.range_start+u.range_length),w=[...l.slice(0,u.range_start),...l.slice(u.range_start+u.range_length)],y=u.insert_before>u.range_start?u.insert_before-u.range_length:u.insert_before;w.splice(y,0,...g),l=w}d+=1}return o?.({done:t.length,total:t.length}),{movesExecuted:d,finalSnapshotId:c}}async function Hf(e,t,{moveTransport:r,onProgress:n,signal:o,loadSnapshotFn:i=hr}={}){yn(o);let a=$f(e),s=await i(e,{signal:o});yn(o);let c=await ce.isAvailable(),l=Ys({isPlaylist:!0,snapshot:s,idbAvailable:c});if(!l.ok)throw new Error(l.reason||"Playlist is not eligible for in-place reorder");let d=s.items.map(k=>k.uid),p=new Set(d);if(p.size!==d.length)throw new Error("Playlist contains duplicate item UIDs");let u=new Set,f=[];for(let k of t??[])p.has(k)&&!u.has(k)&&(u.add(k),f.push(k));for(let k of d)u.has(k)||(u.add(k),f.push(k));let h=Ba(d,f);if(h.length>$a)throw new Error(`Requires ${h.length} moves (max ${$a}); use Save as new playlist`);if(h.length===0)return{status:"applied",entryId:null,movesExecuted:0,totalMoves:0,finalSnapshotId:s.snapshotId??null};let g={id:`${Date.now()}-${Math.random().toString(36).slice(2,8)}`,status:"in-progress",originalItems:s.items.map(({uid:k,uri:R})=>({uid:k,uri:R})),initialSnapshotId:s.snapshotId??null,finalSnapshotId:null,at:Date.now()},w=Gs(e),y=await ce.getMeta(w),E=Array.isArray(y?.entries)?y.entries:[],b=[g,...E].slice(0,fb);if(!await ce.setMeta(w,{entries:b}))throw new Error("Failed to persist reorder undo journal");try{let{movesExecuted:k,finalSnapshotId:R}=await Bf(a,h,s.snapshotId??null,{moveTransport:r,onProgress:n,signal:o,initialUids:d});return await Fa(e,g.id,{status:"applied",finalSnapshotId:R}),Gt(),{status:"applied",entryId:g.id,movesExecuted:k,totalMoves:h.length,finalSnapshotId:R}}catch(k){try{await Fa(e,g.id,{status:"interrupted"})}catch{}throw Gt(),k}}async function Uf(e,{moveTransport:t,onProgress:r,signal:n,loadSnapshotFn:o=hr}={}){yn(n);let i=$f(e),a=await Pr(e);if(!a)return{status:"none"};let s=await o(e,{signal:n});if(yn(n),!s)throw new Error("Playlist snapshot unavailable");if(!s.canEdit)throw new Error("You do not have permission to edit this playlist");if(s.renderedOnly||s.loadedCount!==s.totalLength)throw new Error("Full playlist contents could not be loaded");let c=s.items.map(h=>h.uid),l=a.originalItems.map(h=>h.uid),d=new Set(c),p=new Set(l);if(!(c.length===l.length&&d.size===p.size&&l.every(h=>d.has(h))))return{status:"conflict",originalUris:a.originalItems.map(h=>h.uri)};let f=Ba(c,l);try{let{movesExecuted:h,finalSnapshotId:g}=await Bf(i,f,s.snapshotId??null,{moveTransport:t,onProgress:r,signal:n,initialUids:c});return await Fa(e,a.id,{status:"undone",finalSnapshotId:g}),Gt(),{status:"undone",movesExecuted:h,totalMoves:f.length,finalSnapshotId:g}}catch(h){try{await Fa(e,a.id,{status:"interrupted"})}catch{}throw Gt(),h}}var bn=[{id:"smooth",label:"Smooth",icon:vr("M1 6 Q5 4 9 6 T17 6")},{id:"warmup-peak",label:"Warm-up \u2192 Peak",icon:vr("M1 10 C6 10 10 4 17 2")},{id:"peak-cooldown",label:"Peak \u2192 Cooldown",icon:vr("M1 2 C8 2 12 8 17 10")},{id:"wave",label:"Wave",icon:vr("M1 7.5 L6 3 L10 8.5 L14 2 L17 6")},{id:"staircase",label:"Staircase",icon:vr("M1 10 H5 V7.5 H9 V5 H13 V2.5 H17")},{id:"tempo-ramp",label:"Tempo ramp",icon:vr("M1 10 L17 2")}],Ha=[{id:"classic",label:"Classic"},{id:"dynamic",label:"Dynamic"},{id:"tempo-first",label:"Tempo-first"}],zf=[{id:"all",value:null,label:"All"},{id:"30",value:30,label:"30m"},{id:"60",value:60,label:"60m"},{id:"90",value:90,label:"90m"}],jf=[{id:"0",value:0,label:"Off"},{id:"1",value:1,label:"No repeats"},{id:"4",value:4,label:"Spread"}],Ua=[{id:"off",label:"Off"},{id:"dark-to-bright",label:"Dark \u2192 Bright"},{id:"bright-to-dark",label:"Bright \u2192 Dark"}];function yb(e){return Ha.some(t=>t.id===e)?e:"classic"}function Wf(e){if(e==null||e==="all"||e==="")return null;let t=Number(e);return Number.isFinite(t)&&t>0?t:null}function bb(e){let t=Number(e);return t===0||t===1||t===4?t:1}function wb(e){return Ua.some(t=>t.id===e)?e:"off"}function qf(e){return!Array.isArray(e)||e.length===0?"":`~${Math.max(1,Math.round(ao(e)/6e4))}m`}function Kf(e){if(!Array.isArray(e)||e.length===0)return"";let t=1/0,r=-1/0;for(let i of e){let a=Number(i?.tempo);!Number.isFinite(a)||a<=0||(a<t&&(t=a),a>r&&(r=a))}if(!Number.isFinite(t)||!Number.isFinite(r))return"";let n=Math.round(t),o=Math.round(r);return n===o?`${n} BPM`:`${n}\u2013${o} BPM`}function Vf(e){let t=[];return e.harmonicStyle==="dynamic"?t.push("Dynamic"):e.harmonicStyle==="tempo-first"&&t.push("Tempo-first"),e.targetMinutes!=null&&t.push(`${e.targetMinutes}m`),e.artistWindow===0?t.push("Artist off"):e.artistWindow===4&&t.push("Spread"),e.moodAvailable&&e.moodDirection==="dark-to-bright"?t.push("Dark \u2192 Bright"):e.moodAvailable&&e.moodDirection==="bright-to-dark"&&t.push("Bright \u2192 Dark"),t.join(" \xB7 ")}function Gf(e,t){let r=new Set((t||[]).map(n=>n.uri));return(e||[]).filter(n=>n?.uri&&!r.has(n.uri))}function Yf(e,{startUri:t=null,arc:r="smooth",harmonicStyle:n="classic",targetMinutes:o=null,artistWindow:i=1,moodDirection:a="off"}={}){let s=Array.isArray(e)?e.slice():[],c=bn.some(_=>_.id===r)?r:"smooth",l=yb(n),d=Wf(o),p=bb(i),u=wb(a),f=!1,h=new Set,g=t&&s.some(_=>_.uri===t)?t:null,w=null,y=new Set,E=!1,b=[],S=0,k=!1,R,$=s.filter(_=>typeof _?.valence=="number"&&Number.isFinite(_.valence)).length,q=s.length>0?$/s.length:0,ee=s.length>0&&q>=.5,te=()=>f?s.filter(_=>!h.has(_.uri)):s,H=_=>_===g||_===w||y.has(_),z=()=>({startUri:g,endUri:w,fixed:b.map((_,D)=>({uri:_.uri,index:D})).filter(_=>y.has(_.uri))}),B=()=>{let _={arc:c,harmonicStyle:l,artistWindow:p,moodDirection:ee?u:"off",constraints:z()};if(d!=null){let D=Nf(te(),{..._,targetMinutes:d});b=D.order,S=D.excluded.length,k=!!D.overBudgetFloor}else b=Oa(te(),_),S=0,k=!1;E=!1},oe=_=>{let D=Lf(te(),z()),K=0;b=D.map(Q=>Q??_[K++]).filter(Boolean)},x=_=>{let D=_.outlierIndices.length>0?_.outlierIndices:_.roughIndices,K=[];for(let Q of D){let X=b[Q]?.uri;if(!(!X||H(X))){if(s.length-K.length<=2)break;K.push(X)}}return K},v=()=>{let _=Of(b),D=f?[]:x(_);return R={ordered:b,analysis:_,arc:c,harmonicStyle:l,targetMinutes:d,artistWindow:p,moodDirection:u,moodAvailable:ee,valenceCoverage:q,subsetExcludedCount:S,overBudgetFloor:k,estimatedDurationMs:ao(b),excludeOutliers:f,excludedCount:f?h.size:0,excludableUris:D,excludableCount:D.length,manual:E,startUri:g,endUri:w,lockedUris:new Set(y)},R},W=()=>{let _=[];return b.forEach((D,K)=>{H(D.uri)||_.push(K)}),_},A=(_,D)=>{if(H(_))return R;let K=W(),Q=K.indexOf(b.findIndex(Z=>Z.uri===_));if(Q<0)return R;let X=Math.max(0,Math.min(K.length-1,D(Q,K)));if(X===Q)return R;let G=K.map(Z=>b[Z]),[F]=G.splice(Q,1);return G.splice(X,0,F),oe(G),E=!0,v()},N=(_,D)=>!_||!b.some(Q=>Q.uri===_)?R:(D==="start"?g:w)===_?(D==="start"?g=null:w=null,v()):(D==="start"?(w===_&&(w=null),g=_):(g===_&&(g=null),w=_),y.delete(_),E?oe(b.filter(Q=>!H(Q.uri))):B(),v());return B(),v(),{getState(){return R},setArc(_){return bn.some(D=>D.id===_)?(c=_,E||B(),v()):R},setHarmonicStyle(_){return Ha.some(D=>D.id===_)?(l=_,E||B(),v()):R},setTargetMinutes(_){return d=Wf(_),E||B(),v()},setArtistWindow(_){let D=Number(_);return D!==0&&D!==1&&D!==4?R:(p=D,E||B(),v())},setMoodDirection(_){return Ua.some(D=>D.id===_)?(u=_,E||B(),v()):R},reorder(){return B(),v()},move(_,D){return A(_,(K,Q)=>{let X=0;for(let G=1;G<Q.length;G+=1)Math.abs(Q[G]-D)<Math.abs(Q[X]-D)&&(X=G);return X})},moveBy(_,D){return A(_,K=>K+D)},moveTarget(_,D){if(H(_))return-1;let K=W(),Q=K.indexOf(b.findIndex(G=>G.uri===_)),X=Q+D;return Q>=0&&X>=0&&X<K.length?K[X]:-1},toggleLock(_){return _===g||_===w||!b.some(D=>D.uri===_)?R:(y.has(_)?y.delete(_):y.add(_),v())},setStart(_){return N(_,"start")},setEnd(_){return N(_,"end")},toggleExcludeOutliers(){if(f){let _=s.filter(K=>h.has(K.uri)),D=b.filter(K=>!H(K.uri));return f=!1,h=new Set,E?oe([...D,..._]):B(),v()}return R.excludableUris.length===0?R:(f=!0,h=new Set(R.excludableUris),E?oe(b.filter(_=>!H(_.uri)&&!h.has(_.uri))):B(),v())}}}function Xf(e,t,r){let n=e.length;for(let o=0;o<e.length;o+=1)if(r<e[o].top+e[o].height/2){n=o;break}return Math.max(0,Math.min(e.length-1,n>t?n-1:n))}function Qf(e,t,r,{onDrop:n,scrollHost:o}){let i=null,a=-1,s=0,c=0,l=u=>{a!==u&&(a>=0&&r[a]&&r[a].classList.remove("crate-plan__row--drop-before","crate-plan__row--drop-after"),a=-1,!(u===null||u===t||!r[u])&&(r[u].classList.add(u<t?"crate-plan__row--drop-before":"crate-plan__row--drop-after"),a=u))},d=()=>{s&&typeof cancelAnimationFrame=="function"&&cancelAnimationFrame(s),s=0,e.classList.remove("crate-plan__row--dragging"),l(null),i=null},p=u=>{if(!i||!i.active)return;let f=(o?.scrollTop??0)-i.startScrollTop;i.target=Xf(i.rects,t,u+f),l(i.target)};e.addEventListener("pointerdown",u=>{if(!(u.button>0||u.target?.closest?.("button"))){i={y:u.clientY,active:!1,target:t,rects:null,startScrollTop:0};try{e.setPointerCapture?.(u.pointerId)}catch{}}}),e.addEventListener("pointermove",u=>{if(i){if(!i.active){if(Math.abs(u.clientY-i.y)<4)return;i.active=!0,i.startScrollTop=o?.scrollTop??0,i.rects=r.map(f=>f.getBoundingClientRect()),e.classList.add("crate-plan__row--dragging")}u.preventDefault?.(),c=u.clientY,typeof requestAnimationFrame=="function"?s||(s=requestAnimationFrame(()=>{s=0,p(c)})):p(c)}}),e.addEventListener("pointerup",()=>{if(!i)return;s&&typeof cancelAnimationFrame=="function"&&(cancelAnimationFrame(s),s=0,p(c));let{active:u,target:f}=i;d(),u&&n(f)}),e.addEventListener("pointercancel",d)}var vb=/[\u0000-\u001f\u007f]+/g;function vn(e){return String(e??"").replace(vb," ").trim()}function Xs(e,t){if(!t||typeof t.get!="function")return"";let r=String(e?.uri||""),n=e?.id||r.split(":")[2]||"";return vn(t.get(n)||t.get(r)||"")}function xb(e){let t=String(e??"").replace(/\\/g,"/").replace(/^\/+/,"");return t?`file://localhost/${t.split("/").map((n,o)=>o===0&&/^[A-Za-z]:$/.test(n)?n:encodeURIComponent(n)).join("/")}`:""}function Zf(e,t){return(e??[]).filter(r=>Xs(r,t)).length}function Qs(e){let t=he(e?.camelot)??ye(e?.key,e?.mode)??"",r="";if(typeof e?.name=="string"&&e.name&&e.name!=="XX")r=e.name;else if(t){let l=At(t);r=l?Pe(l.key,l.mode):""}let n=typeof e?.tempo=="number"&&Number.isFinite(e.tempo)&&e.tempo>0?e.tempo:null,o=typeof e?.energy=="number"&&Number.isFinite(e.energy)?Math.round(e.energy):null,i=typeof e?.duration_ms=="number"&&Number.isFinite(e.duration_ms)&&e.duration_ms>0?Math.round(e.duration_ms/1e3):typeof e?.duration=="number"&&Number.isFinite(e.duration)&&e.duration>0?Math.round(e.duration):-1,a=vn(e?.title||e?.id||""),s=vn(e?.artist||""),c=vn(e?.uri||e?.location||e?.id||"");return{title:a,artist:s,writtenKey:r,camelot:t,bpm:n,energy:o,durationSec:i,uri:c}}function Jf(e,{title:t,locations:r}={}){let n=["#EXTM3U"],o=vn(t);o&&n.push(`#PLAYLIST:${o}`);for(let i of e??[]){let a=Qs(i),s=[];a.camelot&&s.push(a.camelot),a.bpm!==null&&s.push(`${Math.round(a.bpm)} BPM`),s.length>0&&n.push(`# ${s.join(" \xB7 ")}`);let c=a.artist?`${a.artist} - ${a.title}`:a.title;n.push(`#EXTINF:${a.durationSec},${c}`),n.push(Xs(i,r)||a.uri)}return n.join(`
`)}var _b=/^[=+\-@]/;function kb(e){let t=String(e??"");return typeof e!="number"&&_b.test(t)&&(t=`'${t}`),/[",\r\n]/.test(t)?`"${t.replace(/"/g,'""')}"`:t}function ep(e){let t=["Position,Title,Artist,Key,Camelot,BPM,Energy,URI"];return(e??[]).forEach((r,n)=>{let o=Qs(r),i=[n+1,o.title,o.artist,o.writtenKey,o.camelot,o.bpm!==null?Math.round(o.bpm*10)/10:"",o.energy!==null?o.energy:"",o.uri];t.push(i.map(kb).join(","))}),`\uFEFF${t.join(`
`)}`}function wn(e){return String(e??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;")}function Sb(e,t){return e?e.replace(/♯/g,"#").replace(/♭/g,"b"):t||""}function tp(e,{playlistName:t="Diaton Set",locations:r}={}){let n=Array.isArray(e)?e:[],o=wn(vn(t)||"Diaton Set"),i=[],a=[];return n.forEach((s,c)=>{let l=c+1,d=Qs(s),p=Sb(d.writtenKey,d.camelot),u=[`TrackID="${l}"`,`Name="${wn(d.title)}"`,`Artist="${wn(d.artist)}"`,`AverageBpm="${d.bpm!==null?d.bpm.toFixed(2):"0.00"}"`,`Tonality="${wn(p)}"`];d.durationSec>0&&u.push(`TotalTime="${d.durationSec}"`),d.camelot&&u.push(`Comments="${wn(d.camelot)}"`);let f=xb(Xs(s,r));f&&u.push(`Location="${wn(f)}"`),i.push(`    <TRACK ${u.join(" ")}/>`),a.push(`        <TRACK Key="${l}"/>`)}),['<?xml version="1.0" encoding="UTF-8"?>','<DJ_PLAYLISTS Version="1.0.0">',`  <PRODUCT Name="Diaton" Version="${ot}" Company="Diaton"/>`,`  <COLLECTION Entries="${n.length}">`,...i,"  </COLLECTION>","  <PLAYLISTS>",'    <NODE Type="0" Name="ROOT" Count="1">',`      <NODE Name="${o}" Type="1" KeyType="0" Entries="${n.length}">`,...a,"      </NODE>","    </NODE>","  </PLAYLISTS>","</DJ_PLAYLISTS>"].join(`
`)}function Ce(e,t=!1){typeof Spicetify<"u"&&Spicetify?.showNotification&&Spicetify.showNotification(e,t)}function Wa(e){let t=m("button","crate-btn crate-btn--ghost crate-btn--icon");return t.type="button",t.dataset.crateFocus=`preview:${e}`,t.innerHTML=Ed,t.title="Preview",t.setAttribute("aria-label","Preview"),t.addEventListener("click",r=>{r.stopPropagation(),ec(e)}),t}function ec(e){try{if(Spicetify?.Player?.playUri)return Spicetify.Player.playUri(e),!0;if(Spicetify?.Platform?.PlayerAPI?.play)return Spicetify.Platform.PlayerAPI.play({uri:e}),!0}catch(t){Ce(`Could not preview: ${t.message}`,!0)}return!1}async function za(e){let t=(Array.isArray(e)?e:[e]).filter(Boolean);if(t.length===0)return!1;let r=t.map(n=>({uri:n}));try{return typeof Spicetify?.Platform?.PlayerAPI?.addToQueue=="function"?(await Spicetify.Platform.PlayerAPI.addToQueue(r),!0):typeof Spicetify?.addToQueue=="function"?(await Spicetify.addToQueue(r),!0):(Ce("Queue API is not available in this Spotify client",!0),!1)}catch(n){return Ce(`Could not queue tracks: ${n.message}`,!0),!1}}async function ja(e){let t=(Array.isArray(e)?e:[e]).filter(Boolean);if(t.length===0)return!1;try{return typeof Spicetify?.removeFromQueue=="function"?(await Spicetify.removeFromQueue(t.map(r=>({uri:r}))),!0):(Ce("This Spotify client cannot remove tracks from the queue; it is still queued",!0),!1)}catch(r){return Ce(`Could not remove from the queue: ${r.message}`,!0),!1}}async function io(e,t){let r=(Array.isArray(t)?t:[]).filter(Boolean);if(r.length===0)return null;let n=Spicetify?.Platform;try{if(typeof n?.RootlistAPI?.createPlaylist=="function"&&typeof n?.PlaylistAPI?.add=="function"){let o=await n.RootlistAPI.createPlaylist(e,{before:"start"}),i=typeof o=="string"?o:o?.uri;if(!i)throw new Error("Spotify did not return a playlist URI");return await n.PlaylistAPI.add(i,r,{after:"end"}),Ce(`Saved new playlist "${e}" (${r.length} tracks)`),i}if(typeof Spicetify?.CosmosAsync?.post=="function"){let o=await Spicetify.CosmosAsync.post("https://api.spotify.com/v1/me/playlists",{name:e,public:!1}),i=o?.id,a=o?.uri||(i?`spotify:playlist:${i}`:null);if(!i)throw new Error("Spotify did not return a playlist ID");for(let s=0;s<r.length;s+=100)await Spicetify.CosmosAsync.post(`https://api.spotify.com/v1/playlists/${i}/tracks`,{uris:r.slice(s,s+100)});return Ce(`Saved new playlist "${e}" (${r.length} tracks)`),a}return Ce("Playlist creation is not available in this Spotify client",!0),null}catch(o){return Ce(`Could not save playlist: ${o.message}`,!0),null}}function Zs(e,t,r){let n=new Blob([e],{type:r}),o=URL.createObjectURL(n),i=m("a");i.href=o,i.download=t,i.rel="noopener",document.body.appendChild(i),i.click(),i.remove(),setTimeout(()=>URL.revokeObjectURL(o),6e4)}function qa(e){let t=new Map;for(let r of e||[])r?.uri&&t.set(r.uri,r);return t}function xn(e){let t=(e?.id?le[e.id]:null)??e?.info??null,r=Af(e,t??e);return r?{...r,album:e.album||"",duration_ms:e.duration_ms??t?.duration_ms??null,isrc:e.isrc??t?.isrc??null,year:t?.release_date||e.year||""}:null}function Ab(e,t){let r=Ct(t.tempo);return`${e+1}. ${t.artist?`${t.artist} \u2014 `:""}${t.title} \xB7 ${t.camelot||"?"} \xB7 ${r.bpm} BPM`}function rp(e){return e.map((t,r)=>Ab(r,t)).join(`
`)}function so(e){if(typeof document<"u"&&typeof document.querySelectorAll=="function")for(let n of document.querySelectorAll("[data-crate-uri]")){if(n?.dataset?.crateUri!==e)continue;let o=Go(n);if(o&&o.title)return o}let t=globalThis.Spicetify?.Player?.data?.item;if(t?.uri===e&&t?.name){let n=(t.artists||[]).map(o=>o?.name).filter(Boolean).join(", ");return{title:t.name,artist:n,album:t.album?.name||"",duration_ms:t.duration?.milliseconds??null}}let r=globalThis.Spicetify?.Queue?.nextTracks;if(Array.isArray(r))for(let n of r){let o=n?.contextTrack??n;if(o?.uri!==e)continue;let i=o?.metadata?.title||o?.name||"";if(i)return{title:i,artist:o?.metadata?.artist_name||"",album:o?.metadata?.album_title||"",duration_ms:Number(o?.metadata?.duration)||null}}return null}function Js(e,t){return`${String(e||"Diaton Set").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,60)||"diaton-set"}.${t}`}function np(e,t,r){if(r===0)return"";let n=e==="xml"?"Rekordbox":"A player";if(t===r)return`Exported ${r} track${r===1?"":"s"}, all linked to your downloaded files.`;let o=e==="xml"?"the rest carry name, key and BPM only":"the rest are Spotify links, which most players cannot open";return t===0?`None of these ${r} tracks are downloaded. ${n} can only load files on this computer, so ${o.replace("the rest","they")}.`:`Linked ${t} of ${r} tracks to your downloaded files; ${o}.`}function Ka(e,t){let r=m("div","crate-drawer__actions"),n=(c,l,d,p)=>{c.addEventListener("click",async()=>{if(!c.disabled){c.disabled=!0;try{let u=e(),f=await bu();Zs(d(u,f),Js(t,l),p);let h=np(l,Zf(u,f),u.length);h&&Ce(h)}finally{c.disabled=!1}}})},o=m("button","crate-btn crate-btn--ghost crate-btn--small","M3U8");o.type="button",o.dataset.crateFocus="export:m3u8",n(o,"m3u8",(c,l)=>Jf(c,{title:t,locations:l}),"audio/x-mpegurl;charset=utf-8");let i=m("button","crate-btn crate-btn--ghost crate-btn--small","Rekordbox XML");i.type="button",i.dataset.crateFocus="export:xml",n(i,"xml",(c,l)=>tp(c,{playlistName:t,locations:l}),"application/xml;charset=utf-8");let a=m("button","crate-btn crate-btn--ghost crate-btn--small","CSV");a.type="button",a.dataset.crateFocus="export:csv",a.addEventListener("click",()=>{Zs(ep(e()),Js(t,"csv"),"text/csv;charset=utf-8")});let s=m("button","crate-btn crate-btn--ghost crate-btn--small","Copy text");return s.type="button",s.dataset.crateFocus="export:text",s.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(rp(e())),s.textContent="Copied",setTimeout(()=>{s.textContent="Copy text"},1500)}catch{s.textContent="Copy failed"}}),r.append(o,i,a,s),r}var tc=250;function Cb(e){let t=e.length,r=m("details","crate-drawer__leftout"),n=m("summary","crate-drawer__leftout-summary",`${t} track${t===1?" is":"s are"} left out: Spotify has no key or BPM for ${t===1?"it":"them"}`);n.dataset.crateFocus="leftout",r.appendChild(n);let o=m("ul","crate-drawer__leftout-list");for(let i of e)o.appendChild(m("li","",i.artist?`${i.artist} \u2014 ${i.title}`:i.title||i.uri));return r.appendChild(o),r}async function Eb(e,{signal:t,onProgress:r}={}){let n=Array.from(new Set((Array.isArray(e)?e:[]).filter(o=>nt(o))));if(n.length>1){let i=n.map(a=>be(a)).filter(Boolean).filter(a=>!le[a]);if(i.length>0&&(r?.({done:0,total:i.length}),await mr(i,{signal:t}),r?.({done:i.length,total:i.length})),t?.aborted)throw t.reason??new DOMException("Aborted","AbortError");return n.map(a=>{let s=so(a),c=be(a)||"";return{uri:a,id:c,title:s?.title||"Unknown track",artist:s?.artist||"",album:s?.album||"",duration_ms:le[c]?.duration_ms??null}})}return Yr({signal:t,onProgress:r})}function op(e,t){for(let r of e?.querySelectorAll?.("[data-crate-focus]")??[])if(r.dataset?.crateFocus===`row:${t}`){r.focus?.();return}}async function rc(e){let t=Array.isArray(e)?e:e?[e]:[],r=t.length===1?t[0]:null,n=t.length>1,o=globalThis.Spicetify?.Platform?.History?.location?.pathname||"",[,i,a]=o.split("/"),s=!n&&i==="playlist"&&!!a,c=s?`spotify:playlist:${a}`:null,l=null,d=null,p=null,u=to(),f=Ia({title:"Order as a set",subtitle:n?`${t.length} selected tracks`:"Reading the list\u2026",body:m("p","crate-drawer__empty","Reading track list\u2026"),onClose:()=>{d&&!d.signal.aborted&&d.abort(new DOMException("Drawer closed","AbortError")),l?.(),l=null,mn(!1)}});mn(!0),l=Ea(W=>{u=W,!f.signal.aborted&&p&&p()});let h;try{h=await Eb(t,{signal:f.signal,onProgress:({done:W,total:A})=>{f.signal.aborted||A>0&&(f.setSubtitle(`Loading track details\u2026 ${W} / ${A}`),f.setBody(m("p","crate-drawer__empty","Loading track details\u2026")))}})}catch(W){if(W?.name==="AbortError"||f.signal.aborted)return;f.close(),Ce(`Could not read the list: ${W.message}`,!0);return}if(f.signal.aborted)return;let g=h.map(xn).filter(Boolean),w=Gf(h,g);if(g.length<2){f.setSubtitle("Not enough analysed tracks"),f.setBody(m("p","crate-drawer__empty","Not enough tracks with key and BPM data to order a set."));return}let y=Yf(g,{startUri:r}),E=!1,b=!1,S="",k=!1,R=s,$=null,q=null,ee=!1,te=!1,H=!1,z="Reordering",B={done:0,total:0},oe=null,x=()=>{let W=y.getState(),{ordered:A,analysis:N,arc:_,excludeOutliers:D,excludedCount:K,manual:Q}=W,X=N.roughIndices.length,G=bn.find(j=>j.id===_)?.label||"Smooth",F=`Diaton Set (${Q?"Custom":G})`,Z=qf(A),M=Kf(A);f.setSubtitle([`${A.length} tracks`,Z,M,w.length>0?`${w.length} left out`:"",X===0?"every transition mixes":`${X} clash${X===1?"":"es"}`,Q?"your order":"",S].filter(Boolean).join(" \xB7 ")),S="";let O=m("div");w.length>0&&O.appendChild(Cb(w));let P=m("div","crate-drawer__section"),I=m("div","crate-drawer__pills");for(let j of bn){let Y=m("button",`crate-drawer__pill${j.id===_?" crate-drawer__pill--active":""}`);Y.type="button",Y.dataset.crateFocus=`arc:${j.id}`,Y.setAttribute("aria-pressed",String(j.id===_));let ge=m("span","crate-plan__arc-icon");ge.innerHTML=j.icon,Y.append(ge,m("span","",j.label)),Y.addEventListener("click",()=>{y.setArc(j.id),x()}),I.appendChild(Y)}P.appendChild(I);let T=Vf(W),L=m("button","crate-plan__options-toggle");L.type="button",L.dataset.crateFocus="options-toggle",L.setAttribute("aria-expanded",String(E)),L.setAttribute("aria-controls","crate-plan-options");let J=m("span","crate-plan__options-left");J.appendChild(m("span","crate-plan__options-title","Options")),T&&J.appendChild(m("span","crate-plan__options-summary",T));let ae=m("span","crate-plan__options-chevron",E?"\u25B4":"\u25BE");ae.setAttribute("aria-hidden","true"),L.append(J,ae),L.addEventListener("click",()=>{E=!E,x()}),P.appendChild(L);let U=m("div","crate-plan__options-panel");U.id="crate-plan-options",U.hidden=!E;let re=(j,Y,ge,xe,Be,{disabled:He=!1,note:_e=""}={})=>{let Oe=m("div","crate-plan__option-group");Oe.appendChild(m("span","crate-plan__option-label",Y));let _t=m("div","crate-plan__segmented");_t.setAttribute("role","group"),_t.setAttribute("aria-label",Y);for(let Ee of ge){let ar=xe(Ee),Qe=m("button",`crate-plan__seg-btn${ar?" crate-plan__seg-btn--active":""}`,Ee.label);Qe.type="button",Qe.dataset.crateFocus=`opt:${j}:${Ee.id}`,Qe.setAttribute("aria-pressed",String(ar)),Qe.disabled=He,Qe.addEventListener("click",()=>{Qe.disabled||(Be(Ee),x())}),_t.appendChild(Qe)}Oe.appendChild(_t),_e&&Oe.appendChild(m("p","crate-plan__option-note",_e)),U.appendChild(Oe)};if(re("harmonic","Harmonic style",Ha,j=>j.id===W.harmonicStyle,j=>y.setHarmonicStyle(j.id)),re("length","Set length",zf,j=>j.value===W.targetMinutes,j=>y.setTargetMinutes(j.value),{note:W.overBudgetFloor?"Pinned and locked tracks already exceed the target length.":""}),re("artist","Artist spacing",jf,j=>j.value===W.artistWindow,j=>y.setArtistWindow(j.value)),re("mood","Mood",Ua,j=>j.id===(W.moodAvailable?W.moodDirection:"off"),j=>y.setMoodDirection(j.id),{disabled:!W.moodAvailable,note:W.moodAvailable?"":"Mood needs valence data on at least half of these tracks."}),P.appendChild(U),Q){let j=m("div","crate-plan__notice");j.appendChild(m("span","",`You moved tracks by hand, so this order is kept. Re-order sequences it again as ${G}; locked and pinned tracks stay where they are.`));let Y=m("button","crate-btn crate-btn--small","Re-order");Y.type="button",Y.dataset.crateFocus="reorder",Y.addEventListener("click",()=>{y.reorder(),S=`re-ordered as ${G}`,x()}),j.appendChild(Y),P.appendChild(j)}if(W.excludableCount>0||K>0){let j=m("div","crate-drawer__actions"),Y=W.excludableCount,ge=D?`Restore ${K} excluded`:`Exclude ${Y} outlier${Y===1?"":"s"}`,xe=m("button","crate-btn crate-btn--ghost",ge);xe.type="button",xe.dataset.crateFocus="outliers",xe.addEventListener("click",()=>{y.toggleExcludeOutliers(),x()}),j.appendChild(xe),P.appendChild(j)}O.appendChild(P);let ne=m("div","crate-drawer__list"),se=A.slice(0,tc),fe=[];ne.appendChild(m("p","crate-picker__hint","Drag or press Alt+\u2191 / Alt+\u2193 to move \xB7 lock tracks to hold their slot."));let de=j=>y.getState().ordered.findIndex(Y=>Y.uri===j)+1,ue=(j,Y)=>{S=Y,x(),f.bodyEl.contains?.(document.activeElement)||op(f.bodyEl,j)},De=(j,Y)=>{let ge=y.moveTarget(j.uri,Y);ge<0||ge>=se.length||(y.moveBy(j.uri,Y),ue(j.uri,`${j.title} moved to ${de(j.uri)} of ${A.length}`))};for(let j=0;j<se.length;j+=1){if(j>0){let ve=N.seams[j-1];if(ve){let Va=m("div",`crate-drawer__seam${ve.level==="clash"?" crate-drawer__seam--rough":""}`,ve.level==="clash"?`${qo(ve)} \xB7 ${ve.summary}`:ve.summary);ne.appendChild(Va)}}let Y=se[j],ge=W.startUri===Y.uri,xe=W.endUri===Y.uri,Be=W.lockedUris.has(Y.uri),He=ge||xe||Be,_e=m("div",`crate-drawer__row crate-plan__row${He?" crate-plan__row--held":""}`);_e.setAttribute("role","group"),_e.setAttribute("aria-label",[`${j+1}. ${Y.artist?`${Y.title} \u2014 ${Y.artist}`:Y.title}`,Y.camelot,qe(Y.tempo),ge?"start of the set":xe?"end of the set":Be?"locked":""].filter(Boolean).join(", ")),_e.setAttribute("aria-keyshortcuts","Alt+ArrowUp Alt+ArrowDown"),_e.tabIndex=0,_e.dataset.crateFocus=`row:${Y.uri}`,_e.title=He?"Click to preview. Unlock or unpin to move.":"Click to preview. Drag, or press Alt+\u2191 or Alt+\u2193, to move.";let Oe=m("span","crate-picker__index",String(j+1)),_t=m("span","crate-picker__title");_t.append(gt(Y.camelot),m("span",null,Y.artist?`${Y.title} \u2014 ${Y.artist}`:Y.title));let Ee=m("span","crate-picker__meta",qe(Y.tempo)),ar=m("span","crate-plan__flag");ge?ar.textContent="Start":xe?ar.textContent="End":Be&&(ar.innerHTML=Gi);let Qe=(ve,Va,sc,mp,hp)=>{let Nt=m("button","crate-btn crate-btn--ghost crate-btn--icon crate-plan__tool");return Nt.type="button",Nt.dataset.crateFocus=`${ve}:${Y.uri}`,Nt.innerHTML=Va,Nt.title=sc,Nt.setAttribute("aria-label",`${sc}: ${Y.title}`),Nt.setAttribute("aria-pressed",String(mp)),Nt.addEventListener("click",gp=>{gp.stopPropagation(),hp()}),Nt},oc=m("span","crate-drawer__actions crate-plan__tools"),ac=Qe("lock",Gi,Be?"Unlock":"Lock in place",Be,()=>{y.toggleLock(Y.uri),ue(Y.uri,`${Y.title} ${Be?"unlocked":`locked at ${j+1}`}`)});ac.disabled=ge||xe,oc.append(Qe("start",Td,ge?"Unpin from the start":"Start here",ge,()=>{y.setStart(Y.uri),ue(Y.uri,`${Y.title} ${ge?"unpinned":"starts the set"}`)}),Qe("end",Md,xe?"Unpin from the end":"End here",xe,()=>{y.setEnd(Y.uri),ue(Y.uri,`${Y.title} ${xe?"unpinned":"ends the set"}`)}),ac),_e.append(Oe,_t,ar,Ee,oc);let ic=()=>ec(Y.uri);_e.addEventListener("click",()=>{k||ic()}),_e.addEventListener("keydown",ve=>{if(ve.target===_e){if(ve.altKey&&(ve.key==="ArrowUp"||ve.key==="ArrowDown")){ve.preventDefault(),ve.stopPropagation(),De(Y,ve.key==="ArrowUp"?-1:1);return}(ve.key==="Enter"||ve.key===" ")&&(ve.preventDefault(),ic())}}),He||Qf(_e,j,fe,{scrollHost:f.bodyEl,onDrop:ve=>{k=!0,setTimeout(()=>{k=!1},0),ve!==j&&(y.move(Y.uri,ve),de(Y.uri)!==j+1&&(ue(Y.uri,`${Y.title} moved to ${de(Y.uri)} of ${A.length}`),op(f.bodyEl,Y.uri)))}}),fe.push(_e),ne.appendChild(_e)}A.length>tc&&ne.appendChild(m("p","crate-picker__hint",`Showing the first ${tc}; only these can be moved, locked or pinned. Queue, Save, and Export include all ${A.length} tracks.`)),O.appendChild(ne),f.setBody(O),v()},v=()=>{let W=y.getState(),{ordered:A,arc:N,manual:_}=W,D=bn.find(I=>I.id===N)?.label||"Smooth",K=`Diaton Set (${_?"Custom":D})`,Q=null,X=[];if(s&&$&&!$.renderedOnly&&$.loadedCount===$.totalLength&&Array.isArray($.items)&&$.items.every(I=>!!I?.uid)&&!$.hasDuplicateTrackUris&&(Q=Ff($.items,A.map(I=>I.uri)),Q.targetUids.length===$.items.length))try{X=Ba($.items.map(I=>I.uid),Q.targetUids)}catch{X=[]}let G=s?R?{ok:!1,reason:"Checking playlist edit permissions\u2026"}:Ys({isPlaylist:s,snapshot:$,setLength:W.targetMinutes==null?"all":`${W.targetMinutes}m`,excludeOutliers:W.excludeOutliers,moveCount:X.length,idbAvailable:ee}):{ok:!1,reason:"Only available on a single playlist view"};G.ok||(te=!1);let F=$?.name||"this playlist",Z=m("div","crate-plan__foot");if(u?.active){let I=m("div","crate-plan__dl-status");I.setAttribute("role","status"),I.setAttribute("aria-live","polite");let T=m("div","crate-plan__dl-body"),L=Math.min(u.done+1,Math.max(1,u.total));T.appendChild(m("span","crate-plan__dl-counts",`Downloading ${L} of ${u.total} (${u.remaining} left)`)),T.appendChild(m("span","crate-plan__dl-detail",u.currentTitle?`${u.stage} \xB7 ${u.currentTitle}`:u.stage));let J=m("button","crate-btn crate-btn--ghost crate-btn--small","Cancel");J.type="button",J.dataset.crateFocus="download-cancel",J.addEventListener("click",()=>{ro()}),I.append(T,J),Z.appendChild(I)}if(s){if(H){let I=m("div","crate-plan__reorder-bar");I.setAttribute("role","status"),I.setAttribute("aria-live","polite");let T=B.total>0?`${z}\u2026 ${B.done} / ${B.total} moves`:`${z}\u2026`;I.appendChild(m("span","crate-plan__reorder-text",T));let L=m("button","crate-btn crate-btn--ghost crate-btn--small","Cancel");L.type="button",L.dataset.crateFocus="reorder-abort",L.addEventListener("click",()=>{d?.abort(new DOMException("Cancelled by user","AbortError"))});let J=m("div","crate-plan__reorder-actions");J.appendChild(L),I.appendChild(J),Z.appendChild(I)}else if(te&&G.ok){let I=m("div","crate-plan__reorder-bar"),T=Q?.sequencedCount??A.length,L=Q?.trailingUnsequencedCount??0,J=L>0?` ${L} unanalyzed item${L===1?"":"s"} move to the end.`:"";I.appendChild(m("span","crate-plan__reorder-text",`Reorder ${T} track${T===1?"":"s"} in "${F}"?${J}`));let ae=m("div","crate-plan__reorder-actions"),U=m("button","crate-btn crate-btn--small","Confirm reorder");U.type="button",U.dataset.crateFocus="reorder-confirm",U.addEventListener("click",async()=>{let ne=new AbortController;d=ne,te=!1,H=!0,z="Reordering",B={done:0,total:X.length},oe=null,v();let se=new Map;for(let de of $?.items??[])de?.kind==="track"&&de?.uid&&!se.has(de.uri)&&se.set(de.uri,de.uid);let fe=A.map(de=>se.get(de.uri)).filter(Boolean);try{let de=await Hf(c,fe,{signal:ne.signal,onProgress:({done:ue,total:De})=>{B={done:ue,total:De},f.signal.aborted||v()}});if(f.signal.aborted)return;q=await Pr(c).catch(()=>null),$=await hr(c,{signal:f.signal}).catch(()=>$),Ce(de.movesExecuted>0?`Reordered "${F}" (${de.movesExecuted} move${de.movesExecuted===1?"":"s"})`:"Playlist is already in this order")}catch(de){if(f.signal.aborted)return;q=await Pr(c).catch(()=>null),de?.name==="AbortError"||ne.signal.aborted?Ce("Playlist reorder cancelled"):Ce(`Could not reorder playlist: ${de?.message||de}`,!0)}finally{H=!1,d===ne&&(d=null),f.signal.aborted||v()}});let re=m("button","crate-btn crate-btn--ghost crate-btn--small","Cancel");re.type="button",re.dataset.crateFocus="reorder-cancel",re.addEventListener("click",()=>{te=!1,v()}),ae.append(U,re),I.appendChild(ae),Z.appendChild(I)}else if(oe){let I=m("div","crate-plan__reorder-bar");I.appendChild(m("span","crate-plan__reorder-text","Playlist changed since it was reordered. Cannot undo in place."));let T=m("div","crate-plan__reorder-actions"),L=m("button","crate-btn crate-btn--small","Save original as backup playlist");L.type="button",L.dataset.crateFocus="reorder-backup",L.addEventListener("click",async()=>{L.disabled=!0;let ae=oe;await io(`${F} (Backup)`,ae),oe=null,f.signal.aborted||v()});let J=m("button","crate-btn crate-btn--ghost crate-btn--small","Dismiss");J.type="button",J.dataset.crateFocus="reorder-dismiss",J.addEventListener("click",()=>{oe=null,v()}),T.append(L,J),I.appendChild(T),Z.appendChild(I)}else if(q){let I=m("div","crate-plan__reorder-bar"),T=q.status==="interrupted"?"Previous reorder was interrupted.":"Playlist reordered.";I.appendChild(m("span","crate-plan__reorder-text",T));let L=m("button","crate-btn crate-btn--small","Undo reorder");L.type="button",L.dataset.crateFocus="reorder-undo",L.addEventListener("click",async()=>{let ae=new AbortController;d=ae,H=!0,z="Undoing reorder",B={done:0,total:0},oe=null,v();try{let U=await Uf(c,{signal:ae.signal,onProgress:({done:re,total:ne})=>{B={done:re,total:ne},f.signal.aborted||v()}});if(f.signal.aborted)return;U?.status==="conflict"?oe=Array.isArray(U.originalUris)?U.originalUris:[]:U?.status==="undone"&&(q=await Pr(c).catch(()=>null),$=await hr(c,{signal:f.signal}).catch(()=>$),Ce("Restored original playlist order"))}catch(U){if(f.signal.aborted)return;q=await Pr(c).catch(()=>null),U?.name==="AbortError"||ae.signal.aborted?Ce("Undo cancelled"):Ce(`Could not undo reorder: ${U?.message||U}`,!0)}finally{H=!1,d===ae&&(d=null),f.signal.aborted||v()}});let J=m("div","crate-plan__reorder-actions");J.appendChild(L),I.appendChild(J),Z.appendChild(I)}}let M=m("div","crate-drawer__actions"),O=m("button","crate-btn crate-btn--primary","Queue in Spotify");O.type="button",O.dataset.crateFocus="queue",O.addEventListener("click",async()=>{await za(A.map(T=>T.uri))&&Ce(`Queued ${A.length} tracks in Spotify`)});let P=m("button","crate-btn","Save as new playlist");if(P.type="button",P.dataset.crateFocus="save",P.addEventListener("click",async()=>{P.disabled=!0,await io(K,A.map(I=>I.uri)),P.disabled=!1}),M.append(O,P),s){let I=m("button","crate-btn crate-btn--ghost","Reorder this playlist");I.type="button",I.dataset.crateFocus="reorder-playlist",I.disabled=!G.ok||H||te,!G.ok&&G.reason&&(I.title=G.reason),I.addEventListener("click",()=>{I.disabled||(te=!0,oe=null,v())}),M.appendChild(I)}if(Bt()){let I=!!(u?.active||b),T=tt[C.downloadFormat]?.shortLabel||"FLAC",L=m("button","crate-btn",I?"Downloading\u2026":`Download (${T})`);L.type="button",L.dataset.crateFocus="download",L.disabled=I,L.addEventListener("click",async()=>{b=!0,v();try{await hn(A.map(J=>J.uri),{trackMetaMap:qa(A)})}finally{b=!1,f.signal.aborted||v()}}),M.appendChild(L)}Z.append(M,Ka(()=>y.getState().ordered,K)),f.setFooter(Z)};p=v,x(),s&&c&&Promise.all([hr(c,{signal:f.signal}).catch(()=>null),Pr(c).catch(()=>null),ce.isAvailable().catch(()=>!1)]).then(([W,A,N])=>{f.signal.aborted||($=W,q=A,ee=!!N,R=!1,v())})}function ap(){let e=new Spicetify.ContextMenu.Item("Order this list as a set",t=>rc(t),t=>Array.isArray(t)&&t.length>0&&t.every(r=>nt(r)),"queue");return e.register(),()=>{e.deregister?.()}}var Tb=12,Mb=50,co="this-list",cp=[{id:"steady",label:"Steady"},{id:"build",label:"Build"},{id:"cooldown",label:"Cool down"}];function Lb(e,t){let r=jo(e,t);if(r==null)return"";let n=Math.round(r*10)/10||0,o=n>0?"+":n<0?"\u2212":"",i=Kt({tempo:e},{tempo:t});return`${o}${Math.abs(n)}%${Do(i.tempoFactor)}`}function Ib(e,t,{maxSuggestions:r=Tb}={}){let n=Array.isArray(t)?t.slice():[],o=e?[e]:[],i="steady",a=r,s=()=>new Set(o.map(l=>l.uri)),c=()=>{let l=s();return n.filter(d=>d?.uri&&!l.has(d.uri))};return{getPicked(){return o.slice()},currentAnchor(){return o[o.length-1]??null},getBias(){return i},setBias(l){return cp.some(d=>d.id===l)&&(i=l,a=r),i},setPool(l){n=Array.isArray(l)?l.slice():[],a=r},canUndo(){return o.length>1},pick(l){return!l?.uri||s().has(l.uri)?!1:(o.push(l),a=r,!0)},undo(){return o.length<=1?null:(a=r,o.pop())},removeAt(l){if(o.length<=1||l<=0||l>=o.length)return null;a=r;let[d]=o.splice(l,1);return d??null},suggestionCount(){return o.length>0?c().length:0},moreCount(){return Math.max(0,Math.min(r,this.suggestionCount()-a))},showMore(){return this.moreCount()>0&&(a+=r),a},suggestions(l=""){let d=o[o.length-1];if(!d)return[];let p=String(l||"").trim().toLowerCase();return(p?c().filter(f=>`${f.title||""} ${f.artist||""} ${f.camelot||""}`.toLowerCase().includes(p)):c()).map(f=>({candidate:f,score:Cf(d,f,{bias:i})})).sort((f,h)=>h.score-f.score).slice(0,a).map(({candidate:f,score:h})=>({...f,score:h,move:Bi(d.camelot,f.camelot),level:Kt(d,f).level,pitch:Lb(d.tempo,f.tempo)}))}}}function Db(e,t){return t.find(r=>r.uri===e)??null}function Rb(e,t=!1){typeof Spicetify<"u"&&Spicetify?.showNotification&&Spicetify.showNotification(e,t)}function lp(e,t,r){let n=m("span","crate-track");n.appendChild(m("span","crate-track__title",e));let o=m("span","crate-track__sub");return r&&o.appendChild(r),t&&o.appendChild(m("span","crate-track__artist",t)),n.appendChild(o),n}var Pb={great:oa,ok:en,clash:aa},dp=null;function ip(e){let t=m("div","crate-drawer__row crate-suggest"),r=m("span",`crate-suggest__fit crate-suggest__fit--${e.level}`);r.innerHTML=Pb[e.level]||en;let n=String(e.pitch||""),o=/\((half|double)-time\)$/.exec(n),i=m("span","crate-suggest__move");i.append(r,m("span","",o?`${e.move} \xB7 ${o[1]}-time`:e.move));let a=m("div","crate-picker__title");a.append(gt(e.camelot),lp(e.title,e.artist,i));let s=m("div","crate-suggest__stats");s.append(m("span","crate-suggest__bpm",qe(e.tempo)),m("span","crate-suggest__pitch",o?n.slice(0,o.index).trim():n));let c=m("button","crate-btn crate-btn--ghost crate-btn--icon crate-suggest__add");c.type="button",c.dataset.crateFocus=`add:${e.uri}`,c.innerHTML=Cd,c.title="Add to set",c.setAttribute("aria-label",`Add ${e.title} to the set`),c.addEventListener("click",()=>dp?.(e));let l=m("div","crate-drawer__actions");return l.append(Wa(e.uri),c),t.append(a,s,l),t}async function sp(e){if(!e)return;let t=null,r=null,n=to(),o=Ia({title:"Build a set",subtitle:"Reading the list\u2026",body:m("p","crate-drawer__empty","Reading track list\u2026"),onClose:()=>{t?.(),t=null,mn(!1)}});mn(!0),t=Ea(A=>{n=A,!o.signal.aborted&&r&&r()});let i;try{i=await Yr({signal:o.signal,onProgress:({done:A,total:N})=>{o.signal.aborted||N>0&&(o.setSubtitle(`Loading track details\u2026 ${A} / ${N}`),o.setBody(m("p","crate-drawer__empty","Loading track details\u2026")))}})}catch(A){if(A?.name==="AbortError"||o.signal.aborted)return;o.close(),Rb(`Could not read the list: ${A.message}`,!0);return}if(o.signal.aborted)return;let a=i.map(xn).filter(Boolean),s=Db(e,a);if(s){if(!s.title||s.title.startsWith("spotify:track:")){let A=so(e)||(await Qo([e],{signal:o.signal})).get(e);if(o.signal.aborted)return;A?.title&&(s={...s,title:A.title,artist:s.artist||A.artist||""})}}else{let A=be(e);if(A?le[A]:null){let _=so(e);if(!_?.title||_.title.startsWith("spotify:track:")){let D=await Qo([e],{signal:o.signal});if(o.signal.aborted)return;let K=D.get(e);K&&(_=K)}s=xn({uri:e,id:A,title:_?.title||"This track",artist:_?.artist||"",album:_?.album||"",duration_ms:_?.duration_ms??null})}}if(!s){o.setSubtitle("No key data yet"),o.setBody(m("p","crate-drawer__empty","No key or BPM data for that track yet."));return}let c=Ib(s,a,{maxSuggestions:Mb}),l=!1,d="",p=null,u=null,f=()=>{p?.disconnect?.(),p=null,u&&o.bodyEl?.removeEventListener&&(o.bodyEl.removeEventListener("scroll",u),u=null)};o.signal.addEventListener?.("abort",f);let h={sources:[],liked:!0,playlists:!0},g=co,w=co,y="",E=null,b=null,S=new Map([[co,{candidates:a,note:""}]]),k=A=>Number(A).toLocaleString("en-US"),R=A=>A===co?"this list":h.sources.find(N=>N.uri===A)?.name||"that source",$=()=>E&&E.total>0?`Loading key and BPM\u2026 ${k(E.done)} / ${k(E.total)}`:"Reading the track list\u2026",q=()=>{E&&(E.controller.abort(new DOMException("Source load cancelled","AbortError")),E=null)};o.signal.addEventListener?.("abort",q);let ee=A=>{let N=S.get(A);N&&(g=A,w=A,y=N.note,c.setPool(N.candidates))},te=async A=>{q();let N=new AbortController,_={uri:A,controller:N,done:0,total:0};E=_,y="",v();let D;try{D=await pd(A,{signal:N.signal,onProgress:({done:G,total:F})=>{E===_&&(_.done=G,_.total=F,b&&(b.textContent=$()))}})}catch(G){if(E!==_||N.signal.aborted)return;E=null,w=g,y=`Could not load ${R(A)}: ${G?.message||"unknown error"}. Still suggesting from ${R(g)}.`,v();return}if(E!==_||N.signal.aborted)return;E=null;let K=D.map(xn).filter(Boolean),Q=[];D.capped&&Q.push(`Only the ${k(D.length)} most recently added of ${k(D.total)} tracks are loaded.`);let X=D.length-K.length;X>0&&Q.push(`${k(X)} track${X===1?" has":"s have"} no key or BPM and cannot be suggested.`),S.set(A,{candidates:K,note:Q.join(" ")}),ee(A),v()},H=A=>{q(),w=A,S.has(A)?ee(A):y="",v()},z=()=>{let A=m("div","crate-drawer__section crate-builder__controls"),N=m("div","crate-builder__toolbar"),_=c.getBias(),D=m("div","crate-drawer__pills crate-builder__energy");D.setAttribute("role","group"),D.setAttribute("aria-label","Energy direction");for(let F of cp){let Z=m("button",`crate-drawer__pill${F.id===_?" crate-drawer__pill--active":""}`,F.label);Z.type="button",Z.dataset.crateFocus=`bias:${F.id}`,Z.setAttribute("aria-pressed",String(F.id===_)),Z.addEventListener("click",()=>{c.setBias(F.id),v()}),D.appendChild(Z)}let K=[{value:co,label:"This list"},...h.sources.map(F=>({value:F.uri,label:F.name}))],Q=yf({id:"crate-source-select",focusKey:"source",ariaLabel:"Suggest from",options:K,value:w,searchPlaceholder:"Search playlists\u2026",onChange:F=>H(F),signal:o.signal}),X=m("div","crate-builder__source");if(X.appendChild(Q),N.append(D,X),A.appendChild(N),E){let F=m("div","crate-source__line");b=m("span","crate-picker__meta",$()),b.setAttribute("role","status");let Z=m("button","crate-btn crate-btn--ghost crate-btn--small","Cancel");Z.type="button",Z.dataset.crateFocus="source-cancel",Z.addEventListener("click",()=>{q(),w=g,v()}),F.append(b,Z),A.appendChild(F)}else if(w!==g){let F=m("div","crate-source__line");F.appendChild(m("span","crate-picker__meta",`Loading fetches key and BPM for every track, up to the ${k(Wi)} most recently added.`));let Z=m("button","crate-btn crate-btn--small","Load");Z.type="button",Z.dataset.crateFocus="source-load",Z.addEventListener("click",()=>te(w)),F.appendChild(Z),A.appendChild(F)}y&&A.appendChild(m("p","crate-source__note",y));let G=[h.liked?"":"Liked Songs",h.playlists?"":"your playlists"].filter(Boolean);return G.length>0&&A.appendChild(m("p","crate-source__note",`This Spotify client cannot list ${G.join(" or ")}, so ${G.length===2?"suggestions come from this list":"that source is not offered"}.`)),A},B=new Map;dp=async A=>{if(!c.pick(A))return;v();let N=za([A.uri]);B.set(A.uri,N),await N};let oe=async()=>{let A=c.undo();if(!A)return;v();let N=B.get(A.uri);B.delete(A.uri),N&&await N&&await ja([A.uri])},x=async A=>{let N=c.removeAt(A);if(!N)return;v();let _=B.get(N.uri);B.delete(N.uri),_&&await _&&await ja([N.uri])},v=()=>{f(),b=null;let A=c.currentAnchor(),N=c.getPicked(),_=c.suggestions(d),D=ht(A.key,A.mode,{showKey:C.key,showCamelot:C.camelot||!C.key}),K=qe(A.tempo);o.setSubtitle(`From ${A.title}${D?` \xB7 ${D}`:""}${K?` \xB7 ${K}`:""}`);let Q=m("div","crate-builder__body"),X=m("div","crate-drawer__section crate-builder__trail-section"),G=m("div","crate-drawer__bar"),F=Math.max(1,Math.round(ao(N)/6e4));G.appendChild(m("span","crate-drawer__label",`Your set \xB7 ${N.length} track${N.length===1?"":"s"} \xB7 ~${F}m`));let Z=m("button","crate-btn crate-btn--ghost crate-btn--small","Undo");Z.type="button",Z.dataset.crateFocus="undo",Z.disabled=!c.canUndo(),Z.addEventListener("click",oe),G.appendChild(Z),X.appendChild(G);let M=m("div","crate-drawer__trail");N.forEach((U,re)=>{if(re>0){let ue=Kt(N[re-1],U);ue&&ue.summary&&M.appendChild(m("div",`crate-drawer__seam${ue.level==="clash"?" crate-drawer__seam--rough":""}`,ue.summary))}let ne=re===N.length-1,se=m("div",`crate-drawer__row${ne?" crate-drawer__row--active":""}`),fe=m("span","crate-picker__title");fe.append(m("span","crate-picker__index",String(re+1)),gt(U.camelot),lp(U.title,U.artist));let de=m("div","crate-drawer__actions");if(de.appendChild(Wa(U.uri)),re>0){let ue=m("button","crate-btn crate-btn--ghost crate-btn--icon","\xD7");ue.type="button",ue.dataset.crateFocus=`remove:${U.uri}`,ue.title="Remove from set",ue.setAttribute("aria-label",`Remove ${U.title} from set`),ue.addEventListener("click",()=>x(re)),de.appendChild(ue)}se.append(fe,de),M.appendChild(se)}),X.appendChild(M),Q.appendChild(X),Q.appendChild(z());let O=m("div","crate-drawer__section crate-builder__suggest-section"),P=c.suggestionCount(),I=m("div","crate-drawer__bar"),T=d.trim()?`Suggestions \xB7 ${k(_.length)} matching`:P>_.length?`Suggestions \xB7 ${k(_.length)} of ${k(P)}`:`Suggestions \xB7 ${k(P)}`,L=m("span","crate-drawer__label",T);if(I.appendChild(L),P>6){let U=m("input","crate-builder__filter");U.type="search",U.placeholder="Filter title, artist, key\u2026",U.setAttribute("aria-label","Filter suggestions"),U.dataset.crateFocus="suggest-filter",U.value=d,U.addEventListener("input",()=>{d=U.value,ae()}),I.appendChild(U)}O.appendChild(I);let J=m("div","crate-builder__list-host");O.appendChild(J);let ae=()=>{f();let U=c.suggestions(d),re=c.suggestionCount();if(L.textContent=d.trim()?`Suggestions \xB7 ${k(U.length)} matching`:re>U.length?`Suggestions \xB7 ${k(U.length)} of ${k(re)}`:`Suggestions \xB7 ${k(re)}`,J.textContent="",U.length===0){J.appendChild(m("p","crate-drawer__empty",d.trim()?`No suggestions matching "${d.trim()}".`:`No remaining unpicked tracks with key data in ${R(g)}.`));return}let ne=m("div","crate-drawer__list");for(let se of U)ne.appendChild(ip(se));if(J.appendChild(ne),!d.trim()&&c.moreCount()>0){let se=m("div","crate-builder__sentinel",`Scroll for more (${k(re-U.length)} remaining)`);J.appendChild(se);let fe=()=>{if(o.signal.aborted||c.moreCount()<=0)return;let de=U.length;c.showMore();let ue=c.suggestions(d);for(let j=de;j<ue.length;j+=1)ne.appendChild(ip(ue[j]));U.length=0,U.push(...ue);let De=c.suggestionCount()-U.length;L.textContent=De>0?`Suggestions \xB7 ${k(U.length)} of ${k(c.suggestionCount())}`:`Suggestions \xB7 ${k(c.suggestionCount())}`,De>0?se.textContent=`Scroll for more (${k(De)} remaining)`:(f(),se.remove?.())};typeof IntersectionObserver=="function"&&(p=new IntersectionObserver(de=>{de.some(ue=>ue.isIntersecting)&&fe()},{root:o.bodyEl,rootMargin:"160px"}),p.observe(se)),o.bodyEl?.addEventListener&&(u=()=>{let de=o.bodyEl;if(!de)return;de.scrollHeight-de.scrollTop-de.clientHeight<160&&fe()},o.bodyEl.addEventListener("scroll",u,{passive:!0}))}};ae(),Q.appendChild(O),o.setBody(Q),W()},W=()=>{let A=c.getPicked(),N=`Diaton Set (${A[0]?.title||"Mix"})`,_=m("div","crate-plan__foot");if(n?.active){let X=m("div","crate-plan__dl-status");X.setAttribute("role","status"),X.setAttribute("aria-live","polite");let G=m("div","crate-plan__dl-body"),F=Math.min(n.done+1,Math.max(1,n.total));G.appendChild(m("span","crate-plan__dl-counts",`Downloading ${F} of ${n.total} (${n.remaining} left)`)),G.appendChild(m("span","crate-plan__dl-detail",n.currentTitle?`${n.stage} \xB7 ${n.currentTitle}`:n.stage));let Z=m("button","crate-btn crate-btn--ghost crate-btn--small","Cancel");Z.type="button",Z.dataset.crateFocus="download-cancel",Z.addEventListener("click",()=>{ro()}),X.append(G,Z),_.appendChild(X)}let D=m("div","crate-drawer__actions"),K=m("button","crate-btn crate-btn--primary","Save as new playlist");if(K.type="button",K.dataset.crateFocus="save",K.addEventListener("click",async()=>{K.disabled=!0,await io(N,A.map(X=>X.uri)),K.disabled=!1}),D.appendChild(K),A.length>=2){let X=m("button","crate-btn crate-btn--ghost","Refine in Planner");X.type="button",X.dataset.crateFocus="open-planner",X.addEventListener("click",()=>{rc(A.map(G=>G.uri))}),D.appendChild(X)}if(Bt()){let X=!!(n?.active||l),G=tt[C.downloadFormat]?.shortLabel||"FLAC",F=m("button","crate-btn",X?"Downloading\u2026":`Download (${G})`);F.type="button",F.dataset.crateFocus="download",F.disabled=X,F.addEventListener("click",async()=>{l=!0,W();try{await hn(A.map(Z=>Z.uri),{trackMetaMap:qa(A)})}finally{l=!1,o.signal.aborted||W()}}),D.appendChild(F)}let Q=Ka(()=>c.getPicked(),N);_.append(D,Q),o.setFooter(_)};r=W,v(),fd({signal:o.signal}).then(A=>{o.signal.aborted||(h=A,v())})}var Nr=null;function up(){let e=new Spicetify.ContextMenu.Item("Build a set from this track",t=>{t?.length&&sp(t[0])},t=>Array.isArray(t)&&t.length>0&&t.every(r=>nt(r)),"enhance");return e.register(),typeof document<"u"&&(Nr&&document.removeEventListener("crate-open-setbuilder",Nr),Nr=t=>{let r=t?.detail?.uri;nt(r)&&sp(r)},document.addEventListener("crate-open-setbuilder",Nr)),()=>{e.deregister?.(),typeof document<"u"&&Nr&&(document.removeEventListener("crate-open-setbuilder",Nr),Nr=null)}}var fp='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="currentcolor"><path d="M19.43,20.11 A11,11 0 0 1 15.85,22.3 L14.19,17.85 A6.25,6.25 0 0 0 16.22,16.61 Z M14.94,22.6 A11,11 0 0 1 10.75,22.93 L11.29,18.21 A6.25,6.25 0 0 0 13.67,18.02 Z M9.81,22.78 A11,11 0 0 1 5.93,21.17 L8.55,17.21 A6.25,6.25 0 0 0 10.75,18.12 Z M5.15,20.61 A11,11 0 0 1 2.43,17.42 L6.56,15.08 A6.25,6.25 0 0 0 8.11,16.89 Z M1.99,16.56 A11,11 0 0 1 1.01,12.48 L5.76,12.27 A6.25,6.25 0 0 0 6.31,14.59 Z M1.01,11.52 A11,11 0 0 1 1.99,7.44 L6.31,9.41 A6.25,6.25 0 0 0 5.76,11.73 Z M2.43,6.58 A11,11 0 0 1 5.15,3.39 L8.11,7.11 A6.25,6.25 0 0 0 6.56,8.92 Z M5.93,2.83 A11,11 0 0 1 9.81,1.22 L10.75,5.88 A6.25,6.25 0 0 0 8.55,6.79 Z M10.75,1.07 A11,11 0 0 1 14.94,1.4 L13.67,5.98 A6.25,6.25 0 0 0 11.29,5.79 Z M15.85,1.7 A11,11 0 0 1 19.43,3.89 L16.22,7.39 A6.25,6.25 0 0 0 14.19,6.15 Z"/></svg>';function Nb(e=globalThis.Spicetify){return!!(e?.showNotification&&e?.Platform?.History?.listen&&e?.Menu?.Item&&e?.ContextMenu?.Item)}function Or(e,t){try{return t()}catch(r){console.error(`Diaton: ${e} failed to start:`,r);return}}var pp=typeof document<"u"&&/^https?:\/\//i.test(String(document.currentScript?.src||""))?"remote":"local";function Ob(e,t,{incomingSource:r="local",activeSource:n="local"}={}){if(!t)return!1;let o=ps(e,t);return o<0||o===0&&n==="local"&&r==="remote"}async function nc(){for(;!Nb();)await new Promise(e=>setTimeout(e,500));try{await $b()}catch(e){console.error("Diaton: failed to start:",e);try{Spicetify?.showNotification?.("Diaton failed to start. See the console for details.",!0)}catch{}}}async function $b(){if(Ob(ot,window.__crateVersion,{incomingSource:pp,activeSource:window.__crateSource}))return;if(typeof window.__crateDispose=="function")try{window.__crateDispose()}catch{}window.__crateVersion=ot,window.__crateSource=pp;let e=[],t=b=>{typeof b=="function"&&e.push(b)};Yc(),wc(),t(Or("key filter",()=>vd())),t(Or("key popover",()=>Nd()));let r=Spicetify.Platform.History.listen(()=>{Ls(),Gt(),br({keepMatchNowPlaying:!0}),me.clearGroupCache()});t(r),Zc(),await Dl(),Or("settings menu",()=>{let b=new Spicetify.Menu.Item("Diaton settings",!1,Kn,fp);b.register(),t(()=>b.deregister?.())}),t(Or("download menu",()=>gf())),t(Or("set builder menu",()=>up())),t(Or("setlist menu",()=>ap())),Ud(ju),zu(Un),t(Or("Now Playing listener",()=>ef()));let n=new IntersectionObserver(b=>{for(let S of b){if(!S.isIntersecting)continue;let k=S.target,R=k.closest('[data-testid="recommended-track"]')!==null;Un(k,R),n.unobserve(k)}},{rootMargin:"200px"});t(()=>n.disconnect());let o=new Set,i=new WeakSet,a=b=>{if(b.nodeType!==Node.ELEMENT_NODE)return!1;let S=b;return S.classList.contains("crateCell")||S.classList.contains("crateHeaderCol")||S.classList.contains("crate-info")||S.classList.contains("crate-header-grip")||S.classList.contains("crate-chip")||S.classList.contains("crate-top")||S.classList.contains("crate-meta")},s=b=>{for(let S=0;S<b.length;S+=1){let k=b[S];if(k.target instanceof Element&&k.target.closest(".crateCell, .crateHeaderCol"))continue;let R=!1;for(let $=0;$<k.addedNodes.length;$+=1){let q=k.addedNodes[$];if(q.nodeType===Node.ELEMENT_NODE&&(R=!0,!a(q)))return!1}for(let $=0;$<k.removedNodes.length;$+=1){let q=k.removedNodes[$];if(q.nodeType===Node.ELEMENT_NODE&&(R=!0,!a(q)))return!1}if(!R)return!1}return!0};function c(b){let S=new WeakMap;return(k,R)=>{let $=S.get(k);if($){if(!R)return}else{let q=!1,ee=()=>{q=!1,k.isConnected&&b(k,n)};$=()=>{q||(q=!0,queueMicrotask(ee))};let te=new MutationObserver(H=>{s(H)||$()});te.observe(k,{childList:!0,subtree:!0}),i.add(k),o.add({root:k,stop:()=>{te.disconnect(),i.delete(k),S.delete(k)}}),S.set(k,$)}$()}}let l=c(Xd),d=c(Qd);function p(b=!1){for(let k of o)k.root.isConnected||(k.stop(),o.delete(k));Yd().forEach(k=>l(k,b)),document.querySelectorAll('[data-testid="recommended-track"]').forEach(k=>d(k,b));let S=Os();C.nowPlaying?S&&(!S.querySelector(".crate-np")||b)&&$s(S)&&Xn():Qn()}let u=Ga(()=>p(),10),f=()=>{p(!0),Xn()};document.addEventListener("crate-config-changed",f),t(()=>document.removeEventListener("crate-config-changed",f));let h=typeof window<"u"&&window.innerWidth<550,g=Ga(()=>{let b=typeof window<"u"&&window.innerWidth<550;b!==h&&(h=b,p(!0))},150);window.addEventListener("resize",g),t(()=>window.removeEventListener("resize",g)),p();let w=b=>{let S=b;for(;S&&S!==document.body;){if(S instanceof Element&&i.has(S))return!0;S=S.parentNode}return!1},y=b=>{for(let S=0;S<b.length;S+=1){let k=b[S];if(k.nodeType===Node.ELEMENT_NODE&&!a(k))return!0}return!1},E=new MutationObserver(b=>{for(let S=0;S<b.length;S+=1){let{target:k,addedNodes:R,removedNodes:$}=b[S];if(!(R.length===0&&$.length===0)&&!(k instanceof Element&&k.closest(".crate-drawer, .crate-popover, .crate-dl-pill, .crate-np"))&&!w(k)&&(y(R)||y($))){u();return}}});E.observe(document.body,{childList:!0,subtree:!0}),t(()=>E.disconnect()),window.__crateDispose=()=>{for(delete window.__crateVersion,delete window.__crateSource,Ls(),uf(),ca(),Qn(),Wd(),o.forEach(b=>b.stop()),o.clear(),me.cleanup();e.length>0;){let b=e.pop();try{b()}catch{}}}}nc();})();
