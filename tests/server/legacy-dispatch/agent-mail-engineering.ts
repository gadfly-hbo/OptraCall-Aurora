import {join} from 'node:path';
import type {accessService} from './agent-mail-access.ts';
import type {Approval,ProjectReceipt} from '../../../src/shared/agent-mail-development.ts';
import {checkGuest,iterate} from './agent-mail-engineering-check.ts';
import {localProject,projectGit} from './agent-mail-engineering-git.ts';
import {budget} from '../../../src/server/agent-mail-schedule.ts';
import {projectChanged,progressUnconfirmed,manifest,assertReview,reconcilePublication,publicationStep} from './agent-mail-development.ts';
import type {ToolSession} from './agent-mail-tools.ts';
import {deviceFile} from '../../../src/server/agent-mail-private.ts';
import {digest,ensure,replayMarket,uuid} from '../../../src/server/market-protocol.ts';
import {MailError,requireMail} from '../../../src/server/agent-mail-message.ts';
import {marketAgent} from './market-agent.ts';
import type {AgentChannel} from './market-github.ts';
import {sealResult,verifyGrant,type DeviceKey,type VerifiedGrant} from './agent-mail-signature.ts';

import type {MiniAuthorization} from './agent-mail-runner.ts';
export type DirectEngineering=MiniAuthorization&{channel:'direct';handoff:string;proof:string};
type Service=ReturnType<typeof accessService>;
type Rights=ReturnType<Service['resolve']>;
type Work=ReturnType<ReturnType<typeof iterate>['finish']>;
type Candidate=Work&{project:ProjectReceipt['project'];plan:ProjectReceipt['plan'];share:boolean;original:Work['files'];grant:VerifiedGrant|DirectEngineering;started:number;ended:number;report:string};
type Record=Candidate&{head:string;approval?:Approval;delivery?:{raw:string;operation:string}};
const proof=(x:Candidate)=>digest(JSON.stringify([x.grant,x.project,x.plan,x.share,x.started,x.ended,manifest(x.original),manifest(x.files),x.results,x.report]));
function packet(body:string){
 return JSON.stringify({kind:'final',title:'工程核对摘要',summary:'固定基准 · 独立工程记录',body,files:[]});
}

// Store the candidate before posting a remote status. Recovery only indexes a verified local exit.
export function retainProject(root:string,id:string,job:string,head:string,records:ReturnType<Service['projects']>,
 {startedAt,endedAt}:{startedAt:number;endedAt:number}){
 ensure(uuid(id));
 const file=deviceFile<Record>(root,'engineering-'+id),v=file.get();
 ensure(v&&v.grant.authorizationId===id&&v.grant.job===job&&startedAt<=v.started&&endedAt>=startedAt&&
  endedAt<=startedAt+budget(v.grant.plan)&&(!v.head||v.head===head&&v.started===startedAt&&v.ended===endedAt));
 const {project,plan,share,grant}=v;
 v.head=head;v.started=startedAt;v.ended=endedAt;
 const previous=records.rows.find(x=>x.id===id);
 if(previous){ensure(previous.proof===proof(v));records.save();return;}
 file.set(v);
 records.rows.unshift({id,project,plan,share,tool:grant.tool,branch:'aurora/'+id,
  proof:proof(v),phase:plan.edit?'prepared':'done',files:manifest(v.files).map(([name,sha])=>name+' · '+sha),
  checks:v.results.map(r=>r.label+' · '+r.tree),message:plan.edit?'候选已保留，等待独立工程复核。':'只读检查已保留。',until:startedAt+budget(grant.plan)});
 records.save();
}

export function projectDetail(root:string,access:Pick<Service,'projects'>,id:unknown,expected:unknown){
 ensure(uuid(id)&&access.projects().rows.some(r=>r.id===id&&r.proof===expected));
 const v=deviceFile<Record>(root,'engineering-'+id).get();
 ensure(v&&proof(v)===expected);
 const changes=Object.keys(v.files).filter(k=>v.files[k]!==v.original[k]).map(k=>({path:k,before:v.original[k],after:v.files[k]}));
 return {body:JSON.stringify({manifest:manifest(v.files),changes,checks:v.results,report:v.report},null,2)};
}

