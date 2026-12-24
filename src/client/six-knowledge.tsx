import {createContext,useContext,useEffect,useState} from 'react';
import type {MaterialSelection} from '../shared/material-contracts.ts';
import type {KnowledgeDetail} from '../shared/knowledge-contracts.ts';
import type {TaskDetail} from '../shared/task-contracts.ts';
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
 const source:MaterialSelection={reference:{kind:'knowledge',workspaceId,id,version,fingerprint},range:{kind:'full'}};
 useEffect(()=>{
  const c=new AbortController();
  void Promise.all([createTaskClient().directory(c.signal),createMaterialsClient().read(workspaceId,source,c.signal)])
   .then(([list,read])=>{
    if(c.signal.aborted)return;
    if(list.workspace.id!==workspaceId||read.state!=='ready')throw Error();
    set(list.tasks.filter(t=>!['done','terminated'].includes(t.item.status)));
   }).catch(()=>{if(!c.signal.aborted)fail('暂时无法核对本版或可用任务。请返回原文重试。')});
  return ()=>c.abort()
 },[workspaceId,id,version,fingerprint]);
 return <Sheet title="用于任务" close={close} style="panel">
 <p className="sx-muted">{snapshot.name} · v{version}　仅加入本人稿</p>
 {error?<p role="alert">{error}</p>:!tasks?<p>正在核对…</p>:<>
 <Option name="新建任务" click={()=>{close();tools.form(materialTaskPreparation(source.reference,snapshot.name))}}/>
 <input className="sk-filter" type="search" placeholder="选择已有任务" value={q} onChange={e=>search(e.target.value)}/>
 {tasks.filter(t=>t.item.name.includes(q.trim())).map(({item})=><Option key={item.id} name={item.name}
 click={()=>{actions.pick({task:item.id,source});tools.go('/tasks/'+item.id)}}/>)}
 </>}
 </Sheet>
}
