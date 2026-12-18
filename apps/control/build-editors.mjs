import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
await build({
  absWorkingDir: fileURLToPath(new URL('.', import.meta.url)),
  entryPoints: [
    'browser/names.mjs',
    'browser/rules.mjs',
    'browser/rule-import.mjs',
    'browser/code-editor.mjs',
    'browser/editors.css',
  ],
  outdir: 'dist/browser',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  legalComments: 'inline',
});
