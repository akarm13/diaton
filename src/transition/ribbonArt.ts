import type { RibbonFrame } from './ribbonClock.ts';

export interface RibbonTrack {
  title: string;
  artist: string;
  key: string;
  bpm: string;
}
export type RibbonPair = [RibbonTrack, RibbonTrack];

/** All motion is evaluated at the supplied beat, including after seeking or a dropped frame.
 * Draw on a 1080 × 1920 design grid, with cached textures at live preview resolution. */
export function createRibbonArt(tracks: RibbonPair) {
  let start: number, end: number, bars: number, countdown: number;
  const createCanvas = (width, height) =>
    Object.assign(document.createElement('canvas'), { width, height });
  const font = (px, face) =>
    (face === 'Black' ? '900 ' : face === 'Bold' ? '700 ' : face === 'Mid' ? '600 ' : '500 ') +
    px +
    'px "Segoe UI", "Helvetica Neue", sans-serif';
  const W = 1080,
    H = 1920,
    tau = 2 * Math.PI;
  const sin = Math.sin,
    cos = Math.cos;
  const fade = (a: number, b: number, t: number) =>
    a === b ? Number(t >= b) : ease((t - a) / (b - a));
  const bump = (x, s) => Math.exp((-x * x) / s / s);
  const mixOf = (p, q, i) => p + (q - p) * i;
  const cv = createCanvas(360, 640),
    ctx = cv.getContext('2d')!,
    pi = Math.PI,
    cream = '#fff8ef',
    plum = '#15111f';
  const colors = ['#ff9345', '#bb8aff'];
  const norm = (x) => x - Math.floor(x);
  const sat = (x) => Math.max(0, Math.min(x, 1));
  const ease = (v) => sat(v) ** 2 * (3 - 2 * sat(v));
  const tex = (w, h, draw) => {
    const can = createCanvas(w, h);
    draw(can.getContext('2d')!);
    return can;
  };
  const disk = (c, x, y, r, col) => {
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fillStyle = col;
    c.fill();
  };
  const ring = (c, x, y, r, col, w) => {
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.strokeStyle = col;
    c.lineWidth = w;
    c.stroke();
  };
  const line = (c, x, y, x2, y2, col, w = 1) => {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x2, y2);
    c.strokeStyle = col;
    c.lineWidth = w;
    c.stroke();
  };
  const ramp = (gradient, colors) => {
    for (const [t, col] of colors) gradient.addColorStop(t, col);
    return gradient;
  };
  function type(
    c: CanvasRenderingContext2D,
    x,
    y,
    label: string,
    face,
    size,
    space = 0,
    fill = cream,
    align: CanvasTextAlign = 'left',
    maxWidth = 605,
  ) {
    c.save();
    c.textAlign = align;
    c.textBaseline = 'alphabetic';
    c.font = font(size, face);
    c.letterSpacing = space + 'px';
    c.fillStyle = fill;
    if (label.length > 15 && c.measureText(label).width > maxWidth * 1.16) {
      const chars = Array.from(label);
      let low = 1,
        high = chars.length;
      while (low < high) {
        const n = Math.ceil((low + high) / 2);
        if (c.measureText(chars.slice(0, n).join('') + '…').width <= maxWidth) low = n;
        else high = n - 1;
      }
      label = chars.slice(0, low).join('').trimEnd() + '…';
    }
    c.fillText(label, x, y, maxWidth);
    c.restore();
  }
  function glow(c: CanvasRenderingContext2D, x, y, r, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + '00');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  const mark = [
    '#1aeac5',
    '#3dec83',
    '#87f04e',
    '#dfca75',
    '#f6a081',
    '#f68997',
    '#f582b3',
    '#ea82d8',
    '#cd90f4',
    '#9fb7f4',
  ];
  function logo(c: CanvasRenderingContext2D, x, y, phase = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(phase);
    for (let i = 0; i < 10; i++) {
      c.beginPath();
      c.arc(0, 0, 19.3, ((1.1 + i) * pi) / 6, ((1.98 + i) * pi) / 6);
      c.strokeStyle = mark[i];
      c.lineWidth = 10.4;
      c.stroke();
    }
    c.restore();
    type(c, x + 37, y + 15, 'Diaton', 'Black', 46, -1.9);
  }
  const grounds = [0, 1].map((i) =>
    tex(W / 3, H / 3, (c) => {
      c.scale(1 / 3, 1 / 3);
      const bg = c.createLinearGradient(0, 0, 320, 1920);
      c.fillStyle = ramp(bg, [
        [0, '#22172e'],
        [0.39, '#100e1b'],
        [0.66, '#161328'],
        [1, '#1f1b39'],
      ]);
      c.fillRect(0, 0, W, H);
      glow(c, 860, -210, 1490, i ? '#ab5e554f' : '#ff733ae3');
      glow(c, -60, 520, 960, i ? '#b24d470f' : '#dc523747');
      glow(c, 380, 1660, 1240, i ? '#9560f6fc' : '#653fc886');
      glow(c, 1000, 1690, 1030, i ? '#f170bc76' : '#8644d032');
      glow(c, 1250, 940, 770, i ? '#4726b367' : '#673dc532');
      for (let j = 0; j < 80; j++) {
        ring(c, 893, 394, 455 + j * 14, '#ffd6ad0b', j % 4 ? 1 : 1.6);
        ring(c, 184, 1120, 467 + j * 14, '#efe2ff0a', j % 4 ? 1 : 1.6);
      }
    }),
  );
  function pressing(i) {
    return tex(360, 360, (c) => {
      c.scale(1 / 3, 1 / 3);
      c.translate(540, 540);
      disk(c, 0, 0, 532, '#0f0e15');
      const reflection = c.createConicGradient(i * 1.1, 0, 0);
      for (let step = 0; step <= 72; step++) {
        const angle = (tau * step) / 72;
        const light =
          0.41 * Math.pow(Math.abs(cos(angle + 1.2)), 9) +
          0.36 * Math.pow(Math.abs(cos(angle + 2.9)), 28);
        reflection.addColorStop(step / 72, 'rgba(181,171,196,' + light + ')');
      }
      disk(c, 0, 0, 528, reflection);
      for (let r = 210; r < 520; r += 5) ring(c, 0, 0, r, r % 30 ? '#0d0a1860' : '#080716c4', 2);
      for (const r of [253, 326, 381, 407, 484]) ring(c, 0, 0, r, '#0807179b', 6);
      for (let [r, col, w] of [
        [531, '#e0d2f063', 2],
        [529, '#05040a', 4],
        [522, '#ccccf52b', 2],
        [202, '#09080d', 5],
        [195, '#c9bcdf55', 1.5],
      ])
        ring(c, 0, 0, r, col, w);
      const g = c.createLinearGradient(-160, -170, 155, 164);
      disk(
        c,
        0,
        0,
        189,
        ramp(
          g,
          i
            ? [
                [0, '#eddbff'],
                [1, '#9f7bf2'],
              ]
            : [
                [0, '#ffc076'],
                [1, '#ff6446'],
              ],
        ),
      );
      ring(c, 0, 0, 178, '#15111faa', 1.6);
      ring(c, 0, 0, 171, '#15111f66', 1.5);
      const { key, bpm } = tracks[i];
      type(
        c,
        0,
        -23,
        key || (i ? 'B' : 'A'),
        'Black',
        key.length > 2 ? 100 : 128,
        -7,
        plum,
        'center',
      );
      if (bpm) type(c, 0, 76, bpm + ' BPM', 'Black', 48, -1.2, plum, 'center');
      disk(c, 0, 0, 10, plum);
      ring(c, 0, 0, 14, plum, 1.2);
    });
  }
  const discs = [pressing(0), pressing(1)];

  const warm = ['#ffa15a', '#e8caff'];
  const strobe = tex(160, 160, (c) => {
    const g = ramp(c.createRadialGradient(80, 80, 0, 80, 80, 80), [
      [0, '#fff9ef'],
      [0.1, '#fffef1e8'],
      [0.26, '#ffefd872'],
      [0.62, '#fef3db16'],
      [1, '#fff8ec00'],
    ]);
    c.fillStyle = g;
    c.fillRect(0, 0, 160, 160);
  });
  function spark(c: CanvasRenderingContext2D, x, y, s, alpha) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = sat(alpha);
    c.drawImage(strobe, x - s, y - s, s * 2, s * 2);
    c.restore();
  }
  const arc = (c, r, start, end, col, w) => {
    c.beginPath();
    c.arc(0, 0, r, start, end);
    c.strokeStyle = col;
    c.lineWidth = w;
    c.stroke();
  };
  function deck(c: CanvasRenderingContext2D, i, x, y, r, t, m, pulse) {
    const beatPhase = (t * tau) / 16,
      rev = 4.301;
    const turn = beatPhase * rev + i * 2.2;
    const tint = colors[i];
    c.save();
    c.translate(x, y);
    c.scale(r / 532, r / 532);
    c.save();
    c.globalAlpha = 0.3 + 0.48 * m + 0.2 * pulse;
    glow(c, 0, 0, 705, tint + 'db');
    c.restore();
    c.save();
    c.shadowBlur = 38;
    c.shadowOffsetY = 15;
    c.shadowColor = '#070112af';
    disk(c, 0, 0, 528, plum);
    c.restore();
    c.drawImage(discs[i], -540, -540, 1080, 1080);
    c.save();
    c.rotate(turn);
    for (let j = 0; j < 40; j++) {
      c.rotate(pi / 20);
      let big = j % 10 === 0;
      line(c, 0, -178, 0, big ? -150 : -169, '#15111fc8', big ? 4 : 1.4);
    }
    disk(c, 0, -151, 7, plum);
    c.restore();
    c.save();
    c.rotate(turn);
    c.lineCap = 'round';
    let a = ramp(c.createConicGradient(-0.95, 0, 0), [
      [0, tint + '00'],
      [0.11, tint + 'a0'],
      [0.15, warm[i]],
      [0.152, tint + '00'],
      [1, tint + '00'],
    ]);
    arc(c, 458, -0.94, 0, a, 5);
    arc(c, 473, -0.28, 0.007, tint + '70', 2.6);
    arc(c, 385, 2.1, 2.34, warm[i] + '80', 2);
    spark(c, 458, 0, 23, 0.86);
    disk(c, 458, 0, 4, cream);
    c.restore();
    // The lacquer catches a slow moving strip of light, independent of the spindle.
    c.save();
    c.rotate(-1.2 + i * 2 + 0.35 * sin(beatPhase * 2 + i));
    const shine = c.createConicGradient(-0.3, 0, 0);
    for (let a of [0, 0.5])
      for (let [p, v] of [
        [0, 0],
        [0.024, 0.06],
        [0.05, 0.24],
        [0.058, 0.06],
        [0.09, 0],
        [0.143, 0.075],
        [0.24, 0],
        [0.5, 0],
      ])
        shine.addColorStop(a + p, 'rgba(246,238,255,' + v + ')');
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = 0.54 + 0.28 * m;
    ring(c, 0, 0, 355, shine, 315);
    c.restore();
    // Downbeat travels along the lead-in grooves.
    const q = norm(t / 4);
    c.save();
    c.globalAlpha = 0.32 * (1 - q) ** 2 * (0.5 + 0.5 * m);
    ring(c, 0, 0, 213 + 302 * (1 - (1 - q) ** 2), warm[i], 3.2 - 1.7 * q);
    c.restore();
    c.globalAlpha = 0.29 * (1 - m);
    disk(c, 0, 0, 532, plum);
    c.restore();
  }

  function tracker(c: CanvasRenderingContext2D, x, y, align, label, t, col, amount = 1, sz = 1) {
    c.save();
    c.translate(x, y);
    c.scale(sz, sz);
    c.font = font(37, 'Bold');
    c.letterSpacing = '4px';
    const advance = c.measureText(label).width;
    const len = advance + 72;
    const left = align === 'center' ? -len / 2 : -len;
    type(c, left + 72, 0, label, 'Bold', 37, 4, col);
    c.lineCap = 'round';
    const playing = t >= -16;
    if (playing) {
      for (let j = 0; j < 5; j++) {
        const e = 0.5 + 0.5 * cos(j * 1.7 + t * 5.4);
        const peak = Math.exp(-Math.pow(Math.sin(t * pi) * 1.7, 2));
        const h = 6 + (24 * e + 7 * peak) * (0.7 + 0.3 * amount) + 4 * sin((j * pi) / 4);
        line(c, left + 5 + j * 10.5, -14 - h * 0.5, left + 5 + j * 10.5, -14 + h * 0.5, col, 5.7);
      }
    } else {
      for (let k = 0; k < 2; k++) {
        let a = left + 8 + k * 18;
        c.beginPath();
        c.moveTo(a, -24);
        c.lineTo(a + 10, -14);
        c.lineTo(a, -4);
        c.strokeStyle = col;
        c.lineWidth = 5;
        c.lineJoin = 'round';
        c.stroke();
      }
    }
    c.restore();
  }
  function surface(t) {
    const release = fade(0, 0.53, t),
      close = fade(4.15, 5.96, t);
    const spotlight = release * (1 - close);
    const wide = fade(-0.036, 0.405, t) * (1 - fade(4.5, 5.9, t));
    const change = fade(-0.11, 0.54, t);
    return { release, close, spotlight, wide, change };
  }
  function beforeAndAfter(c: CanvasRenderingContext2D, t, p) {
    const { wide, change, spotlight } = surface(t);
    c.save();
    c.globalAlpha = 1 - 0.65 * wide;
    logo(c, 99, 318, -0.08 + 0.1 * sin((t * tau) / 16));
    c.globalAlpha = (1 - 0.65 * wide) * (1 - 0.35 * change - 0.08 * p);
    type(c, 74, 448, tracks[0].title, 'Black', 86, -3.9, cream);
    type(c, 74, 517, tracks[0].artist, 'Mid', 53, -1, '#ffdbc3');
    c.restore();
    const f = fade(start, start + 0.58, t);
    const inMix = fade(start - 0.28, start, t) * (1 - change);
    c.save();
    c.globalAlpha = (0.68 + 0.21 * f + 0.11 * change) * (1 - fade(-0.61, -0.14, t));
    if (t < 0) {
      c.save();
      c.globalAlpha *= t < start ? 1 - inMix : fade(start, start + 0.25, t);
      const col = t < start ? '#e3d2ff' : '#e3ceff';
      tracker(c, 1006, 1102 + 10 * (1 - f), 'right', t < start ? 'UP NEXT' : 'MIXING IN', t, col);
      c.restore();
      const lift = 10 * (1 - f) - 20 * fade(-0.61, -0.14, t);
      type(c, 1006, 1204 + lift, tracks[1].title, 'Black', 95, -3.9, cream, 'right');
      type(c, 1006, 1273 + lift, tracks[1].artist, 'Mid', 53, -1, '#f0e1ff', 'right');
    }
    c.restore();
    c.save();
    c.globalAlpha =
      fade(start, start + 0.6, t) *
      (1 - fade(end, end + 1.42, t)) *
      (1 - fade(-0.52, -0.08, t) + fade(5.3, 6, t));
    const y = 1395;
    let bar = Math.min(bars, 1 + Math.floor((t - start) / 4));
    if (bars && t >= start && t <= end + 1.42) {
      type(c, 1006, y - 23, 'BAR ' + bar + ' / ' + bars, 'Mono', 34, 2, '#fff9ffde', 'right');
      for (let i = 0; i < 8; i++) {
        const x = 684 + i * 42;
        c.fillStyle = '#ffffff38';
        c.fillRect(x, y, 28, 7);
        c.fillStyle = i < (-start * 8) / (end - start) ? '#ffb579' : '#f6deff';
        c.fillRect(x, y, 28 * sat((8 * (t - start)) / (end - start) - i), 7);
      }
    }
    c.restore();
  }
  function titleTakeover(c: CanvasRenderingContext2D, t) {
    if (t < 0) return;
    const { close } = surface(t);
    const r = 1 - close;
    const step = 1 - (1 - sat(t / 0.58)) ** 4;
    const text = tracks[1].title;
    const titleSize = 95 + 51 * r;
    const tracking = -3.9 - 3 * r;
    c.save();
    c.font = font(titleSize, 'Black');
    c.letterSpacing = tracking + 'px';
    const titleWidth = Math.min(605 + 325 * r, c.measureText(text).width);
    const place = 540 * r + (1006 - titleWidth * 0.5) * (1 - r);
    const y = 1204 - 379 * r + 35 * (1 - step);
    c.globalAlpha = 0.96 + 0.04 * fade(0, 0.3, t);
    c.translate(place, y);
    const scale = 0.88 + 0.12 * step + 0.018 * bump(t - 0.57, 0.29);
    c.scale(scale, scale);
    c.shadowColor = '#12082888';
    c.shadowBlur = 16;
    type(c, 0, 0, text, 'Black', titleSize, tracking, cream, 'center', 605 + 325 * r);
    c.restore();
    c.save();
    c.globalAlpha = fade(0.16, 0.52, t);
    const col = '#f3dfff';
    const padY = 16 * (1 - fade(0.1, 0.55, t));
    c.shadowColor = '#140a3099';
    c.shadowBlur = 14;
    // Keep the artist and playback marker aligned with the same title while it settles.
    const sz = 53 + 7 * r;
    c.font = font(sz, 'Mid');
    c.letterSpacing = '-1px';
    const aw = Math.min(605 + 325 * r, c.measureText(tracks[1].artist).width);
    type(
      c,
      540 * r + (1006 - aw * 0.5) * (1 - r),
      y + 69 + 18 * r + padY,
      tracks[1].artist,
      'Mid',
      sz,
      -1,
      col,
      'center',
      605 + 325 * r,
    );
    c.restore();
    c.save();
    c.globalAlpha = fade(0.09, 0.38, t);
    const tag = 'NOW PLAYING';
    const sc = 1 + 0.2 * r;
    c.font = font(37, 'Bold');
    c.letterSpacing = '4px';
    const tw = (c.measureText(tag).width + 72) * sc;
    tracker(
      c,
      540 * r + (1006 - tw * 0.5) * (1 - r),
      y - 102 - 56 * r - 15 * (1 - step),
      'center',
      tag,
      t,
      '#f2dcff',
      1,
      sc,
    );
    c.restore();
  }
  function count(c: CanvasRenderingContext2D, t) {
    if (!countdown) return;
    const visible = (0.95 + 0.05 * fade(-4, -3.95, t)) * (1 - fade(-0.18, -0.012, t));

    const remain = countdown;
    const frac = norm(t);
    const bumpIn = Math.exp(-Math.pow(frac / 0.22, 2));
    const angle = -pi / 2 + tau * sat((t + 4) / 4);
    const swell = 0.88 + 0.12 * visible + 0.034 * bumpIn;
    c.save();
    c.globalAlpha = visible;
    c.translate(540, mid);
    c.scale(swell, swell);
    const g = ramp(c.createLinearGradient(-120, -100, 120, 120), [
      [0, '#312030f8'],
      [0.52, '#140f22f9'],
      [1, '#321f58f7'],
    ]);
    c.shadowColor = '#070318bd';
    c.shadowBlur = 38;
    disk(c, 0, 0, 136, g);
    c.shadowBlur = 0;
    ring(c, 0, 0, 131, '#fff6fa46', 2);
    ring(c, 0, 0, 114, '#eee6ff1d', 2);
    const grad = ramp(c.createConicGradient(-pi / 2, 0, 0), [
      [0, '#ff9941'],
      [0.32, '#ffb880'],
      [0.68, '#e6b6ff'],
      [1, '#b990ff'],
    ]);
    c.lineCap = 'round';
    arc(c, 131, -pi / 2, angle, grad, 8);
    for (let k = 0; k < 4; k++) {
      let v = (tau * k) / 4 - pi / 2;
      disk(c, cos(v) * 131, sin(v) * 131, 6, v <= angle ? '#fff4ec' : '#938599');
    }
    spark(c, cos(angle) * 131, sin(angle) * 131, 24, 0.75 * visible);
    const sz = 143 + 12 * bumpIn;
    type(c, 0, sz * 0.355, String(remain), 'Black', sz, -4, cream, 'center');
    c.restore();
  }
  function wavefront(c: CanvasRenderingContext2D, t) {
    if (t < -0.4 || t > 3.1) return;
    c.save();
    c.globalCompositeOperation = 'screen';
    const light = bump(t, 0.29);
    c.globalAlpha = light * 0.87;
    glow(c, 540, mid, 489, '#ffba9790');
    spark(c, 540, mid, 181, light * 0.84);
    if (t >= 0) {
      const progress = sat(t / 2.5);
      const a = 1 - (1 - progress) ** 3;
      const radius = 16 + a * 766;
      c.globalAlpha = 0.87 * (1 - progress) ** 2 * fade(0, 0.11, t);
      ring(c, 540, mid, radius, '#f6e0ff', 4 - 2 * progress);
      c.globalAlpha *= 0.42;
      ring(c, 540, mid, radius * 1.055, '#ffe3cf', 2);
      for (let n = 0; n < 32; n++) {
        const rad = ((n * 0.618034) % 1) * tau;
        const u = norm(n * 0.317);
        const rr = radius * (0.73 + 0.51 * u);
        const x = 540 + rr * cos(rad),
          y = mid + rr * sin(rad);
        const opacity =
          fade(0.04, 0.48, t) *
          (1 - fade(0.45, 2.2, t)) *
          fade(165, 282, Math.abs(x - 540) + Math.abs(y - mid));
        if (opacity > 0) spark(c, x, y, 6 + 8 * u, opacity * 0.63);
      }
    }
    c.restore();
  }

  function clock(t) {
    const phase = (t * tau) / 16;
    const p =
      0.23 * fade(start, start / 8, t) + 0.55 * fade(-0.1, 0.68, t) + 0.22 * fade(end / 8, end, t);
    const pulse = bump(Math.sin(pi * t), 0.48);
    const bar = bump(Math.sin((pi * t) / 4), 0.24);

    const braid = fade(start - 3, start * 0.28, t) * fade(end + 3, end * 0.28, t);
    return { t, phase, p, pulse, bar, braid, ...surface(t) };
  }
  const mid = 788;
  function background(c: CanvasRenderingContext2D, state: ReturnType<typeof clock>) {
    const { p, t, phase, pulse, bar } = state;
    c.drawImage(grounds[0], 0, 0, W, H);
    c.globalAlpha = p;
    c.drawImage(grounds[1], 0, 0, W, H);
    c.globalAlpha = 1;
    c.save();
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = 0.2 + 0.055 * bar;
    glow(c, 620 + 520 * sin(phase), 95 + 186 * cos(phase * 2), 720, '#ff733bab');
    glow(c, 620 + 530 * cos(phase), 1540 + 290 * sin(phase), 800, '#a474ffab');
    c.restore();
    deck(c, 0, 918 + 12 * p, 365 - 9 * p, 380 - p * 27, t, 1 - p, pulse);
    deck(c, 1, 158 + 16 * p, 1188 - 22 * p, 347 + 23 * p, t, p, pulse);
    const g = c.createLinearGradient(0, 479, 0, 1118);
    c.fillStyle = ramp(g, [
      [0, '#110e1c00'],
      [0.26, '#100c19bc'],
      [0.5, '#0d0b18fe'],
      [0.81, '#110d1ddd'],
      [1, '#100d1a00'],
    ]);
    c.fillRect(0, 479, W, 639);
    c.save();
    c.globalAlpha = 0.52 * state.wide;
    c.fillStyle = '#130d21';
    c.fillRect(0, 0, W, H);
    c.restore();
    c.save();
    c.globalAlpha = 0.7 * state.wide;
    glow(c, 540, mid + 66, 790, '#6c339fa0');
    c.restore();
    beforeAndAfter(c, t, p);
  }

  // An orthographic strip twists around the local tangent. Depth affects width, lighting and transparency.
  // Phase is measured in beats. Samples move and the section rolls independently.
  function section(x: number, i: number, state: ReturnType<typeof clock>) {
    const { phase, p, braid, t, bar, pulse } = state;
    const u = (x - 540) / 540,
      sg = i ? 1 : -1;
    const reverb = i ? fade(start, start + 1.4, t) : 1 - fade(end - 1.4, end, t);
    const lead = i ? p : 1 - p;
    const phase0 = 3.56 * u + phase * 2 + 0.25 * sin(4.8 * u - 2 * phase);
    const wave = sin(phase0);
    const gain = 0.84 + 0.2 * lead;
    const drift =
      19 * sin(3.2 * u - phase) + 12 * sin(5.3 * u + phase * 3) + 7 * sin(7.2 * u - 5 * phase);
    const depth = sg * cos(phase0) * braid;
    const side = 1 - 2 * p;
    const split = 76 * side * (1 - 0.7 * braid);
    const flare = (7 * pulse + 10 * bar) * (lead + 0.3);
    const rise = split + (40 + 60 * braid + flare * 0.78) * wave + 10 * sin(8.7 * u + 3 * phase);
    const y = mid + drift + sg * rise + 9 * sin(6.7 * u + (i ? 4 : 3) * phase);
    const roll =
      3.31 * u +
      3 * phase +
      0.71 * sin(phase0 + i * 1.7) +
      0.37 * sin(6.1 * u - phase * 2) +
      i * 1.95 +
      0.5;
    const twist = cos(roll),
      lean = sin(roll);
    const width =
      (0.3 + 0.7 * reverb) *
      (38 + 70 * Math.sqrt(lead) + flare * 0.75) *
      (1 + 0.14 * sin(u * 6 + phase * 2 + i) + 0.077 * cos(8 * u - 4 * phase)) *
      (1 + 0.08 * depth);
    // A folded surface never becomes a single clamped line, even edge-on.
    const off = 0.96 * twist * width,
      curl = width * (lean * 0.38 + 0.055 * sin(2 * phase + u * 4)),
      slant = width * 0.175 * lean;

    const v = (0.24 + 0.76 * Math.sqrt(lead) + 0.15 * depth + 0.06 * bar) * reverb;
    return { x, y, off, curl, slant, depth, lead, lean, v, i, reverb, open: state.wide };
  }
  const boundY = (raw, s) => {
    const y =
      raw < 636
        ? 636 + 93 * Math.tanh((raw - 636) / 93)
        : raw > 933
          ? 933 + 80 * Math.tanh((raw - 933) / 80)
          : raw;
    return mixOf(y, mid + (s.i ? 1 : -1) * 217 + (y - mid) * 0.183, s.open);
  };
  function edge(s: ReturnType<typeof section>, z: number): [number, number] {
    return [s.x + z * s.slant, boundY(s.y + z * s.off - s.curl * z * z, s)];
  }
  const columns = 108,
    stride = 12,
    x0 = -108;
  const streamColors = [
    ['#ef3b32', '#ff5a28', '#ff8329', '#ffb65c', '#ffe5b5'],
    ['#632bea', '#8a50ff', '#ad79ff', '#e2a7ff', '#f7e2ff'],
  ];
  const palettes = streamColors.map((colors) =>
    Array.from({ length: 257 }, (_, j) => {
      const n = Math.min(3, Math.floor(j / 64));
      const a = colors[n],
        b = colors[n + 1],
        u = j / 64 - n;
      const rgb = [1, 3, 5].map((k) =>
        Math.round(mixOf(parseInt(a.slice(k, k + 2), 16), parseInt(b.slice(k, k + 2), 16), u))
          .toString(16)
          .padStart(2, '0'),
      );
      return '#' + rgb.join('');
    }),
  );
  function build(i: number, state: ReturnType<typeof clock>) {
    const cols = Array.from({ length: columns + 1 }, (_, j) => section(x0 + j * stride, i, state));
    const N = 16;
    const paths: Float32Array[] = [];
    for (let k = 0; k <= N; k++) {
      const f = k / N,
        z = 2 * f - 1;
      const row = new Float32Array(2 * (columns + 1));
      for (let j = 0; j <= columns; j++) {
        const s = cols[j];
        row[2 * j] = s.x + z * s.slant;
        row[2 * j + 1] = boundY(s.y + z * s.off - z * z * s.curl, s);
      }
      paths.push(row);
    }
    return { cols, paths, N, i };
  }
  function spline(c: CanvasRenderingContext2D, row, lo, hi, rev = false) {
    if (!rev) for (let j = lo; j <= hi; j++) c.lineTo(row[j * 2], row[j * 2 + 1]);
    else for (let j = hi; j >= lo; j--) c.lineTo(row[j * 2], row[j * 2 + 1]);
  }
  function band(c: CanvasRenderingContext2D, mesh: ReturnType<typeof build>, lo, hi) {
    const { paths, N, cols, i } = mesh;
    const v = cols[Math.floor((lo + hi) / 2)];
    const strength = v.reverb * (0.14 + 0.86 * Math.sqrt(v.lead));

    c.save();
    // Diffuse silk beneath the thread highlights.
    for (let j = 0; j < N; j += 2) {
      c.beginPath();
      spline(c, paths[j], lo, hi);
      spline(c, paths[j + 2], lo, hi, true);
      c.closePath();
      c.fillStyle = palettes[i][Math.round((256 * j) / N)];
      c.globalAlpha = strength * 0.32;
      c.fill();
    }
    c.globalCompositeOperation = 'screen';
    for (let j = 0; j <= N; j++) {
      const a = Math.abs((j / N) * 2 - 1);
      const bright = j === 0 || j === N;
      const g = c.createLinearGradient(cols[lo].x, 0, cols[hi].x, 0);
      for (let n = 0; n <= 12; n++) {
        const s = cols[Math.round(lo + ((hi - lo) * n) / 12)];
        let gleam = bump((j / N - 0.5) * 2 - 0.8 * s.lean, 0.32);
        const level = 0.2 + 0.58 * gleam + 0.14 * (j / N) + 0.105 * cos(1.27 * j);
        const q = sat(s.v * (bright ? 0.83 : level * 0.94));
        g.addColorStop(
          n / 12,
          palettes[i][bright ? 256 : Math.min(256, Math.round(64 * ((j / N) * 3.6 + gleam)))] +
            Math.round(q * 255)
              .toString(16)
              .padStart(2, '0'),
        );
      }
      c.beginPath();
      spline(c, paths[j], lo, hi);
      c.strokeStyle = g;
      c.globalAlpha = 1;
      c.lineWidth = bright ? 2.7 : j % 4 === 0 ? 2.1 : 1.52;
      c.stroke();
    }
    c.restore();
  }

  // A bead of light rides each surface. The leading pair meet at the crossover.
  function bead(
    c: CanvasRenderingContext2D,
    mesh: ReturnType<typeof build>,
    state: ReturnType<typeof clock>,
  ) {
    const { t, p, phase, bar, pulse } = state,
      { i } = mesh,
      d = i ? 1 : -1;
    const lead = i ? p : 1 - p;
    const face = (x, z) => edge(section(x, i, state), z);
    const phasePos = norm(t / 8 + 0.5);
    const x = 540 + d * (phasePos - 0.5) * 1510;
    const z = 0.82 * sin(phase * 2 + d * 0.72) * sin(phase);
    const [px, py] = face(x, z);
    c.save();
    c.globalCompositeOperation = 'lighter';
    const strength = mesh.cols[0].reverb * (0.45 + 0.55 * bump(t, 4.4));
    const power = (0.45 + 0.49 * lead + 0.06 * bar) * strength;
    const g = c.createLinearGradient(x - d * 264, 0, x, 0);
    g.addColorStop(0, colors[i] + '00');
    g.addColorStop(0.6, colors[i] + '74');
    g.addColorStop(1, warm[i]);
    c.lineCap = 'round';
    for (let l = -2; l <= 2; l++) {
      c.beginPath();
      for (let k = 0; k <= 30; k++) {
        const f = k / 30;
        c.lineTo(...face(x - 264 * d * (1 - f), z + l * 0.145 * (1 - f)));
      }
      c.strokeStyle = g;
      c.lineWidth = l === 0 ? 4 : 1.8;
      c.globalAlpha = power * (l === 0 ? 0.72 : 0.4);
      c.stroke();
    }
    c.globalAlpha = power;
    glow(c, px, py, 71, colors[i] + '77');
    spark(c, px, py, 37 + 7 * pulse, (0.68 + 0.22 * lead) * strength);
    disk(c, px, py, 4.4 + 1.5 * lead, cream);
    // Short glints illuminate different threads rather than detaching from the cloth.
    for (let j = 1; j <= 48; j++) {
      const q = norm(phasePos + j * 0.61803398875);
      const z0 = 0.91 * Math.sin(j * 4.14 + phase * 2);
      const x0 = 540 + d * 1510 * (q - 0.5);
      if (x0 < -40 || x0 > 1120) continue;
      const s = section(x0, i, state);
      const [xx, yy] = edge(s, z0);
      const a = (0.5 + 0.5 * sin(phase * 4 + j * 2.33)) ** 5;
      const size = 0.5 + 2.05 * a;
      c.globalAlpha = power * a * (0.7 + 0.28 * s.depth);
      if (a > 0.66) spark(c, xx, yy, 14, a * power * 0.51);
      disk(c, xx, yy, size, cream);
    }
    c.restore();
  }
  function accents(c: CanvasRenderingContext2D, state: ReturnType<typeof clock>) {
    const { t } = state;
    const alpha = 1 - fade(-4.5, -4, t) + fade(5.67, 6.28, t);
    const by = mid + 226;
    for (let j = -8; j <= 12; j++) {
      const x = 540 + (j - norm(t / 4) * 4) * 68;
      let opa = fade(461, 168, Math.abs(x - 540));
      if (!opa) continue;
      c.globalAlpha = alpha * opa * 0.65;
      const major = j % 4 === 0;
      line(c, x, by - 3, x, by + (major ? 14 : 5), major ? '#fff6ff' : '#fff6ff88', major ? 3 : 2);
    }
    c.globalAlpha = alpha;
    c.beginPath();
    c.moveTo(530, by + 28);
    c.lineTo(550, by + 28);
    c.lineTo(540, by + 15);
    c.closePath();
    c.fillStyle = '#fff6eb';
    c.fill();
    c.globalAlpha = 1;
  }

  const waves = createCanvas(W / 2, 310),
    wctx = waves.getContext('2d')!;
  const bloom = createCanvas(W / 4, 155),
    bd = bloom.getContext('2d')!;
  function render(c: CanvasRenderingContext2D, beat) {
    const state = clock(beat);
    background(c, state);
    const [a, b] = [build(0, state), build(1, state)];
    const y0 = mid - 310;
    wctx.clearRect(0, 0, W / 2, 310);
    wctx.save();
    wctx.scale(0.5, 0.5);
    wctx.translate(0, -y0);
    band(wctx, a, 0, columns);
    wctx.globalCompositeOperation = 'screen';
    band(wctx, b, 0, columns);
    wctx.restore();
    bd.clearRect(0, 0, W / 4, 155);
    bd.drawImage(waves, 0, 0, W / 4, 155);
    c.save();
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = 0.55;
    c.filter = 'blur(5px)';
    c.drawImage(bloom, 0, y0, W, 620);
    c.restore();
    c.drawImage(waves, 0, y0, W, 620);
    c.save();
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = 0.17;
    c.drawImage(bloom, 0, y0, W, 620);
    c.restore();
    bead(c, a, state);
    bead(c, b, state);
    accents(c, state);
    count(c, beat);
    wavefront(c, beat);
    // A moving, feathered shadow under the text keeps the outgoing glint off the letters.
    const shade =
      fade(-0.04, 0, beat) * (1 - fade(0.27, 0.52, beat)) +
      fade(4.11, 4.56, beat) * (1 - fade(5.55, 5.92, beat));
    if (shade > 0) {
      c.save();
      const cy = mixOf(778, 1148, state.close),
        h = mixOf(225, 166, state.close);
      c.translate(540 + 258 * state.close, cy);
      c.scale((717 - 264 * state.close) / h, 1);
      const g = ramp(c.createRadialGradient(0, 0, 0, 0, 0, h * 1.2), [
        [0, '#1d122dff'],
        [0.52, '#1d122df5'],
        [1, '#1d122d00'],
      ]);
      c.fillStyle = g;
      c.globalAlpha = 0.89 * shade;
      c.fillRect(-h * 1.2, -h * 1.2, 2.4 * h, 2.4 * h);
      c.restore();
    }
    titleTakeover(c, beat);
  }

  ctx.scale(1 / 3, 1 / 3);
  return {
    canvas: cv,
    draw(frame: RibbonFrame) {
      ({ start, end, bars, count: countdown } = frame);
      render(ctx, frame.beat);
    },
  };
}
