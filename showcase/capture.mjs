/**
 * Regenerates the README and Marketplace images from the showcase.
 *
 *   npm run assets
 *
 * Bundles showcase/scene.ts with esbuild, then has headless Chrome screenshot each scene into img/.
 * Set CHROME to a Chrome or Chromium binary if it is not in the usual place.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const out = join(root, 'img');

const SCENES = [
  // scene, file, width and height in CSS px, device scale
  ['preview', 'preview.png', 1000, 1000, 0.6],
  ['sleeve', 'marketplace-cover.png', 800, 344, 1.5],
  ['market-radio', 'marketplace-radio.png', 800, 479, 2],
  ['market-wheel', 'readme-wheel.png', 800, 448, 2],
  ['market-plan', 'marketplace-plan.png', 800, 344, 2],
  ['icon', 'icon.png', 512, 512, 1],
  ['social', 'social.png', 800, 400, 3.2],
  ['popover', 'popover.png', 1440, 900, 2],
  ['filter', 'filter.png', 1440, 900, 2],
  ['radio', 'transition-radio.png', 1440, 900, 2],
  ['builder', 'set-builder.png', 1440, 900, 2],
  ['nowplaying', 'now-playing.png', 720, 160, 2],
  ['setup', 'setup.png', 1440, 900, 2],
  ['setup-ready', 'setup-ready.png', 1440, 900, 2],
];

function findChrome() {
  const candidates = [
    process.env.CHROME,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  const found = candidates.find((path) => existsSync(path));
  if (!found) throw new Error('No Chrome found; set CHROME=/path/to/chrome');
  return found;
}

await esbuild.build({
  entryPoints: [join(here, 'scene.ts')],
  outfile: join(here, 'dist', 'scene.js'),
  bundle: true,
  format: 'iife',
  target: 'es2022',
  loader: { '.css': 'text' },
  inject: [join(root, 'src', 'ui', 'jsx.ts')],
  jsxFactory: '__diatonH',
  jsxFragment: '__diatonFrag',
  logLevel: 'warning',
});

mkdirSync(out, { recursive: true });
const chrome = findChrome();
const page = pathToFileURL(join(here, 'index.html')).href;

const selected = new Set(process.argv.slice(2));
for (const name of selected) {
  if (!SCENES.some(([scene]) => scene === name)) throw new Error(`Unknown scene: ${name}`);
}
for (const [scene, file, width, height, scale] of SCENES) {
  if (selected.size && !selected.has(scene)) continue;
  const target = join(out, file);
  rmSync(target, { force: true });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    // A throwaway profile per run, so a running Chrome or the previous capture cannot lock it.
    const profile = mkdtempSync(join(tmpdir(), 'diaton-showcase-'));
    const args = [
      '--headless=new',
      `--user-data-dir=${profile}`,
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--no-sandbox',
      '--hide-scrollbars',
      '--allow-file-access-from-files',
      `--force-device-scale-factor=${scale}`,
      `--window-size=${width},${height}`,
      // The icon's rounded corners stay see-through.
      ...(scene === 'icon' ? ['--default-background-color=00000000'] : []),
      '--virtual-time-budget=4000',
      `--screenshot=${target}`,
      `${page}#${scene}`,
    ];
    try {
      execFileSync(chrome, args, { stdio: 'ignore', timeout: 60_000 });
    } catch {
      // Chrome sometimes exits non-zero on shutdown after writing the file; the file is the test.
    } finally {
      rmSync(profile, { recursive: true, force: true });
    }
    if (existsSync(target) && statSync(target).size > 0) break;
  }
  if (!existsSync(target) || statSync(target).size === 0) {
    throw new Error(`Chrome did not write img/${file}`);
  }
  console.log(`img/${file}`);
}
