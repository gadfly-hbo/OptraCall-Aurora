import {readFileSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {banner,binding,fileHash,hostInputs,inventory,validIdentity,type BuildIdentity} from './build-identity.ts';

const web=['index.html','app.js','app.css'];
const cloud='cloud/main.mjs',host='server/main.mjs';

export function buildAssets(dist:string){
 const client=inventory(join(dist,'client'),web);
 const cloudSha256=fileHash(join(dist,cloud));
 const inputs=inventory(join(dist,'..'),hostInputs);
 return {client,cloudSha256,inputs};
}
export function sealAssets(identity:BuildIdentity,assets:ReturnType<typeof buildAssets>){
 return binding(identity.buildId,{...assets.inputs,...assets.client,[cloud]:assets.cloudSha256});
}

type Manifest=ReturnType<typeof buildAssets>&{
 identity:BuildIdentity;commit:string;dirty:boolean;hostSha256:string;
};

// Fixed paths, never a list supplied by the build. Called before opening a workspace.
export function verifyStandalone(dist:string,manifest:Manifest,loadedSeal?:string){
 const {identity}=manifest;
 if(!validIdentity(identity,'aurora')||manifest.commit!==identity.commit||manifest.dirty!==identity.dirty)
  throw Error('Missing or mismatched aurora identity');
 const actual=buildAssets(dist);
 function match(file:string,actual:string,expected:string){
  if(actual!==expected)throw Error('Mismatched '+file);
 }
 for(const name of hostInputs)match(name,actual.inputs[name]!,manifest.inputs?.[name]!);
 const seal=sealAssets(identity,actual);
 const hostSha256=fileHash(join(dist,host));
 const files=[host,cloud,...web.map(f=>'client/'+f)].map(file=>{
  const name=file.slice(7);
  const sha256=file===host?hostSha256:file===cloud?actual.cloudSha256:actual.client[name]!;
  match(file,sha256,file===host?manifest.hostSha256:file===cloud?manifest.cloudSha256:manifest.client?.[name]!);
  return {file,bytes:statSync(join(dist,file)).size,sha256};
 });
 const bytes=readFileSync(join(dist,host));
 if(!bytes.subarray(0,banner(seal).length).equals(Buffer.from(banner(seal)))||
    (loadedSeal!==undefined&&seal!==loadedSeal))throw Error('Mismatched aurora entry or assets');
 return files;
}
