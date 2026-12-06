// Baut die App nach dist/ (für GitHub Pages)
import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
for (const f of ['index.html', 'style.css', 'sw.js', 'manifest.webmanifest', 'icons']) cpSync(`src/${f}`, `dist/${f}`, { recursive: true });
await build({
  entryPoints: ['src/app.js'], outfile: 'dist/app.js', bundle: true, minify: true,
  format: 'iife', target: 'es2019', legalComments: 'none',
});
console.log('Fertig: dist/');
