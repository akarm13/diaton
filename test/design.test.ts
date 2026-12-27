import test from 'node:test';
import assert from 'node:assert/strict';

import {
  KEY_COLORS,
  baseCss,
  chipStyle,
  contrastRatio,
  luminance,
  readableInk,
  toRgb,
  tokenCss,
} from '../src/ui/tokens.ts';
import { featureCss } from '../src/ui/styles.ts';

test('the palette parses and covers the whole wheel', () => {
  const codes = Object.keys(KEY_COLORS);
  assert.equal(codes.length, 24);
  for (const code of codes) {
    assert.match(code, /^(?:[1-9]|1[0-2])[AB]$/);
    assert.ok(toRgb(KEY_COLORS[code]), `${code} is not a #rrggbb colour`);
  }
});

test('colour helpers reject junk instead of guessing', () => {
  assert.equal(toRgb('nope'), null);
  assert.equal(toRgb('#fff'), null);
  assert.equal(chipStyle('13A'), null);
  assert.equal(chipStyle(''), null);
  assert.equal(chipStyle(undefined), null);
});

test('luminance and contrast follow WCAG', () => {
  assert.equal(luminance('#000000'), 0);
  assert.equal(luminance('#ffffff'), 1);
  assert.ok(Math.abs(contrastRatio('#000000', '#ffffff') - 21) < 0.01);
  assert.equal(contrastRatio('#123456', '#123456'), 1);
});

test('pastel fills take dark ink', () => {
  // Every wheel colour is light, so the label must resolve to black - white would be unreadable.
  for (const fill of Object.values(KEY_COLORS)) {
    assert.equal(readableInk(fill), '#0a0a0a', `${fill} should take dark ink`);
  }
});

test('every Camelot chip is readable with its own label colour', () => {
  // Design rule: the fill is the full hue, so the label has to adapt. If someone adds a hue that
  // cannot carry either black or white at 4.5:1, this fails before it ships.
  for (const code of Object.keys(KEY_COLORS)) {
    const style = chipStyle(code);
    assert.ok(
      style.contrast >= 4.5,
      `${code}: ${style.ink} on ${style.fill} is ${style.contrast.toFixed(2)}:1`,
    );
    assert.equal(style.contrast, contrastRatio(style.ink, style.fill));
  }
});

