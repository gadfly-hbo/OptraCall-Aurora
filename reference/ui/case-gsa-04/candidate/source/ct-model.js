(function(D){
 'use strict';
 const CT=window.CT={D,h:D.h,icon:D.icon};const copy=structuredClone;
 CT.uid=p=>p+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7);
 CT.now=()=>new Date().toISOString();CT.readable=row=>!!row&&D.inHomeWorkspace(row)&&row.readable!==false&&!row.readDenied&&!row.permissionDenied&&!row.readError;CT.case=id=>D.state.cases.find(c=>c.id===id&&CT.readable(c));CT.task=id=>D.state.tasks.find(t=>t.id===id&&CT.readable(t)&&D.homeTaskInSpace(t));CT.goal=id=>D.state.goals.find(g=>g.id===id&&CT.readable(g));
 CT.strategies=id=>CT.case(id)?.ctStrategies||[];CT.ownedTasks=id=>D.state.tasks.filter(t=>t.caseId===id&&CT.readable(t)&&D.homeTaskInSpace(t));CT.referencedTasks=id=>[...new Set(CT.case(id)?.ctTaskRefs||[])].map(CT.task).filter(t=>t&&t.caseId!==id);
 CT.hidden=(n,v)=>`<input type="hidden" name="${D.h(n)}" value="${D.h(v??'')}">`;
 CT.field=(n,label,v='',area=false,required=false)=>`<div class="field"><label for="ct-${D.h(n)}">${D.h(label)}</label>${area?`<textarea id="ct-${D.h(n)}" name="${D.h(n)}" rows="3" ${required?'required':''}>${D.h(v)}</textarea>`:`<input id="ct-${D.h(n)}" name="${D.h(n)}" value="${D.h(v)}" ${required?'required':''}>`}</div>`;
 CT.button=(label,action,id='',style='secondary')=>`<button type="button" class="btn btn-${style} btn-small" data-action="${D.h(action)}" data-id="${D.h(id)}">${D.h(label)}</button>`;
 CT.event=(subject,text,kind='management')=>{subject.ctHistory??=[];subject.ctHistory.unshift({id:CT.uid('event'),kind,text,actor:D.state.profile?.name||'当前操作者',at:CT.now()});};
 CT.activeCase=c=>!!c&&c.status!=='closed'&&D.cReadState(c.id).status==='ready';
 CT.external=t=>{try{if(!t||!D.inHomeWorkspace(t)||(t.caseId&&D.cReadState(t.caseId).status!=='ready')||D.state.taskSimulation?.localError||t.readable===false||t.readError||t.eligibilityUnknown||t.ctEligibilityUnknown||t.operationState==='unknown')return true;return !!(D.tHasExternalClues?.(t)||t.executor||t.dispatches?.length||t.deliveries?.length||t.cloudEvents?.length||t.e?.handoffs?.length||t.e?.requests?.length||['queued','running','review','changes'].includes(t.status));}catch{return true;}};
 CT.canSelfComplete=t=>!!t&&(!t.caseId||D.cReadState(t.caseId).status==='ready')&&t.ctWorkKind==='self'&&!CT.external(t)&&!['done','terminated'].includes(t.status);
 CT.makeTask=(title,caseId=null,strategyId=null,body='',kind='self',owner='')=>({id:CT.uid('task'),code:'TASK-'+String(100+D.state.tasks.length),workspaceId:D.state.workspace.id,title,caseId,projectId:null,ctStrategyId:strategyId,ctWorkKind:kind,ctNew:true,status:'draft',owner:owner||'',executor:'',due:'',type:kind==='self'?'自办行动':'协作任务',summary:body,briefVersion:1,briefBody:body,contextRefs:[],projectAgreementRef:null,decisionRef:null,brief:{background:body,deliverables:'',constraints:'',acceptance:''},deliveries:[],dispatches:[],history:[{text:'创建任务，尚未外发',date:'刚刚',at:CT.now()}],ctHistory:[],createdAt:CT.now()});
 CT.ensure=()=>{
  if(!D.state.ct02){
   D.state.ct02={schema:2,initializedAt:CT.now()};
   // Explicit, fresh synthetic definitions; inherited exact versions stay untouched.
   for(const g of D.state.goals){const v=Number(g.version||0)+1;g.definitions??=[];g.observations??=[];g.definitions.push({version:v,status:'confirmed',kind:'qualitative',title:g.title,definition:g.id==='g01'?'改善首购后的真实使用体验，按同一口径持续观察30日复购。':'改善门店服务体验，持续核对顾客反馈。',criteria:g.id==='g01'?'30日复购率达到22%，按成熟观察窗核对。':'重点门店满意度达到90%，保留样本与口径。',period:g.period||'',owner:g.owner||'',source:'本候选合成资料',caliber:'合成演示口径，实际业务需按原始事实核对',scope:'当前示例',receivedAt:CT.now(),receivedBy:'演示操作者',workspaceId:D.state.workspace.id,prototype:true});g.version=v;g.ctAuthority='definitions';if(g.id==='g01')g.observations.push({id:'ct-demo-observation',goalVersion:v,kind:'qualitative',text:'截至11月30日，示例复购率为19.8%；目标是否达成仍需单独判断。',observedAt:'2026-11-30',recordedAt:CT.now(),source:'本候选合成周报',workspaceId:D.state.workspace.id,prototype:true});}

   for(const c of D.state.cases){
    c.ctStrategies= c.id==='c01'?[{id:'cs-01',title:'先解决首购后的使用疑问',description:'理解新客的真实问题，再决定触达方式与优惠投入。'},{id:'cs-02',title:'小范围验证持续触达方案',description:'先做可观察的试点，再判断是否扩大覆盖。'}]:c.id==='c02'?[{id:'cs-03',title:'优化重点门店服务流程',description:'围绕顾客实际反馈，验证服务改进。'}]:[];
    c.ctTaskRefs=[];c.ctHistory=[];c.ctSharedVersions=[{version:1,body:c.id==='c01'?'涉及客户反馈的材料应先脱敏；区分原始观察、解释与建议。\n共同约定的更新不追改已有说明书、交接或采用要求。':'先明确工作范围，真实记录来源与限制。',at:CT.now(),source:'本候选合成示例，不是生产迁移'}];
    c.ctNodes=c.id==='c01'?[{id:'cn-01',title:'完成首轮新客问题梳理',due:'12 月 12 日',status:'pending',note:'节点由人工核对，不按任务比例自动完成。',history:[]}]:[];
    c.goalId=c.id==='c01'?'g01':c.id==='c02'?'g02':null;c.goalVersion=CT.goal(c.goalId)?.version||null;
   }
   for(const t of D.state.tasks){t.projectId=null;t.ctStrategyId=['t01','t02'].includes(t.id)?'cs-01':['t03','t04'].includes(t.id)?'cs-02':t.id==='t05'?'cs-03':null;t.ctWorkKind='collaborative';t.ctHistory=[];}
   const own=CT.makeTask('整理本周新客反馈','c01','cs-01','归纳本周收到的问题，保留原始出处。','self','林悦');own.id='ct-self-01';own.code='TASK-046';D.state.tasks.unshift(own);
   const independent=CT.makeTask('整理下周例会的讨论事项',null,null,'先记下要处理的事，稍后再决定是否归入 Case。','self','林悦');independent.id='ct-independent-01';independent.code='TASK-047';D.state.tasks.unshift(independent);
  }
  D.state.personal??={};D.ui.ctGoalId??=D.state.personal.ctGoalView?.id;D.ui.ctGoalVersion??=D.state.personal.ctGoalView?.version;
  const cid=D.ui.route?.startsWith('case/')?D.ui.route.split('/')[1]:null;if(cid&&D.state.personal.ctCaseTabs?.[cid])D.ui.caseTab=D.state.personal.ctCaseTabs[cid];
  for(const g of D.state.goals){g.workspaceId??=D.state.workspace.id;g.g??={schema:11,revision:0,tracking:'active',archived:false,round:1,events:[],operations:{},judgements:[],notes:[],management:[],summarySelections:{}};for(const v of g.definitions||[])if(v.prototype)v.workspaceId??=D.state.workspace.id;}
  D.state.projects=[];D.state.strategies=[];
  for(const c of D.state.cases){c.ctStrategies??=[];c.ctTaskRefs??=[];c.ctGoalHistory??=[];c.ctNodes??=[];c.ctSharedVersions??=[];c.ctHistory??=[];c.references=(c.references||[]).filter(r=>r.kind!=='strategy'&&r.kind!=='project');}
  for(const t of D.state.tasks)t.projectId=null;
  for(const a of D.state.assets||[])delete a.strategyId;
 };
 CT.ensure();
 const rawSave=D.save;CT.lastGood=copy(D.state);
 D.save=(...args)=>{if(D.ui.ctGoalId){D.state.personal??={};D.state.personal.ctGoalView={id:D.ui.ctGoalId,version:D.ui.ctGoalVersion};}const ok=rawSave(...args);if(ok!==false)CT.lastGood=copy(D.state);return ok;};
 CT.save=message=>{CT.ensure();try{if(D.save()===false){D.state=copy(CT.lastGood);D.error('保存未成功，正式记录保持原样；当前输入仍在表单，请修复保存条件后重试。');return false;}}catch{D.state=copy(CT.lastGood);D.error('本次无法保存，正式记录未改变，当前输入保留。');return false;}if(!D.ui.modal)D.render();if(message)D.toast(message);return true;};
 if(typeof D.toast==='function')D.save();
 const source=D.tSource;D.tSource=t=>!t.caseId?{caseState:{status:'none'},projectState:null,case:null,project:null,anomaly:false,warnings:[]}:source({...t,projectId:null});
 D.tCanNewWork=t=>!!D.tTask(t?.id)&&(!t.caseId||CT.activeCase(CT.case(t.caseId)));
 D.pCanMoveTask=()=>false;
})(window.Demo);
