import {
  createRibbonArt,
  ribbonTitleLines,
  type RibbonPair,
  type RibbonTrack,
} from './ribbonArt.ts';
import type { RibbonFrame } from './ribbonClock.ts';

export const STORY_STYLES = {
  ribbons: { label: 'Ribbons', cue: 'Light trails' },
  eclipse: { label: 'Eclipse', cue: 'Orbital alignment' },
  press: { label: 'Press', cue: 'Locking plates' },
} as const;
export type StoryStyle = keyof typeof STORY_STYLES;
export interface StoryLook {
  style?: StoryStyle;
  countdown?: boolean;
}
type Surface = HTMLCanvasElement | OffscreenCanvas;
type Brush = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Painter = (frame: RibbonFrame) => void;
const { sin, cos, PI } = Math;
const circle = 2 * PI;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
function ease(v: number) {
  const k = clamp(v);
  return k * k * (3 - 2 * k);
}
const display = '"Segoe UI","Helvetica Neue",Arial,sans-serif';
const mono = 'Consolas,Menlo,monospace';
function text(
  c: Brush,
  value: string,
  x: number,
  y: number,
  size: number,
  ink: string,
  width = 916,
  align: CanvasTextAlign = 'center',
  weight = 700,
  tracking = 0,
  face = display,
) {
  c.fillStyle = ink;
  c.font = weight + ' ' + size + 'px ' + face;
  c.letterSpacing = tracking + 'px';
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(value, x, y, width);
}
function titleLines(c: Brush, t: RibbonTrack) {
  c.font = '900 82px ' + display;
  c.letterSpacing = '-3px';
  return ribbonTitleLines(t.title, (line) => c.measureText(line).width * 0.72);
}
function disc(c: Brush, x: number, y: number, r: number, fill: string | CanvasGradient) {
  c.beginPath();
  c.arc(x, y, r, 0, circle);
  c.fillStyle = fill;
  c.fill();
}
function ring(
  c: Brush,
  x: number,
  y: number,
  r: number,
  ink: string,
  width = 2,
  from = 0,
  to = circle,
) {
  c.beginPath();
  c.arc(x, y, r, from, to);
  c.strokeStyle = ink;
  c.lineWidth = width;
  c.stroke();
}
function haze(c: Brush, x: number, y: number, r: number, col: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col);
  g.addColorStop(1, col.slice(0, 7) + '00');
  disc(c, x, y, r, g);
}
function details(t: RibbonTrack) {
  return [t.key, t.bpm && t.bpm + ' BPM'].filter(Boolean).join('   /   ');
}
function numeral(frame: RibbonFrame) {
  return frame.count ? String(frame.count) : '';
}
function pointStar(c: Brush, x: number, y: number, r: number, col: string) {
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.moveTo(0, -r);
  for (let i = 0; i < 4; i++) {
    c.quadraticCurveTo(0, 0, r, 0);
    c.rotate(PI / 2);
  }
  c.fillStyle = col;
  c.fill();
  c.restore();
}

