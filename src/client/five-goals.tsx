import {uiText,uiLabel} from './language.ts';
import {createContext,useContext,useEffect,useState} from 'react';
import {decisionKey,type DecisionMap} from '../shared/decision-map-contracts.ts';
import type {GoalDetail} from '../shared/goal-management-contracts.ts';
import type {GoalLinkReceipt} from '../shared/goal-contracts.ts';
import type {ManagementDirectory} from '../shared/management-contracts.ts';
import {readDecisionMap} from './decision-map-api.ts';
import {createGoalManagementClient} from './goal-management-api.ts';
import {createManagementClient,managementValidation as v,ManagementClientError} from './management-api.ts';
import {readCaseGoal} from './case-goal-api.ts';
import {retainGcoreOperation,releaseGcoreOperation} from './gcore-recovery.tsx';
import {materialTaskPreparation} from './material-preparation.ts';
import {CaseTools} from './six-cases.tsx';
import {CaseNote} from './six-case-note.tsx';
import {GoalDefinitionEditor} from './goal-definition-editor.tsx';
import {GoalManagementForm} from './goal-management-form.tsx';
import {GoalFacts} from './six-goal-facts.tsx';
import {Sheet,Option} from './six-layer.tsx';
import {Icon} from './ui.tsx';
import {goalEntryPrefix} from './goal-definition-drafts.ts';

