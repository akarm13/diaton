/**
 * Headless Chrome E2E UI smoke test across Diaton's real shipping components (`showcase/scene.ts`).
 *
 * Bundles `showcase/scene.ts` with the production esbuild CSS/JSX configuration, renders
 * interactive scenes in headless Chromium (`--dump-dom`), and verifies `data-ready="true"`, zero
 * uncaught `data-error`, and scene-specific DOM contracts.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';
import { plannerWorker } from './planner-worker.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const showcaseDir = join(root, 'showcase');

function findChrome() {
  const candidates = [
    process.env.CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p)) || null;
}

const chrome = findChrome();
if (!chrome) {
  if (process.env.CI) {
    throw new Error('No Chrome/Chromium binary found in CI; set CHROME=/path/to/chrome');
  }
  console.log('Skipping UI smoke test: no local Chrome/Chromium binary found.');
  process.exit(0);
}

await esbuild.build({
  entryPoints: [join(showcaseDir, 'scene.ts')],
  outfile: join(showcaseDir, 'dist', 'scene.js'),
  bundle: true,
  format: 'iife',
  target: 'es2022',
  inject: [join(root, 'src', 'ui', 'jsx.ts')],
  jsxFactory: '__diatonH',
  jsxFragment: '__diatonFrag',
  plugins: [
    plannerWorker,
    {
      name: 'diaton-css-text',
      setup(build) {
        build.onLoad({ filter: /\.css$/ }, async (loadArgs) => {
          const raw = readFileSync(loadArgs.path, 'utf8');
          const { code } = await esbuild.transform(raw, { loader: 'css', minify: true });
          return { contents: code.trim(), loader: 'text' };
        });
      },
    },
  ],
  logLevel: 'warning',
});

const pageUrl = pathToFileURL(join(showcaseDir, 'index.html')).href;

const CHECKS = [
  {
    scene: 'tracklist',
    verify(html) {
      assert.match(html, /class="[^"]*crate-chip[^"]*"/, 'tracklist renders key chips');
      assert.match(html, /class="[^"]*crate-bpm[^"]*"/, 'tracklist renders BPM labels');
      assert.match(html, /class="[^"]*crate-np[^"]*"/, 'Now Playing capsule mounts');
    },
  },
  {
    scene: 'popover',
    verify(html) {
      assert.match(html, /id="crate-popover"/, 'key popover exists');
      assert.match(html, /class="[^"]*crate-popover__keys[^"]*"/, 'SVG scale keyboard renders');
      assert.match(
        html,
        /class="[^"]*crate-popover__edit-btn[^"]*"/,
        'Edit key/BPM button renders',
      );
    },
  },
  {
    scene: 'filter',
    verify(html) {
      assert.match(html, /class="[^"]*crate-dimmed[^"]*"/, 'filter dims clashing rows');
      assert.match(html, /data-filter-active="true"/, 'column header marks active filter');
    },
  },
  {
    scene: 'radio',
    verify(html) {
      assert.match(
        html,
        /class="crate-radio__pair"/,
        'Radio compares Now Playing with the selected track',
      );
      assert.match(html, /data-verdict="Ideal"/, 'A close harmonic pair earns Ideal');
      assert.match(html, /class="crate-radio__result"/, 'Ranked alternatives render');
      assert.match(html, /Into this song/);
      assert.match(html, /After this song/);
    },
  },
  {
    scene: 'market-radio',
    verify(html) {
      assert.match(html, /class="sc-grid"/, 'The listing shows the key and tempo column');
      assert.match(html, /data-verdict="Ideal"/, 'The example pair earns the advertised verdict');
      assert.match(html, /Hear mix/);
    },
  },
  {
    scene: 'market-wheel',
    verify(html) {
      assert.match(html, /<canvas /, 'The README key wheel renders');
      assert.match(html, /data-camelot="8A"[^>]*aria-expanded="true"/, 'The 8A badge opens');
      assert.match(html, /class="[^"]*crate-popover__keys[^"]*"/, 'The scale keyboard renders');
      assert.match(html, /E minor/, 'The popover names the second track’s key');
    },
  },
  {
    scene: 'market-plan',
    verify(html) {
      assert.match(html, /data-crate-focus="arc:warmup-peak"[^>]*aria-pressed="true"/);
      assert.match(html, /class="crate-arc-graph__svg"/, 'The listing shows the planned set');
    },
  },
  {
    scene: 'builder',
    verify(html) {
      assert.match(html, /class="[^"]*crate-drawer--open[^"]*"/, 'Set Builder drawer opens');
      assert.match(html, /class="[^"]*crate-audition[^"]*"/, 'Drop-preview audition bar renders');
      assert.match(html, /Follow Now Playing/, 'Follow Now Playing live co-pilot toggle renders');
      assert.match(html, /class="[^"]*crate-builder__qpill[^"]*"/, 'Quick mix filter pills render');
      assert.match(
        html,
        /class="[^"]*crate-suggest__mix[^"]*"/,
        'Hear mix transition buttons render',
      );
      assert.match(html, /class="[^"]*crate-suggest__next[^"]*"/, '2-hop onward mix counts render');
      assert.match(html, /class="[^"]*crate-suggest[^"]*"/, 'Ranked suggestion rows render');
    },
  },
  {
    scene: 'setup-ready',
    verify(html) {
      assert.match(html, /role="tablist"/, 'Spicetify.React settings tablist renders');
      assert.match(html, /Ready to download/, 'Downloads checklist renders ready state');
      assert.match(html, /class="[^"]*crate-download[^"]*"/, 'Recent download jobs render');
    },
  },
  {
    scene: 'modal-stability',
    verify(html) {
      assert.match(
        html,
        /data-stability-ok="true"/,
        'Settings modal and pills remain 0px shift-free across tab and choice switches',
      );
    },
  },
];

for (const { scene, verify } of CHECKS) {
  const profile = mkdtempSync(join(tmpdir(), 'diaton-smoke-'));
  let html = '';
  try {
    html = execFileSync(
      chrome,
      [
        '--headless=new',
        `--user-data-dir=${profile}`,
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--no-sandbox',
        '--allow-file-access-from-files',
        '--window-size=1440,900',
        '--virtual-time-budget=4000',
        '--dump-dom',
        `${pageUrl}#${scene}`,
      ],
      { encoding: 'utf8', timeout: 45_000, stdio: ['ignore', 'pipe', 'ignore'] },
    );
  } finally {
    rmSync(profile, { recursive: true, force: true });
  }

  const errMatch = /data-error="([^"]+)"/.exec(html);
  if (errMatch) {
    throw new Error(`Scene #${scene} threw an uncaught error: ${errMatch[1]}`);
  }
  assert.match(html, /data-ready="true"/, `Scene #${scene} did not reach data-ready="true"`);
  verify(html);
  console.log(`✔ UI smoke #${scene}`);
}
