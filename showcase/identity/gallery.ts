import { createStoryArt, type StoryStyle } from '../../src/transition/storyArt.ts';
import { frameAt, type StoryPlan } from '../../src/transition/ribbonFrames.ts';

const plan: StoryPlan = {
  tracks: [
    { title: 'Glasshouse', artist: 'Mira Sol', key: '8A', bpm: '124' },
    { title: 'Tidal Lock', artist: 'Okafor & Wren', key: '9A', bpm: '125' },
  ],
  grid: { id: 'preview', durationMs: 30968, beatMs: 30968 / 64, bars: 16 },
  cueMs: 15484,
  frames: 480,
  reveal: 240,
};
const el = <T extends HTMLElement>(query: string) => document.querySelector<T>(query)!;
const progress = el<HTMLInputElement>('input'),
  output = el<HTMLOutputElement>('output'),
  toggle = el<HTMLButtonElement>('#play');
const picks = ['ribbons', 'eclipse', 'press'] as const;
const arts = picks.map((style: StoryStyle, i) => {
  const art = createStoryArt(plan.tracks, style);
  art.canvas.setAttribute('aria-label', style + ' preview of Glasshouse into Tidal Lock');
  art.canvas.setAttribute('role', 'img');
  document.querySelectorAll('.canvas')[i].append(art.canvas);
  const mode = document.querySelectorAll<HTMLButtonElement>('.mode')[i];
  mode.onclick = () => {
    mode.setAttribute(
      'aria-pressed',
      mode.getAttribute('aria-pressed') === 'true' ? 'false' : 'true',
    );
    draw();
  };
  return { art, mode };
});
let initial = 0,
  request = 0,
  playing = false,
  last = -100;
function draw() {
  const index = Math.min(479, Math.round(progress.valueAsNumber * 60));
  output.value = progress.valueAsNumber.toFixed(2) + 's';
  for (const { art, mode } of arts)
    art.draw(frameAt({ ...plan, countdown: mode.getAttribute('aria-pressed') === 'true' }, index));
}
function tick(time: number) {
  if (time - last >= 32) {
    progress.valueAsNumber = ((time - initial) / 1000 + 8) % 8;
    draw();
    last = time;
  }
  request = requestAnimationFrame(tick);
}
function seek() {
  initial = performance.now() - progress.valueAsNumber * 1000;
  draw();
}
function play(on: boolean) {
  cancelAnimationFrame(request);
  playing = on;
  toggle.textContent = on ? 'Pause' : 'Play';
  seek();
  if (on) request = requestAnimationFrame(tick);
}
function route() {
  const active = location.hash === '#motion' ? 'motion' : 'identity';
  for (const page of document.querySelectorAll('main')) page.hidden = page.id !== active + '-panel';
  for (const link of document.querySelectorAll('nav a')) {
    if (link.getAttribute('href') === '#' + active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  play(active === 'motion' && !matchMedia('(prefers-reduced-motion: reduce)').matches);
  window.scrollTo(0, 0);
}
progress.oninput = seek;
toggle.onclick = () => play(!playing);
el('#cue').onclick = () => {
  progress.value = '4';
  play(false);
};
window.onhashchange = route;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) play(false);
});
route();
