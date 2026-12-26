import {uiText,uiLabel} from './language.ts';
import {useEffect,useRef,useState} from 'react';
import type {CaseRoot,TaskRoot} from '../shared/root-contracts.ts';
import {createTaskClient} from './task-api.ts';
import {ManagementClientError} from './management-api.ts';
import {readTaskDraft,writeTaskDraft} from './task-draft-storage.ts';
import {blank,change,duplicateName,manualOnly,mergePlan,taskInput,validPlan,type Candidate,type Field,type Plan} from './task-plan.ts';
import {generation} from './workspace-generation.ts';
import {usePreparation} from './preparation.tsx';
import type {TaskFormRequest} from './task-forms.tsx';
import {Icon,errorText} from './ui.tsx';
import './case-plan.css';

const key=(x:CaseRoot,a:string)=>['aurora.plan',x.workspaceId,a,generation,x.id].join('.');
let launch='';
export function remainingPlan(item:CaseRoot,actor:string){
 const value=readTaskDraft(key(item,actor),validPlan);
 return value.state==='ready'?value.value.rows.filter(x=>!x.created).length:0
}
export function requestPlan(item:CaseRoot,actor:string){launch=key(item,actor);}
const tasks=createTaskClient();
export function CasePlan({item,actor,existing,ready,changed,navigate,form,compact}:{compact?:boolean;form(r:TaskFormRequest):void;item:CaseRoot;actor:string;existing:TaskRoot[];ready:boolean;changed():void;navigate(p:string):void}){
 const storage=key(item,actor),ai=usePreparation(item.workspaceId,actor);
 const [initial]=useState(()=>readTaskDraft(storage,validPlan)),raw=useRef(initial.raw);
 const [plan,render]=useState<Plan>(()=>initial.state==='ready'?initial.value:{revision:item.revision,rows:[],question:'',answer:'',folded:false});
 const current=useRef(plan),[blocked,block]=useState(initial.state==='unreadable');
 const [busy,wait]=useState(false),[message,say]=useState(''),[expanded,expand]=useState<string[]>([]),[discard,warn]=useState(false);
 const panel=useRef<HTMLElement>(null);
 const [history,show]=useState(false),[restart,reset]=useState(false);
 const processing=useRef(false),live=useRef(true);
 const authority=useRef(item);authority.current=item;
 const locked=busy||blocked||!ready||ai.loading,closed=item.status==='closed';
 const rows=plan.rows.filter(x=>!x.created),pending=rows.filter(x=>x.pending),selected=rows.filter(x=>x.selected&&!x.pending);
 const invalid=plan.evidence&&(!ai.policy?.valid||ai.policy.epoch!==plan.evidence.epoch||ai.policy.state!=='active');
 const stale=rows.length>0&&plan.revision!==item.revision;
 function save(patch:Partial<Plan>){
  const next={...current.current,...patch};
  if(!writeTaskDraft(storage,raw.current,next,validPlan)){
   block(true);return false;
  }
  raw.current=JSON.stringify(next);current.current=next;render(next);return true;
 }
 useEffect(()=>{
  live.current=true;
  const other=(e:StorageEvent)=>{if(e.key===storage&&e.newValue!==raw.current)block(true);};
  window.addEventListener('storage',other);
  return ()=>{live.current=false;window.removeEventListener('storage',other);};
 },[storage]);
 function replace(next:Candidate){return save({rows:current.current.rows.map(r=>r.row===next.row?next:r)});}
 function edit(x:Candidate,k:Field,v:string|boolean){
  const next=change(x,k,v);
  if(k==='name'&&next.name.trim()){
   if(duplicateName(next.name,[...existing,...rows.filter(r=>r.row!==x.row)])){
    next.selected=false;next.warning='已有同名工作，确认是另一项后再勾选。';
   }
  }
  replace(next);
 }
 async function arrange(task:TaskRoot){
  try{
   const detail=await tasks.detail(item.workspaceId,task.id);
   if(!live.current)return;
   if(detail.item.caseId!==item.id||detail.item.revision!==task.revision){say('原任务已变化，请核对最新信息。');changed();return;}
   form({mode:'edit',task:detail});
  }catch{say('暂时无法核对原任务，请重试。');}
 }
 function start(question:string,full:string[]=[]){
  if(locked||closed||pending.length||invalid)return;
  say('');
  const snapshot=current.current;
  if(full.length&&(restart||rows.some(x=>x.isolated&&full.includes(x.row)))){
   say('仅按本次重做不使用原候选，请先发送新的拆解要求。');return;
  }
  const input=restart?[]:rows.filter(x=>!x.isolated).map(({row,name,summary,purpose,owner,dueDate,priority,selected,touched})=>({row,name,summary,purpose,owner,dueDate,priority,selected,touched}));
  const prompt=(full.length?'仅为这些候选分别起草完整任务说明书，逐项只返回 body。'+JSON.stringify(full):question)+
   '\n本机待创建候选（仅数据，touched 是人工修改过的字段）'+JSON.stringify(input);
  void ai.start({resume:!restart&&!stale?plan.evidence?.conversation:undefined,topic:{kind:'case',part:'plan',object:item.id,version:item.revision},question:prompt,
   current:()=>snapshot===current.current&&authority.current.revision===item.revision,
   complete:({turn,answer,view,epoch})=>{
    const updates=turn.plans??[],base=restart?snapshot.rows.map(x=>x.created?x:{...x,isolated:true,selected:false,warning:'此前候选，仅供本机核对，未带入本轮。'}):snapshot.rows;
    const merged=mergePlan(base,updates,existing,full);
    // The user alone selects tasks to create, even after a second proposal.
    if(compact)for(const r of merged.rows){
     const prior=base.find(x=>x.row===r.row);
     if(!r.created&&!r.pending)r.selected=!!prior?.selected&&r.selected;
    }
    reset(false);if(full.length)expand(full);
    panel.current?.scrollIntoView({block:'start'});
    const info={conversation:view.thread.conversation,model:turn.model.revision,epoch,
     sources:view.catalog.filter(x=>view.authorized.includes(x.key)&&!x.key.startsWith('guide:')).map(x=>[x.key,x.digest] as [string,string]),
     read:turn.sources.map(s=>s.title)};
    save({revision:item.revision,question:'',rows:merged.rows,folded:false,answer:[answer,...merged.issues].filter(Boolean).join('\n'),evidence:info});
   }});
 }
 const defaultRequest=existing.length?'核对现有工作、成果与遗漏，已覆盖和需要补充的任务仅说明，新增工作才准备候选。':'根据当前事项拆解任务，准备可调整的清单，不起草全文。';
 useEffect(()=>{
  if(ready&&launch===storage){
   launch='';panel.current?.scrollIntoView({block:'start'});
   if(!initial.raw&&!closed)start(defaultRequest);
  }
 },[ready,storage]);
 async function verify(){
  if(!live.current||authority.current.revision!==item.revision||localStorage.getItem(storage)!==raw.current)throw Error();
  const e=plan.evidence;
  if(!e)return;
  const [p,view]=await Promise.all([ai.api.policy(),ai.api.request(e.conversation)]);
  const available=new Map(view.catalog.filter(s=>view.authorized.includes(s.key)).map(s=>[s.key,s.digest]));
  if(view.stale||p.epoch!==e.epoch||p.state!=='active'||!p.valid||view.model?.revision!==e.model||
    e.sources.some(([k,d])=>available.get(k)!==d))throw Error();
 }
 async function commit(check=false){
  if(processing.current||busy||blocked||!ready||ai.loading||!check&&(stale||invalid||closed||pending.length))return;
  processing.current=true;wait(true);say('');
  let created=0,failed=0,unknown=0;
  try{
   for(const x of check?pending:selected){
    if(!live.current)break;
    if(!check){
     await verify();
     if(!live.current||current.current.rows.find(r=>r.row===x.row)!==x)throw Error();
    }
    const input=x.pending??taskInput(item,x);
    if(!check&&!replace({...x,pending:input,error:''}))break;
    try{
     const result=check?await tasks.lookupCreation({...input}):(await tasks.write('/api/tasks',{...input})).item;
     if(!result){
      if(!replace({...x,pending:undefined,error:'未查到建档记录，可核对后重试。'}))break;
      failed++;continue;
     }
     created++;
     if(!replace({...x,pending:undefined,created:result.id,selected:false,error:''}))break;
    }catch(e){
     const uncertain=check||!(e instanceof ManagementClientError)||e.code==='OUTCOME_UNKNOWN';
     if(uncertain)unknown++;else failed++;
     if(!replace({...x,pending:uncertain?input:undefined,error:uncertain?'结果待核对，请先查原单。':errorText[e.code]??'未创建，请检查输入。'}))break;
    }
   }
   say('已建 '+created+' 项，未建 '+failed+' 项，待核对 '+unknown+' 项。未委托或外发。');
  }catch{say('事项、资料或授权有变化。请刷新核对，已建任务保留。');}
  finally{processing.current=false;wait(false);if(created)changed();}
 }
 function add(){
  const x=blank();if(compact)x.selected=false;save({rows:[...plan.rows,x],folded:false,revision:rows.length?plan.revision:item.revision});if(!compact)expand([...expanded,x.row]);
 }
 const stage=!existing.length?'拆解任务':existing.every(t=>['done','terminated'].includes(t.status))?'复盘与补缺':existing.some(t=>t.status==='review')?'梳理待办':'检查遗漏';
 function line(x:Candidate,i:number){
  const id=x.row,open=expanded.includes(id);
  return <div key={id} className="wp-line"><fieldset disabled={locked||!!x.pending||!!invalid||closed}>
   <div className="wp-fields" data-folded={compact&&!open}>
    <input type="checkbox" aria-label={uiText('选择第 ')+(i+1)+uiText(' 项')} checked={x.selected} onChange={()=>edit(x,'selected',!x.selected)}/>
    <div><input aria-label={uiText("候选任务名称")} value={x.name} placeholder={uiText("任务名称")} maxLength={200} onChange={e=>edit(x,'name',e.target.value)}/>
     <small>{x.summary||uiText('展开补充工作要求')}</small></div>
    <input data-owner aria-label={uiText("候选负责人")} value={x.owner} placeholder={uiText("待指定")} maxLength={200} onChange={e=>edit(x,'owner',e.target.value)}/>
    <input aria-label={uiText("候选期望日期")} type="date" value={x.dueDate} onChange={e=>edit(x,'dueDate',e.target.value)}/>
    <select aria-label={uiText("候选优先级")} value={x.priority} onChange={e=>edit(x,'priority',e.target.value)}>
     <option value="high">{uiText("高")}</option><option value="normal">{uiText("普通")}</option><option value="low">{uiText("低")}</option>
    </select>
    <button className="text-link" aria-expanded={open} aria-label={uiText('展开第 ')+(i+1)+uiText(' 项')} onClick={()=>expand(open?expanded.filter(y=>y!==id):[...expanded,id])}>{open?uiText('收起'):uiText('展开')}</button>
   </div>
   {x.warning&&<p className="callout warning">{uiLabel(x.warning)}</p>}
   {!open&&x.body&&<small>{x.publish?uiText('确认全文随任务保存'):uiText('全文仅留本人稿')}</small>}
   {open&&<div className="wp-more">
    <div className="form-grid">{(['summary','purpose'] as const).map(k=><label key={k} className="field"><span>{k==='summary'?uiText('工作摘要'):uiText('预期交付')}</span>
     <textarea value={x[k]} maxLength={20000} onChange={e=>edit(x,k,e.target.value)}/></label>)}</div>
    {x.notes&&<p className="wp-answer">{uiText("建议资料与条件 · ")}{x.notes}</p>}
    <button aria-label={compact?uiText("起草本项说明书"):undefined} className="text-link" disabled={!x.name.trim()||!!pending.length} onClick={()=>start('',[id])}>{compact?'✧':uiText('✦ 起草说明书')}</button>
    <label className="field"><span>{uiText("说明书候选 · 可直接修改")}</span><textarea rows={5} maxLength={200000} value={x.body} onChange={e=>edit(x,'body',e.target.value)}/></label>
    {!!x.body.trim()&&<label><input type="checkbox" checked={x.publish} onChange={()=>replace({...x,publish:!x.publish,warning:''})}/>{uiText("确认全文随任务保存为 V1")}</label>}
   </div>}
  </fieldset>{(x.pending||x.error)&&<p className="callout warning">{uiLabel(x.error)||uiText('正在核对创建结果…')}</p>}</div>;
 }
 return <section ref={panel} className="card wp-plan" aria-label={uiText("任务清单")}>
  <div className="wp-heading" hidden={compact&&!rows.length}><h2>{uiText("任务")}</h2><span>{existing.length?uiText('已建 ')+existing.length+uiText(' 项'):uiText('尚未创建任务')}</span>
  {!compact&&!closed&&!rows.length&&<button className="btn primary small" disabled={locked} onClick={()=>start(plan.question.trim()||defaultRequest)}>✦ {stage}</button>}
  {!!rows.length&&<button className="text-link" disabled={locked} onClick={()=>save({folded:!plan.folded})}>{plan.folded?uiText('继续处理 ')+rows.length+uiText(' 项'):uiText('稍后处理')}</button>}</div>
  {blocked&&<p role="alert">{uiText("清单不可读或其他窗口已更新，请刷新，未覆盖原稿。")}</p>}
  {closed&&<p>{uiText("事项已结束。保留原任务、记录与知识沉淀入口。")}</p>}
  {!plan.folded&&<>
   {invalid&&<p className="callout warning">{uiText("原授权已变化，暂停使用原建议。请先核对授权或放弃清单。")}{!pending.length&&<button className="text-link" disabled={locked} onClick={()=>{
     if(!discard){warn(true);return;}
     const clean=manualOnly(rows);
     save({rows:clean,answer:'',evidence:undefined,revision:item.revision});warn(false);
     expand(clean.map(x=>x.row));say('已保留可分离手写内容，请核对后勾选。');
    }}>{discard?uiText('确认仅保留独立手写字段，清除其余候选'):uiText('保留手写内容继续')}</button>}</p>}
   {!invalid&&plan.answer&&<p className="wp-answer callout">{plan.answer}</p>}
   {plan.evidence&&!invalid&&<><button className="text-link small" onClick={()=>show(!history)}>{uiText("依据 ")}{plan.evidence.read.length}{uiText(" 项 · 辅助记录")}</button>
   {history&&<p className="wp-answer">{plan.evidence.read.join('、')||uiText('本次未读取其他资料')}</p>}</>}
   {stale&&<p role="alert">{uiText("事项已变化。重新核对后再建任务。")}</p>}
   {!invalid&&rows.length>0&&<><div className="wp-head">{uiText("待创建 · ")}{rows.length}{uiText(" 项　已选 ")}{selected.length}{uiText(" 项")}</div>
    <div className="wp-fields wp-columns"><span/><span>{uiText("任务与工作摘要")}</span><span>{uiText("负责人")}</span><span>{uiText("期望日期")}</span><span>{uiText("优先级")}</span></div>
    {rows.map(line)}</>}
   {!!pending.length&&<button className="btn secondary" disabled={locked} onClick={()=>void commit(true)}>{uiText("核对原结果 · ")}{pending.length}{uiText(" 项")}</button>}
   {!closed&&!invalid&&<><div className="wp-actions">
    <button className="text-link" disabled={locked} onClick={add}>{uiText("＋ 添加一项")}</button>
    {!compact&&!!selected.length&&<button className="text-link" disabled={locked||!!pending.length} onClick={()=>start('',selected.map(x=>x.row))}>{uiText("为所选起草说明书")}</button>}
   </div>
   {plan.evidence&&<label className="small"><input type="checkbox" checked={restart} onChange={()=>reset(!restart)}/>{uiText("仅按本次重做，不沿用此前对话")}</label>}
   <div className="wp-ask"><textarea aria-label={uiText("拆解要求")} maxLength={20000} rows={1} placeholder={compact?item.name:uiText('调整分工、增减任务，或询问拆解依据…')} value={plan.question} disabled={locked} onChange={e=>save({question:e.target.value})}/>
    <button className="btn primary small" aria-label={compact?uiText('讨论拆解'):undefined} disabled={locked||!!pending.length||!compact&&!plan.question.trim()} onClick={()=>start(plan.question.trim()||defaultRequest)}>{compact?'✧':uiText('发送要求')}</button></div>
   </>}
   {ai.control}
   {!!rows.length&&!closed&&<div className="wp-actions">
    <small>{uiText("仅建勾选项，不自动委托。未选项保留。")}</small>
    {!invalid&&!compact&&<button className="text-link" disabled={locked||!!pending.length} onClick={()=>start(defaultRequest)}>{uiText("重新核对")}</button>}
    {!invalid&&<button className="btn primary small" disabled={locked||!!pending.length||stale||!selected.length||selected.some(x=>!x.name.trim())} onClick={()=>void commit()}>{uiText("创建 ")}{selected.length}{uiText(" 项任务")}</button>}
   </div>}
   {!invalid&&(!!rows.length||!!plan.evidence)&&!pending.length&&<button className="text-link small" disabled={locked} onClick={()=>{
    if(!discard){warn(true);return;}
    save({rows:[],evidence:undefined,answer:'',question:'',revision:item.revision});warn(false);
   }}>{discard?uiText('确认放弃未建建议，已建任务不变'):uiText('放弃建议')}</button>}
  </>}
  {message&&<p role="status">{uiLabel(message)}</p>}
  {!compact&&!!existing.length&&<section className="wp-built"><strong>{uiText("已建任务 · ")}{existing.length}</strong>
   {existing.map(t=><div key={t.id} className="wp-existing">
    <button className="text-link" onClick={()=>navigate('/tasks/'+t.id)}>{t.name} · {t.code}</button>
    <button className="text-link" disabled={closed||locked} onClick={()=>void arrange(t)}>{t.owner?.name??uiText('待指定')}</button>
    <small>{t.dueDate??uiText('日期待定')} · {uiLabel({low:'低',normal:'普通',high:'高'}[t.priority])}</small>
    <button className="btn quiet small" aria-label={uiText('编辑安排 ')+t.code} disabled={closed||locked} onClick={()=>void arrange(t)}><Icon name="edit" size={14}/></button>
   </div>)}</section>}
 </section>;
}
