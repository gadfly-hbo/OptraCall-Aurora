import assert from 'node:assert/strict';
import {delivery,inspect} from './delivery.mjs';
import {DatabaseSync} from 'node:sqlite';
import {digest,review,text} from './review.mjs';

const hash=/^[a-f0-9]{64}$/;
export function candidate(source,artifacts,ci,report){
 const packet=review(source,report);
 const {product,target,commit}=source;
 assert(ci.commit===commit && [ci.id,ci.attempt,ci.workflow].every(n=>Number.isSafeInteger(n)&&n>0),'Missing CI');
 const platforms=new Set();
 for(const {identity,form,sha256} of artifacts){
  assert(['product','target','commit','tree','sequence','lockSha256'].every(k=>identity[k]===source[k]),'Build mismatch');
  assert.equal(form,product==='aurora'?'source':'zip');
  assert.match(sha256,hash);
  assert.match(identity.buildId,hash);
  const platform=text(identity.platform)+'-'+text(identity.arch);
  assert(/^[a-z0-9]+-[a-z0-9]+$/.test(platform) && !platforms.has(platform),'Invalid platform set');
  platforms.add(platform);
 }
 assert(artifacts.length,'No artifacts');
 const sorted=artifacts.toSorted((a,b)=>digest(a)<digest(b)?-1:1);
 return {source,artifacts:sorted,ci,packet,key:digest({product,target,commit,artifacts:sorted})};
}

