import { CONFIG } from '../config.ts';
import { chipStyle } from '../ui/tokens.ts';
import { el } from '../utils/dom.ts';

/**
 * Interactive SVG BPM, energy, and transition-clash timeline strip for Set Builder and Set Planner.
 * Skips rendering cleanly in minimal Node test shims where `document.createElementNS` is absent.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const VIEW_W = 360;
const VIEW_H = 52;
const PAD_X = 10;
const PAD_Y = 8;
const MAX_DOTS = 48;

function svgEl(tag: string, attrs: Record<string, string | number> = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, val] of Object.entries(attrs)) {
    node.setAttribute(key, String(val));
  }
  return node;
}

export function createArcGraph(
  ordered: any[],
  seams: any[] = [],
  { onSelectTrack }: { onSelectTrack?: (track: any, index: number) => void } = {},
): HTMLElement | null {
  if (
    !Array.isArray(ordered) ||
    ordered.length < 2 ||
    typeof document === 'undefined' ||
    typeof document.createElementNS !== 'function'
  ) {
    return null;
  }

  const n = ordered.length;
  const tempos = ordered.map((t) =>
    typeof t?.tempo === 'number' && Number.isFinite(t.tempo) && t.tempo > 0 ? t.tempo : null,
  );
  const validTempos = tempos.filter((v): v is number => v !== null);
  if (validTempos.length < 2) return null;

  const minBpm = Math.min(...validTempos);
  const maxBpm = Math.max(...validTempos);
  const bpmSpan = maxBpm - minBpm;

  const innerW = VIEW_W - PAD_X * 2;
  const innerH = VIEW_H - PAD_Y * 2;

  const xAt = (idx: number) => PAD_X + (idx / Math.max(1, n - 1)) * innerW;
  const yForBpm = (bpm: number | null) => {
    if (bpm === null) return PAD_Y + innerH * 0.5;
    const norm = bpmSpan > 0.5 ? (bpm - minBpm) / bpmSpan : 0.5;
    return PAD_Y + (1 - norm) * innerH;
  };
  const yForEnergy = (energy: any) => {
    const val =
      typeof energy === 'number' && Number.isFinite(energy)
        ? Math.max(0, Math.min(100, energy)) / 100
        : null;
    if (val === null) return null;
    return PAD_Y + (1 - val) * innerH;
  };

  const wrap = el('div', 'crate-arc-graph');
  const head = el('div', 'crate-arc-graph__head');
  head.appendChild(el('span', 'crate-arc-graph__title', 'Tempo & energy flow'));

  const clashIndices = new Set<number>();
  for (let i = 0; i < seams.length; i += 1) {
    if (seams[i]?.level === 'clash') {
      clashIndices.add(i + 1);
    }
  }

  const lo = Math.round(minBpm);
  const hi = Math.round(maxBpm);
  const spanLabel = lo === hi ? `${lo} BPM` : `${lo}–${hi} BPM`;
  const summaryParts = [spanLabel];
  if (clashIndices.size > 0) {
    summaryParts.push(`${clashIndices.size} clash${clashIndices.size === 1 ? '' : 'es'}`);
  }
  head.appendChild(
    el(
      'span',
      `crate-arc-graph__meta${clashIndices.size > 0 ? ' crate-status--warn' : ''}`,
      summaryParts.join(' · '),
    ),
  );
  wrap.appendChild(head);

  const svg = svgEl('svg', {
    viewBox: `0 0 ${VIEW_W} ${VIEW_H}`,
    class: 'crate-arc-graph__svg',
    role: onSelectTrack ? 'group' : 'img',
    'aria-label': `Set tempo curve ${spanLabel}${clashIndices.size > 0 ? `, ${clashIndices.size} rough transitions highlighted` : ''}`,
  });

  // Optional shaded energy fill behind BPM line when at least half of tracks carry energy.
  const energyPoints: Array<[number, number]> = [];
  for (let i = 0; i < n; i += 1) {
    const ey = yForEnergy(ordered[i]?.energy);
    if (ey !== null) energyPoints.push([xAt(i), ey]);
  }
  if (energyPoints.length >= Math.ceil(n * 0.5) && energyPoints.length >= 2) {
    const bottomY = VIEW_H - 2;
    const d = [
      `M ${energyPoints[0][0].toFixed(1)} ${bottomY}`,
      ...energyPoints.map(([x, y]) => `L ${x.toFixed(1)} ${y.toFixed(1)}`),
      `L ${energyPoints[energyPoints.length - 1][0].toFixed(1)} ${bottomY}`,
      'Z',
    ].join(' ');
    svg.appendChild(svgEl('path', { d, class: 'crate-arc-graph__energy' }));
  }

  // BPM polyline.
  const bpmPts = ordered
    .map((_, i) => `${xAt(i).toFixed(1)},${yForBpm(tempos[i]).toFixed(1)}`)
    .join(' ');
  svg.appendChild(svgEl('polyline', { points: bpmPts, class: 'crate-arc-graph__bpm' }));

  // Interactive track/seam nodes (sampled on long sets, always preserving start, end, and clashes).
  const step = n <= MAX_DOTS ? 1 : Math.ceil(n / MAX_DOTS);
  for (let i = 0; i < n; i += 1) {
    const isClash = clashIndices.has(i);
    if (i !== 0 && i !== n - 1 && !isClash && i % step !== 0) continue;

    const track = ordered[i];
    const cx = xAt(i);
    const cy = yForBpm(tempos[i]);
    const hue = CONFIG.camelot ? chipStyle(track?.camelot)?.fill : null;

    const labelText = `${i + 1}. ${track?.title || ''}${track?.camelot ? ` (${track.camelot})` : ''}${tempos[i] ? ` · ${Math.round(tempos[i]!)} BPM` : ''}${isClash ? ' — transition clash' : ''}`;
    const dot = svgEl('circle', {
      cx: cx.toFixed(1),
      cy: cy.toFixed(1),
      r: isClash ? 4.2 : 2.8,
      class: isClash ? 'crate-arc-graph__dot crate-arc-graph__dot--clash' : 'crate-arc-graph__dot',
    });
    if (!isClash && hue) {
      dot.setAttribute('style', `fill:${hue}`);
    }
    const titleNode = svgEl('title');
    titleNode.textContent = labelText;

    if (onSelectTrack) {
      const nodeGroup = svgEl('g', {
        class: 'crate-arc-graph__node',
        role: 'button',
        tabindex: '0',
        'aria-label': labelText,
      });
      const hit = svgEl('circle', {
        cx: cx.toFixed(1),
        cy: cy.toFixed(1),
        r: 12,
        class: 'crate-arc-graph__hit',
      });
      nodeGroup.appendChild(hit);
      nodeGroup.appendChild(dot);
      nodeGroup.appendChild(titleNode);
      nodeGroup.addEventListener('click', (event) => {
        event.stopPropagation();
        onSelectTrack(track, i);
      });
      nodeGroup.addEventListener('keydown', (event: any) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          onSelectTrack(track, i);
        }
      });
      svg.appendChild(nodeGroup);
    } else {
      dot.appendChild(titleNode);
      svg.appendChild(dot);
    }
  }

  wrap.appendChild(svg);
  return wrap;
}