// Eclipse. The illuminated limbs approach on a tilted orbit. At conjunction
// the foreground disc hides the rear one and leaves a single corona.
function eclipse(c: Brush, tracks: RibbonPair, texture: (size: number) => Surface): Painter {
  const pale = '#f1f6ff',
    ice = '#8de7ff',
    lilac = '#e5bdff';
  const labels = tracks.map((t) => titleLines(c, t));
  const stars = Array.from({ length: 270 }, (_, i) => {
    const fract = (v: number) => v - Math.floor(v);
    return [1080 * fract(i * 0.754877666), 1920 * fract(i * 0.56984029), 1.4 + sin(73 * i)];
  });
  const planets = [ice, lilac].map((color, i) => {
    const plate = texture(940),
      p = plate.getContext('2d')!;
    p.scale(plate.width / 940, plate.width / 940);
    p.translate(470, 470);
    const cool = i ? '#943bfb' : '#1274f3';
    haze(p, 0, 0, 470, cool + '98');
    for (const [radius, blur, alpha] of [
      [268, 52, 0.54],
      [268, 22, 0.76],
      [268, 7, 1],
    ]) {
      p.shadowColor = cool;
      p.shadowBlur = (blur * plate.width) / 940;
      p.globalAlpha = alpha;
      ring(p, 0, 0, radius, color, 6);
    }
    p.globalAlpha = 1;
    p.shadowBlur = 0;
    const g = p.createRadialGradient(-50, -46, 2, -20, -24, 302);
    g.addColorStop(0, '#040816');
    g.addColorStop(0.67, '#080b1d');
    g.addColorStop(0.85, i ? '#291646' : '#102648');
    g.addColorStop(0.94, cool);
    g.addColorStop(1, pale);
    disc(p, 0, 0, 267, g);
    ring(p, 0, 0, 267, pale, 3);
    for (let j = 0; j < 34; j++) {
      const a = j * 2.39,
        len = 0.2 + sin(j * 4) ** 2 * 1.38;
      ring(p, 0, 0, 273 + j * 1.85, color + '27', 0.8 + (j % 3) * 0.35, a, a + len);
    }
    return plate;
  });
  function track(i: number, y: number, opacity: number, playing: boolean) {
    const color = i ? lilac : ice;
    c.save();
    c.globalAlpha = opacity;
    const lines = labels[i];
    text(
      c,
      playing ? 'NOW PLAYING' : i ? 'UP NEXT' : 'MIXING OUT',
      540,
      y - 102,
      30,
      color,
      850,
      'center',
      700,
      8,
      mono,
    );
    for (const [j, line] of lines.entries())
      text(
        c,
        line,
        540,
        y + (j - (lines.length - 1) / 2) * 76,
        lines.length === 1 ? 98 : 73,
        pale,
        922,
        'center',
        700,
        -3,
      );
    text(c, tracks[i].artist, 540, y + 109, 43, '#d0d7f5', 888, 'center', 500, -0.6);
    text(c, details(tracks[i]), 540, y + 179, 34, color, 756, 'center', 600, 3, mono);
    c.restore();
  }
  return (frame) => {
    const { beat: t, count } = frame;
    const collapse = ease((t + 5.5) / 5.5),
      flow = ease((t - 2) / 5);
    const lock = collapse - flow,
      hit = Math.exp(-((t / 0.55) ** 2)),
      switchOn = ease((t + 0.3) / 0.9);
    const cue = 1 - ease((t - 2.3) / 1.8);
    const emphasis = t < 0 ? 0 : cue;
    c.fillStyle = '#040713';
    c.fillRect(0, 0, 1080, 1920);
    haze(c, 150, 215, 1150, '#16225594');
    haze(c, 921, 1500, 985, '#3f1c714d');
    c.save();
    c.globalCompositeOperation = 'screen';
    for (let i = 0; i < stars.length; i++) {
      const [x, y, r] = stars[i];
      c.globalAlpha = 0.29 + 0.45 * (0.5 + 0.5 * cos(i * 1.71 + t * 0.52));
      const xx = x + 6 * sin(0.21 * t + i),
        yy = y + 7 * cos(0.2 * t - i);
      disc(c, xx, yy, r, pale);
      if (i % 28 === 7) pointStar(c, xx, yy, 9 + r * 3, pale);
    }
    c.restore();
    const cy = 946;
    c.save();
    c.translate(540, cy);
    c.rotate(-0.32 + 0.08 * sin(t * 0.23));
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      c.ellipse(0, 0, 638 + i * 21, 159 + 23 * i + 15 * sin(t * 0.2 + i), i * 0.025, 0, circle);
      c.strokeStyle = i === 2 ? '#b4d7ff60' : '#95aff726';
      c.lineWidth = i === 2 ? 2 : 1;
      c.stroke();
    }
    for (let i = 0; i < 17; i++) {
      const a = t * 0.16 + i * 2.4,
        x = cos(a) * 675,
        y = sin(a) * 202;
      disc(c, x, y, 2 + (i % 4), i % 2 ? ice : lilac);
    }
    const dx = (299 + 14 * cos(0.31 * t)) * (1 - lock);
    for (let i = 0; i < 2; i++) {
      c.save();
      const d = i ? 1 : -1;
      c.translate(d * dx, d * 21 * (1 - lock));
      c.rotate(t * 0.06 * d + 0.8 * i);
      const scale = 1 + 0.14 * lock + hit * 0.06;
      c.scale(scale, scale);
      c.drawImage(planets[i], -470, -470, 940, 940);
      c.restore();
    }
    c.restore();
    const gate = ease((t + 4.2) / 4.2);
    c.save();
    c.translate(540, cy);
    c.globalCompositeOperation = 'screen';
    if (t >= -4.2 && t < 3.7 && !count) {
      const radius = 321 + (1 - gate) * 31 + ease(t / 3.7) * 62;
      const angle = PI * (1 - gate);
      c.globalAlpha = ease((t + 4.2) / 0.7) * (1 - ease(t / 2.6));
      for (const direction of [-1, 1]) {
        const a = direction * angle - PI / 2;
        const x = radius * cos(a),
          y = radius * sin(a);
        const tint = direction === 1 ? lilac : ice;
        ring(
          c,
          0,
          0,
          radius,
          tint,
          2.8,
          Math.min(a, a + direction * 1.14),
          Math.max(a, a + direction * 1.14),
        );
        haze(c, x, y, 90, tint + 'd0');
        pointStar(c, x, y, 45, pale);
      }
    }
    c.globalAlpha = hit;
    haze(c, 0, -300, 295, '#bad7fffc');
    ring(c, 0, 0, 305 + 100 * ease(t), pale, 6);
    c.restore();
    if (count) {
      c.save();
      c.globalAlpha = ease(-t / 0.17);
      haze(c, 540, cy, 255, '#040818fc');
      disc(c, 540, cy, 128, '#060919e8');
      ring(c, 540, cy, 127, ice, 4, -PI / 2, -PI / 2 + circle * clamp((4 + t) / 4));
      text(c, numeral(frame), 540, cy + 4, 176, pale, 280, 'center', 400, -4);
      c.restore();
    } else if (t >= 0 && emphasis > 0) {
      c.save();
      c.globalAlpha = emphasis;
      haze(c, 540, cy, 460, '#07091ef7');
      const words = labels[1];
      text(c, 'NOW PLAYING', 540, cy - 129, 25, ice, 440, 'center', 600, 6, mono);
      for (const [j, line] of words.entries())
        text(
          c,
          line,
          540,
          cy + (j - (words.length - 1) / 2) * 73,
          words.length === 1 ? 91 : 68,
          pale,
          543,
          'center',
          800,
          -3,
        );
      text(c, tracks[1].artist, 540, cy + 125, 37, '#d8dffc', 520, 'center', 500);
      c.restore();
    }
    track(0, 373, 1 - switchOn * 0.53, t < 0);
    track(1, 1472, (0.85 + 0.15 * switchOn) * (1 - emphasis), t >= 0);
    if (emphasis) {
      c.save();
      c.globalAlpha = emphasis;
      pointStar(c, 540, 1408, 19, lilac);
      for (let i = 1; i <= 8; i++)
        for (const side of [-1, 1])
          disc(c, 540 + side * i * 35, 1408, 1 + 3.2 * (0.5 + 0.5 * cos(i * 0.83 - t * 3)), ice);
      text(c, details(tracks[1]), 540, 1490, 38, lilac, 780, 'center', 600, 4, mono);
      c.restore();
    }
    pointStar(c, 464, 190, 22, ice);
    text(c, 'Diaton', 573, 189, 40, pale, 210, 'center', 700, -1);
  };
}