test('base and feature CSS use theme tokens for light-theme safety and define drawer/UI contracts', () => {
  const tokens = tokenCss();
  const base = baseCss();
  const feature = featureCss();

  // Inverted controls must use theme-aware ink tokens, never hardcoded #000 or #fff.
  assert.match(tokens, /--crate-ink-on-text:/);
  assert.match(tokens, /--crate-surface-field:/);
  assert.doesNotMatch(base, /color:\s*#000\b/i);
  assert.doesNotMatch(base, /background:\s*#fff\b/i);
  assert.doesNotMatch(base, /rgba\(\s*0\s*,\s*0\s*,\s*0\s*,/);
  assert.doesNotMatch(feature, /rgba\(\s*0\s*,\s*0\s*,\s*0\s*,/);

  // Line-2 tracklist meta uses small text and bounded width so it fits in 56px rows.
  assert.match(feature, /\.crateCell \.crate-meta\s*\{[^}]*right:\s*0;[^}]*max-width:\s*100%;/s);
  assert.match(feature, /\.crate-meta\s*\{[^}]*font-size:\s*var\(--crate-fs-small\);/s);

  assert.match(tokens, /--crate-col-px:\s*6px;/);
  assert.match(tokens, /--crate-col-gap:\s*6px;/);
  assert.match(feature, /\.crateCell\s*\{[^}]*padding:\s*0 var\(--crate-col-px\);/s);
  assert.match(feature, /\.crateHeaderCol\s*\{[^}]*padding:\s*0 var\(--crate-col-px\);/s);
  assert.match(feature, /\.crate-top\s*\{[^}]*gap:\s*var\(--crate-col-gap\);/s);

  // Required Wave 2 drawer, status, grip, and Next Up selectors exist.
  const requiredClasses = [
    '.crate-drawer',
    '.crate-drawer--open',
    '.crate-drawer__head',
    '.crate-drawer__title',
    '.crate-drawer__close',
    '.crate-drawer__body',
    '.crate-drawer__foot',
    '.crate-drawer__section',
    '.crate-drawer__trail',
    '.crate-drawer__pills',
    '.crate-drawer__pill',
    '.crate-drawer__pill--active',
    '.crate-drawer__list',
    '.crate-drawer__row',
    '.crate-drawer__row--active',
    '.crate-drawer__seam',
    '.crate-drawer__seam--rough',
    '.crate-drawer__actions',
    '.crate-drawer__empty',
    '.crate-btn--primary',
    '.crate-btn--ghost',
    '.crate-status--ok',
    '.crate-status--err',
    '.crate-header-grip',
    '.crate-nextup',
    '.crate-popover__note',
  ];
  const combined = base + feature;
  for (const cls of requiredClasses) {
    assert.ok(combined.includes(cls), `Missing required stylesheet class: ${cls}`);
  }

  // Responsive Now Playing rules (with overflow clip to prevent (+) button bleed),
  // header ellipsis, hover-stable planner tools, tabbed settings, and stacked reorder bar.
  assert.match(feature, /@container now-playing-bar-left-container \(max-width:\s*540px\)/);
  assert.match(feature, /\.crate-np-info\s*\{[^}]*min-width:\s*120px;/s);
  assert.match(feature, /\.crate-np\s*\{[^}]*overflow:\s*hidden;/s);
  assert.match(feature, /\.crateHeaderCol \.crateheader\s*\{[^}]*text-overflow:\s*ellipsis;/s);
  assert.match(feature, /\.crate-plan__tools\s*\{[^}]*position:\s*absolute;/s);
  assert.match(feature, /\.crate-tabs\s*\{/);
  assert.match(feature, /\.crate-preview\s*\{/);
  assert.match(
    feature,
    /generic-modal \.spicetify-popup:has\(\.crate-settings-dialog\)\s*\{[^}]*height:/s,
  );
  assert.match(
    feature,
    /generic-modal \.crate-settings-body\s*\{[^}]*scrollbar-gutter:\s*stable;/s,
  );
  assert.doesNotMatch(
    feature,
    /\.crate-tab\[aria-selected='true'\]\s*\{[^}]*font-weight:/s,
    'active tab pill must not change font-weight and shift sibling pills',
  );
  assert.doesNotMatch(
    base,
    /\.crate-segmented__item\[aria-checked='true'\]\s*\{[^}]*font-weight:/s,
    'active segmented pill must not change font-weight and resize pill bar',
  );
  assert.match(feature, /\.crate-drawer\s*\{[^}]*-webkit-app-region:\s*no-drag;/s);
  assert.match(feature, /\.crate-drawer__heading\s*\{[^}]*min-width:\s*0;/s);
  assert.match(feature, /\.crate-plan__reorder-bar\s*\{[^}]*flex-direction:\s*column;/s);
});

test('error text, control boundaries, and dimmed wheel keys meet WCAG 2.2 AA contrast thresholds', () => {
  const compositeAlpha = (fg: [number, number, number], bgHex: string, alpha: number) => {
    const bg = toRgb(bgHex)!;
    const toHex = (n: number) => Math.round(n).toString(16).padStart(2, '0');
    const r = bg[0] * (1 - alpha) + fg[0] * alpha;
    const g = bg[1] * (1 - alpha) + fg[1] * alpha;
    const b = bg[2] * (1 - alpha) + fg[2] * alpha;
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  };

  // 1. Error text (#f3727f) >= 4.5:1 across all Spotify dark surfaces.
  for (const surface of ['#121212', '#1f1f1f', '#282828']) {
    const ratio = contrastRatio('#f3727f', surface);
    assert.ok(ratio >= 4.5, `#f3727f on ${surface} is ${ratio.toFixed(2)}:1 (< 4.5:1)`);
  }

  // 2. Control border / switch track (rgba(255,255,255,0.42)) >= 3.0:1 against dark surfaces & field fill.
  const fieldOnCard = compositeAlpha([255, 255, 255], '#1f1f1f', 0.07);
  for (const surface of ['#121212', '#1f1f1f', '#282828']) {
    const borderHex = compositeAlpha([255, 255, 255], surface, 0.42);
    const outerRatio = contrastRatio(borderHex, surface);
    assert.ok(outerRatio >= 3.0, `control border on ${surface} is ${outerRatio.toFixed(2)}:1`);
    const thumbRatio = contrastRatio('#ffffff', borderHex);
    assert.ok(thumbRatio >= 3.0, `switch thumb on ${borderHex} is ${thumbRatio.toFixed(2)}:1`);
  }
  const borderOnCard = compositeAlpha([255, 255, 255], '#1f1f1f', 0.42);
  assert.ok(contrastRatio(borderOnCard, fieldOnCard) >= 3.0);

  // 3. Dimmed wheel keys (opacity 0.72 composited over #1f1f1f) preserve >= 4.5:1 dark-ink legibility.
  for (const [code, fill] of Object.entries(KEY_COLORS)) {
    const rgb = toRgb(fill)!;
    const dimmedFill = compositeAlpha(rgb as [number, number, number], '#1f1f1f', 0.72);
    const ratio = contrastRatio('#0a0a0a', dimmedFill);
    assert.ok(ratio >= 4.5, `dimmed ${code} (${dimmedFill}) ink ratio is ${ratio.toFixed(2)}:1`);
  }
});
