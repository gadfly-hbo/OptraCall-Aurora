import {observeUpdates} from './maintenance.mjs';
// One detached process owns the real built Host. No proxy or substitute service.
import { writeFileSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { processIdentityEnvironment } from './guards.mjs';
import { openProductPage } from './open-product.mjs';
const [token, repo, stateDir] = process.argv.slice(2);
const manifest = JSON.parse(readFileSync(join(repo, 'dist/build.json'), 'utf8'));
const entry = join(repo, 'dist/server/main.mjs');
const digest = createHash('sha256').update(readFileSync(entry)).digest('hex');
if (manifest.hostSha256 !== digest) throw new Error('Built Host checksum mismatch.');
const snapshot = execFileSync('/bin/ps', ['-ww', '-p', String(process.pid), '-o', 'lstart=', '-o', 'command='], {encoding:'utf8',env:processIdentityEnvironment()}).trim();
writeFileSync(join(stateDir, 'instance.json'), JSON.stringify({maintenance:1,pid:process.pid, token, repo, worker:process.argv[1], snapshot, commit:manifest.commit, hostSha256:digest, port:Number(process.env.AURORA_PORT), dataDir:process.env.AURORA_DATA_DIR}), {mode:0o600});
const host=await (await import(pathToFileURL(entry).href)).runLocalHost('product');
// This IPC pipe exists only on a verified handoff. No message can specify work.
if(host&&process.send)process.once('message',message=>{
  if(message===token)host.recheckAfterUpdate();
});
if(host)observeUpdates(join(stateDir,'operation.lock'),token,repo,host);
// The updated worker is loaded even when an older launcher initiated this update.
// Existing-instance reopening belongs to launcher.mjs, so a new instance requests once.
console.log(JSON.stringify({event:'product_page',...await openProductPage({port:Number(process.env.AURORA_PORT),commit:manifest.commit})}));
