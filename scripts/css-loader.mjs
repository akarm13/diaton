/**
 * Minimal Node 24 ESM hook for `node --test`:
 * - `.css` imports resolve to default-exported strings, matching esbuild's `loader: { '.css': 'text' }`.
 * - `.tsx` imports compile JSX to `Spicetify.React.createElement` via esbuild, matching `scripts/build.mjs`.
 */
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith('.css')) {
      const css = readFileSync(fileURLToPath(url), 'utf8');
      return {
        format: 'module',
        shortCircuit: true,
        source: `export default ${JSON.stringify(css)};`,
      };
    }
    if (url.endsWith('.tsx')) {
      const filePath = fileURLToPath(url);
      const raw = readFileSync(filePath, 'utf8');
      const { code } = transformSync(raw, {
        loader: 'tsx',
        format: 'esm',
        target: 'es2022',
        sourcefile: filePath,
        sourcemap: 'inline',
        jsxFactory: 'Spicetify.React.createElement',
        jsxFragment: 'Spicetify.React.Fragment',
      });
      return {
        format: 'module',
        shortCircuit: true,
        source: code,
      };
    }
    return nextLoad(url, context);
  },
});
