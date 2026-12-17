import { build } from 'esbuild';
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const dirty = execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { encoding: 'utf8' }).trim().length > 0;

await mkdir('dist/server', { recursive: true });
await mkdir('dist/client', { recursive: true });
await build({entryPoints:['src/server/market-issue-cli.ts'],outfile:'dist/aurora-issue.mjs',bundle:true,platform:'node',target:'node22',format:'esm'});
await build({entryPoints:['src/server/cloud/main.ts'],outfile:'dist/cloud/main.mjs',bundle:true,platform:'node',target:'node24',format:'esm'});
await build({
  entryPoints: ['src/server/main.ts'],
  outfile: 'dist/server/main.mjs',
  bundle: true,
  platform: 'node',
  target: 'node25',
  format: 'esm',
  // These official CommonJS stream parsers require Node built-ins. Native
  // resolution preserves their locked originals and their public lifecycle.
  external: ['@earendil-works/pi-coding-agent', 'busboy', 'yauzl', 'yaml'],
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
await build({ entryPoints: ['src/client/app.tsx'], outfile: 'dist/client/app.js', bundle: true, platform: 'browser', target: 'es2023', format: 'esm', minify: true, define: { 'process.env.NODE_ENV': '"production"' } });
await copyFile('src/client/index.html', 'dist/client/index.html');
console.log('Built local host, typed client module and Case/Project React product UI.');
await writeFile('dist/build.json', JSON.stringify({ commit, dirty,
  cloudSha256:createHash('sha256').update(await readFile('dist/cloud/main.mjs')).digest('hex'),
  hostSha256: createHash('sha256').update(await readFile('dist/server/main.mjs')).digest('hex'),
  client: Object.fromEntries(await Promise.all(['app.js', 'app.css', 'index.html'].map(async file => [file, createHash('sha256').update(await readFile(`dist/client/${file}`)).digest('hex')]))),
}));
