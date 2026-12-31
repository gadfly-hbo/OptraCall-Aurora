import { build } from 'esbuild';
import { mkdir, readFile, writeFile, copyFile, lstat, mkdtemp, rename } from 'node:fs/promises';
import {buildIdentity,checkInputs} from './build-identity.mjs';
import {banner,fileHash} from '../src/server/build-identity.ts';
import {buildAssets,sealAssets} from '../src/server/standalone-build.ts';
import { createHash } from 'node:crypto';

const identity=buildIdentity('aurora');
const {commit,dirty}=identity;

// Only move byte-identical outputs of the last supported CLI and its refusal stub.
// Never execute an old bundle or overwrite an unrelated file during an upgrade.
async function excludeIssueTool() {
  const file = 'dist/aurora-issue.mjs';
  const unsafe = () => { throw new Error('UNSAFE_ISSUE_OUTPUT: inspect dist/aurora-issue.mjs before building'); };
  await mkdir('dist', { recursive: true });
  if (!(await lstat('dist')).isDirectory()) unsafe();
  const info = await lstat(file).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (!info) return;
  if (!info.isFile() || info.nlink !== 1 || ![91, 40019].includes(info.size)) unsafe();
  const digest = createHash('sha256').update(await readFile(file)).digest('hex');
  if (![
    'bd65feb1122fbf3c2951320ea189b0ab6bc878c09c1cace868d7e7e8c0303e83', // a14e52c9
    '08f8dd867c062f51646b05cf92bb2a4e67b91191213d18c04fface28a1cf215d', // retirement stub
  ].includes(digest)) unsafe();
  await mkdir('.local', { recursive: true });
  if (!(await lstat('.local')).isDirectory()) unsafe();
  const target = await mkdtemp('.local/retired-issue-');
  await rename(file, target + '/aurora-issue.mjs.disabled');
  console.log('Retained the retired Issue CLI outside dist in ' + target);
}

await excludeIssueTool();
await mkdir('dist/server', { recursive: true });
await mkdir('dist/client', { recursive: true });
await build({entryPoints:['src/server/cloud/main.ts'],outfile:'dist/cloud/main.mjs',bundle:true,platform:'node',target:'node24',format:'esm'});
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
await build({ entryPoints: ['src/client/app.tsx'], outfile: 'dist/client/app.js', banner:{js:banner(identity.buildId)}, bundle: true, platform: 'browser', target: 'es2023', format: 'esm', minify: true, define: { __AURORA_PAGE__:JSON.stringify({version:identity.version,id:identity.buildId}), 'process.env.NODE_ENV': '"production"' } });
await copyFile('src/client/index.html', 'dist/client/index.html');
const assets=buildAssets('dist');
const seal=sealAssets(identity,assets);
await build({
  entryPoints: ['src/server/main.ts'],
  outfile: 'dist/server/main.mjs',
  bundle: true,
  platform: 'node',
  target: 'node25',
  format: 'esm',
  // These official CommonJS stream parsers require Node built-ins. Native
  // resolution preserves their locked originals and their public lifecycle.
  external: ['@earendil-works/pi-coding-agent', 'busboy', 'yauzl', 'yaml', 'nodemailer', 'imapflow', 'postal-mime'],
  sourcemap: true,
  banner:{js:banner(seal)},
  define: { __AURORA_WORKER_HASH__:JSON.stringify(assets.inputs['scripts/semantica/worker.py']),
    __AURORA_CLIENT_HASHES__:JSON.stringify(assets.client), __AURORA_BUILD_SEAL__:JSON.stringify(seal), __AURORA_BUILD_COMMIT__: JSON.stringify(commit) },
});
checkInputs(identity);
await writeFile('dist/build.json',JSON.stringify({commit,dirty,identity,...assets,hostSha256:fileHash('dist/server/main.mjs')}));
console.log('Built local host, typed client module and Case/Project React product UI.');
