import { dirname } from 'node:path';
import esbuild from 'esbuild';

// Inline the worker so the installed extension still consists of a single file.
export const plannerWorker = {
  name: 'diaton-planner-worker',
  setup(build) {
    build.onLoad(
      { filter: /[\\/](setbuilder[\\/]workerSource|transition[\\/]ribbonWorkerSource)\.ts$/ },
      async ({ path }) => {
        const story = path.endsWith('ribbonWorkerSource.ts');
        const result = await esbuild.build({
          stdin: {
            resolveDir: dirname(path),
            contents: story
              ? `import { renderFrames } from './ribbonFrames.ts';
            self.onmessage = ({ data }) => renderFrames(data, done => self.postMessage({ done }))
              .then(result => self.postMessage({ result }), error => self.postMessage({ error: error.message }));`
              : `import {sequencePlan} from './sequencePlan.ts';
            self.onmessage = ({data}) => self.postMessage(sequencePlan(data));`,
          },
          bundle: true,
          write: false,
          minify: true,
          target: 'es2022',
          metafile: true,
        });
        return {
          contents: 'export const workerSource = ' + JSON.stringify(result.outputFiles[0].text),
          watchFiles: Object.keys(result.metafile.inputs).filter((p) => p !== '<stdin>'),
        };
      },
    );
  },
};