type Target={id:string;version:number};
type Draft={key:string;name:string};
export type FocusGoal=Draft|Target;
export const OpenGoal=createContext<(g:FocusGoal)=>void>(()=>{});
const prefix=(d:ManagementDirectory)=>goalEntryPrefix(d.workspace.id,d.actor.id);
export function newDraft(d:ManagementDirectory,name=''):Draft{return {key:prefix(d)+crypto.randomUUID(),name}}
export function drafts(d:ManagementDirectory){
 const list:Draft[]=[];let failed=false;
 try{
  const start=prefix(d);
  for(const key of Object.keys(localStorage)){
   if(!key.startsWith(start)||!v.id(key.slice(start.length)))continue;
   try{const {name,purpose,criterion}=JSON.parse(localStorage.getItem(key)!).fields;
    if(![name,purpose,criterion].every(x=>typeof x==='string'))failed=true;else if(name.trim()||purpose.trim()||criterion.trim())list.push({key,name:name.trim()||'未命名目标'})
   }catch{failed=true}
  }
 }catch{failed=true}
 return {list,failed}
}
export function useGraph(w:string,refresh:number,query=''){
 const [result,set]=useState<{key:string;data?:DecisionMap}>();
 const key=JSON.stringify([w,refresh,query]);
 useEffect(()=>{
  if(query==='idle')return;
  const c=new AbortController();
  const timer=setTimeout(()=>void readDecisionMap(w,c.signal).then(data=>{
   if(!c.signal.aborted)set({key,data})
  },()=>{if(!c.signal.aborted)set({key})}),query?90:0);
  return ()=>{clearTimeout(timer);c.abort();set(undefined)}
 },[key]);
 const loading=result?.key!==key,data=loading?undefined:result?.data;
 return {nodes:data?.workspaceId===w&&data.state!=='unavailable'?data.nodes:[],error:!loading&&data?.state!=='ready',loading}
}
export function GroupedCases({free,query,open}:{free:boolean;query:string;open(id:string):void}){
 const t=useContext(CaseTools)!,d=t.directory,select=useContext(OpenGoal),{nodes,error,loading}=useGraph(d.workspace.id,t.refresh);
 const q=query.trim().toLowerCase(),matches=(s:string)=>s.toLowerCase().includes(q);
 const cases=nodes.filter(x=>x.kind==='case'&&x.status!=='closed'),own=error||loading?{list:[],failed:false}:drafts(d);
 const row=(c:typeof nodes[number])=><button className="sc-row five-sub" key={c.key} data-origin={c.objectId} onClick={()=>{t.rows.set('cases',c.objectId);open(c.objectId)}}><Icon name="folder"/><strong>{c.title}</strong><small>{c.status==='active'?uiText('推进中'):uiText('待观察')}</small></button>;
 const groups=nodes.filter(x=>x.kind==='goal').map(g=>{
  const children=cases.filter(x=>x.goalKey===g.key&&(matches(g.title)||matches(x.title)));
  if(!children.length&&(!matches(g.title)||!g.currentDefinition))return null;
  return <section key={g.key}><button className="sc-row five-group" onClick={()=>select({id:g.objectId,version:g.version!})}><Icon name="target"/><strong>{g.title}</strong><small>V{g.version} · {children.length}{uiText(" 个 Case")}</small></button>{children.map(row)}</section>
 }).filter(Boolean);
 const independent=error?[]:cases.filter(c=>!c.goalKey&&matches(c.title)),saved=own.list.filter(g=>matches(g.name));
 return <><div className="sc-actions"><button onClick={()=>t.go('/cases')}>{uiText("返回目录")}</button>{!free&&<button onClick={()=>select(newDraft(d))}>{uiText("新建目标")}</button>}</div>
 {(error||own.failed)&&<p role="alert">{uiText("部分资料未能核对，原记录保留。")}<button onClick={t.changed}>{uiText("重试")}</button></p>}
 {!free&&<>{saved.map(g=><button className="sc-row" key={g.key} onClick={()=>select(g)}><strong>{g.name}</strong><small>{uiText("目标草稿")}</small></button>)}{groups}</>}
 {!free&&!!independent.length&&<p>{uiText("未关联目标")}</p>}{independent.map(row)}
 {loading?<p>{uiText("读取中…")}</p>:!error&&!own.failed&&!independent.length&&(free||!groups.length&&!saved.length)&&<p>{uiText("没有匹配项")}</p>}</>
}
export function MainTarget({id}:{id:string}){
 const t=useContext(CaseTools)!,select=useContext(OpenGoal),w=t.directory.workspace.id;
 const [value,set]=useState<Awaited<ReturnType<typeof readCaseGoal>>>(),[failed,fail]=useState(false);
 useEffect(()=>{const c=new AbortController();set(undefined);fail(false);void readCaseGoal(w,id,c.signal).then(x=>{if(!c.signal.aborted)set(x)},()=>{if(!c.signal.aborted)fail(true)});return ()=>c.abort()},[w,id,t.refresh]);
 if(failed)return <button className="text-link" onClick={t.changed}>{uiText("主目标未核全，重试")}</button>;
 const g=value?.item.id===id&&value.definition;
 return g?<button className="five-target" aria-label={uiText('主目标 ')+g.name+' V'+g.version} onClick={()=>select({id:g.id,version:g.version})}><Icon name="target" size={16}/>{g.name} · V{g.version}</button>:null
}
export function GoalDialog({value,close}:{value:FocusGoal;close():void}){
 const t=useContext(CaseTools)!,select=useContext(OpenGoal),w=t.directory.workspace.id;
 if('key' in value)return <GoalDefinitionEditor personal={value} w={w} currentRevision={0} base={null} close={close} saved={g=>{t.changed();select({id:g.id,version:g.version})}}/>;
 return <TargetDialog target={value} close={close}/>
}
function TargetDialog({target,close}:{target:Target;close():void}){
 const t=useContext(CaseTools)!,d=t.directory,w=d.workspace.id,{id,version}=target,select=useContext(OpenGoal);
 const [detail,set]=useState<GoalDetail>(),[page,show]=useState(''),[error,warn]=useState(''),[busy,lock]=useState(false);
 const [pick,choose]=useState<{id:string;name:string;revision:number}>();
 const {nodes,error:partial}=useGraph(w,t.refresh);
 useEffect(()=>{const c=new AbortController();void createGoalManagementClient().detail(w,id,version,c.signal).then(r=>{if(!c.signal.aborted)set(r)},()=>{if(!c.signal.aborted)warn('目标读取失败，请重试。')});return ()=>c.abort()},[w,id,version,t.refresh]);
 const g=detail?.definition,cases=nodes.filter(x=>x.kind==='case'),current=detail?.item.currentVersion===version&&detail.item.tracking==='active'&&!detail.item.archived;
 const go=(cid:string)=>{close();t.go('/cases/'+cid)};
 async function bind(){
  if(!pick||busy)return;
  lock(true);warn('');
  const payload={workspaceId:w,operationId:crypto.randomUUID(),expectedRevision:pick.revision,goalId:id,version,unboundOnly:true};
  const path='/api/cases/'+pick.id+'/goal';
  try{
   retainGcoreOperation({path,payload});
   await createManagementClient().request(path,(x):x is GoalLinkReceipt=>v.record(x)&&x.contract==='aurora.goal-link/1'&&x.workspaceId===w&&x.operationId===payload.operationId&&v.root(x.item)&&x.item.id===pick.id&&v.record(x.relation)&&x.relation.goalId===id&&x.relation.version===version,payload);
   releaseGcoreOperation(w,payload.operationId);show('');choose(undefined);t.changed()
  }catch(e){
   if(e instanceof ManagementClientError&&['REVISION_CONFLICT','INVALID_STATE','PARENT_CLOSED','NOT_FOUND','FORBIDDEN'].includes(e.code)){
    releaseGcoreOperation(w,payload.operationId);warn('关联条件已变化，请重新核对。');choose(undefined);show('');t.changed()
   }else warn('关联结果待核，请核对原操作。')
  }finally{lock(false)}
 }
 return <Sheet title={g?.name??uiText('目标')} close={close}>
 <div className="sc-pad five-detail">{error&&<p role="alert">{uiLabel(error)}</p>}
 {g&&detail&&<><small>V{version}{!current&&uiText(' · 历史或已结束')}</small><p>{g.purpose}</p><blockquote>{g.criterion}</blockquote>
 <strong>{uiText("关联 Case")}</strong>
 {partial&&<p role="alert">{uiText("关联信息未核全")}</p>}
 {cases.filter(c=>c.goalKey===decisionKey('goal',id,version)).map(c=><Option key={c.key} name={c.title} click={()=>go(c.objectId)}/>)}
 {current&&<div className="sc-actions"><button className="sx-main" onClick={()=>show('create')}>{uiText("新建 Case")}</button><button onClick={()=>show('bind')}>{uiText("关联已有 Case")}</button></div>}
 <GoalFacts detail={detail} version={version}/>
 {current&&<div className="sc-actions"><button onClick={()=>show('observation')}>{uiText("记实绩")}</button><button onClick={()=>show('judgement')}>{uiText("本人判断")}</button></div>}
 {(page==='observation'||page==='judgement')&&<GoalManagementForm detail={detail} request={{kind:page,action:'record'}} onClose={()=>show('')} saved={()=>{show('');t.changed()}}/>}
 {current&&<Option name={uiText("修订定义")} click={()=>show('edit')}/>}
 <Option name={uiText("定义与版本")} click={()=>{close();t.goals('/goals?goal='+id+'&version='+version)}}/>
 <Option name={uiText("星图")} click={()=>{close();t.star()}}/>
 <Option name={uiText("引用本版建独立任务")} click={()=>{close();t.form(materialTaskPreparation({kind:'goal_definition',workspaceId:w,goalId:id,version},'围绕：'+g.name))}}/>
 {page==='edit'&&<GoalDefinitionEditor w={w} base={g} currentRevision={detail.item.revision} close={()=>show('')} saved={n=>{t.changed();show('');select({id,version:n.version})}}/>}
 {page==='create'&&<Sheet title={uiText("新建 Case")} close={()=>show('')} style="panel"><div className="sc-pad"><small>{uiText("主目标 · ")}{g.name} V{version}</small><CaseNote directory={d} goal={g} open={go} saved={cid=>{t.changed();go(cid)}}/></div></Sheet>}
 {page==='bind'&&<Sheet title={pick?uiText('确认关联'):uiText('关联已有 Case')} close={()=>{show('');choose(undefined)}}>
 <div className="sc-pad"><p>{g.name} · V{version}</p>{error&&<p role="alert">{uiLabel(error)}</p>}
 {pick?<><p>{pick.name}</p><button className="sx-main" disabled={busy} onClick={()=>void bind()}>{uiText("确认关联")}</button></>:<>
 <small>{uiText("仅列未设主目标的在办 Case")}</small>
 {partial?<p>{uiText("未能核全，请刷新后再试。")}</p>:cases.filter(c=>!c.goalKey&&c.status!=='closed').map(c=><Option key={c.key} name={c.title} click={()=>{
 const item=d.cases.find(x=>x.id===c.objectId);if(item)choose({id:item.id,name:item.name,revision:item.revision});else warn('请刷新后重试。')
 }}/>)}</>}</div></Sheet>}
 </>}</div></Sheet>
}
