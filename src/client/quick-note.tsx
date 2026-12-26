import {uiText,uiLabel} from './language.ts';
import {editWorkspacePersonal,loadWorkspacePersonal} from './workspace-personal.ts';
import {readMail} from './mail-api.ts';
import {workDay} from '../shared/daily.ts';
import {move,realDate} from '../shared/calendar.ts';
import {Landing,type HomeActions} from './five-home.tsx';
import {useEffect,useRef,useState} from 'react';
import type {ManagementDirectory} from '../shared/management-contracts.ts';
import {compositionBoundary} from '../shared/assistant.ts';
import {quickReceipt} from './task-forms.tsx';
import {createTaskClient} from './task-api.ts';
import {ManagementClientError} from './management-api.ts';
import {DispatchImport,ImportDialog} from './dispatch-import.tsx';
import {readTaskDraft,writeTaskDraft} from './task-draft-storage.ts';
import {generation} from './workspace-generation.ts';
import {usePreparation} from './preparation.tsx';
import {Icon} from './ui.tsx';
import {Option,Sheet,Spark} from './six-layer.tsx';

const api=createTaskClient();
const blank={name:'',body:'',owner:'',dueDate:'',caseId:'',priority:'normal',purpose:''};
type Note=typeof blank;
type Entry={date?:string;today?:string;task?:string;action?:string;note:Note;op:string;pending:boolean};
function valid(x:unknown):x is Entry{
 const e=x as Entry;
 return !!e?.note&&(e.date===undefined||realDate(e.date)&&!!e.today&&realDate(e.today))&&typeof e.op==='string'&&/^[a-f0-9-]{36}$/.test(e.op)&&typeof e.pending==='boolean'&&
 Object.keys(blank).every(k=>typeof e.note[k as keyof Note]==='string');
}
type Props={plan?:string|undefined;calendar?:{filter(n:string):void;created():void};landing?:HomeActions;empty:boolean;directory:ManagementDirectory;navigate(path:string):void;changed():void};
export function SuggestText({w,a,label,value,apply,field,direction:instruction}:{direction?:string;w:string;a:string;label:string;value:string;apply(s:string):void;field:React.RefObject<HTMLTextAreaElement|null>}){
 const ai=usePreparation(w,a,!!value.trim()),[choice,choose]=useState<{before:string;after:string;epoch:number}>(),[undo,setUndo]=useState<{after:string;before:string}>();
 const [intent,setIntent]=useState<string>(),[request,setRequest]=useState('');
 const current=useRef(value);current.current=value;
 function start(direction=''){
  const el=field.current,from=el?.selectionStart??0,to=el?.selectionEnd??0;
  const part=from===to?value:value.slice(from,to);
  if(!part.trim())return;
  choose(undefined);setIntent(undefined);
  void ai.start({textOnly:true,topic:{kind:'workspace',object:w,version:1,part:'compose',record:crypto.randomUUID()},
   question:(direction||instruction||label)+compositionBoundary+part,
   current:()=>current.current===value,complete:r=>choose({before:value,after:from===to?r.answer:value.slice(0,from)+r.answer+value.slice(to),epoch:r.epoch})});
 }
 return <>{!!value.trim()&&<Spark name={uiText(label)} click={()=>label==='整理长文'?setIntent(value):start()} disabled={ai.loading}/>}
 <div className="sx-response">{ai.control}
 {intent===value&&<section>
 <label>{uiText("想怎样整理？")}<input placeholder={uiText("例如，先讨论还缺哪些信息")} value={request} onChange={e=>setRequest(e.target.value)}/></label>
 <button type="button" onClick={()=>start(request.trim()||'梳理要点')}>{uiText("整理")}</button>
 <button type="button" onClick={()=>start('将本人输入按事项分条')}>{uiText("分条")}</button>
 <button type="button" onClick={()=>setIntent(undefined)}>{uiText("取消")}</button></section>}
 {choice&&choice.before===value&&ai.policy?.valid&&choice.epoch===ai.policy.epoch&&<section><p>{choice.after}</p>
 <button type="button" onClick={()=>{apply(choice.after);setUndo(choice);choose(undefined)}}>{uiText("采用到本人稿")}</button>
 <button type="button" onClick={()=>choose(undefined)}>{uiText("放弃")}</button></section>}
 {undo&&undo.after===value&&<button type="button" onClick={()=>{apply(undo.before);setUndo(undefined)}}>{uiText("撤销采用")}</button>}</div></>
}

