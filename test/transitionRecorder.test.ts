import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computePhysicalRect,
  normalizeCoverUrl,
  parseRgbLuminance,
  scrapeTransitionContext,
} from '../src/transition/recorder.ts';

test('computePhysicalRect applies devicePixelRatio and clamps to even non-negative dims', () => {
  const out = computePhysicalRect(
    { left: 100.2, top: 200.4, width: 641, height: 361 },
    { screenX: -20, screenY: 10, devicePixelRatio: 1.25 },
  );
  assert.equal(out.x, 100);
  assert.equal(out.y, 263);
  assert.equal(out.width % 2, 0);
  assert.equal(out.height % 2, 0);
  assert.ok(out.width >= 64);
  assert.ok(out.height >= 64);
});

test('parseRgbLuminance distinguishes pure black from transparent or invalid colors', () => {
  assert.equal(parseRgbLuminance('rgb(0, 0, 0)'), 0);
  assert.equal(parseRgbLuminance('rgba(255, 255, 255, 1)'), 1);
  assert.equal(parseRgbLuminance('rgba(0, 0, 0, 0)'), -1);
  assert.equal(parseRgbLuminance('transparent'), -1);
  assert.equal(parseRgbLuminance(''), -1);
});

test('scrapeTransitionContext detects black-on-white preset, sibling details, and full waveform band', () => {
  const prevWin = (globalThis as any).window;
  const prevInnerW = (globalThis as any).innerWidth;
  const prevInnerH = (globalThis as any).innerHeight;

  const styleMap = new Map<
    any,
    { backgroundColor: string; color: string; overflow?: string; overflowX?: string }
  >();
  const makeRect = (left: number, top: number, width: number, height: number) => ({
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    x: left,
    y: top,
    toJSON: () => ({}),
  });

  const makeEl = (
    tag: string,
    text = '',
    rect = makeRect(0, 0, 100, 32),
    attrs: Record<string, string> = {},
  ) => {
    const el: any = {
      tagName: tag.toUpperCase(),
      textContent: text,
      innerText: text,
      children: [] as any[],
      parentElement: null as any,
      src: attrs.src || '',
      getAttribute: (k: string) => attrs[k] ?? null,
      getBoundingClientRect: () => rect,
      appendChild(child: any) {
        child.parentElement = el;
        el.children.push(child);
        return child;
      },
      querySelector(sel: string) {
        return el.querySelectorAll(sel)[0] ?? null;
      },
      querySelectorAll(sel: string) {
        const selectors = sel.split(',').map((s) => s.trim());
        const out: any[] = [];
        const matches = (node: any, s: string): boolean => {
          if (s === '*') return true;
          const attrMatch = /^\[([a-z-]+)(?:="([^"]*)")?\]$/i.exec(s);
          if (attrMatch) {
            const val = node.getAttribute(attrMatch[1]);
            return attrMatch[2] === undefined ? val !== null : val === attrMatch[2];
          }
          if (s.includes('[')) {
            const [t, rest] = s.split('[', 2);
            if (t && node.tagName.toLowerCase() !== t.toLowerCase()) return false;
            return matches(node, '[' + rest);
          }
          return node.tagName.toLowerCase() === s.toLowerCase();
        };
        const walk = (node: any) => {
          for (const ch of node.children) {
            if (selectors.some((s) => matches(ch, s))) out.push(ch);
            walk(ch);
          }
        };
        walk(el);
        return out;
      },
    };
    return el;
  };

  const panel = makeEl('div', '', makeRect(0, 40, 1280, 680));

  const rowA = makeEl('div', '', makeRect(0, 120, 1280, 56));
  rowA.appendChild(makeEl('img', '', makeRect(16, 124, 48, 48), { src: 'spotify:image:aaa' }));
  rowA.appendChild(
    makeEl('span', "Stay up till the Mornin' · Will Sparks", makeRect(72, 130, 400, 24)),
  );
  rowA.appendChild(makeEl('span', '128 BPM', makeRect(1140, 130, 60, 24)));
  rowA.appendChild(makeEl('span', '5B', makeRect(1210, 130, 30, 24)));
  panel.appendChild(rowA);

  const rowB = makeEl('div', '', makeRect(0, 420, 1280, 56));
  rowB.appendChild(makeEl('img', '', makeRect(16, 424, 48, 48), { src: 'spotify:image:bbb' }));
  rowB.appendChild(makeEl('span', 'Drugs From Amsterdam · Mau P', makeRect(72, 430, 400, 24)));
  rowB.appendChild(makeEl('span', '125 BPM', makeRect(1140, 430, 60, 24)));
  rowB.appendChild(makeEl('span', '5B', makeRect(1210, 430, 30, 24)));
  panel.appendChild(rowB);

  const barsSpan = makeEl('span', '8 bars', makeRect(600, 390, 80, 24));
  panel.appendChild(barsSpan);

  const slamBtn = makeEl('button', 'Slam', makeRect(400, 520, 80, 40));
  const slamText = makeEl('span', 'Slam', makeRect(410, 528, 60, 24));
  slamBtn.appendChild(slamText);
  styleMap.set(slamBtn, { backgroundColor: 'rgb(255, 255, 255)', color: 'rgb(0, 0, 0)' });
  styleMap.set(slamText, { backgroundColor: 'transparent', color: 'rgb(0, 0, 0)' });
  panel.appendChild(slamBtn);

  const volCard = makeEl('button', 'VolumeCenter cut', makeRect(100, 590, 220, 44));
  volCard.appendChild(makeEl('span', 'Volume', makeRect(110, 600, 60, 24)));
  volCard.appendChild(makeEl('span', 'Center cut', makeRect(190, 600, 90, 24)));
  panel.appendChild(volCard);

  panel.textContent = 'Edit transition 8 bars Slam VolumeCenter cut';
  panel.innerText = panel.textContent;

  (globalThis as any).innerWidth = 1280;
  (globalThis as any).innerHeight = 720;
  (globalThis as any).window = {
    getComputedStyle: (node: any) =>
      styleMap.get(node) || { backgroundColor: 'transparent', color: 'rgb(255, 255, 255)' },
  };

  try {
    const ctx = scrapeTransitionContext(panel, 'story');
    assert.equal(ctx.meta.preset, 'Slam');
    assert.equal(ctx.meta.details, 'Volume: Center cut');
    assert.equal(ctx.meta.bars, '8 bars');
    assert.equal(ctx.meta.native_bars_captured, false);
    assert.equal(ctx.meta.bars_cropped_clean, true);
    assert.equal(ctx.meta.trackA.cover, 'https://i.scdn.co/image/aaa');
    assert.equal(ctx.meta.trackB.cover, 'https://i.scdn.co/image/bbb');
    // Full-width waveform band stops strictly above the "8 bars" pill (390 - 6 = 384).
    assert.equal(ctx.rect.x, 0);
    assert.equal(ctx.rect.y, 180);
    assert.equal(ctx.rect.width, 1280);
    assert.ok(
      ctx.rect.y + ctx.rect.height <= 390,
      `expected bottom <= 390, got ${ctx.rect.y + ctx.rect.height}`,
    );
    assert.equal(ctx.rect.height, 204);
  } finally {
    (globalThis as any).window = prevWin;
    (globalThis as any).innerWidth = prevInnerW;
    (globalThis as any).innerHeight = prevInnerH;
  }
});
