import {ensure,digest} from '../../../src/server/market-protocol.ts';
import type {Approval,Development,Phase,Project} from '../../../src/shared/agent-mail-development.ts';

export function projectPaths(paths:string[]){
 ensure(Array.isArray(paths)&&paths.length<=16&&new Set(paths).size===paths.length);
 for(const path of paths){
  ensure(typeof path==='string'&&path.length<=160&&/^(src|tests)\/(?:[a-z_][a-z_0-9]*\/)*[a-z_][a-z_0-9]*\.py$/.test(path)&&
   !/[\r\n]|secret|credentials?|password|token|private_key|sitecustomize|usercustomize/.test(path));
 }
 return paths;
}
export type Files=Record<string,string>;
export function safeText(s:unknown):asserts s is string{
 ensure(typeof s==='string'&&Buffer.byteLength(s)<=20000&&!/[\0\p{Cs}]|version https:\/\/git-lfs|-----BEGIN [^\n]*PRIVATE KEY-----/u.test(s));
}
export function candidateFiles(p:Project,base:Files,changes:unknown){
 ensure(changes&&typeof changes==='object'&&!Array.isArray(changes));
 const files={...base};
 for(const [path,text] of Object.entries(changes)){
  ensure(p.write.includes(path)&&Object.hasOwn(base,path));
  safeText(text);files[path]=text;
 }
 ensure(Buffer.byteLength(JSON.stringify(files))<80000);
 return files;
}
export const manifest=(files:Files)=>Object.keys(files).sort().map(path=>[path,digest(files[path]!)]);
export function assertReview(a:Approval,proof:string,tool:string,native:boolean){
 const text=(v:unknown)=>typeof v==='string'&&v.trim().length>=3&&v.length<=300&&!/\p{C}/u.test(v);
 ensure(a&&a.confirmed===true&&a.proof===proof&&text(a.reviewer)&&a.reviewer.trim().toLowerCase()!==tool&&text(a.evidence)&&
  (a.ui==='not-applicable'||text(a.ui)&&a.ui.startsWith('confirmed:')&&a.ui.length>12)&&(!native||text(a.native)));
}
export function publicationStep(d:Development,state:Phase,ci:boolean){
 switch(state){
  case 'prepared':return 'review';
  case 'reviewed':return d.commit?'commit':'deliver';
  case 'committed':return d.push?'push':'deliver';
  case 'push?':return 'verifyPush';
  case 'pushed':return !d.pr?'deliver':ci?'pr':'wait';
  case 'pr?':return 'verifyPR';
  case 'opened':return 'deliver';
  case 'delivery?':return 'verifyDelivery';
  case 'done':return 'done';
 }
}

export const progressUnconfirmed=' 配对进展未确认，工程操作以本机记录为准。';
export function projectChanged(before:Phase,previous:string,after:Phase,message:string){
 return before!==after||previous!==message&&previous!==message+progressUnconfirmed;
}

export async function reconcilePublication(phase:'push?'|'pr?',commit:string,lookup:()=>Promise<string>){
 const actual=await lookup();
 if(phase==='pr?')return actual?'opened':'pushed';
 if(!actual)return 'committed';
 ensure(actual===commit);
 return 'pushed';
}
