import { MARK_SVG } from '../src/ui/icon.ts';
import { camelotFromKey } from '../src/music/theory.ts';
import { TRACKS } from './demo.ts';

// Original sleeve artwork shared by the Marketplace tile and the wide page cover.
// Draw grooves at output resolution so they survive thumbnail downsampling.
function record(index: number, diameter: number) {
  const node = document.createElement('canvas');
  const size = Math.round(diameter * devicePixelRatio);
  node.width = node.height = size;
  node.style.width = diameter + 'px';
  const c = node.getContext('2d')!;
  const track = TRACKS[index];
  const radius = size / 2;
  c.translate(radius, radius);
  c.scale(radius / 500, radius / 500);
  const ring = (r: number, color: string, width: number) => {
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  };
  const disc = (r: number, paint: string | CanvasGradient) => {
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fillStyle = paint;
    c.fill();
  };
  disc(500, '#050409');
  disc(489, '#101015');
  for (let r = 208; r < 484; r += 2.15) {
    const light = 0.09 + 0.05 * Math.sin(r * 0.32) + 0.028 * Math.cos(r * 1.83);
    ring(r, 'rgba(240,237,255,' + light + ')', 1);
  }
  for (const band of [210, 265, 323, 378, 437, 483]) {
    ring(band, '#050509', 5);
    ring(band + 2, '#37363e', 0.9);
  }
  ring(497, '#56555f', 1);
  ring(493, '#1d1c25', 3);
  // Two soft reflections on the pressing, interrupted by the runout bands.
  const shine = c.createConicGradient(index ? 0.54 : 0.93, 0, 0);
  for (const start of [0, 0.5]) {
    for (const [t, v] of [
      [0, 0],
      [0.043, 0.04],
      [0.1, 0.24],
      [0.13, 0.08],
      [0.17, 0.025],
      [0.205, 0.06],
      [0.32, 0],
      [0.43, 0.02],
      [0.46, 0.09],
      [0.49, 0],
    ]) {
      shine.addColorStop(start + t, 'rgba(187,192,224,' + v + ')');
    }
  }
  disc(499, shine);
  ring(201, '#040408', 4);
  ring(192, '#52515a', 1);
  const label = c.createLinearGradient(-140, -170, 120, 190);
  label.addColorStop(0, index ? '#dad0ff' : '#ffb469');
  label.addColorStop(1, index ? '#a98bf6' : '#ff6944');
  disc(190, label);
  ring(180, '#201928', 1.3);
  ring(170, '#201928', 1);
  c.fillStyle = '#121014';
  c.textAlign = 'center';
  c.font = '900 132px "Segoe UI",sans-serif';
  c.letterSpacing = '-8px';
  c.fillText(camelotFromKey(track.key, track.mode) ?? '', -3, -21);
  c.letterSpacing = '-1px';
  c.font = 'bold 44px "Segoe UI",sans-serif';
  c.fillText(track.tempo + ' BPM', 0, 75);
  ring(14, '#18141a', 1.5);
  disc(10, '#0c0b11');
  ring(9, '#050407', 3);
  return node;
}

export function sleeve(square: boolean) {
  const cover = document.createElement('div');
  cover.className = 'sleeve' + (square ? ' sleeve--square' : '');
  const brand = document.createElement('div');
  brand.className = 'sleeve__name';
  brand.innerHTML = MARK_SVG;
  brand.append('Diaton');
  cover.append(brand);
  if (!square) {
    const line = document.createElement('h1');
    line.innerText = 'Hear what\nmixes next.';
    cover.append(line);
  }
  cover.append(record(0, square ? 806 : 338), record(1, square ? 806 : 338));
  document.body.append(cover);
}
