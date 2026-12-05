import { build } from 'esbuild';
import { mkdir } from 'node:fs/promises';

await mkdir('dist/server', { recursive: true });
await mkdir('dist/client', { recursive: true });
await build({
  entryPoints: ['src/server/main.ts'],
  outfile: 'dist/server/main.mjs',
  bundle: true,
  platform: 'node',
  target: 'node25',
  format: 'esm',
  sourcemap: true,
});
await build({
  entryPoints: ['src/client/index.ts'],
  outfile: 'dist/client/index.js',
  bundle: true,
  platform: 'browser',
  target: 'es2023',
  format: 'esm',
  external: ['react', 'react-dom'],
  sourcemap: true,
});
console.log('Built local host and browser-targeted React/client module. No product page is implemented.');
