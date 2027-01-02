import type {DeliverySummary} from '../shared/delivery-contracts.ts';
import {independentPlans} from './gsa-single.ts';
import {dutyLog} from './gsa-duty.ts';
import {mailSignals} from './mail-receipts.ts';
import {restrictedMethod} from './knowledge-impact.ts';
import {readPolicy} from './assistant-policy.ts';
import type {RootCommands} from './root-commands.ts';
import type {TaskRoot,LocalActor} from '../shared/root-contracts.ts';
import type {WorkspaceInfo} from '../shared/contracts.ts';
import type {MailDirectory,MailThread} from '../shared/mail-contracts.ts';
import type {DatabaseSync} from 'node:sqlite';

/** Read projection only: no new ledger, receipts, original bytes or external operations. */
export function readMailbox(c:Pick<RootCommands,'briefs'|'acceptance'|'tasks'|'deliveries'|'collaboration'|'workspaceHub'|'selfCompletions'>&{list(kind:'task',space:string):TaskRoot[];fail(code:'STORAGE_UNKNOWN'):never},workspace:WorkspaceInfo,actor:LocalActor,db:DatabaseSync):MailDirectory {
 const own=!db.isTransaction;if(own)db.exec('BEGIN');try{
 const hub=c.workspaceHub(workspace.id);
 let signals:ReturnType<typeof mailSignals>|undefined;
 try{signals=mailSignals(db,workspace.id,actor.id)}catch{/* Missing receipts must not imply no outstanding mail. */}
 const planned=new Map<string,{caseId:string|null;key:string;self:boolean}>();
 let duties:ReturnType<typeof dutyLog>|undefined;
 if(Number(db.prepare('PRAGMA user_version').get()?.user_version)>=38){
  for(const i of db.prepare(`SELECT i.*,d.case_id FROM gsa_intents i JOIN gsa_decisions d ON i.decision_id=d.id
    WHERE d.workspace_id=? AND d.actor_id=?`).iterate(workspace.id,actor.id)){
   planned.set(String(i.task_id),{key:[i.action,i.decision_id,i.node_id].join(':'),caseId:String(i.case_id),self:i.action==='self'});
  }
  for(const [task,key] of independentPlans(db,workspace.id,actor.id))planned.set(task,{key,caseId:null,self:true});
  if(planned.size)duties=dutyLog(db,workspace.id,actor.id);
 }
 const threads:MailThread[]=c.list('task',workspace.id).map(item=>{
  const items=hub.attention.filter(i=>i.taskId===item.id),attention:NonNullable<MailThread['attention']>={state:hub.incomplete.some(i=>i.scope!=='activity'&&(i.objectId===null||i.objectId===item.id))?'partial':'ready',allIds:items.map(i=>i.id),mineIds:items.filter(i=>i.mine).map(i=>i.id)};
  const task=c.tasks.detail(workspace.id,item.id);let rows:DeliverySummary[]=[];let deliveries:MailThread['deliveries'],acceptance:MailThread['acceptance'];try{rows=c.deliveries.list(workspace.id,item.id).deliveries;deliveries={state:'ready',count:rows.length};acceptance=rows.some(d=>d.review===undefined)?{state:'unavailable',reviewed:null,gaps:null}:{state:'ready',reviewed:rows.filter(d=>d.review).length,gaps:rows.reduce((n,d)=>n+(d.review?.gapCount??0),0)};}catch{deliveries={state:'unavailable',count:null};acceptance={state:'unavailable',reviewed:null,gaps:null};}
  try {
   const v=c.collaboration.view(workspace.id,item.id);
   const current=v.handoffs.find(h=>h.id===v.currentHandoffId)??v.handoffs.find(h=>h.id===v.adoptedHandoffId)??v.handoffs.at(-1);
   let daily;
   try{
    if(deliveries.state==='ready')daily=dailyFacts(c,v,rows,actor,db);
    const plan=planned.get(item.id);
    if(daily&&plan&&plan.caseId===item.caseId){
     const event=duties?.get(item.id),fact=c.selfCompletions.view(workspace.id,item.id);
     const active=!event||plan.self===(event.change.mode==='self');
     const prepared=event?.change.kind==='prepare'&&event.version===c.briefs.view(workspace.id,item.id).current?.version&&
      (event.revision===item.revision||v.handoffs.some(h=>h.briefVersion===event.version&&h.recipient===event.change.recipient));
     if(active&&(plan.self?fact.current?.actor.id===actor.id:prepared))daily.completed.push(plan.key);
     else if(active&&fact.canComplete&&fact.qualification==='known_local'&&!v.handoffs.length&&!v.facts.length&&!v.requests.length)
      daily.choices.unshift(plan.key);
    }
   }catch{/* Preserve the mailbox if action evidence is unreadable. */}
   const mail=signals?signals.get(item.id):'unknown';
   return {task,...(mail?{mail}:{}),...(daily?{daily}:{}),deliveries,acceptance,attention,collaboration:v.priorHistoryUnknown?'unknown':'ready',recipient:task.executor??current?.recipient??null,blocked:items.some(i=>i.source.kind==='collaboration_fact'&&i.type==='blocked'&&v.facts.some(f=>f.id===i.source.id&&f.kind==='blocked')),
    waitingLocal:items.some(i=>i.source.kind==='collaboration_request')};
  }catch {
   return {task,deliveries,acceptance,attention,collaboration:'unavailable',recipient:null,blocked:false,waitingLocal:false};
  }
 });
 const value:MailDirectory={contract:'aurora.mail/1',workspace,actor,threads};if(own)db.exec('COMMIT');return value;
 }catch(error){if(own&&db.isTransaction)try{db.exec('ROLLBACK');}catch{try{db.close();}catch{/* Keep the original source failure. */}c.fail('STORAGE_UNKNOWN');}throw error;}
}

