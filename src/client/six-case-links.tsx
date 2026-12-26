import {uiText,uiLabel} from './language.ts';
import {useEffect,useRef,useState,type ComponentProps} from 'react';
import type {CaseStrategyView} from '../shared/case-strategy-contracts.ts';
import {CaseStrategyReader,StrategyForm} from './case-strategies.tsx';
import {createTaskClient} from './task-api.ts';
import {useHub} from './workspace-hub-state.ts';
import type {Tools} from './six-cases.tsx';
import {AssistantEntry} from './assistant.tsx';
import {Option,Sheet} from './six-layer.tsx';

type Request=ComponentProps<typeof StrategyForm>['request'];
export function CaseLinks({view,tools:t}:{view:CaseStrategyView;tools:Tools}){
 const {item,strategies,tasks,references}=view,h=useHub();
 const reading=useRef<AbortController|null>(null);
 useEffect(()=>()=>reading.current?.abort(),[]);
 const [page,show]=useState(''),[request,edit]=useState<Request>(),[version,read]=useState(0);
 const [filter,search]=useState(''),[error,warn]=useState(''),[busy,wait]=useState(false);
 const closed=item.status==='closed',s=strategies.find(x=>x.id===page);
 const close=()=>{reading.current?.abort();wait(false);show('');search('');warn('')};
 async function associate(id:string){
  wait(true);warn('');
  const controller=new AbortController();reading.current=controller;
  try{
   const task=await createTaskClient().detail(item.workspaceId,id,controller.signal);
   if(controller.signal.aborted)return;
   if(task.item.caseId){warn('任务已有关联，请重新核对。');return}
   t.form({mode:'associate',task,caseId:item.id});
  }catch{if(!controller.signal.aborted)warn('原任务不可读。')}finally{if(!controller.signal.aborted)wait(false)}
 }
 return <>
 {strategies.map(x=><Option key={x.id} name={x.name} value={(x.state==='inactive'?uiText('已停用 · '):'')+tasks.filter(r=>r.strategyId===x.id).length+uiText(' 件任务 · V')+x.version} click={()=>show(x.id)}/>)}
 {!closed&&<>
 <Option name={uiText("添加策略")} click={()=>edit({kind:'create',item})}/>
 <Option name={uiText("关联独立任务")} click={()=>show('关联独立任务')}/>
 {!!tasks.length&&!!strategies.length&&<Option name={uiText("调整任务策略")} click={()=>show('调整任务策略')}/>}
 </>}
 <Option name={uiText("跨案引用")} value={references.length} click={()=>show('跨案引用')}/>
 {s&&<Sheet title={s.name} close={close} extra={<AssistantEntry modal className="sx-icon sx-spark" symbol={uiText("讨论策略")}
 target={{kind:'case',object:item.id,part:'strategy',version:s.version,record:s.id}}>✧</AssistantEntry>}>
 <div className="sc-pad"><small>{s.code} · V{s.version}</small><p>{s.body}</p>
 <div className="sc-actions">
 {(!closed||s.state==='active')&&<button onClick={()=>edit({kind:s.state==='active'?'deactivate':'restore',item,strategy:s})}>{s.state==='active'?uiText('停用'):uiText('恢复')}</button>}
 <button onClick={()=>edit({kind:closed?'correct':'edit',item,strategy:s})}>{closed?uiText('留痕更正'):uiText('修订策略')}</button>
 <button onClick={()=>read(s.version)}>{uiText("历史")}</button>
 {!closed&&s.state==='active'&&<button onClick={()=>t.form({mode:'create',caseId:item.id,strategyId:s.id})}>{uiText("新建任务")}</button>}</div>
 {tasks.filter(r=>r.strategyId===s.id).map(r=><Option key={r.item.id} name={r.item.name} click={()=>t.go('/tasks/'+r.item.id)}/>)}
 {!!version&&<CaseStrategyReader w={item.workspaceId} caseId={item.id} id={s.id} number={version} close={()=>read(0)} readVersion={read}/>}</div></Sheet>}
 {page==='跨案引用'&&<Sheet title={uiLabel(page)} close={close}>
 {!closed&&<Option name={uiText("引用已有任务")} click={()=>edit({kind:'add_ref',item})}/>}
 {references.map(r=><div key={r.reference.id}>
 {r.task.state==='ready'?<Option name={r.task.item.name} click={()=>t.go('/tasks/'+r.reference.taskId)}/>:<p>{uiText("原任务不可读")}</p>}
 <button className="text-link" onClick={()=>edit({kind:'remove_ref',item,taskId:r.reference.taskId})}>{uiText("撤销引用")}</button></div>)}
 <details><summary>{uiText("引用历史")}</summary>{view.referenceHistory.map(r=><Option key={r.id} name={(r.action==='add'?uiText('引用'):uiText('撤销'))+' · '+r.recordedAt} click={()=>t.go('/tasks/'+r.taskId)}/>)}</details></Sheet>}
 {page==='调整任务策略'&&<Sheet title={uiLabel(page)} close={close}>{tasks.map(r=>{
  const strategy=strategies.find(y=>y.id===r.strategyId);
  return <Option key={r.item.id} name={r.item.name} value={strategy?.name??uiText('未分组')}
   click={()=>edit({kind:'assign',item,task:r.item,options:strategies,strategy})}/>
 })}</Sheet>}
 {page==='关联独立任务'&&<Sheet title={uiLabel(page)} close={close}>
 <div className="sc-search"><input placeholder={uiText("搜索任务")} aria-label={uiText("筛选独立任务")} value={filter} onChange={e=>search(e.target.value)}/></div>
 {error&&<p role="alert">{uiLabel(error)}</p>}
 {!h?.complete||!h.data?<button onClick={t.changed}>{uiText("范围待核，重读")}</button>:
 h.data.tasks.some(r=>!r.caseId&&r.name.includes(filter))?h.data.tasks.filter(r=>!r.caseId&&r.name.includes(filter)).map(r=>
 <button className="sx-option" disabled={busy} key={r.id} onClick={()=>void associate(r.id)}>{r.name}</button>):<p>{uiText("没有匹配的独立任务")}</p>}
 </Sheet>}
 {request&&<StrategyForm request={request} close={()=>edit(undefined)} changed={t.changed}/>}
 </>
}
