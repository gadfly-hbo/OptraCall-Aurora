import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,appendFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';

test('PL01 standalone install, signed files and refusal after tampering',t=>{
 const root=mkdtempSync(join(tmpdir(),'aurora-addon-')),dir=join(root,'package');
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const build=spawnSync(process.execPath,['scripts/package-receiver.mjs',dir,'--host-runtime'],{encoding:'utf8'});
 assert.equal(build.status,0,build.stderr);
 const verify=()=>spawnSync(process.execPath,[join(dir,'start.mjs'),build.stdout.trim(),'--verify'],{encoding:'utf8'});
 assert.equal(verify().status,0);
 assert(!existsSync(join(dir,'node_modules')));
 appendFileSync(join(dir,'skills/aurora-task-receiver/SKILL.md'),'changed');
 assert.notEqual(verify().status,0);
});
