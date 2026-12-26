import {uiText,uiLabel} from './language.ts';
import {useRef,useState} from 'react';
import type {CaseStrategyView} from '../shared/case-strategy-contracts.ts';
import type {ManagementDirectory} from '../shared/management-contracts.ts';
import {createManagementClient,ManagementClientError} from './management-api.ts';
import {createTaskClient} from './task-api.ts';
import {generation} from './workspace-generation.ts';
import {readTaskDraft,writeTaskDraft} from './task-draft-storage.ts';
import {SuggestText} from './quick-note.tsx';
import {Sheet,Option} from './six-layer.tsx';

type Draft={name:string;strategy:string;op:string;pending:boolean;revision:number;version:number};
function blank():Draft{return {name:'',strategy:'',op:crypto.randomUUID(),pending:false,revision:0,version:0}}
function valid(x:unknown):x is Draft{
 const d=x as Draft;
 return typeof d?.name==='string'&&typeof d.strategy==='string'&&typeof d.pending==='boolean'&&
 typeof d.op==='string'&&/^[a-f0-9-]{36}$/.test(d.op)&&Number.isInteger(d.revision)&&Number.isInteger(d.version);
}
export function CaseNote({directory,view,saved,open,goal}:{goal?:{id:string;version:number;name:string};directory:ManagementDirectory;view?:CaseStrategyView;saved(id:string):void;open(id:string):void}){
 const w=directory.workspace.id,a=directory.actor.id,item=view?.item,field=useRef<HTMLTextAreaElement>(null);
 const key=['aurora.six.entry',generation,w,a,item?.id??(goal?'goal.'+goal.id+'.'+goal.version:'cases'),item?.round??0].join('.');
 const [initial]=useState(()=>readTaskDraft(key,valid)),raw=useRef(initial.raw);
 const [draft,set]=useState(()=>initial.state==='ready'?initial.value:{...blank(),name:goal?.name??''}),[busy,lock]=useState(false),[duplicate,confirm]=useState('');
 const [error,warn]=useState(initial.state==='unreadable'?'本机稿不可读，请核对后重试。':'');
 const {name,strategy,pending}=draft;
 function keep(next:Draft){
  if(!next.name.trim()&&!next.pending&&initial.state!=='unreadable'){
   next={...next,strategy:''};
   if(raw.current===null){warn('');set(next);return true}
   try{if(localStorage.getItem(key)===raw.current){localStorage.removeItem(key);raw.current=null;warn('');set(next);return true}}catch{/* Preserve the previous receipt. */}
   warn('未清除原记录，请刷新核对。');return false;
  }
  if(initial.state!=='unreadable'&&writeTaskDraft(key,raw.current,next,valid)){
   raw.current=JSON.stringify(next);warn('');set(next);return true;
  }
  warn('本机写入失败或其他窗口已改稿。请复制文字并刷新核对。');return false;
 }
 function change(n:Draft){if(!busy&&!pending){set(n);keep(n)}}
 async function send(force=false){
  if(busy||!name.trim())return;
  if(!pending&&/[\r\n]/.test(name)){warn('请将名称整理为一行。');return}
  if(!pending&&!force&&!item){
   const match=directory.cases.find(x=>x.name.normalize('NFKC').trim().toLowerCase()===name.normalize('NFKC').trim().toLowerCase());if(match){confirm(match.id);return}
  }
  const s=view?.strategies.find(x=>x.id===strategy&&x.state==='active');
  if(!pending&&strategy&&!s){warn('策略已变化，请重新选择。');return}
  const next=pending?draft:{...draft,pending:true,revision:item?.revision??0,version:s?.revision??0};
  if(!keep(next))return;
  lock(true);
  const base={workspaceId:w,operationId:next.op,name:name.trim(),...(goal?{mainGoal:{goalId:goal.id,version:goal.version,requireCurrent:true as const}}:{})};
  try{
   let id:string|undefined;
   if(item){
    const api=createTaskClient(),payload={...base,caseId:item.id,...(strategy?{strategyId:strategy,expectedCaseRevision:next.revision,expectedStrategyRevision:next.version}:{})};
    const task=pending?await api.lookupCreation(payload):(await api.write('/api/tasks',payload)).item;
    if(!task){if(keep({...next,pending:false}))warn('未查到原结果，可用原编号重试。');return}
    if(task.caseId!==item.id||task.workspaceId!==w)throw Error();
    id=task.id;
   }else{
    const api=createManagementClient(),path='/api/cases';
    const result=pending?await api.resolve(path,base):await api.write(path,base);
    if(result.item.kind!=='case'||result.item.workspaceId!==w)throw Error();
    id=result.item.id;
   }
   if(keep(blank())){saved(id);field.current?.focus()}
  }catch(e){
   if(e instanceof ManagementClientError&&(e.knownUnapplied||!pending&&['INVALID_INPUT','REVISION_CONFLICT','PARENT_CLOSED','INVALID_STATE','FORBIDDEN','NOT_FOUND'].includes(e.code))){
    if(keep({...next,pending:false}))warn('未保存，请核实内容与最新状态。');
   }else warn('结果待核，已保留原输入。');
  }finally{lock(false)}
 }
 return <div className="sc-note">
 <div><span aria-hidden="true">＋</span><textarea data-focus={goal?true:undefined} ref={field} rows={1} placeholder={item?uiText('在本案记一件事'):uiText('新建 Case，输入名称')} readOnly={busy||pending}
 value={name} onChange={e=>change({...draft,name:e.target.value})} onKeyDown={e=>{
  if(e.key==='Enter'&&!e.nativeEvent.isComposing&&e.keyCode!==229){e.preventDefault();if(!pending)void send()}
 }}/>
 {item&&!pending&&<SuggestText field={field} w={w} a={a} label="提炼这一件事" value={name} apply={text=>change({...draft,name:text})}/>}
 {goal&&!pending&&<button className="sx-main" disabled={busy||!name.trim()} onClick={()=>void send()}>{uiText("确认创建")}</button>}{pending&&<button disabled={busy} onClick={()=>void send()}>{uiText("核对原结果")}</button>}</div>
 {view&&name.trim()&&<small>{uiText("归入 ")}{view.item.name}　<select disabled={pending||busy} aria-label={uiText("任务策略")} value={strategy} onChange={e=>change({...draft,strategy:e.target.value})}>
 <option value="">{uiText("不分策略")}</option>{view.strategies.filter(x=>x.state==='active').map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></small>}
 {error&&<p role="alert">{uiLabel(error)}</p>}
 {duplicate&&<Sheet style="panel" title={uiText("已有同名 Case")} close={()=>confirm('')}>
 <Option name={uiText("查看原案")} click={()=>{confirm('');open(duplicate)}}/><Option name={uiText("另建同名 Case")} click={()=>{confirm('');void send(true)}}/></Sheet>}
 </div>
}
