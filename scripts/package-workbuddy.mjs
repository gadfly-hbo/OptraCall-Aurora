import {chmodSync,copyFileSync,existsSync,mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {buildWorkBuddy} from './build-workbuddy.mjs';
import {SCHEMA_VERSION} from '../src/server/root-schema.ts';

export async function buildPackage(dir,runtime=process.execPath,personal=true){
 mkdirSync(dir,{mode:0o700});
 const inputs=await buildWorkBuddy(dir,personal);
 const skill=join(dir,'dist/skills',personal?'aurora-decisions':'aurora-workbuddy');
 mkdirSync(skill,{recursive:true});
 copyFileSync(personal?'src/workbuddy/decision-SKILL.md':'src/workbuddy/SKILL.md',join(skill,'SKILL.md'));
 const node=join(dir,'node');
 copyFileSync(runtime,node);
 chmodSync(node,0o755);
 const license=join(dirname(runtime),'../LICENSE');
 copyFileSync(license,join(dir,'Node-LICENSE'));
 writeFileSync(join(dir,'Aurora.command'),`#!/bin/sh
set -eu
cd "$(dirname "$0")"
unset NODE_OPTIONS NODE_PATH
exec ./node --no-warnings ./dist/server/workbuddy.mjs --setup
`,{mode:0o755});
 const files={};
 function visit(relative){
  for(const f of readdirSync(join(dir,relative),{withFileTypes:true})){
   const path=join(relative,f.name);
   if(f.isDirectory())visit(path);
   else files[path]=createHash('sha256').update(readFileSync(join(dir,path))).digest('hex');
  }
 }
 visit('');
 writeFileSync(join(dir,'package.json'),JSON.stringify({name:'aurora-workbuddy',type:'module',format:personal?2:1,schema:SCHEMA_VERSION,
  platform:process.platform,arch:process.arch,runtime:execFileSync(runtime,['--version'],{encoding:'utf8',timeout:12000}).trim(),files},null,2));
 return inputs;
}

if(import.meta.main){
 if(process.platform!=='darwin')throw Error('The Finder package requires macOS.');
 const dir=resolve(process.argv[2]??'dist/Aurora for WorkBuddy');
 if(existsSync(dir+'.zip'))throw Error('Choose an unused destination');
 const deps=execFileSync('/usr/bin/otool',['-L',process.execPath],{encoding:'utf8'});
 if(deps.trimEnd().split('\n').slice(1).some(s=>!/^\s+\/(System|usr\/lib)\//.test(s)))throw Error('Use a self-contained Node distribution.');
 await buildPackage(dir);
 execFileSync('/usr/bin/ditto',['-c','-k','--keepParent',dir,dir+'.zip']);
 console.log(dir+'.zip');
}