// Private single-authority journal. Host callbacks are trusted code supplied by the
// operator, never selected by a candidate, command line argument or environment flag.
export function desk(path,host){
 const db=new DatabaseSync(path);
 db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS events(line TEXT, rev INTEGER, data TEXT, PRIMARY KEY(line,rev))');
 function history(line){
  return db.prepare('SELECT data FROM events WHERE line=? ORDER BY rev').all(line).map(row=>JSON.parse(row.data));
 }
 function transaction(fn){
  db.exec('BEGIN IMMEDIATE');
  try{
   const result=fn();
   db.exec('COMMIT');
   return result;
  }catch(error){
   db.exec('ROLLBACK');
   throw error;
  }
 }
 function grant(kind,input){
  const hash=digest(input);
  const proof=host.decision(kind,hash);
  assert(proof?.kind===kind && proof.hash===hash && proof.operator===text(host.operator),'Permission denied: '+kind);
  text(proof.ref);
  return proof;
 }
 function append(line,event){
  const rev=history(line).length+1;
  db.prepare('INSERT INTO events VALUES (?,?,?)').run(line,rev,JSON.stringify({...event,rev,at:new Date().toISOString()}));
 }
 function check(object){
  // The host must independently rebuild the snapshot from fixed trusted sources,
  // including fresh CI, public/private occupancy, reviewed scope and actual bytes.
  assert.deepEqual(host.verify(object.key),object,'Candidate changed or evidence missing');
 }
 function register(request){
  return transaction(()=>{
   const {line,expected,id,candidate:object}=request;
   const {source,artifacts,ci,packet}=object;
   assert.deepEqual(candidate(source,artifacts,ci,packet.private.report),object);
   assert.equal(line,source.product+'/'+source.target);
   const events=history(line);
   const prior=events.find(e=>e.kind==='register' && e.id===text(id));
   if(prior){
    assert.equal(prior.input,digest(request),'Operation changed');
    return prior.rc;
   }
   assert.equal(expected,events.length,'Read current revision');
   const proof=grant('register',request);
   check(object);
   const occupied=host.inventory(line);
   assert(occupied.complete===true && occupied.stable===false && Number.isSafeInteger(occupied.highest) &&
    occupied.highest>=0 && occupied.highest<Number.MAX_SAFE_INTEGER,'Unknown or closed line');
   assert(!events.some(e=>e.plan?.stage==='stable'),'Formal number reserved');
   const entries=events.filter(e=>e.kind==='register');
   assert(!entries.some(e=>e.object.key===object.key),'Already registered');
   const rc=Math.max(occupied.highest,entries.at(-1)?.rc??0)+1;
   assert(Number.isSafeInteger(rc) && request.rc===rc,'Proposed number changed');
   append(line,{kind:'register',id:text(id),input:digest(request),proof,rc,object});
   return rc;
  });
 }
 function current(line,rc){
  const events=history(line).filter(e=>e.rc===rc);
  const entry=events.find(e=>e.kind==='register');
  assert(entry,'Unknown candidate');
  const stopped=events.find(e=>['reject','withdraw'].includes(e.kind));
  return {events,object:entry.object,stopped,accepted:events.find(e=>e.kind==='accept')};
 }
 function decide(input){
  return transaction(()=>{
   const {line,rc,key,kind,reason}=input;
   assert(['accept','reject','withdraw','correction'].includes(kind));
   const {events,object,stopped,accepted}=current(line,rc);
   assert.equal(object.key,key);
   text(reason);
   if(events.some(e=>e.input===digest(input)))return;
   assert(!stopped,'Closed candidate');
   if(kind==='accept')assert(!accepted,'Already accepted');
   if(kind==='reject')assert(!events.some(e=>e.plan),'Withdraw issued candidate');
   if(kind==='correction')text(input.noImpact);
   const proof=grant(kind,input);
   append(line,{kind,rc,proof,input:digest(input),decision:input});
  });
 }
 function plan(request){
  const {object,stopped}=current(request.line,request.rc);
  assert(!stopped,'Closed candidate');
  return delivery(host,object,request);
 }
 function readback(request){
  const {events,stopped}=current(request.line,request.rc);
  const intent=events.find(e=>e.kind==='intent' && e.plan.stage===request.stage);
  assert(intent,'No recorded delivery');
  assert(intent.plan.channel===request.channel && intent.plan.audience===request.audience &&
   intent.plan.destination===host.destination,'Wrong readback scope');
  const result=inspect(host,intent.plan);
  const verified=result.state==='verified' && intent.plan.stage==='stable';
  let eligible=false;
  if(!stopped && verified){
   try{inventory(intent.plan,result);eligible=true;}
   catch{result.state='unknown';}
  }
  return {...result,recommended:eligible,
   stopped:stopped?.kind};
 }
 function permit(request,approved){
  const {line,rc}=request;
  const {object,accepted}=current(line,rc);
  assert(accepted,'Product acceptance required');
  assert.deepEqual(grant('accept',accepted.decision),accepted.proof,'Acceptance changed');
  assert.deepEqual(plan(request),approved,'Plan changed');
  if(request.stage==='stable'){
   const preview=current(line,rc).events.find(e=>e.kind==='intent' && e.plan.stage==='preview');
   if(preview)assert(inspect(host,preview.plan).state==='verified','Unverified preview');
  }
  const proof=grant('deliver',approved);
  check(object);
  return proof;
 }
 function inventory(plan,result){
  const occupied=host.inventory(plan.line);
  assert(occupied.complete===true && Number.isSafeInteger(occupied.highest) &&
   occupied.highest>=0 && occupied.highest<=plan.rc,'Incomplete or changed inventory');
  // Only our own independently identified, still present operation may continue.
  assert(occupied.stable===false || (plan.stage==='stable' && occupied.stable===true &&
   occupied.stableOperation===digest(plan) && result.done.length>0),'Formal number occupied or unknown');
 }
 function execute(request,approved){
  const {line,rc,stage}=request;
  const operation=digest(approved);
  // Commit the exact intent before any external write.
  transaction(()=>{
   const proof=permit(request,approved);
   const intents=history(line).filter(e=>e.kind==='intent');
   const previous=intents.find(e=>e.plan.stage===stage && (stage==='stable'||e.rc===rc));
   if(previous){
    assert.deepEqual(previous.plan,approved,'Conflicting number or destination');
    assert.deepEqual(previous.proof,proof,'Authorization changed');
    return;
   }
   assert(!intents.some(e=>e.plan.stage==='stable'),'Target closed');
   const result=inspect(host,approved);
   assert(result.state==='absent','Destination occupied or unknown');
   inventory(approved,result);
   append(line,{kind:'intent',rc,plan:approved,proof});
  });
  // Serialize one create-only step at a time. Persist its readback before
  // attempting the next one, including when the transport lost the response.
  function advance(){
   const proof=permit(request,approved);
   const events=history(line);
   const prior=events.find(e=>e.kind==='intent' && e.rc===rc && e.plan.stage===stage);
   assert.deepEqual(prior.proof,proof);
   let result=inspect(host,approved);
   const record=()=>{
    append(line,{kind:'receipt',rc,operation,result});
    return result;
   };
   if(result.unknown.length || result.conflict.length)return record();
   inventory(approved,result);
   for(const e of events){
    if(e.operation===operation)
     assert(e.result.done.every(i=>result.done.includes(i)),'Previously confirmed object disappeared');
   }
   if(!result.missing.length)return record();
   const index=result.missing[0],step=approved.steps[index];
   // Assets may be present in any order. A draft without its tag, or a
   // published object without all its predecessors, demands investigation.
   assert(result.done.every(i=>i<index || (step.kind==='asset' && approved.steps[i].kind==='asset')),
    'Unexpected remote order');
   try{
    host.create(step,approved);
   }catch{
    result=inspect(host,approved);
    result.interrupted=index;
    return record();
   }
   result=inspect(host,approved);
   record();
   return result.state==='partial' && result.done.includes(index)?null:result;
  }
  for(let count=0;count<=approved.steps.length;count++){
   const result=transaction(advance);
   if(result)return result;
  }
  throw Error('No stable readback');
 }
 return {register,history,decide,plan,execute,readback,close:()=>db.close()};
}
