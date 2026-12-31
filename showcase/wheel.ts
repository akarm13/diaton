import { ALL_CAMELOT_CODES, camelotFromKey, describeCamelot } from '../src/music/theory.ts';
import { KEY_COLORS } from '../src/ui/tokens.ts';
import { TRACKS } from './demo.ts';

/** A reading aid for the README, using the same key spellings and colours as the badges. */
export function keyWheel() {
  const node = document.createElement('canvas');
  node.width = node.height = 400 * devicePixelRatio;
  const c = node.getContext('2d')!;
  c.scale(devicePixelRatio, devicePixelRatio);
  c.translate(200, 200);
  c.textAlign = 'center';
  c.textBaseline = 'middle';

  const pair = TRACKS.slice(0, 2).map((track) => camelotFromKey(track.key, track.mode));
  const step = Math.PI / 6;
  const disc = (radius: number, fill: string) => {
    c.beginPath();
    c.arc(0, 0, radius, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
  };
  disc(200, '#100e19');
  for (const code of ALL_CAMELOT_CODES) {
    const key = describeCamelot(code)!;
    const color = KEY_COLORS[code as keyof typeof KEY_COLORS];
    const active = pair.includes(code);
    const angle = (parseInt(code, 10) - 3) * step;
    const radius = key.mode === 'minor' ? 101 : 161;
    const start = angle - step / 2;
    const end = angle + step / 2;
    c.beginPath();
    c.arc(0, 0, radius + 30, start, end);
    c.arc(0, 0, radius - 30, end, start, true);
    c.closePath();
    c.fillStyle = active ? color : color + '26';
    c.fill();
    c.strokeStyle = '#100e19';
    c.lineWidth = 2;
    c.stroke();
    const x = radius * Math.cos(angle);
    const y = radius * Math.sin(angle);
    c.fillStyle = active ? '#100e19' : color;
    c.font = 'bold 16px "Segoe UI", sans-serif';
    c.fillText(code, x, y - 8);
    c.font = '600 13px "Segoe UI", sans-serif';
    c.fillText(key.name, x, y + 10);
  }
  disc(65, '#474153');
  disc(64, '#191626');
  c.fillStyle = '#fffaf2';
  c.font = '800 22px "Segoe UI", sans-serif';
  c.fillText(pair.join(' → '), 0, -9);
  c.fillStyle = '#ccc4e5';
  c.font = '600 13px "Segoe UI", sans-serif';
  c.fillText('Camelot', 0, 15);
  return node;
}
