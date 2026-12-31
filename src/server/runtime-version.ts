import {sha256,validIdentity,type BuildIdentity} from './build-identity.ts';
import {localFile} from './link-channel.ts';
import type {Product,RuntimeVersion} from '../shared/runtime-version.ts';

// Only trusted Host composition supplies the current revision and digest, independently
// of the local copy. No release authority is configured for the development channel.
export type ReceiptAuthority={
 dir:string;
 head:(product:Product,target:string,commit:string)=>{revision:number;digest:string;artifact:string}|undefined;
};
export type Running={identity:BuildIdentity;manifest:string;changed?:()=>boolean;authority?:ReceiptAuthority};
const digest=(x:unknown)=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const positive=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0;
type Evidence=Pick<RuntimeVersion,'state'|'release'|'checked'|'source'>;

function evidence(run:Running,trust:ReceiptAuthority,now:number,record:Record<string,unknown>|undefined):Evidence{
 const {identity:i,manifest}=run;
 const pending={state:'pending'} as const;
 if(i.product==='workbuddy'&&i.platform!=='darwin')return pending;
 if(!i.target||i.reasons.length||!digest(manifest))return pending;
 if(!record)return pending;
 const head=trust.head(i.product,i.target,i.commit);
 if(!head||!positive(head.revision)||head.revision!==record.revision||
    head.digest!==sha256(JSON.stringify(record)))return pending;
 const {checked,expires,stage,rc}=record;
 if(record.source!=='gadfly-hbo/OptraCall-Aurora'||record.product!==i.product||
    record.target!==i.target||record.commit!==i.commit||record.platform!==i.platform||record.arch!==i.arch||
    record.artifact!==head.artifact||record.form!==(i.product==='aurora'?'source':'zip')||!digest(record.artifact)||
    !digest(record.manifest)||!digest(record.buildId)||!positive(rc)||!positive(checked)||checked>now||checked>8640000000000000||
    !positive(expires)||expires<=checked)return pending;
 if(stage==='withdrawn'||stage==='conflict'||stage==='offline')return {state:stage,checked};
 if(stage!=='stable'&&stage!=='preview')return pending;
 if(expires<=now)return {state:'expired',checked};
 if(record.buildId!==i.buildId||record.manifest!==manifest){
  if(i.product==='aurora'&&stage==='stable')return {state:'source',source:i.target,checked};
  return {state:'conflict',checked};
 }
 return {state:stage,checked,release:stage==='stable'?i.target:i.target+'-rc.'+rc};
}

// For the trusted verifier only. The digest and artifact come from its independent
// readback of the selected release, never from the submitted document or the UI.
export function retainReceipt(run:Running,trust:ReceiptAuthority,record:Record<string,unknown>,now=Date.now()){
 const {identity}=run;
 if(!validIdentity(identity,identity.product)||!['aurora','workbuddy'].includes(identity.product))throw Error('Invalid product');
 const result=evidence(run,trust,now,record);
 if(result.state==='pending'||(result.state==='conflict'&&record.stage!=='conflict'))throw Error('Unverified release');
 const file=localFile<Record<string,unknown>>(trust.dir,identity.product+'.json');
 file.save(record);
 return evidence(run,trust,now,file.read());
}

export function runtimeVersion(product:Product,run?:Running,now=Date.now()):RuntimeVersion{
 if(!run||!validIdentity(run.identity,product))return {product,state:'unknown'};
 const {version,buildId:id,platform,arch,dirty}=run.identity;
 const result:RuntimeVersion={product,build:{version,id,platform,arch,dirty},state:dirty?'dirty':'development'};
 if(run.authority&&!dirty){
  try{
   const record=localFile<Record<string,unknown>>(run.authority.dir,product+'.json').read();
   Object.assign(result,evidence(run,run.authority,now,record));
  }
  catch{result.state='pending'}
 }
 try{if(run.changed?.())result.replaced=true}catch{/* A missing or unreadable file does not prove replacement. */}
 return result;
}
