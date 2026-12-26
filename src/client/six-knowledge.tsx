import {uiText,uiLabel} from './language.ts';
import {createContext,useContext,useEffect,useState} from 'react';
import type {MaterialSelection} from '../shared/material-contracts.ts';
import type {KnowledgeDetail} from '../shared/knowledge-contracts.ts';
import type {TaskDetail} from '../shared/task-contracts.ts';
import {availableForCitation} from './brief-state.ts';
import {createBriefClient} from './brief-api.ts';
import {otherTaskWrites} from './self-completion-storage.ts';
import {createTaskClient} from './task-api.ts';
import {materialTaskPreparation} from './material-preparation.ts';
import {createMaterialsClient} from './material-api.ts';
import {CaseTools} from './six-cases.tsx';
import {Option,Sheet} from './six-layer.tsx';

export type Picked={task:string;source:MaterialSelection};
export const KnowledgeActions=createContext<{
 pick(next?:Picked):void;pending:Picked|undefined;cloud():void;menu():void
}|null>(null);

export function UseKnowledge({data,close}:{data:KnowledgeDetail;close():void}){
 const actions=useContext(KnowledgeActions)!,tools=useContext(CaseTools)!;
 const [tasks,set]=useState<TaskDetail[]>(),[error,fail]=useState(''),[q,search]=useState('');
 const {workspaceId,id,version,fingerprint,snapshot}=data.version;
 const [excerpt,toggle]=useState(false),[selection,select]=useState<{start:number;end:number}>();
 const source:MaterialSelection={reference:{kind:'knowledge',workspaceId,id,version,fingerprint},range:excerpt&&selection?{kind:'excerpt',...selection}:{kind:'full'}};
 useEffect(()=>{
  const c=new AbortController();
  void Promise.all([createTaskClient().directory(c.signal),createMaterialsClient().read(workspaceId,{reference:source.reference,range:{kind:'full'}},c.signal)])
   .then(async ([list,read])=>{
    if(c.signal.aborted)return;
    if(list.workspace.id!==workspaceId||read.state!=='ready')throw Error();
    const visible=list.tasks.filter(t=>!['done','terminated'].includes(t.item.status)&&
     t.item.name.includes(q.trim())&&(t.parent.state==='none'||t.parent.state==='ready'&&t.parent.item.status!=='closed'));
    const ready:TaskDetail[]=[];
    const client=createBriefClient();
    for(let i=0;i<visible.length;i+=4){
     c.signal.throwIfAborted();
     const batch=await Promise.all(visible.slice(i,i+4).map(async t=>{
      try{
       const v=await client.view(workspaceId,t.item.id,c.signal);
       return v.item.revision===t.item.revision&&v.actor.id===list.actor.id&&!otherTaskWrites(workspaceId,t.item.id)&&availableForCitation(v);
      }catch{return false}
     }));
     batch.forEach((ok,j)=>{if(ok)ready.push(visible[i+j]!)});
     if(!c.signal.aborted)set([...ready]);
     if(ready.length>=30)break;
    }
    if(!c.signal.aborted)set(ready);
   }).catch(()=>{if(!c.signal.aborted)fail('暂时无法核对本版或可用任务。请返回原文重试。')});
  return ()=>c.abort()
 },[workspaceId,id,version,fingerprint,q]);
 return <Sheet title={uiText("用于任务")} close={close} style="panel">
 <p className="sx-muted">{snapshot.name} · v{version}{uiText("　仅加入本人稿")}</p>
 <button className="text-link" onClick={()=>{toggle(!excerpt);select(undefined)}}>{excerpt?uiText('改用全文'):uiText('仅引用选段')}</button>
 {excerpt&&<textarea className="sk-filter" rows={5} aria-label={uiText("选择连续原文")} readOnly value={snapshot.body} onSelect={e=>{
  const {value,selectionStart:a,selectionEnd:b}=e.currentTarget;
  select(value.slice(a,b).trim()?{start:Array.from(value.slice(0,a)).length,end:Array.from(value.slice(0,b)).length}:undefined)
 }}/>}
 {error?<p role="alert">{uiLabel(error)}</p>:excerpt&&!selection?<p>{uiText("请在原文中选择连续的一段。")}</p>:<>
 {tasks&&<Option name={uiText("新建任务")} click={()=>{close();tools.form({...materialTaskPreparation(source.reference,snapshot.name),materials:[source]})}}/>}
 <input className="sk-filter" type="search" placeholder={uiText("选择已有任务")} value={q} onChange={e=>{set(undefined);search(e.target.value)}}/>
 {!tasks?<p>{uiText("正在核对…")}</p>:!tasks.length?<p>{uiText("没有匹配的可编辑任务")}</p>:null}
 {!!tasks&&tasks.length>=30&&<p>{uiText("先列出匹配项，请输入名称缩小范围。")}</p>}
 {tasks?.filter(t=>t.item.name.includes(q.trim())).map(({item})=><Option key={item.id} name={item.name}
 click={()=>{actions.pick({task:item.id,source});tools.go('/tasks/'+item.id)}}/>)}
 </>}
 </Sheet>
}
