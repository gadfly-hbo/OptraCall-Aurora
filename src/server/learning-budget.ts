import {randomUUID} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';
import type {TokenParts} from '../shared/assistant.ts';

function positive(n:number){return Number.isSafeInteger(n)&&n>0;}
export function learningBudget(db:DatabaseSync,space:string,now=()=>new Date()){
 db.exec(`CREATE TABLE IF NOT EXISTS device(id INTEGER PRIMARY KEY CHECK(id=1),zone TEXT,cap INTEGER);
 CREATE TABLE IF NOT EXISTS calls(id TEXT PRIMARY KEY,space TEXT,month TEXT,at TEXT,reserved INTEGER,spent INTEGER,parts TEXT);
 CREATE INDEX IF NOT EXISTS calls_month ON calls(month,space);`);
 db.prepare('INSERT OR IGNORE INTO device VALUES(1,?,NULL)').run(Intl.DateTimeFormat().resolvedOptions().timeZone);
 const zone=String(db.prepare('SELECT zone FROM device').get()!.zone);
 const calendar=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit'});
 function totals(month:string,s:string|null){
  const row=db.prepare('SELECT count(*) calls,sum(spent) used,sum(reserved) held FROM calls WHERE month=? AND (? IS NULL OR space=?)').get(month,s,s)!;
  return {calls:Number(row.calls),used:Number(row.used),held:Number(row.held)};
 }
 let required=0,unbounded=false;
 function status(limit?:number){
  const month=calendar.format(now()),local=totals(month,space),device=totals(month,null);
  const cap=db.prepare('SELECT cap FROM device').get()!.cap as number|null;
  const available=Math.max(0,Math.min((limit??Infinity)-local.used-local.held,(cap??Infinity)-device.used-device.held));
  const latest=db.prepare('SELECT at,parts FROM calls WHERE space=? AND month=? AND spent IS NOT NULL ORDER BY rowid DESC LIMIT 1').get(space,month);
  const prior=db.prepare('SELECT sum(reserved) held FROM calls WHERE space=? AND month<>?').get(space,month)!;
  return {zone,month,required,unbounded,...local,device,cap,prior:Number(prior.held),available:Number.isFinite(available)?available:null,
   ...(latest?{last:JSON.parse(String(latest.parts)) as TokenParts,at:String(latest.at)}:{})};
 }
 function setCap(cap:number|null){
  if(cap!==null&&!positive(cap))throw Error('LIMIT');
  db.prepare('UPDATE device SET cap=? WHERE id=1').run(cap);
 }
 function reserve(bound:number|undefined,limit?:number){
  if(bound===undefined){
   unbounded=true;
   if(limit===undefined&&status().cap===null)return '';
   throw Error('UNBOUNDED');
  }
  unbounded=false;
  if(!positive(bound)||limit!==undefined&&!positive(limit))throw Error('BOUND');
  const id=randomUUID();
  db.exec('BEGIN IMMEDIATE');
  try{
   const s=status(limit);
   if(s.available!==null&&s.available<bound){required=bound;throw Error('BUDGET');}
   required=0;
   db.prepare('INSERT INTO calls VALUES(?,?,?,?,?,NULL,NULL)').run(id,space,s.month,now().toISOString(),bound);
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
  return id;
 }
 function settle(id:string,parts:TokenParts){
  const {input,output,cacheRead,cacheWrite}=parts;
  const count=input+output+cacheRead+cacheWrite;
  // Pi's four fields are disjoint. An absent receipt may be represented by all zeroes.
  if(!positive(count)||![input,output,cacheRead,cacheWrite].every(n=>Number.isSafeInteger(n)&&n>=0))return false;
  return !!db.prepare('UPDATE calls SET reserved=0,spent=?,parts=? WHERE space=? AND id=? AND spent IS NULL')
   .run(count,JSON.stringify({input,output,cacheRead,cacheWrite}),space,id).changes;
 }
 // Only for a local guard rejection before handing off to the provider.
 function cancel(id:string){db.prepare('DELETE FROM calls WHERE space=? AND id=? AND spent IS NULL').run(space,id);}
 return {status,reserve,settle,setCap,cancel};
}
