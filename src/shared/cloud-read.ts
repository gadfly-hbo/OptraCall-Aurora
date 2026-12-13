import {record,positive,uuid,instant,digest} from './cloud-knowledge.ts';

export interface ReadQuery{
 action:'search'|'resolve'|'read'|'relations';
 query?:string;body?:boolean;history?:boolean;semantic?:boolean;
 assetId?:string;publicationId?:string;version?:number;
 taskId?:string;handoffId?:string;cursor?:string;
}
export interface ReadRow{
 assetId:string;publicationId:string;version:number;name:string;scope:'metadata'|'excerpt'|'full';
 at:string;source:string;conditions:string;summary:string;watermark:string;index:'ready'|'pending'|'stale';
 text:string;start:number;end:number;length:number;terms:string[];matched:string;
}
export interface ReadPage{
 contract:'aurora.knowledge-read/1';workspaceId:string;subject:string|null;at:string;
 state:'ok'|'empty'|'denied'|'withdrawn'|'expired'|'missing'|'changed'|'partial'|'not_indexed'|'timeout'|'cancelled';
 total:number;indexed:number;available:number;rows:ReadRow[];next:string|null;
}
export function isQuery(q:unknown):q is ReadQuery{
 if(!record(q)||typeof q.action!=='string'||!['search','resolve','read','relations'].includes(q.action))return false;
 const fields=['action','taskId','handoffId'];
 if(('taskId'in q||'handoffId'in q)&&(!uuid(q.taskId)||!uuid(q.handoffId)))return false;
 if('cursor'in q&&(typeof q.cursor!=='string'||!/^\d{1,9}\.[0-9a-f]{64}$/u.test(q.cursor)))return false;
 if(q.action==='search'){
  fields.push('query','body','history','semantic','cursor');
  if(('query'in q&&(typeof q.query!=='string'||q.query.length>256))||
   ['body','history','semantic'].some(k=>k in q&&typeof q[k]!=='boolean')||q.semantic&&!(q.query as string|undefined)?.trim())return false;
 }else{
  if(!uuid(q.assetId))return false;
  fields.push('assetId');
  if(q.action!=='resolve'){
   fields.push('publicationId','version','cursor');
   if(!uuid(q.publicationId)||!positive(q.version))return false;
  }
 }
 return Object.keys(q).every(k=>fields.includes(k));
}
export function isPage(x:unknown):x is ReadPage{
 return record(x)&&x.contract==='aurora.knowledge-read/1'&&uuid(x.workspaceId)&&instant(x.at)&&
  (x.subject===null||typeof x.subject==='string')&&typeof x.state==='string'&&
  ['ok','empty','denied','withdrawn','expired','missing','changed','partial','not_indexed','timeout','cancelled'].includes(x.state)&&
  [x.total,x.available,x.indexed].every(n=>Number.isSafeInteger(n)&&Number(n)>=0)&&
  (x.next===null||typeof x.next==='string'&&/^\d{1,9}\.[0-9a-f]{64}$/u.test(x.next))&&
  Array.isArray(x.rows)&&x.rows.length<=10&&x.rows.every(r=>record(r)&&uuid(r.publicationId)&&uuid(r.assetId)&&
   positive(r.version)&&instant(r.at)&&digest(r.watermark)&&['full','metadata','excerpt'].includes(String(r.scope))&&
   ['ready','pending','stale'].includes(String(r.index))&&Array.isArray(r.terms)&&r.terms.every(t=>typeof t==='string')&&
   [r.text,r.name,r.source,r.conditions,r.summary,r.matched].every(t=>typeof t==='string')&&
   [r.start,r.end,r.length].every(n=>Number.isSafeInteger(n)&&Number(n)>=0));
}