export function QuickNote({plan,calendar,landing,empty,directory,navigate,changed}:Props){
 const w=directory.workspace.id,a=directory.actor.id;
 const key=[landing?'aurora.start':calendar?'aurora.calendar-entry':'aurora.quick',generation,w,a].join('.');
 const [initial]=useState(()=>readTaskDraft(key,valid));
 const raw=useRef(initial.raw),busy=useRef(false),input=useRef<HTMLTextAreaElement>(null),body=useRef<HTMLTextAreaElement>(null);
 const [entry,set]=useState<Entry>(()=>initial.state==='ready'?initial.value:{note:blank,op:crypto.randomUUID(),pending:false});
 const [mode,open]=useState(''),[draft,edit]=useState(blank),[message,notice]=useState(''),[saving,save]=useState(false);
 const {note,pending}=entry;
 const [dropped,drop]=useState<File>();
 const imported=(path:string)=>{open('');changed();navigate(path)};
 useEffect(()=>{
  if(empty&&!pending&&document.activeElement===document.body&&location.pathname==='/')input.current?.focus();
 },[empty]);
 function keep(e:Entry){
  if(initial.state==='unreadable'||!writeTaskDraft(key,raw.current,e,valid)){
   notice('本机暂不能保全输入，或另一窗口已更改此稿。请复制输入后刷新核对。');return false;
  }
  raw.current=JSON.stringify(e);return true;
 }
 function change(n:Note){
  if(pending||busy.current)return;
  const next={...entry,note:n};set(next);notice('');keep(next);
 }
 function focus(){requestAnimationFrame(()=>input.current?.focus())}
 function arrange(){
  if(!note.body&&isLong(note.name)){writeName(note.name);return}
  edit({...note});open(note.body?'long':'arrange')
 }
 function isLong(name:string){return /[\r\n]/.test(name)||name.length>200}
 function writeName(name:string){
  const n={...note,name};change(n);
  if(isLong(name)){edit({...n,name:name.split(/\r?\n/)[0]!.slice(0,200).replace(/[\uD800-\uDBFF]$/u,''),body:note.body||name});open('long')}
 }
 async function submit(n=note,confirmed=false){
  if(busy.current||!n.name.trim())return;
  if(!pending&&!confirmed&&(n.body||isLong(n.name))){arrange();return}
  if(!pending&&isLong(n.name))return;
  const next:Entry=pending?entry:{note:n,op:entry.op,pending:true,...(plan?{date:plan,today:workDay()}:{})};
  if(!keep(next))return;
  set(next);open('');busy.current=true;save(true);notice('');
  const payload={workspaceId:w,operationId:entry.op,name:n.name.trim(),priority:n.priority,caseId:n.caseId||null,dueDate:n.dueDate||null,purpose:n.purpose,
   ...(n.owner.trim()&&n.owner.trim()!=='我'?{owner:{kind:'person',name:n.owner.trim()}}:{}),
   ...(n.body.trim()?{initialBrief:{body:n.body,references:[],providedBy:'',draftOnly:true}}:{})};
  const receipt=quickReceipt(payload,a,n);
  try{
   if(entry.task&&entry.date){await schedule(entry,entry.task);return}
   if(!pending&&!receipt.protect()){
    const failed={...next,pending:false};if(keep(failed))set(failed);
    notice('无法保全待核记录，未提交。请检查浏览器存储。');return;
   }
   const result=pending?await api.lookupCreation(payload):(await api.write('/api/tasks',payload)).item;
   receipt.clear();
   if(!result){
    const retry={...next,pending:false};if(keep(retry))set(retry);
    notice('未查到保存记录。请核实后再提交，仍使用原操作号。');return;
   }
   if(next.date){changed();await schedule(next,result.id);return}
   const clean={note:blank,op:crypto.randomUUID(),pending:false};
   if(keep(clean))set(clean);
   changed();if(landing)navigate('/tasks/'+result.id);else focus();
  }catch(error){
   if(!pending&&error instanceof ManagementClientError&&['INVALID_INPUT','INVALID_STATE','NOT_FOUND','FORBIDDEN','PARENT_CLOSED','REVISION_CONFLICT','BODY_TOO_LARGE'].includes(error.code)){
    receipt.clear();
    const failed={...next,pending:false};
    if(keep(failed))set(failed);
    notice('未保存，输入已保留。请检查内容后重试。');
   }else notice('结果待核对，请先查询原操作。');
  }finally{busy.current=false;save(false)}
 }
 async function schedule(saved:Entry,id:string){
  const retry={...saved,task:id};
  function retain(e:Entry){if(!keep(e))return false;set(e);return true}
  if(!retain(retry)){set(retry);notice('任务已建，安排待重试。空间不足，重开后请核对原操作。');return}
  try{
   const box=await readMail(new AbortController().signal);
   const row=box.threads.find(t=>t.task.item.id===id);
   if(box.workspace.id!==w||box.actor.id!==a||!row?.daily||row.daily.choices.length!==1||saved.today!==workDay()||saved.action&&saved.action!==row.daily.choices[0])throw Error();
   const action=row.daily.choices[0]!;
   if(!retain({...retry,action}))return;
   const current=await loadWorkspacePersonal(w,a);
   await editWorkspacePersonal(w,a,move(current.days??[],{task:id,action},null,saved.date!,saved.today));
   const clean={note:blank,op:crypto.randomUUID(),pending:false};
   if(keep(clean)){set(clean);changed();calendar?.created();focus()}
  }catch{notice('任务已建，安排待重试。日期或办理条件变化时请打开原任务核对。')}
 }
 function field(k:keyof Note,value:string){edit({...draft,[k]:value})}
 const extras=<><label>{uiText("负责人")}<input value={draft.owner} placeholder={uiText("我")} maxLength={100} onChange={e=>field('owner',e.target.value)}/></label>
 <div className="sx-pair"><label>{uiText("期望日期")}<input type="date" value={draft.dueDate} onChange={e=>field('dueDate',e.target.value)}/></label>
 <label>{uiText("优先级")}<select value={draft.priority} onChange={e=>field('priority',e.target.value)}><option value="normal">{uiText("普通")}</option><option value="high">{uiText("高")}</option><option value="low">{uiText("低")}</option></select></label></div>
 <label>{uiText("所属 Case")}<select value={draft.caseId} onChange={e=>field('caseId',e.target.value)}><option value="">{uiText("独立任务")}</option>{directory.cases.filter(c=>c.status==='active').map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
 {draft.caseId&&<p role="status">{uiText("建档后主 Case 固定，不能直接改挂。")}</p>}
 <details><summary>{uiText("用途标签")}</summary><label>{uiText("标签")}<input maxLength={64} value={draft.purpose} onChange={e=>field('purpose',e.target.value)}/></label></details></>;
 const hints=[note.dueDate,note.owner,note.priority!=='normal'?uiText(note.priority==='high'?'高优先级':'低优先级'):'',note.caseId?uiText('归属将固定在 ')+(directory.cases.find(c=>c.id===note.caseId)?.name??'待核 Case'):'',note.purpose,note.body?'含本人稿':''].filter(Boolean);
 if(entry.task&&entry.pending)return <div className="sx-compose"><p role="alert">{uiLabel(message)||uiText('任务已建，安排待重试。')} {entry.date} · {entry.note.name}</p>
 <button className="text-link" disabled={saving} onClick={()=>void submit()}>{uiText("重试安排")}</button>
 <button className="text-link" disabled={saving} onClick={()=>{const clean={note:blank,op:crypto.randomUUID(),pending:false};if(keep(clean)){set(clean);notice('');navigate('/tasks/'+entry.task)}}}>{uiText("保留任务，改为手动安排")}</button></div>;
 if(calendar)return <><div className="vnew"><input data-focus aria-label={uiText("新任务名称")} placeholder={uiText("输入任务名称")} maxLength={200} readOnly={saving||pending} value={note.name}
  onChange={e=>{change({...note,name:e.target.value});calendar.filter(e.target.value)}}
  onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&e.keyCode!==229&&!e.repeat){e.preventDefault();void submit()}}}/>
  <button className="sx-main" disabled={saving||!note.name.trim()} onClick={()=>void submit()}>{pending?uiText('核对原操作'):uiText('新建')}</button></div>{message&&<p role="alert">{uiLabel(message)}</p>}</>;
 if(landing)return <Landing {...landing} directory={directory} initial={note.name} pending={pending} busy={saving} message={uiLabel(message)} navigate={navigate}
 edit={name=>{set({...entry,note:{...note,name}});notice('')}} submit={()=>void submit()}/>;
 const long=mode==='long';
 return <div className="sx-compose">
 {dropped&&<ImportDialog workspace={w} initial={dropped} close={()=>drop(undefined)} navigate={imported}/>}
 <div onDragOver={e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()}} onDrop={e=>{
  if(!e.dataTransfer.types.includes('Files'))return;
  e.preventDefault();
  if(pending||saving){notice('请先核对原任务结果。');return}
  if(e.dataTransfer.files.length!==1){notice('请一次拖入一份说明书或交接包。');return}
  notice('');drop(e.dataTransfer.files[0])
 }} className={'sx-quick'+(note.name?' filled':'')}><Icon name="plus" size={19}/>
 <textarea rows={1} ref={input} placeholder={uiText("记一件事")} aria-label={uiText("记一件事")} readOnly={pending} value={note.name} onChange={e=>writeName(e.target.value)}
 onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&e.keyCode!==229){e.preventDefault();if(!pending&&!e.repeat)void submit()}}}/>
 {!pending&&<>{!mode&&<SuggestText w={w} a={a} label="整理快记" value={note.name} field={input} apply={writeName}/> }
 <button className="sx-icon sx-options" aria-label={uiText("输入选项")} onClick={()=>open('options')}>···</button>
 {!!note.name.trim()&&<button className="sx-main" aria-label={uiText("记录任务")} onClick={()=>void submit()}>↵</button>}</>}
 </div>
 {message&&<p role="alert">{uiLabel(message)}</p>}
 {pending&&!saving&&<button className="text-link" onClick={()=>void submit()}>{uiText("核对原操作")}</button>}
 {hints.length>0&&!pending&&<button className="text-link" onClick={arrange}>{hints.join(' · ')}</button>}
 {mode==='options'&&<Sheet title={uiText("输入选项")} style="panel" close={()=>open('')}><Option name={uiText("本次安排")} click={arrange}/><DispatchImport workspace={w} navigate={imported}/></Sheet>}
 {(long||mode==='arrange')&&<Sheet title={long?uiText('保留长文'):uiText('本次安排')} close={()=>open('')}>
 <div className="sx-form"><label>{uiText("任务名称")}<input data-focus value={draft.name} onChange={e=>field('name',e.target.value)}/></label>
 {isLong(draft.name)&&<p role="alert">{uiText("任务名称请控制在 200 字以内，正文已保留。")}</p>}
 {long?<><label>{uiText("正文 · 仅本人可见")}<textarea rows={8} ref={body} value={draft.body} onChange={e=>field('body',e.target.value)}/></label>
 <SuggestText w={w} a={a} field={body} label="整理长文" value={draft.body} apply={text=>field('body',text)}/>
 <details><summary>{uiText("任务安排")}</summary>{extras}</details></>:extras}
 <div className="sx-end"><button onClick={()=>open('')}>{uiText("取消")}</button>
 <button className="sx-main" disabled={isLong(draft.name)||long&&!draft.name.trim()} onClick={()=>{if(long)void submit(draft,true);else{change(draft);open('');focus()}}}>{long?uiText('建任务，正文留作私稿'):uiText('应用到本次')}</button></div></div>
 </Sheet>}
 </div>
}
