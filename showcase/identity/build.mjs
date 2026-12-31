// Build an offline concept sheet. The Spotify bundle never imports the speculative identities.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import esbuild from 'esbuild';

const root = import.meta.dirname;
const output = join(root, '../dist/story-studio');
mkdirSync(output, { recursive: true });
const read = (file) => readFileSync(join(root, file), 'utf8');
const studies = [
  [
    'diaton',
    'Diaton',
    'Keep the name',
    'The D doubles as a record groove. Mint and tangerine meet at the cue, carrying the key wheel into the player and Stories.',
    ['#102922', '#9df9be', '#ff7935'],
  ],
  [
    'phaseform',
    'Phaseform',
    'Lead with motion',
    'Two crescents frame a star. A midnight palette and a serif wordmark put the handoff at the center of every share.',
    ['#141332', '#cbb6ff', '#aeeefa'],
  ],
  [
    'cutover',
    'Cutover',
    'Think in sleeves',
    'Offset strips snap together at the cut. Heavy italic type and two inks give the set builder the feel of a record label.',
    ['#161612', '#ff4a29', '#fff2cc'],
  ],
];
const mark = (slug) => read(slug + '/mark.svg').replace('role="img"', 'aria-hidden="true"');
const inline = (body) =>
  '<svg viewBox="0 0 460 348" fill="none" aria-hidden="true" class="sleeve">' + body + '</svg>';
function grooves() {
  const band = (a, b, color, x) =>
    Array.from({ length: 27 }, (_, i) => {
      const d = i * 4.9;
      return (
        '<path d="M-50 ' +
        (a + d) +
        ' C' +
        x +
        ' ' +
        (a + d) +
        ' ' +
        (460 - x) +
        ' ' +
        (b - d) +
        ' 510 ' +
        (b - d) +
        '" stroke="' +
        color +
        '" stroke-width="2.6" />'
      );
    }).join('');
  return inline(
    '<g transform="rotate(-14 230 174)">' +
      band(7, 340, '#ff7834', 290) +
      band(217, 133, '#9cfcbd', 228) +
      '</g><circle cx="230" cy="174" r="14" stroke="#0c2921" stroke-width="5" fill="#fffde6"/>',
  );
}
function night() {
  const rings = Array.from(
    { length: 17 },
    (_, i) =>
      '<ellipse cx="230" cy="172" rx="' +
      (162 + i * 10) +
      '" ry="' +
      (37 + i * 4) +
      '" stroke="#d0beff" opacity="' +
      (0.57 - i * 0.027) +
      '"/>',
  ).join('');
  const stars = Array.from(
    { length: 116 },
    (_, i) =>
      '<circle cx="' +
      ((i * 212.484) % 460) +
      '" cy="' +
      ((i * 108.541) % 348) +
      '" r="' +
      ((i % 3) * 0.42 + 0.2) +
      '" fill="white"/>',
  ).join('');
  return inline(
    '<defs><radialGradient id="orb" fx="35%" fy="25%" r="72%"><stop stop-color="#0c1330"/><stop offset=".65" stop-color="#322b6a"/><stop offset=".87" stop-color="#8066de"/><stop offset="1" stop-color="#efe5ff"/></radialGradient><radialGradient id="moon"><stop stop-color="#161632"/><stop offset=".94" stop-color="#14132e"/><stop offset="1" stop-color="#91edff"/></radialGradient></defs>' +
      stars +
      '<g transform="rotate(-24 230 172)">' +
      rings +
      '<circle cx="202" cy="172" r="136" fill="url(#orb)"/><circle cx="299" cy="172" r="92" fill="url(#moon)" stroke="#b9f3ff" stroke-width="1.4"/><circle cx="22" cy="115" r="4" fill="#b9f3ff"/></g><path d="M243 46Q243 86 277 88Q243 91 243 130Q240 91 207 88Q240 86 243 46" fill="#fff8ed"/>',
  );
}
function print() {
  const bars = Array.from({ length: 21 }, (_, i) => {
    const x = 197 + Math.sin(i * 0.31 - 0.9) * 78 + (i % 2 ? 45 : -41);
    return (
      '<path stroke="#171713" stroke-width="12" d="M-60 ' +
      i * 16 +
      'H' +
      x +
      '"/><path stroke="#fff1cd" stroke-width="12" d="M' +
      (x + 13) +
      ' ' +
      i * 16 +
      'H530"/>'
    );
  }).join('');
  return inline(
    '<g transform="rotate(-13 230 174)">' +
      bars +
      '<circle cx="226" cy="160" r="83" fill="#ff4828"/><path d="m135 160 68-58h36l-61 58 61 57h-36Z" fill="#191912"/><path d="m316 160-68-58h-36l61 58-61 57h36Z" fill="#fff1cd"/></g>',
  );
}
const boards = studies
  .map(
    ([slug, name, tag, copy, swatches], i) => `<article class="${slug}">
<div class="cover">
<div class="lockup">${mark(slug)}<b>${name}</b></div>
${[grooves, night, print][i]()}
<div class="catalog"><span>0${i + 1} &nbsp; / &nbsp; ${['GROOVE', 'ORBIT', 'SPLICE'][i]}</span><span>${['128 BPM', '126 BPM', '140 BPM'][i]}</span></div>
</div>
<div class="blurb"><header><h2>${tag}</h2><div class="palette">${swatches.map((color) => '<div style="background:' + color + '"></div>').join('')}</div></header><p>${copy}</p></div></article>`,
  )
  .join('');
const names = ['Ribbons', 'Eclipse', 'Press'];
const gallery = names
  .map(
    (name, i) =>
      `<article class="look"><div class="canvas"></div><header><h2>${name}</h2><button aria-pressed="false" class="mode" aria-label="${name} countdown">Countdown</button></header><p>${['Two lights tie a knot at the cue.', 'The two orbits align into a single halo.', 'Opposing plates lock as the ink flips.'][i]}</p></article>`,
  )
  .join('');
const script = (
  await esbuild.build({
    entryPoints: [join(root, 'gallery.ts')],
    target: 'es2022',
    bundle: true,
    write: false,
    minify: true,
  })
).outputFiles[0].text;
const header = `<header class="mast"><a class="home" href="#identity">${mark('diaton')} Diaton <span>Design studies</span></a>
<nav><a href="#identity">Identity</a><a href="#motion">Stories</a></nav></header>`;
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Diaton · Design studies</title>
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(read('diaton/favicon.svg'))}">
<style>${read('gallery.css')}</style></head>
<body>${header}<main id="identity-panel"><div class="section"><h1>Three directions for Diaton</h1><div>01 — 03 &nbsp; / &nbsp; BRAND STUDIES</div></div>
<div class="grid">${boards}</div></main>
<main id="motion-panel" hidden><div class="toolbar"><button id="play">Play</button><input type="range" min="0" max="8" step=".01" value="2.8" aria-label="Story preview time"><output>2.80s</output><button id="cue">Jump to cue</button></div><div class="grid">${gallery}</div>
<footer>Toggle the countdown under each style to compare number and motion cues. All three share a 4.00s handoff.</footer></main>
<script>${script}</script></body></html>`;
writeFileSync(join(output, 'Diaton.html'), html);
