import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const dirty = execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { encoding: 'utf8' }).trim().length > 0;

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
  define: { __AURORA_BUILD_COMMIT__: JSON.stringify(commit) },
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
await writeFile('dist/build.json', JSON.stringify({ commit, dirty,
  hostSha256: createHash('sha256').update(await readFile('dist/server/main.mjs')).digest('hex'),
}));
