import {createHmac,randomUUID} from 'node:crypto';
import {lstatSync,readdirSync} from 'node:fs';
import {digest} from '../../../src/server/market-protocol.ts';
import {join} from 'node:path';
import {describe,selectedPath,readSource,type Source} from './agent-mail-resources.ts';
import type {Access,Catalog,Resource} from '../../../src/shared/agent-mail-access.ts';
import type {Agent} from '../../../src/shared/devices.ts';
import {validateAccess} from './agent-mail-access.ts';
import {ensure,uuid} from '../../../src/server/market-protocol.ts';

export type Sharing={key:string;agents:Agent[];rights?:{machine:string;accounts:Partial<Record<Agent,string>>};version?:number;shared?:Record<string,{revision:string;epoch:string;stamp?:string}>;seals?:Partial<Record<Agent,string>>};
export function share(a:Sharing,x:Source,yes:boolean){
 const map=a.shared??={};
 if(yes){
  ensure(x.enabled&&!map[x.id]&&Object.keys(map).length<24);
  map[x.id]={revision:x.revision,epoch:randomUUID(),stamp:stamp(x)};
 }else delete map[x.id];
 a.version=(a.version??0)+1;
}
// Inspect metadata only at heartbeat. Full byte verification is required on use.
export function stamp(x:Source){
 if(!x.files.length)return '';
 const names=x.kind==='folder'?readdirSync(x.location).filter(n=>n!=='.DS_Store'):x.files.map(f=>f.name);
 ensure(names.length===x.files.length);
 return digest(JSON.stringify(names.map(n=>{
  const st=lstatSync(join(x.location,n),{bigint:true});
  ensure(st.isFile()&&st.nlink===1n);
  return [n,String(st.dev),String(st.ino),String(st.ctimeNs),String(st.size)];
 })));
}
export function current(a:Sharing,x:Source){
 const expected=a.shared?.[x.id]?.stamp;
 return expected===undefined||stamp(x)===expected;
}
export function shared(a:Sharing,x:Source){return x.enabled&&a.shared?.[x.id]?.revision===x.revision;}
export function catalogFor(a:Sharing,items:Source[],detail?:string):Catalog{
 const resources:Resource[]=items.filter(x=>shared(a,x)).map(x=>{
  const {project,...item}=describe(x);
  return {...item,...(project&&detail===item.id?{project}:{}),count:x.files.length};
 });
 return {serial:a.version??0,tools:a.agents,at:Date.now(),resources};
}
export function rescan(x:Source){
 const single=['file','privateData','dataset'].includes(x.kind);
 return selectedPath({...x,revision:randomUUID(),files:[]},single?join(x.location,x.files[0]!.name):x.location);
}
export function checkSource(x:Source){
 if(!['folder','output','file','dataset','privateData'].includes(x.kind))return;
 const data=rescan(x);
 ensure(data.identity===x.identity&&JSON.stringify(data.files)===JSON.stringify(x.files));
}

export type Permit={choice:Access;tool:Agent;peer:string;job:string;until:number;items:Record<string,string>;proof:string};
function sign(a:Sharing,value:Omit<Permit,'proof'>){
 const seal=a.seals?.[value.tool];ensure(seal);
 const context=a.rights?[a.rights.machine,a.rights.accounts[value.tool]]:[];
 return createHmac('sha256',seal).update(JSON.stringify([context,value])).digest('hex');
}
export function authorize(a:Sharing,items:Source[],choice:Access,tool:Agent,job:string=randomUUID()){
 const selected=items.filter(x=>choice.resources.includes(x.id));
 ensure(uuid(job)&&selected.some(x=>x.kind!=='output'));
 const c=catalogFor(a,items,selected.find(x=>x.project)?.id);
 validateAccess(c,choice,tool);
 for(const x of selected){ensure(current(a,x));checkSource(x);}
 if(choice.compute){
  const input=selected.find(x=>x.files.length);ensure(input);
  const names=input.files.map(f=>f.name.normalize('NFC').toLowerCase());
  if(new Set(names).size!==names.length||names.some(n=>!n.endsWith('.csv'))||
   names.reduce((n,_,i)=>n+Buffer.byteLength(readSource(input,i)),0)>400000)
   throw Error('隔离计算需要不重名的 CSV 输入，合计最多 400000 字节。');
 }
 (a.seals??={})[tool]??=randomUUID();
 const grant={choice,tool,peer:a.key,job,until:Date.now()+90000,items:Object.fromEntries(selected.map(x=>[x.id,a.shared![x.id]!.epoch]))};
 return {...grant,proof:sign(a,grant)};
}
export function validateProof(a:Sharing,g:Permit,tool:Agent){
 const {proof,...payload}=g;
 ensure(g.peer===a.key&&tool===g.tool&&a.agents.includes(tool)&&sign(a,payload)===proof);
}
export function resolveScope(a:Sharing,items:Source[],g:Permit,tool:Agent){
 validateProof(a,g,tool);
 const choice=g.choice,initial=items.filter(x=>choice.resources.includes(x.id));
 ensure(initial.length===choice.resources.length);
 for(const x of initial){
  ensure(shared(a,x)&&current(a,x)&&a.shared![x.id]!.epoch===g.items[x.id]);
  checkSource(x);
 }
 const search=initial.some(x=>['mdn','wiki','web'].includes(x.kind));
 const extra=choice.compute||choice.development?[]:items.filter(x=>shared(a,x)&&!initial.includes(x)&&
   (search?x.kind==='web'||!!choice.query&&['mdn','wiki'].includes(x.kind):['file','folder'].includes(x.kind)));
 return {choice,initial,extra};
}
