import type {KnowledgeImpact} from '../shared/knowledge-impact.ts';
import type {PolicyChange,PolicyView,Usage,Activity,AssistantView,Thread,Topic,OwnerMemory,DecisionHelp} from '../shared/assistant.ts';
export function assistantClient(workspaceId:string,actorId:string){
 async function post(conversation:string,action:string,data:object={}){
  const response=await fetch('/api/assistant/'+action,{method:'POST',headers:{'X-Aurora-Request':'1','Content-Type':'application/json'},
   body:JSON.stringify({workspaceId,actorId,conversation,...data})});
  const result=await response.json();
  if(!response.ok)throw Error(result?.error?.code??'UNKNOWN');
  return result;
 }
 function checked(r:import('../shared/gsa.ts').Submission,draft:string,op:string,id:string){
  if(r?.state!=='committed'||!r.caseId||id&&id!==r.caseId||draft&&draft!==r.draftId||op&&op!==r.operationId||
     !Array.isArray(r.bindings)||!Array.isArray(r.intents))throw Error('UNKNOWN');
  return r;
 }
 return {
  learningStatus():Promise<import('../shared/assistant.ts').LearningStatus>{return post('','learning-status');},
  directory():Promise<OwnerMemory[]>{return post('','memory-directory');},
  memories():Promise<OwnerMemory[]>{return post('','owner-memories');},
  async watchTasks(signal:AbortSignal,changed:()=>void){
   const response=await fetch('/api/assistant/task-watch',{method:'POST',signal,headers:{'X-Aurora-Request':'1','Content-Type':'application/json'},
    body:JSON.stringify({workspaceId,actorId,conversation:''})});
   if(!response.ok||!response.body)return;
   const reader=response.body.getReader();
   try{while(!signal.aborted&&!(await reader.read()).done)changed();}
   finally{reader.releaseLock();}
  },
  taskHelp(id:string,revision:number):Promise<{items?:DecisionHelp[];risk?:{stamp:string;evidence:string};help?:import('../shared/assistant.ts').DecisionHelp}>{return post('','task-help',{object:id,revision});},
  policy():Promise<PolicyView>{return post('','policy');},
  confirmed(origin:import('../shared/knowledge-contracts.ts').Outcome):Promise<{item:{id:string;version:number}|null}>{return post('','confirmed-method',{origin});},
  outcomes():Promise<{name:string;at:string;origin:import('../shared/knowledge-contracts.ts').Outcome}[]>{return post('','outcomes');},
  hits(sources:string[]):Promise<unknown>{return post('','hits',{sources});},
  impact(ids:string[]):Promise<KnowledgeImpact[]>{return post('','impact',{ids});},
  usage():Promise<Usage[]>{return post('','usage');},
  savePolicy(revision:number,change:PolicyChange,c=''):Promise<PolicyView>{return post(c,'policy-save',{revision,change});},
  async headlines(ids:string[],query?:string):Promise<Record<string,string>>{
   const result=await post('','headlines',{ids,query});
   if(!Array.isArray(result.items))throw Error('UNKNOWN');
   return Object.fromEntries(result.items.map(({id,title}:{id:string;title:string})=>[id,title]));
  },
  async list():Promise<Pick<Thread,'conversation'|'target'|'updatedAt'>[]>{
   const result=await post('','list');
   if(!Array.isArray(result.threads))throw Error('UNKNOWN');
   return result.threads;
  },
  async activity(c:string,operationId:string):Promise<Activity[]>{
   const result=await post(c,'activity',{operationId});
   if(result.operationId!==operationId||!Array.isArray(result.activity))throw Error('UNKNOWN');
   return result.activity;
  },
  async open(target:Topic,fresh=false){
   const value=await this.request(crypto.randomUUID(),'create',{target,...(fresh?{}:{resume:true})});
   if(!sameTopic(value.thread.target,target))throw Error('UNKNOWN');
   return value;
  },
  async impactPreview(c:string,data:object):Promise<import('../shared/gsa.ts').Impact>{
   const result=await post(c,'preview',data);
   if(!result?.key||!Array.isArray(result.actions)||!Array.isArray(result.strategies))throw Error('UNKNOWN');
   return result;
  },
  duty(caseId:string,object:string,change:import('../shared/gsa.ts').DutyChange|null=null):Promise<import('../shared/gsa.ts').Duty>{
   return post('','plan-duty',{caseId,object,change});
  },
  async origin(caseId:string,taskId:string){
   const r=await post('','plan-origin',{caseId,object:taskId});
   return r?.origin===true?taskId:'';
  },
  plans(caseId:string,talk=''):Promise<import('../shared/gsa.ts').CasePlans>{
   return post('','case-plans',{caseId,talk});
  },
  modes():Promise<{restricted:boolean;modes:Record<string,string>}>{return post('','plan-modes')},
  async submission(draftId:string,operationId='',caseId=''):Promise<import('../shared/gsa.ts').SubmissionStatus>{
   const result=caseId?await post('','case-receipt',{caseId}):await post('','submission',{draftId,operationId});
   if(result?.state==='absent'||result?.state==='pending')return result;
   return checked(result,draftId,operationId,caseId);
  },
  async submit(c:string,draftId:string,operationId:string,data:object){
   return checked(await post(c,'submit',{...data,draftId,operationId}),draftId,operationId,'');
  },
  async single(c:string,data:object):Promise<{created:boolean;receipt:import('../shared/gsa.ts').SingleReceipt}>{
   const r=await post(c,'single',data);
   if(typeof r?.created!=='boolean'||r.receipt?.contract!=='aurora.single/1'||!r.receipt.taskId)throw Error('UNKNOWN');
   return r;
  },
  async dropPreview(c:string,key:string){
   if(!(await post(c,'drop-preview',{key})).dropped)throw Error('UNKNOWN');
  },
  async versions(c:string,data:object):Promise<import('../shared/gsa.ts').Versions>{
   const value=await post(c,'versions',data);
   if(!Array.isArray(value?.items))throw Error('UNKNOWN');
   return value;
  },
  async request(c:string,action='view',data:object={}):Promise<AssistantView>{
   const value=await post(c,action,data);
   if(value?.contract!=='aurora.assistant/1'||!value.thread?.conversation||value.thread.conversation!==c&&!(action==='create'&&'resume' in data)||!Array.isArray(value.turns)||
      !Array.isArray(value.exchanges)||!Array.isArray(value.catalog))throw Error('UNKNOWN');
   return value;
  },
  async forget(view:AssistantView){
   if(!(await post(view.thread.conversation,'forget',{revision:view.thread.revision})).forgotten)throw Error('UNKNOWN');
  }
 };
}
export function sameTopic(x:Topic,y:Topic){
 return x.kind===y.kind&&x.object===y.object&&x.version===y.version&&x.part===y.part&&x.record===y.record&&x.revision===y.revision;
}
export const workParts={goalDraft:'新建目标',reflection:'自办提炼',extract:'交付提炼',library:'知识问答',interpret:'解读',check:'核对交付',gsa:'GSA',plan:'拆解任务',daily:'梳理工作',portfolio:'选定事项',compose:'个人稿',writing:'说明书辅助',personal:'个人稿',brief:'保存版',draft:'编辑稿基于',delivery:'交付',strategy:'Case 内策略',handoff:'交接'};
export const topics={workspace:'工作空间',case:'Case',task:'任务',goal:'目标',knowledge:'知识'};
export const levels={metadata:'仅元数据',full:'全文',excerpt:'节选',summary:'摘要',missing:'准确版缺失',denied:'提供权待核对',unavailable:'暂不可读'};
export function assistantError(e:unknown){
 const code=e instanceof Error?e.message:String(e);
 const messages:Record<string,string>={
  FAILED:'本轮未完成，已完成的操作仍保留。',
  EVIDENCE:'未完整核对原件，未采用本轮建议。',STORAGE_UNKNOWN:'暂时无法确认写入结果，未自动重发。',REVISION_CONFLICT:'内容、配置或资料范围已变化。原输入已保留，请重新核对。',
  INVALID_INPUT:'请核对输入、选段及当前对象。',FORBIDDEN:'当前没有读取或操作权限。',HISTORY:'原生历史暂不可用，已保留原记录。',
  AUTH:'认证失败，请检查凭据。',MODEL:'请核对已保存的模型。',CREDENTIAL:'Host 无法读取专用凭据。',NETWORK:'网络未连通，请检查连接。',
  QUOTA:'模型服务限额。',BALANCE:'模型服务余额不足。',CANCELLED:'本轮已停止。已完成的修改仍保留，外部任务不受影响。',
  SOURCE_CHANGED:'来源已变化或不可读，保留原记录。',INVALID_STATE:'原操作待核对，暂不能继续。',NOT_FOUND:'当前对象或准确版本未找到。'
 };
 return messages[code]??'暂时无法确认本轮结果，未自动重发。';
}