// Only project identities and recorded outcomes. No draft, opinion or evidence text.
function dailyFacts(c:Pick<RootCommands,'briefs'|'acceptance'>,v:import('../shared/collaboration-contracts.ts').CollaborationView,
 rows:DeliverySummary[],actor:LocalActor,db:DatabaseSync){
 const {id,workspaceId:w,status}=v.item;
 const current=c.briefs.view(w,id).current;
 const version=current?.version??0;
 const choices:string[]=[],completed:string[]=[];
 const result:import('../shared/daily.ts').DailyFacts={next:'',choices,completed,rounds:rows.map(({id,version,title})=>({id,version,title}))};
 if(v.priorHistoryUnknown||rows.some(d=>d.review===undefined))return;
 // Read immutable version receipts, never deserialize an entire brief history to count actions.
 const versions=db.prepare('SELECT v.version FROM brief_versions v JOIN brief_documents d ON d.workspace_id=v.workspace_id AND d.id=v.document_id WHERE d.workspace_id=? AND d.task_id=? AND v.actor_id=?').all(w,id,actor.id);
 for(const b of versions)completed.push('brief:'+b.version);
 const uses=db.prepare(`SELECT m.version, json_extract(m.reference_json,'$.reference.id') asset,
  json_extract(m.reference_json,'$.reference.version') source FROM brief_version_materials m
  JOIN brief_documents d ON d.workspace_id=m.workspace_id AND d.id=m.document_id
  WHERE d.workspace_id=? AND d.task_id=? AND json_extract(m.reference_json,'$.reference.kind')='knowledge'`).all(w,id);
 for(const u of uses)if(completed.includes('brief:'+u.version))completed.push('adopt:'+u.asset+':'+u.source+':'+u.version);

 const sent=v.handoffs.filter(h=>h.state.send==='sent');
 for(const h of sent)if(v.facts.some(f=>f.handoffId===h.id&&f.applied&&f.kind==='sent'&&f.actor.id===actor.id))
  completed.push('send:'+h.briefVersion+':'+h.sequence);
 const active=v.adoptedHandoffId??v.currentHandoffId;
 for(const r of v.requests){
  if(r.kind!=='clarification')continue;
  if(r.waitingFor==='local'){
   if(r.updates.some(u=>u.action==='answer'&&u.actor.id===actor.id))completed.push('answer:'+r.id);
   else if(r.handoffId===active&&r.state!=='cancelled'&&r.state!=='answered')choices.push('answer:'+r.id);
  }else if(r.updates.some(u=>u.action==='sent'&&u.actor.id===actor.id))completed.push('follow:'+r.handoffId+':'+r.sequence);
 }
 for(const d of [...rows].sort((a,b)=>b.recordedAt.localeCompare(a.recordedAt))){
  const round=d.id+':'+d.version,feedback='feedback:'+round,accept='accept:'+round;
  const applicable=!d.supersededBy&&(d.basisKind==='local-assessment'||d.handoffId===active);
  if(d.review?.decision==='accepted'){
   if(d.review.actor.id===actor.id)completed.push(accept);
   continue;
  }
  if(d.review){
   const a=c.acceptance.view(w,id,d.id,d.version);
   const gap=a.gaps.find(g=>g.reviewId===d.review?.id);
   if(!gap)continue;
   const sent=a.communications.find(x=>x.gapId===gap.id&&x.kind==='sent');
   if(sent?.actor.id===actor.id)completed.push(feedback);
   if(!applicable||a.responses.some(x=>x.gapId===gap.id))continue;
   if(!sent)choices.push(feedback);
   result.next||=sent?'意见已传达，待补交':'补充意见已记录，待传达';
  }else if(applicable){
   choices.push(accept,feedback);
   result.next||=d.response?'收到补交，请核对原缺口':'已收到交付，请核对并验收';
  }
  if(applicable)result.delivery??={id:d.id,version:d.version};
 }
 if(['done','terminated'].includes(status)){
  choices.length=0;result.next=status==='done'?'已完成，可回看原记录':'已终止，可回看原记录';delete result.delivery;return result;
 }
 if(choices.some(k=>k.startsWith('answer:')))result.next='有询问待本人答复';
 const prepared=v.handoffs.find(h=>h.id===v.currentHandoffId&&h.state.send==='unrecorded');
 if(current?.body.trim()&&(!active||prepared||!sent.some(h=>h.briefVersion===version)))
  choices.push('send:'+version+':'+(prepared?.briefVersion===version?prepared.sequence:Math.max(0,...v.handoffs.map(h=>h.sequence))+1));
 if(active&&['running','queued'].includes(status)){
  const prior=v.requests.filter(r=>r.handoffId===active);
  const seq=prior.find(r=>r.waitingFor==='external'&&r.kind==='clarification'&&r.state==='prepared')?.sequence??prior.length+1;
  choices.push('follow:'+active+':'+seq);
 }
 for(const m of current?.materials??[]){
  const ref=m.reference;
  if(ref.kind!=='knowledge')continue;
  const k=db.prepare('SELECT current_version FROM knowledge_assets WHERE workspace_id=? AND id=?').get(w,ref.id);
  const latest=Number(k?.current_version);
  if(!(latest>ref.version))continue;
  const limits=readPolicy(db,w,actor.id).limits;
  if(restrictedMethod(db,w,actor.id,ref.id,latest,limits)||restrictedMethod(db,w,actor.id,ref.id,ref.version,limits))continue;
  result.next||='知识依据由 v'+ref.version+' 更新至 v'+latest+'，请对照原版';
  const action='adopt:'+ref.id+':'+latest+':'+(version+1);
  if(!choices.includes(action))choices.unshift(action);
 }
 choices.push('brief:'+(version+1));
 result.next||=status==='draft'?'请完善任务说明书':status==='ready'?'待确认交接内容与接收方':
  status==='queued'?'待承接，尚未核实接收':'核对原单进度与往来';
 return result;
}