// Press. Two plates slide in from opposite sides of a record sleeve. Their
// teeth register at the handoff, flipping the paper and ink colours.
function press(c: Brush, tracks: RibbonPair, texture: (size: number) => Surface): Painter {
  const black = '#181815',
    red = '#ff4826',
    paper = '#fff2cf';
  const labels = tracks.map((t) => titleLines(c, t));
  const grain = texture(270),
    pen = grain.getContext('2d')!;
  pen.scale(grain.width / 270, grain.width / 270);
  for (let i = 0; i < 2750; i++) {
    pen.fillStyle = i % 2 ? '#19161217' : '#fff5df20';
    pen.fillRect((i * 71.4227) % 270, (i * i * 0.9417) % 270, 1 + (i % 3), 1.7);
  }
  function info(i: number, y: number, on: boolean, ink: string, accent: string, print = 0) {
    const lines = labels[i],
      item = tracks[i];
    c.fillStyle = on ? ink : accent;
    c.fillRect(74, y, 59, 49);
    text(c, i ? 'B' : 'A', 103, y + 24, 33, on ? accent : ink, 52, 'center', 900);
    text(c, details(item), 157, y + 25, 35, ink, 460, 'left', 700, 0, mono);
    text(
      c,
      on ? 'ON AIR' : i ? 'INCOMING' : 'OUTGOING',
      1006,
      y + 25,
      29,
      ink,
      356,
      'right',
      700,
      2,
      mono,
    );
    if (print > 0) {
      c.save();
      c.beginPath();
      c.rect(74, y + 92, 932, 206);
      c.clip();
      c.transform(1, 0, -0.32, 1, 0, 0);
      c.fillStyle = ink;
      for (let j = 0; j < 48; j++) c.fillRect(j * 45 + print * 160, y + 92, 22, 206);
      c.restore();
      return;
    }
    c.save();
    c.translate(65, y + 153);
    c.transform(1, 0, -0.125, 1, 0, 0);
    for (const [j, line] of lines.entries())
      text(
        c,
        line.toUpperCase(),
        0,
        (j - (lines.length - 1) / 2) * 94,
        lines.length === 1 ? 148 : 96,
        ink,
        942,
        'left',
        900,
        -5,
      );
    c.restore();
    text(c, item.artist, 74, y + 286, 49, ink, 925, 'left', 600, -1);
  }
  return (frame) => {
    const t = frame.beat,
      after = t >= 0;
    const bg = after ? red : paper,
      accent = after ? paper : red;
    const fit = ease((t + 4.7) / 4.7) * (1 - ease((t - 1.7) / 4));
    const punch = after ? 1 - ease(t / 3.2) : 0;
    const drift = sin(t * 0.4);
    c.fillStyle = bg;
    c.fillRect(0, 0, 1080, 1920);
    c.fillStyle = black;
    c.fillRect(74, 245, 932, 5);
    text(c, 'Diaton', 74, 196, 54, black, 305, 'left', 900, -3);
    text(
      c,
      frame.bars ? frame.bars + ' BARS' : 'FREE FADE',
      1007,
      196,
      32,
      black,
      425,
      'right',
      600,
      3,
      mono,
    );
    info(0, 296, !after, black, accent);
    info(1, 1315, after, black, accent, punch > 0.36 ? punch : 0);
    c.save();
    c.translate(540, 961);
    c.rotate(-0.127 + 0.018 * drift);
    // Crop the edges like a screenprint that bleeds out of the sleeve.
    c.beginPath();
    c.rect(-640, -282, 1280, 564);
    c.clip();
    const reach = 320 - 280 * fit + drift * 20 * (1 - fit);
    for (let i = 0; i < 2; i++) {
      const dir = i ? 1 : -1,
        x = dir * (reach + 182);
      const ink = i ? accent : black;
      disc(c, x, 0, 365, ink);
      for (let k = 0; k < 26; k++) ring(c, x, 0, 170 + 7.2 * k, bg, k % 4 === 0 ? 3.7 : 1.3);
      disc(c, x, 0, 109, bg);
      disc(c, x, 0, 14, ink);
      ring(c, x, 0, 128, bg, 5, t * 0.29 * dir, t * 0.29 * dir + 4.82);
    }
    for (let n = -6; n <= 6; n++) {
      const d = n % 2 === 0 ? 1 : -1;
      const q = fit * (0.85 + 0.15 * cos(n * 0.84 + t * 0.64));
      const depth = 120 * q + 64 * (1 - fit) * sin(n * 0.63 + t * 0.7);
      const y = n * 40 - 17;
      c.fillStyle = bg;
      c.fillRect(-reach - 13, y, 2 * reach + 26, 35);
      c.fillStyle = black;
      c.fillRect(-reach - 44, y, 44 + (reach + d * depth) * fit, 35);
      c.fillStyle = accent;
      c.fillRect((1 - fit) * reach + fit * d * depth, y, 44 + (reach - d * depth) * fit, 35);
    }
    c.restore();
    c.save();
    c.translate(540, 961);
    if (frame.count) {
      disc(c, 0, 0, 155, bg);
      ring(c, 0, 0, 141, black, 5);
      text(c, numeral(frame), 0, 0, 211, black, 252, 'center', 900, -7);
    } else if (punch > 0) {
      c.save();
      c.scale(1, punch);
      c.fillStyle = black;
      c.fillRect(-540, -218, 1080, 436);
      text(c, 'NOW PLAYING', 0, -140, 35, bg, 753, 'center', 700, 6, mono);
      const lines = labels[1];
      for (const [j, line] of lines.entries())
        text(
          c,
          line.toUpperCase(),
          0,
          (j - (lines.length - 1) / 2) * 91,
          lines.length === 1 ? 126 : 92,
          paper,
          964,
          'center',
          900,
          -4,
        );
      text(c, tracks[1].artist, 0, 146, 40, paper, 922, 'center', 500, -1);
      c.restore();
    } else {
      // Registration chevrons come together even without a beat grid.
      c.rotate(-0.127);
      for (const d of [-1, 1]) {
        c.save();
        c.scale(d, 1);
        c.translate((1 - fit) * 160, 0);
        c.beginPath();
        c.moveTo(2, 0);
        c.lineTo(78, -98);
        c.lineTo(143, -98);
        c.lineTo(68, 0);
        c.lineTo(143, 98);
        c.lineTo(78, 98);
        c.closePath();
        c.fillStyle = d === 1 ? black : accent;
        c.strokeStyle = bg;
        c.lineWidth = 10;
        c.stroke();
        c.fill();
        c.restore();
      }
    }
    c.restore();
    c.fillStyle = black;
    for (let i = 0; i < 144; i++) {
      const h = i % 6 === 0 ? 34 : 13;
      c.fillRect(74 + i * 6.5, 1664, 2, h);
    }
    c.fillRect(71 + 932 * clamp((t - frame.start) / (frame.end - frame.start)), 1656, 7, 57);
    for (let a = 0; a < 4; a++)
      for (let b = 0; b < 8; b++) c.drawImage(grain, a * 270, b * 270, 270, 270);
  };
}

export function createStoryArt<T extends Surface = HTMLCanvasElement>(
  tracks: RibbonPair,
  style: StoryStyle = 'ribbons',
  output?: (width: number, height: number) => T,
) {
  if (style === 'ribbons') return createRibbonArt<T>(tracks, output);
  const scale = output ? 1 : 1 / 3;
  const make =
    output ??
    ((width: number, height: number) =>
      Object.assign(document.createElement('canvas'), { width, height }));
  const canvas = make(1080 * scale, 1920 * scale) as T;
  const context = canvas.getContext('2d')!;
  context.scale(scale, scale);
  const texture = (size: number) => make(Math.ceil(size * scale), Math.ceil(size * scale));
  const draw =
    style === 'press' ? press(context, tracks, texture) : eclipse(context, tracks, texture);
  return { canvas, draw };
}
