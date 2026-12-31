import {createHash} from 'node:crypto';
import {lstatSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

export const sha256=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
const contracts=['manifest.schema.json','semantics.schema.json','compatibility.json']
 .map(name=>'contracts/knowledge-delivery/0.1.0/'+name);
export const hostInputs=[...contracts,'scripts/semantica/worker.py'];
export const buddyAssets=['setup.html','setup.js','desk.css','panel.html'].map(f=>'dist/workbuddy/'+f)
 .concat(contracts,contracts.map(f=>'dist/'+f));

export function fileHash(path:string){
 const stat=lstatSync(path);
 if(!stat.isFile()||stat.nlink!==1||!stat.size)throw Error('Invalid build file '+path);
 return sha256(readFileSync(path));
}
export function inventory(dir:string,paths:string[]){
 return Object.fromEntries(paths.map(f=>[f,fileHash(join(dir,f))]));
}

declare const __AURORA_BUDDY_ASSETS__:Record<string,string>;
// Only the personal bundle defines these hashes. Check the bytes returned on each read.
export function buddyResource(name:string){
 const bytes=readFileSync(new URL('../workbuddy/'+name,import.meta.url));
 if(typeof __AURORA_BUDDY_ASSETS__!=='undefined'&&sha256(bytes)!==__AURORA_BUDDY_ASSETS__['dist/workbuddy/'+name])
  throw Error('PACKAGE_INVALID');
 return bytes;
}

// The deterministic build key describes the inputs, not proof of identical output or release.
export type BuildIdentity={
 format:1; product:'aurora'|'workbuddy'; target:string|null; version:string;
 commit:string; tree:string; dirty:boolean; sequence:number|null; source:'main-first-parent'|'development';
 reasons:string[]; lockSha256:string; node:string; esbuild:string; platform:string; arch:string;
 buildId:string;
};
export function buildKey(fields:Omit<BuildIdentity,'buildId'>){
 return sha256(JSON.stringify(fields,Object.keys(fields).sort()));
}
const reasonCodes=new Set(['dirty','status-unavailable','branch','untrusted-origin','main-unavailable',
 'untrusted-event','shallow','history-unverified','off-main','target-unset']);
export function validIdentity(value:BuildIdentity,product:BuildIdentity['product']){
 if(!value||value.format!==1||value.product!==product)return false;
 const {buildId,...fields}=value;
 const {target,commit,tree,dirty,sequence,source,reasons,version,node,esbuild,platform,arch,lockSha256}=fields;
 const semver=(s:string)=>typeof s==='string'&&/^(0|[1-9]\d*)(\.(0|[1-9]\d*)){2}$/.test(s);
 const git=(s:string)=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
 if(Object.keys(fields).length!==15||!git(commit)||!git(tree)||typeof dirty!=='boolean'||
    !(target===null||semver(target))||!Array.isArray(reasons)||
    !reasons.every(r=>reasonCodes.has(r))||new Set(reasons).size!==reasons.length||
    (sequence!==null&&(!Number.isSafeInteger(sequence)||sequence<1||dirty))||
    source!==(sequence===null?'development':'main-first-parent')||
    (reasons.length===0)!==(target!==null&&sequence!==null)||
    reasons.includes('target-unset')!==(target===null)||reasons.includes('dirty')!==dirty||
    platform!==process.platform||arch!==process.arch||typeof node!=='string'||!node.startsWith('v')||
    !semver(node.slice(1))||!semver(esbuild)||typeof lockSha256!=='string'||!/^[a-f0-9]{64}$/.test(lockSha256))return false;
 const expected=reasons.length?'开发构建 · '+commit.slice(0,7):target+'-dev.'+sequence+'+g'+commit.slice(0,7);
 return version===expected&&buildId===buildKey(fields);
}

// Bind the entry to the other required bytes. Hash the entry itself only after bundling.
export function binding(id:string,files:Record<string,string>){
 return sha256(JSON.stringify([id,Object.keys(files).sort().map(name=>[name,files[name]])]));
}
export function banner(seal:string){return '// Aurora build '+seal+'\n';}