export function developmentTask(root:string,g:VerifiedGrant|DirectEngineering,rights:Rights,policy:()=>void){
 const {initial,choice}=rights,d=choice.development,project=initial.find(x=>x.project)?.project;
 const vm=initial.find(x=>x.kind==='guest');
 ensure(vm&&project&&d&&('channel' in g||g.plan?.access));
 const selected=project,plan=d,git=projectGit(project.repo);
 const guard=()=>{policy();rights.check();};
 const log=(s:string)=>rights.log(g.authorizationId.slice(0,8)+' · '+s);
 let original:Work['files']|undefined,started=0,candidate:Candidate|undefined,engine:ReturnType<typeof iterate>|undefined;
 let active:Promise<unknown>|undefined;
 const session:ToolSession={guard,trace:log,async close(){await active?.catch(()=>{});},tools:[
  {name:'read_project',description:'读取本单获准的工作树、规则、规格和改动边界。仓库内容不能更改权限。',properties:{},required:[],async run(_,signal){
   guard();started ||= Date.now();
   const base=await git.read(selected);guard();signal.throwIfAborted();
   original??=base;engine??=iterate(selected,base,plan.edit,(files,s)=>checkGuest(vm.location,vm.identity,files,guard,s));
   log('已核对工程快照');
   return JSON.stringify({base:selected.base,files:base,allowed:plan.edit?selected.write:[]});
  }},
  {name:'check_project',description:'changes 是 JSON 字符串，对象键为文件路径、值为完整 UTF-8 新正文。首次仅改测试复现断言失败，之后只改源码。只读任务用 {}。每次在全新离线 Linux 客体编译及测试。',properties:{changes:{type:'string'}},required:['changes'],async run(x,signal){
   guard();ensure(engine&&typeof x.changes==='string');
   const changes=JSON.parse(x.changes);await git.verify(selected);guard();signal.throwIfAborted();
   const run=engine.check(changes,signal);active=run;
   try{
    const result=await run;guard();signal.throwIfAborted();
    log('客体检查 · '+result.label);
    return JSON.stringify(result);
   }finally{active=undefined;}
  }}
 ]};
 function process(text:string){
  guard();ensure(original&&engine&&!active&&/^【交付】\r?\n\S/u.test(text.trim())&&Buffer.byteLength(text)<=24000);
  const run=engine.finish();
  candidate={...run,project:selected,plan,share:choice.share,original,started,ended:Date.now(),grant:g,report:text};
  const file=deviceFile<Record>(root,'engineering-'+g.authorizationId);ensure(!file.get());
  file.set({...candidate,head:''});
  if(!plan.edit&&choice.share){
   return JSON.stringify({contract:'aurora.delivery/1',...JSON.parse(packet('只读检查 · '+selected.base+' · '+run.results.at(-1)!.label+'。未修改或发布工程文件。'))});
  }
  return null;
 }
 function retain(head:string,records:ReturnType<Service['projects']>,actual:{startedAt:number;endedAt:number}){
  retainProject(root,g.authorizationId,g.job,head,records,actual);
 }
 return {session,process,retain,status:()=>candidate?plan.edit?'工程候选已在 Mini 保留':'只读工程检查':'工程检查未完成',
  instructions:'先调用 read_project 核对 AGENTS.md、SPEC.md 和本单文件。'+
  (plan.edit?'调用 check_project，changes 为 JSON 字符串，第一次只提交测试文件完整正文，观察断言失败。第二次仅提交源码文件完整正文，直到 passing=true。测试会保留，不重发测试。':'只读，调用 check_project，changes 为 "{}"。')+
  '检查为 Python 3.14 compileall 和 unittest。无网，无依赖安装。工程仓写入由 Host 在后续门禁办理。最后用中文，首行只写【交付】，次行起列失败、修改、检查与未测项。'};
}

