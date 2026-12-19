import type {FileOffer,FileRelease,LocalReport,Retained} from '../shared/agent-mail-access.ts';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {digest,ensure,uuid,replayMarket} from './market-protocol.ts';
import {marketAgent} from './market-agent.ts';
import type {AgentChannel} from './market-github.ts';
import {requireMail} from './agent-mail-message.ts';

export const fileProof=(q:FileOffer)=>digest(JSON.stringify([q.final,q.notice,q.job,q.head,q.tool,q.request,q.sequence,q.sha,q.type,q.size,q.audience,q.until]));
type Decision={proof:string;allow:boolean};
export function checkRelease(q:FileOffer,d:Decision,audience:string,b:Buffer){
 ensure(d.allow===true&&d.proof===fileProof(q)&&q.until>Date.now()&&audience===q.audience&&b.length===q.size&&digest(b)===q.sha);
}
export type Exportable=LocalReport&{notice:string;target:string;retained?:Retained};
type Port={book:boolean;rows:FileRelease[];reports:Exportable[];bytes:(r:Exportable)=>Buffer;guard:()=>void;
 save:(message:string)=>void;send:(kind:string,id:string,value:object)=>Promise<void>;
 read:<T>(kind:string,id:string)=>Promise<T|undefined>};
export async function releaseFile(root:string,ch:AgentChannel,p:Port,x:Record<string,unknown>){
 const {rows,book,save,guard}=p;
 async function verify(q:Retained){
  guard();await ch.verify();
  const history=await ch.read(q.job),s=replayMarket(q.job,ch.connection.publisher,ch.connection.anchor,history);
  const blocked=history.findIndex(row=>row.sha===q.head&&row.event.kind==='blocked');
  const following=history.slice(blocked+1);
  requireMail(blocked>=0&&following.every(row=>row.event.kind==='deliver'&&rows.some(old=>old.offer.notice===q.notice&&
   !old.offer.final&&(book?old.state==='allowed'&&row.event.message.endsWith(fileProof(old.offer)):old.receipt===row.event.operation&&old.state==='sent')))&&s.worker===ch.connection.publisher&&s.started&&
   !s.stopping&&!s.offer&&!s.questions.length&&s.until>Date.now()+120000,'原交接已变化、待核或租约将到期，不能单独放行。');
  ensure(ch.audience);const audience=await ch.audience();guard();return {audience,head:s.head};
 }
 if(!book&&x.action==='inspectFile'){
  const report=p.reports.find(r=>r.id===x.selection);
  ensure(report?.retained);
  const {retained,sha,size,name}=report;
  const previous=rows.filter(r=>r.offer.notice===retained.notice&&r.state!=='preview');
  ensure(previous.every(r=>r.state==='declined'||r.state==='sent'&&!r.offer.final&&r.offer.sha!==sha||['pending','requesting'].includes(r.state)&&r.offer.until<=Date.now()));
  const {audience}=await verify(retained);
  p.bytes(report);
  const offer={...retained,final:x.final===true,sha,size,type:name.split('.').at(-1)!,audience,sequence:previous.length+1,request:randomUUID(),until:Date.now()+900000};
  rows.splice(0,rows.length,...rows.filter(r=>r.state!=='preview'));
  rows.push({offer,report:report.id,state:'preview'});save('请在本机核对原文件、摘要及全部接收人。');return;
 }
 if(book&&x.action==='pollFile'){
  const previous=rows.filter(r=>r.offer.notice===x.notice);
  const last=previous.at(-1);
  if(last&&['pending','approving'].includes(last.state)&&last.offer.until>Date.now())return;
  const sequence=(last?.offer.sequence??0)+1;
  const offer=await p.read<FileOffer>('one',String(x.notice));
  requireMail(offer&&offer.notice===x.notice&&offer.job===x.job&&Number.isSafeInteger(offer.sequence)&&offer.sequence>=sequence&&uuid(offer.request)&&
   offer.until>Date.now()&&offer.until<=Date.now()+930000&&['csv','md','png','xlsx'].includes(offer.type)&&
   /^[a-f0-9]{64}$/.test(offer.sha)&&Number.isSafeInteger(offer.size)&&offer.size>0&&offer.size<=500000,'暂无有效的单件放行申请。');
  ensure(typeof offer.final==='boolean'&&(await verify(offer)).audience===offer.audience);
  rows.push({offer,state:'pending'});save('请核对指定成果及目标成员。');return;
 }
 const row=rows.find(xr=>xr.offer.request===x.selection);
 ensure(row);const q=row.offer;
 if(book&&x.action==='decideFile'){
  ensure(row.state==='pending'&&typeof x.allow==='boolean'&&(await verify(q)).audience===q.audience&&q.until>Date.now());
  row.state='approving';save('决定待核，不重复发送。');
  await p.send('oneDecision',q.request,{proof:fileProof(q),allow:x.allow});
  row.state=x.allow?'allowed':'declined';save(x.allow?'仅允许此文件，等待接单端核对并提交。':'已拒绝，未授权发送文件。');return;
 }
 ensure(!book);
 const report=p.reports.find(r=>r.id===row.report);
 ensure(report&&report.retained?.notice===q.notice);
 if(x.action==='requestFile'){
  ensure(x.confirmed===true&&row.state==='preview'&&(await verify(q)).audience===q.audience&&q.until>Date.now());
  p.bytes(report);
  row.state='requesting';save('申请发送状态待核，请检查原决定。');
  await p.send('one',q.notice,q);row.state='pending';save('已申请，文件尚未发出。');return;
 }
 ensure(x.action==='sendFile');
 if(row.state==='sending'||row.state==='sent'){
  const match=(await ch.read(q.job)).find(r=>r.event.operation===row.receipt);
  requireMail(match&&match.event.message.endsWith(fileProof(q))&&match.event.kind==='deliver','提交结果未知，请保留现场，不要重发。');
  row.state='sent';save('已核对原提交回执。');return;
 }
 ensure(row.state==='pending'||row.state==='requesting');
 const decision=await p.read<Decision>('oneDecision',q.request);
 requireMail(decision&&decision.proof===fileProof(q),'暂无对应决定，请稍后核对。');
 if(decision.allow===false){row.state='declined';save('对方已拒绝，文件留在本机。');return;}
 const bytes=p.bytes(report);
 const target=await verify(q);checkRelease(q,decision,target.audience,bytes);
 const raw=JSON.stringify({kind:q.final?'final':'stage',title:'单件成果',summary:'双方核准的单件成果',body:'已核对单件摘要及接收范围，请独立验收。',files:[
  {name:'result.'+q.type,sizeBytes:bytes.length,sha256:q.sha,base64:bytes.toString('base64')}]});
 const channel:AgentChannel={...ch,async append(event,parent,data,before){
  ensure(event.kind==='deliver'&&parent===target.head&&data===raw&&event.job===q.job&&event.digest===digest(raw));
  const next=await verify(q);ensure(next.head===target.head);checkRelease(q,decision,next.audience,p.bytes(report));
  return ch.append(event,parent,data,()=>{
   guard();checkRelease(q,decision,q.audience,p.bytes(report));before?.();
   row.receipt=event.operation;row.state='sending';save('已登记提交意图，回执待核。');
  });
 }};
 const agent=marketAgent(channel,join(root,'agent-mail-market'),Date.now,undefined,false,false,raw);
 await agent.act(q.tool,'deliver',q.job,target.head,'单件放行 '+fileProof(q));
 row.state='sent';save('已提交单件成果，请在原市场交接中接收。');
}
