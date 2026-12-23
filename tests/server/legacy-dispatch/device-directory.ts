import {randomUUID} from 'node:crypto';
import type {Catalog,Resource} from '../../../src/shared/agent-mail-access.ts';
import {describe,type Source} from './agent-mail-resources.ts';
import {registerAccessSource} from './agent-mail-access.ts';
import {catalogFor,checkSource,current,rescan,stamp,share,shared,type Sharing} from './device-access.ts';
import {digest,ensure} from '../../../src/server/market-protocol.ts';

export type Directory={sources?:Source[];stale?:string[]};
export type DirectoryPeer=Sharing&{catalog?:Catalog;sync?:number;lastChange?:string};
export function directory(root:string,state:Directory,peers:()=>DirectoryPeer[],registered:()=>Source[],invalidate:(peer:DirectoryPeer,id:string)=>void,save:()=>void){
 const items=()=>[...state.sources??[],...registered()];
 function changed(x:Source){return !!state.stale?.includes(x.id);}
 function revoke(a:DirectoryPeer,id:string){
  if(!a.shared?.[id])return;
  a.lastChange=id;delete a.shared[id];a.version=(a.version??0)+1;save();invalidate(a,id);
 }
 function stale(x:Source){
  if(!changed(x))(state.stale??=[]).push(x.id);
  for(const a of peers())revoke(a,x.id);
  save();
 }
 function refresh(files=false){
  const all=items();
  for(const a of peers())for(const id of Object.keys(a.shared??{})){
   const x=all.find(x=>x.id===id);
   if(!x||!shared(a,x)){revoke(a,id);continue;}
   try{ensure(current(a,x));if(files)checkSource(x);}catch{stale(x);}
  }
 }
 function source(id:unknown){
  const item=items().find(x=>x.id===id);ensure(item?.enabled);return item;
 }
 async function command(a:DirectoryPeer,x:Record<string,unknown>){
  if(x.action==='addSource'){
   ensure((state.sources?.length??0)<24&&!items().some(i=>i.label===x.label));
   const row=await registerAccessSource(root,x);
   ensure(peers().includes(a));(state.sources??=[]).push(row);save();return;
  }
  const item=source(x.selection);
  ensure(x.revision===item.revision);
  if(x.action==='removeSource'){
   ensure(x.confirmed===true&&state.sources&&state.sources.includes(item));
   for(const p of peers())revoke(p,item.id);
   state.sources.splice(state.sources.indexOf(item),1);
   state.stale=state.stale?.filter(id=>id!==item.id)??[];save();return;
  }
  if(x.action==='share'){
   ensure(typeof x.allow==='boolean'&&(a.version??0)===x.serial);
   if(!x.allow){revoke(a,item.id);return;}
   try{checkSource(item);}catch{stale(item);throw Error('输入有变化，请先核对新副本。');}
   ensure(!changed(item));share(a,item,true);a.lastChange=item.id;save();return;
  }
  if(x.action==='inspectSource'){
   try{checkSource(item);}catch{stale(item);}
   return;
  }
  if(x.action==='renewSource'){
   ensure(changed(item)&&x.confirmed===true);
   const renewed=rescan(item);
   ensure(snapshot(renewed)===x.snapshot);
   // Old mail references retain their registration and never follow this replacement.
   const local=state.sources??=[];
   const i=local.indexOf(item);
   if(i<0){
    ensure(local.length<24);renewed.id=randomUUID();
    renewed.label=renewed.label.slice(0,28)+' · 新副本';local.push(renewed);
   }else{local[i]=renewed;state.stale=state.stale?.filter(id=>id!==item.id)??[];}
   share(a,renewed,true);a.lastChange=renewed.id;save();return;
  }
  throw Error('请核对资源操作。');
 }
 function snapshot(x:Source){return digest(JSON.stringify([x.identity,x.files,stamp(x)]));}
 function diff(x:Source){
  const next=rescan(x);
  const before=new Map(x.files.map(f=>[f.name,f.hash])),after=new Map(next.files.map(f=>[f.name,f.hash]));
  const changes=[...new Set([...before.keys(),...after.keys()])].filter(n=>before.get(n)!==after.get(n))
   .map(n=>(!before.has(n)?'新增 ':!after.has(n)?'删除 ':'替换 ')+n);
  return {snapshot:snapshot(next),changes:changes.length?changes:['目录身份或版本发生变化']};
 }
 function local(){
  return items().filter(x=>x.enabled).map(x=>({...describe(x),count:x.files.length,own:!!state.sources?.includes(x),changed:changed(x)}));
 }
 function update(a:DirectoryPeer,known:unknown){
  refresh();
  if(known===(a.version??0)){a.sync=known;return {current:true};}
  const catalog=catalogFor(a,items());
  if(a.lastChange&&known===catalog.serial-1){
   return {delta:{...catalog,id:a.lastChange,resources:catalog.resources.filter(x=>x.id===a.lastChange)}};
  }
  return {catalog};
 }
 return {items,refresh,local,command,update,inspect:(id:unknown)=>diff(source(id))};
}
export function reconcile(a:DirectoryPeer,reply:{catalog?:unknown;current?:unknown;agents?:unknown;delta?:unknown}){
 if(reply.delta){
  const d=reply.delta as Catalog&{id:string};
  ensure(a.catalog&&d.serial===a.catalog.serial+1&&Array.isArray(d.resources)&&d.resources.length<=1&&d.resources.every(r=>r.id===d.id));
  const resources=[...a.catalog.resources.filter(x=>x.id!==d.id),...d.resources];
  ensure(resources.length<=24);a.catalog={at:d.at,tools:d.tools,serial:d.serial,resources};return;
 }
 if(reply.catalog){
  const c=reply.catalog as Catalog;
  ensure(Number.isSafeInteger(c.serial)&&c.serial>=(a.catalog?.serial??0)&&Array.isArray(c.resources)&&c.resources.length<=24);
  const prev=a.catalog;
  a.catalog={...c,resources:c.resources.map((r:Resource)=>{
   const old=prev?.resources.find(x=>x.id===r.id&&x.revision===r.revision);
   return old?.project?{...r,project:old.project}:r;
  })};
 }else if(reply.current===true&&a.catalog){a.catalog.at=Date.now();a.catalog.tools=a.agents;}
 else delete a.catalog;
}

// Hold at most one authenticated idle heartbeat per peer. Only a wake-up
// crosses this boundary. Recheck the current peer before returning any data.
export function directorySignals(){
 const requests=new Map<DirectoryPeer,{serial:number;finish:(changed:boolean)=>void}>();
 function wait(a:DirectoryPeer){
  requests.get(a)?.finish(false);
  return new Promise<boolean>(resolve=>{
   const timer=setTimeout(()=>finish(false),26000);
   function finish(changed:boolean){clearTimeout(timer);requests.delete(a);resolve(changed);}
   requests.set(a,{serial:a.version??0,finish});
  });
 }
 function changed(peers:DirectoryPeer[]){
  for(const [a,x] of requests){
   if(!peers.includes(a))x.finish(false);
   else if((a.version??0)!==x.serial)x.finish(true);
  }
 }
 return {wait,changed,close(){for(const x of requests.values())x.finish(false);}};
}