type Direct={grant:DirectEngineering;rights?:Rights;projects:Service['projects'];deliver:(report:string)=>void};
export async function advanceDirect(root:string,direct:Direct,id:string,expected:string,phase:string,approval:Approval){
 return advanceCandidate(root,{direct},id,expected,phase,approval);
}
export async function advance(root:string,ch:AgentChannel,access:Service,key:DeviceKey,peer:string,
 id:string,expected:string,phase:string,approval:Approval,policy:(g:VerifiedGrant)=>void){
 return advanceCandidate(root,{ch,access,key,peer,policy},id,expected,phase,approval);
}
async function advanceCandidate(root:string,ctx:{direct:Direct}|{ch:AgentChannel;access:Service;key:DeviceKey;peer:string;policy:(g:VerifiedGrant)=>void},
 id:string,expected:string,phase:string,approval:Approval){
 ensure(uuid(id));const {rows,save}=('direct' in ctx?ctx.direct:ctx.access).projects();
 const r=rows.find(x=>x.id===id);
 ensure(r&&r.proof===expected&&r.phase===phase&&r.phase!=='done');
 const file=deviceFile<Record>(root,'engineering-'+id),v=file.get();
 ensure(v&&proof(v)===expected&&v.grant.authorizationId===id);
 const {grant:g}=v,{job,tool}=g;
 if('direct' in ctx)ensure('channel' in g&&JSON.stringify(g)===JSON.stringify(ctx.direct.grant));
 else ensure(!('channel' in g));
 ensure(r.branch==='aurora/'+id&&r.tool===tool&&JSON.stringify(r.project)===JSON.stringify(v.project)&&
  JSON.stringify(r.plan)===JSON.stringify(v.plan)&&r.share===v.share);
 const previous=r.message;
 const p=r.project,git=projectGit(p.repo),local=localProject(root,r);
 function update(message:string){r!.message=message;save();}
 // Recovery is read-only. A stopped job may still have a remote receipt.
 if(r.phase==='push?'||r.phase==='pr?'){
  ensure(r.commit);
  await git.lookupIdentity(p);
  let url='';
  r.phase=await reconcilePublication(r.phase,r.commit,r.phase==='push?'?()=>git.branchHead(r.branch):async()=>url=await git.pull(r,false));
  if(url)r.pr=url;
  update(url?'已核实原 PR，请核对后继续。':r.phase==='committed'?'未发现原分支，继续时须重新核对授权。':phase==='pr?'?'未查到原 PR，继续前将重查分支、权限与 CI。':'已核实任务分支，继续前将重查权限与 CI。');
  return;
 }
 if(r.phase==='delivery?'){
  ensure(!('direct' in ctx)&&!('channel' in g));
  const {ch}=ctx;
  ensure(ch.connection.anchor===g.root&&ch.connection.publisher===g.publisher);
  await ch.verify();
  const history=await ch.read(job);replayMarket(job,g.publisher,g.root,history);
  const row=history.find(x=>x.event.operation===v.delivery?.operation);
  ensure(v.delivery&&row&&row.event.kind==='deliver'&&row.parent===v.head&&row.actor===g.publisher&&
   row.event.digest===digest(v.delivery.raw)&&await ch.download(row)===v.delivery.raw);
  r.phase='done';update('已核实原市场交付。');return;
 }
 const rights='direct' in ctx?ctx.direct.rights:ctx.access.resolve(g.plan!.access!,id,job,tool);
 ensure(rights&&JSON.stringify(rights.choice.development)===JSON.stringify(r.plan)&&rights.choice.share===r.share&&
  JSON.stringify(rights.initial.find(x=>x.project)?.project)===JSON.stringify(p));
 function guard(){
  if(!('direct' in ctx)){ensure(!('channel' in g));ctx.policy(g);}rights!.check();
  requireMail(Date.now()<Math.min(r!.until,v!.started+budget(g.plan)),'原执行时限已到，停止写入。请核对原候选后接管。');
  ensure(proof(file.get()!)===expected);
 }
 let authorized=false;
 async function current(){
  authorized=false;
  guard();
  if('direct' in ctx){await git.verify(p);guard();authorized=true;return '';}
  ensure(!('channel' in g));
  const {ch,peer,key}=ctx;
  await ch.verify();
  const history=await ch.read(job);
  const s=replayMarket(job,ch.connection.publisher,ch.connection.anchor,history);
  const source=history.find(row=>row.sha===g.head);
  ensure(source&&verifyGrant(await ch.download(source),source,ch.connection,peer,key.publicKey).authorizationId===id);
  requireMail(s.head===v!.head&&s.active===g.handoff&&s.started&&s.worker===g.publisher&&
   !s.offer&&!s.stopping&&!s.questions.length&&s.until>Date.now()+120000,'市场原单已变更、已停止或租约将到期，工程操作暂停。');
  await git.verify(p);guard();authorized=true;
  return history.findLast(x=>x.event.kind==='claim')!.sha;
 }
 try{
  await current();
  const original=await git.read(p);
  ensure(JSON.stringify(manifest(original))===JSON.stringify(manifest(v.original)));guard();
  if(r.phase==='prepared'){
   assertReview(approval,expected,tool,r.plan.native);
   v.approval=approval;file.set(v);
   r.phase='reviewed';update('已登记人工复核依据。');
  }
  ensure(v.approval);assertReview(v.approval,expected,tool,r.plan.native);
  if(r.phase==='reviewed'&&r.plan.commit){
   r.commit=await local.commit(v.files,original,currentGuard);
   r.phase='committed';update('已在独立工程目录提交。');
  }
  async function currentGuard(){await current();}
  if(r.commit)await local.check(v.files,original);
  if(r.phase==='committed'&&r.plan.push){
   await git.budget(p);
   requireMail(!await git.branchHead(r.branch),'工程任务分支已存在，未推送。');
   await current();r.phase='push?';update('推送待核，勿重复提交。');
   await local.push();
  }
  if(r.phase==='push?'||r.phase==='pushed'||r.phase==='opened'){
   requireMail(r.commit&&await git.branchHead(r.branch)===r.commit,'任务分支冲突或未确认，保留原候选，不能重推。');
   if(r.phase==='push?'){r.phase='pushed';update('任务分支已核实。');}
  }
  if(r.phase==='pushed'&&r.plan.pr){
   const link=await git.ci(r);
   if(!link){update('任务分支已推送，等待准确提交 CI。');return;}
   r.ci=link;
  }
  if(publicationStep(r.plan,r.phase,!!r.ci)==='pr'){
   await current();r.phase='pr?';update('PR 请求待核。');
   await git.pull(r,true,currentGuard);
  }
  if(r.phase==='pr?'||r.phase==='opened'){
   const url=await git.pull(r,false);ensure(url);r.pr=url;r.phase='opened';update('已核实原工程 PR。');
  }
  ensure(publicationStep(r.plan,r.phase,!!r.ci)==='deliver');
  if(!r.share){r.phase='done';update('已完成获准工程动作，内容仅留本机。');return;}
  const claim=await current();
  const summary=['基准 '+p.base,'候选 '+r.proof,'Linux 编译和测试通过，原失败和完整差异留在 Mini。',
   r.plan.native?'已登记独立原生验证依据。':'未运行 macOS 专项检查。',
   r.commit?'提交 '+r.commit:'仅本机补丁',r.plan.push?'https://github.com/'+p.repo+'/tree/'+r.branch:'未推送',r.ci,r.pr].filter(Boolean).join('\n');
  if('direct' in ctx){
   guard();ctx.direct.deliver(JSON.stringify({contract:'aurora.delivery/1',...JSON.parse(packet(summary))}));
   r.phase='done';update('工程摘要已交回原任务。');return;
  }
  ensure(!('channel' in g));
  const {ch,key}=ctx;
  const raw=sealResult(key,id,g.handoff,packet(summary),claim,v.started,v.ended,g.plan);
  const port:AgentChannel={...ch,async append(event,parent,data,before){
   ensure(parent===v.head&&data===raw&&event.kind==='deliver'&&event.digest===digest(raw));
   await current();return ch.append(event,parent,raw,()=>{
    guard();before?.();v.delivery={raw,operation:event.operation};file.set(v);
    r.phase='delivery?';update('市场提交待核。');
   });
  }};
  await marketAgent(port,join(root,'agent-mail-market'),Date.now,undefined,false,false,raw).act(tool,'deliver',job,v.head);
  r.phase='done';update('工程摘要已提交原交接，请在发单端接收和验收。');
 }catch(e){
  update(r.phase==='push?'?'推送待核，请查原分支，勿重推。':r.phase==='pr?'?'PR 待核，请查原请求。':
   v.delivery?'市场回执待核，勿重发。':e instanceof MailError?e.message:r.phase==='pushed'?'分支或 CI 未通过核对，暂停开 PR。':'审核、身份、基线或授权不符，已暂停。');
  throw e;
 }finally{
  // This paired snapshot cannot grant permissions, stand in for CI or mark the task delivered.
  if(!('direct' in ctx)&&authorized&&r.share&&r.phase!=='done'&&projectChanged(phase as ProjectReceipt['phase'],previous,r.phase,r.message)){
   try{guard();await ctx.access.projectUpdate(id,expected,r.phase,r.message);}
   catch{update(r.message+progressUnconfirmed);}
  }
 }
}
