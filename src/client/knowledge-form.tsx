import {inEnglish,uiText,uiLabel} from './language.ts';
import {useImpact} from './knowledge-questions.tsx';
import {useContext} from 'react';
import {Writing,WritingContext} from './six-writing.tsx';
import {discardKnowledgeDraft,knowledgeDraftKey,knowledgeWindow} from './knowledge-storage.ts';
import {MethodDraft} from './knowledge-work.tsx';
import {hasOriginalDraft,restoredDraftNotice} from './knowledge-storage.ts';
import {MaterialPicker} from './material-sources.tsx';
import {useEffect,useRef,useState} from 'react';
import {Dialog} from './ui.tsx';
import {MarkdownDocument} from './markdown.tsx';
import {KnowledgeSourcesField} from './knowledge-sources.tsx';
import type {KnowledgeSourceSelection} from './knowledge-sources.tsx';
import {knowledgeSourceKey} from './knowledge-source-api.ts';
import type {KnowledgeSourceRef} from '../shared/knowledge-source-contracts.ts';
import {createKnowledgeClient} from './knowledge-api.ts';
import {createContentClient,fileInput} from './content-api.ts';
import {ManagementClientError} from './management-api.ts';
import {parseKnowledgeWrite,KnowledgeInputError} from '../shared/knowledge-input.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import {emptyKnowledgeSnapshot,KNOWLEDGE_CATEGORIES,KNOWLEDGE_EDITOR_CHARACTERS,knowledgeDraft} from '../shared/knowledge-contracts.ts';
import type {KnowledgeReceipt,KnowledgeDetail,KnowledgeDraftSnapshot,KnowledgeWriteInput} from '../shared/knowledge-contracts.ts';
import type {StoredContent} from '../shared/content-contracts.ts';
import {saveKnowledgeDraft,readKnowledgeDraft,holdKnowledge,settleKnowledge,knowledgeConfirmationRequest,readAllKnowledgeRequests} from './knowledge-storage.ts';
import type {KnowledgeDraftState,KnowledgePending} from './knowledge-storage.ts';
const api=createKnowledgeClient(),contents=createContentClient();
const known=(e:unknown)=>e instanceof ManagementClientError&&['INVALID_INPUT','FORBIDDEN','NOT_FOUND','INVALID_STATE','REVISION_CONFLICT','OPERATION_CONFLICT'].includes(e.code);
const textOriginal=(c:StoredContent)=>/\.(md|txt)$/iu.test(c.name)&&['text/plain','text/markdown','text/x-markdown','application/octet-stream'].includes(c.mediaType);
export function KnowledgeForm({choosePackage,initial,draftKey,verified,onClose,onSaved}:{choosePackage?():void;initial:KnowledgeDraftState;draftKey:string;verified:boolean;onClose():void;onSaved(receipt:KnowledgeReceipt,notice:string):void}){
 const compact=!!useContext(WritingContext);
 const bodyRef=useRef<HTMLTextAreaElement>(null);
 const [matches,listMatches]=useState<KnowledgeDetail[]>();
 const [named,rename]=useState(!!initial.snapshot.name);
 const [state,setState]=useState(()=>readKnowledgeDraft(draftKey,initial.workspaceId)??initial),ref=useRef(state),alive=useRef(true),abort=useRef(new AbortController());
 const [message,setMessage]=useState(''),[storageFailed,setStorageFailed]=useState(false),[busy,setBusy]=useState(false),[baseline,setBaseline]=useState<KnowledgeDetail|null>(null),[basisFailed,setBasisFailed]=useState(false),[basisTick,setBasisTick]=useState(0),[conflict,setConflict]=useState<KnowledgeDetail|null>(null);
 const [sameName,setSameName]=useState<number|null>(null),[nameFailed,setNameFailed]=useState(false);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;abort.current.abort();};},[]);
 function persist(next:KnowledgeDraftState){ref.current=next;setState(next);try{saveKnowledgeDraft(draftKey,next);setStorageFailed(false);return true;}catch{setStorageFailed(true);setMessage('本地稿未能保存，尚未派发知识确认。请恢复浏览器存储后重试；当前输入仍保留。');return false;}}
 useEffect(()=>{if(!state.expectedVersion){setBaseline(null);setBasisFailed(false);return;}const controller=new AbortController();setBaseline(null);setBasisFailed(false);void api.version(state.workspaceId,state.id,state.expectedVersion,controller.signal).then(x=>{if(!controller.signal.aborted)setBaseline(x);}).catch(()=>{if(!controller.signal.aborted)setBasisFailed(true);});return()=>controller.abort();},[state.id,state.workspaceId,state.expectedVersion,basisTick]);
 useEffect(()=>{listMatches(undefined);setSameName(null);setNameFailed(false);const name=state.snapshot.name.trim();if(!name)return;const controller=new AbortController(),timer=setTimeout(()=>{void api.nameMatches(state.workspaceId,name,state.id,controller.signal).then(x=>{if(!controller.signal.aborted)setSameName(x.matched);}).catch(()=>{if(!controller.signal.aborted)setNameFailed(true);});},200);return()=>{clearTimeout(timer);controller.abort();};},[state.workspaceId,state.id,state.snapshot.name]);
 const rights=useImpact(state.workspaceId,compact&&state.expectedVersion?[state.id]:[]);
 const pending=state.pendingOperation!==null,locked=busy||pending;
 function edit(patch:Partial<KnowledgeDraftState>){if(locked)return;persist({...ref.current,...patch});}
 function suggest(body:string){
  return compact&&!named?Array.from(body.trim().replace(/^#+\s*/u,'').split(/[。！？\n]/u)[0]??'').slice(0,60).join(''):ref.current.snapshot.name;
 }
 function changeBody(body:string){edit({snapshot:{...ref.current.snapshot,body,name:suggest(body)}})}
 async function material(){
  if(locked||storageFailed)return;
  const {body,name}=state.snapshot;
  if(body.trim()&&!state.files.length)await upload([new File([body],(name.slice(0,60).replace(/[/\\]/gu,'_')||'材料')+'.md',{type:'text/markdown'})]);
  const now=ref.current;
  if(!now.files.length||now.files.some(x=>!x.content)||!alive.current)return;
  try{
   const key=knowledgeDraftKey(now.workspaceId,knowledgeWindow(),now.id);
   saveKnowledgeDraft(key,now);
   if(key!==draftKey)discardKnowledgeDraft(draftKey,now.workspaceId);
   onClose();
  }catch{setMessage('原稿保留，请核对本地存储后重试。')}
 }
 function field(name:'name'|'body'|'summary'|'scope'|'conditions'|'source',value:string){edit({snapshot:{...ref.current.snapshot,[name]:value}});}
 async function compareNames(){
  const s=ref.current,w=s.workspaceId,name=s.snapshot.name.trim(),signal=abort.current.signal;
  try{
   const matches:KnowledgeDetail[]=[];
   let offset:number|null=0;
   do{
    const page=await api.directory(w,{q:name,offset,archive:'all'},signal);
    for(const row of page.items)if(row.name===name&&row.id!==s.id&&!row.management.retired)matches.push(await api.version(w,row.id,row.currentVersion,signal));
    offset=page.nextOffset;
   }while(offset!==null);
   if(ref.current===s)listMatches(matches)
  }catch{if(!signal.aborted)setMessage('同名内容核对失败，原稿保留。')}
 }
 function revise(d:KnowledgeDetail){
  const s=state.snapshot,b=knowledgeDraft(d.version.snapshot),defaults=emptyKnowledgeSnapshot();
  const additions=Object.fromEntries(Object.entries(s).filter(([k,v])=>k!=='originals'&&canonicalJson(v)!==canonicalJson(Reflect.get(defaults,k)??null)));
  const files=d.version.snapshot.originals.map(c=>({input:{workspaceId:c.workspaceId,operationId:c.operationId,name:c.name,sizeBytes:c.sizeBytes,sha256:c.sha256,mediaType:c.mediaType,representation:c.representation},content:c}));
  rename(true);
  edit({id:d.item.id,expectedVersion:d.version.version,baseVersion:d.version.version,expectedRevision:d.item.revision,
   snapshot:{...b,...additions,body:s.body,originals:[...new Set([...b.originals,...s.originals])]},files:[...files,...state.files.filter(f=>!f.content||!b.originals.includes(f.content.id))]});
 }
 function close(){if(busy&&pending)return;if(storageFailed&&!pending&&!persist(ref.current))return;
  const s=ref.current;
  if(compact&&!s.method&&!s.expectedVersion&&!s.pendingOperation&&!s.files.length&&!s.reason.trim()&&
   canonicalJson({...s.snapshot,name:s.snapshot.name.trim(),body:s.snapshot.body.trim()})===canonicalJson(emptyKnowledgeSnapshot())){
   try{discardKnowledgeDraft(draftKey,s.workspaceId)}catch{setMessage('请先核对原稿。');return}
  }
  abort.current.abort();onClose();}
 async function accepted(entry:KnowledgePending,result:KnowledgeReceipt){const keepReason=!result.changed&&!!entry.input.reason.trim();let notice=result.changed&&inEnglish()?'Local knowledge v'+result.version.version+' saved. Existing references and shared copies are unchanged.':result.changed?`本地知识 v${result.version.version} 已保存；已有引用与外部提供保持原记录。`:keepReason?'正式字段没有变化，未创建新版本；本次说明未单独入记录，本稿已保留。':'正式字段没有变化，未创建新版本。';try{settleKnowledge(entry,result);}catch{notice+=' 本地待核标记未能整理，原请求仍保留，可恢复存储后核对。';}if(alive.current)onSaved(result,notice);}
 async function conflictRead(){if(!state.expectedVersion){setMessage('所选准确来源的绑定或资格已变化，原稿与原选身份均保留；请核对来源后明确重新选择，未替换为新材料。');return;}try{const item=await api.current(state.workspaceId,state.id,abort.current.signal),current=await api.version(state.workspaceId,state.id,item.item.currentVersion,abort.current.signal);if(alive.current){if(current.item.revision===ref.current.expectedRevision){setConflict(null);setMessage('知识保存基准未变；所选准确来源的绑定或资格已变化。请核对来源后明确重新选择，原稿保持。');}else setConflict(current);}}catch{if(alive.current)setMessage('当前版本暂时不可读，原稿与原基准均已保留；请重试读取后再处理冲突。');}}
 async function submit(resolve=false){
  if(busy||!verified)return;let entry:KnowledgePending|undefined,attempted:KnowledgeWriteInput|undefined,dispatched=false;
  try{
   if(resolve){entry=knowledgeConfirmationRequest(state.workspaceId,state.pendingOperation!)??undefined;if(!entry)throw Error('Original request unavailable');}
   else {
    if(state.reason.trim()==='【重大纠错】'){setMessage('请补充纠错原因。');return;}
    if(state.method&&baseline&&state.snapshot.body.trim()===baseline.version.snapshot.body.trim()&&state.snapshot.scope===baseline.version.snapshot.scope&&state.snapshot.conditions===baseline.version.snapshot.conditions){setMessage('已有方法覆盖此稿，可直接复用当前版本。');return;}
    if(state.snapshot.outcomes?.length&&!state.snapshot.scope.trim()){setMessage('请补充方法适用范围，也可只保留为本次经验。');return;}
    if(pending||storageFailed||state.expectedVersion&&(!baseline||basisFailed))return;
    if(readAllKnowledgeRequests(state.workspaceId).some(x=>x.input.id===state.id)){setMessage('这份知识已有操作原结果待核对。当前稿保持，请先关闭本稿并核对原结果，未生成新请求。');return;}
    if(state.files.some(f=>!f.content)){setMessage('所选原件还有保存结果待核对，请先核对相应原件，未提交知识确认。');return;}
    if(state.snapshot.validFrom&&state.snapshot.validUntil&&state.snapshot.validFrom>state.snapshot.validUntil){setMessage('适用开始不能晚于结束；原稿仍保留，尚未提交确认。');return;}
    const input=parseKnowledgeWrite({workspaceId:state.workspaceId,operationId:crypto.randomUUID(),id:state.id,expectedRevision:state.expectedRevision,expectedVersion:state.expectedVersion,baseVersion:state.baseVersion,snapshot:state.snapshot,reason:state.reason});
    if(baseline&&canonicalJson(input.snapshot)!==canonicalJson(knowledgeDraft(baseline.version.snapshot))&&!input.reason.trim()){setMessage('正式内容有变化，请简述此次修改说明。原稿仍保留。');return;}
    attempted=input;if(!persist({...state,snapshot:input.snapshot}))return;entry=holdKnowledge(draftKey,ref.current,input);const held=JSON.parse(entry.draftRaw) as KnowledgeDraftState;ref.current=held;setState(held);
   }
   setBusy(true);setMessage('');dispatched=true;
   const signal=abort.current.signal,original=entry.input;
   const result=resolve?await api.resolve(original,signal):await api.write(original,signal).catch(error=>{
    // A lost acknowledgement is not a new decision. Read the original
    // receipt once. A miss must never initiate a second write here.
    if(!state.method||!alive.current||signal.aborted||!(error instanceof ManagementClientError)||error.code!=='OUTCOME_UNKNOWN')throw error;
    return api.resolve(original,signal,true).catch(()=>{throw error});
   });
   await accepted(entry,result);
  }catch(e){
   if(!alive.current)return;
   if(!entry&&attempted){try{entry=knowledgeConfirmationRequest(state.workspaceId,attempted!.operationId)??undefined;if(entry){const held=JSON.parse(entry.draftRaw) as KnowledgeDraftState;ref.current=held;setState(held);}}catch{/* Preserve unreadable storage without dispatch. */}}
   if(entry&&((resolve&&e instanceof ManagementClientError&&(e.knownUnapplied||e.code==='RESTORED_DRAFT'&&hasOriginalDraft(entry)))||!resolve&&known(e))){
    try{settleKnowledge(entry,null);const kept=readKnowledgeDraft(draftKey,state.workspaceId);if(kept){ref.current=kept;setState(kept);}}catch{setStorageFailed(true);}
    setMessage(e instanceof ManagementClientError&&e.code==='RESTORED_DRAFT'?restoredDraftNotice:e instanceof ManagementClientError&&e.code==='REVISION_CONFLICT'?'本地版本或来源已变化，完整原稿和原基准均已保留。请先核对准确来源与当前版。':'本次知识确认未生效，完整稿仍保留。请核对名称、正文、所选来源、原件与当前访问资格。');
    if(e instanceof ManagementClientError&&e.code==='REVISION_CONFLICT')await conflictRead();
   }else if(entry){if(!dispatched)setStorageFailed(true);setMessage(dispatched?'确认结果尚待核对。原请求、准确基准与正文已保全，请核对原结果；不会换操作号或重复造版。':'原请求已保全，但本地稿标记未能更新，尚未派发确认；恢复存储后可核对原结果，保持同一请求。');}
   else{if(!(e instanceof ManagementClientError)&&!(e instanceof KnowledgeInputError))setStorageFailed(true);setMessage('当前输入或本地恢复信息不可用，尚未派发新确认。请检查名称、正文、适用期限、可选JSON声明与浏览器存储，原输入保持。');}
  }finally{if(alive.current)setBusy(false);}
 }
 const restoredFile='原件尚不能确认已保存。恢复后未找到原保存记录，未重新上传。如需重新保存，请移出本稿，再选择原件。';
 async function upload(files:File[],reselect?:number){
  if(locked||!verified)return;setBusy(true);setMessage('');
  try{for(const file of files){
   const current=ref.current,prepared=reselect===undefined?await fileInput(current.workspaceId,file,abort.current.signal):current.files[reselect]!.input,index=reselect??current.files.length;
   if(current.files.length>=64&&reselect===undefined)throw Error('Too many originals');
   if(reselect===undefined&&!persist({...current,files:[...current.files,{input:prepared,content:null}]}))return;
   const result=reselect===undefined?await contents.upload(prepared,file,abort.current.signal):await contents.resolve(prepared,file,abort.current.signal);if(!alive.current)return;
   const next=ref.current.files.map((item,i)=>i===index?{...item,content:result.content}:item),nextState={...ref.current,files:next,snapshot:{...ref.current.snapshot,originals:next.flatMap(x=>x.content?[x.content.id]:[])}};if(!persist(nextState))return;
   if(!ref.current.snapshot.body.trim()&&textOriginal(result.content))await originalText(result.content,await file.arrayBuffer());
  }}catch(e){if(alive.current)setMessage(e instanceof ManagementClientError&&e.code==='RESTORED_DRAFT'?restoredFile:'原件保存结果仍待核对。原文件身份已保留，可核对原保存结果；需要时补选同一文件，正文保持。');}finally{if(alive.current)setBusy(false);}
 }
 async function originalText(content:StoredContent,bytes?:ArrayBuffer,replace=false){
  if(!textOriginal(content)||!replace&&ref.current.snapshot.body.trim())return;
  try{if(!bytes){const response=await fetch(`/api/contents/${content.id}/bytes`,{signal:abort.current.signal});if(!response.ok)throw Error('Original unavailable');bytes=await response.arrayBuffer();}const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');if(bytes.byteLength!==content.sizeBytes||sha!==content.sha256)throw Error('Original changed');abort.current.signal.throwIfAborted();if(!alive.current)return;const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);if(text.length>KNOWLEDGE_EDITOR_CHARACTERS)setMessage('原件已保全，正文超过当前编辑器容量，未自动载入。可以整理接收正文并保留原件。');else if(replace||!ref.current.snapshot.body.trim())persist({...ref.current,snapshot:{...ref.current.snapshot,body:text,name:suggest(text)}});}catch{if(alive.current&&!abort.current.signal.aborted)setMessage('原件元数据已保留，但当前不能可靠读取为UTF-8正文；没有把原件冒充确认全文。');}
 }
 async function resolveFile(index:number){if(locked)return;setBusy(true);try{const item=ref.current.files[index]!,result=await contents.resolve(item.input,undefined,abort.current.signal);if(!alive.current)return;const files=ref.current.files.map((f,i)=>i===index?{...f,content:result.content}:f);if(!persist({...ref.current,files,snapshot:{...ref.current.snapshot,originals:files.flatMap(f=>f.content?[f.content.id]:[])}}))return;setMessage('原件原保存结果已核对。');if(!ref.current.snapshot.body.trim())await originalText(result.content);}catch(e){if(alive.current)setMessage(e instanceof ManagementClientError&&e.code==='RESTORED_DRAFT'?restoredFile:'原件尚不能确认已保存。可补选同一文件核对恢复，不会换文件或操作号。');}finally{if(alive.current)setBusy(false);}}
 function applySources(items:KnowledgeSourceSelection[]){
  if(locked||!alive.current)return false;const current=ref.current;if(!items.length&&!current.snapshot.sources?.length)return true;
  const files=[...current.files];for(const item of items){const c=item.snapshot.content;if(c&&!files.some(f=>f.content?.id===c.id))files.push({content:c,input:{workspaceId:c.workspaceId,operationId:c.operationId,name:c.name,sizeBytes:c.sizeBytes,sha256:c.sha256,mediaType:c.mediaType,representation:c.representation}});}
  if(files.length>64){setMessage('所选原件超过本稿64份上限，原稿保持；请减少来源或原件后重试。');return false;}
  const snapshot={...current.snapshot,originals:files.flatMap(f=>f.content?[f.content.id]:[])};if(items.length)snapshot.sources=items.map(item=>item.snapshot.reference);else delete snapshot.sources;
  let notice='准确来源已加入本稿，尚未建立知识确认版；原业务事实保持。';
  if(items.length===1){const one=items[0]!;if(!snapshot.name.trim()){snapshot.name=Array.from(one.snapshot.title).slice(0,200).join('');}if(!snapshot.source.trim())snapshot.source=`${one.snapshot.reference.kind==='knowledge'?'准确知识确认版':'已实际接收材料'} · ${one.snapshot.title} · v${one.snapshot.reference.version}`;
   if(!snapshot.body.trim()&&one.body?.trim()){if(one.body.length<=KNOWLEDGE_EDITOR_CHARACTERS)snapshot.body=one.body;else notice='来源与原件已加入本稿，正文超过当前编辑器容量，未自动载入；可明确整理接收正文。';}
  }
  const saved=persist({...current,snapshot,files,sourceNames:items.map(item=>({reference:item.snapshot.reference,name:item.snapshot.title}))});if(saved)setMessage(notice);return saved;
 }
 function removeSource(source:KnowledgeSourceRef){const current=ref.current,snapshot={...current.snapshot},sources=snapshot.sources?.filter(x=>knowledgeSourceKey(x)!==knowledgeSourceKey(source))??[];if(sources.length)snapshot.sources=sources;else delete snapshot.sources;edit({snapshot,sourceNames:current.sourceNames?.filter(x=>knowledgeSourceKey(x.reference)!==knowledgeSourceKey(source))??[]});}
 const optionalText=(key:'summary'|'scope'|'source',label:string)=><label className="field"><span>{uiLabel(label)}<small>{uiText("可选")}</small></span><input name={key} value={state.snapshot[key]} maxLength={key==='source'?20000:40000} disabled={locked} onChange={e=>field(key,e.target.value)}/></label>;
 const simple=compact&&!state.method&&!state.expectedVersion;
 return <Dialog extra={compact&&(!state.expectedVersion||rights.result?.[0]?.restricted===false)&&!state.method&&!state.snapshot.sources?.length&&!state.snapshot.materials?.length&&!state.snapshot.outcomes?.length?
 <Writing disabled={locked||!!state.expectedVersion&&!baseline} fields={[[ '正文',state.snapshot.body,changeBody],['适用范围',state.snapshot.scope,text=>field('scope',text)]]}/>:undefined}
 title={compact?state.method?uiText('提炼成果'):state.expectedVersion?uiText('修订'):uiText('接收'):state.method?uiText('完善知识'):state.expectedVersion?uiText('接收知识新版本'):uiText('接收已确认知识')} description={compact?undefined:state.method?uiText('先核对可复用的方法和适用范围，个案数据保留在原成果。'):state.expectedVersion?`${uiText("基于本地准确 v")}${state.baseVersion}${uiText(" 准备修订；当前提交基准 v")}${state.expectedVersion}${uiText("。保存形成新确认版，已有引用保持。")}`:uiText('直接接收已有的确认内容，保存在本地；云端提供可稍后单独选择。')} className={state.method?'knowledge-form kw-method':'knowledge-form'} wide onClose={close} busy={busy&&pending}>
  <form onSubmit={e=>{e.preventDefault();void submit();}}>
   <div className="dialog-body knowledge-form-body">
    {!verified&&<p role="alert" className="callout warning">{uiText("当前工作空间读取未就绪，已暂停新确认；原稿仍保留。")}</p>}
    {message&&<p role="alert" className="callout warning">{uiLabel(message)}</p>}
    {storageFailed&&<button type="button" className="btn secondary small" onClick={()=>persist(ref.current)}>{uiText("重试保存本地稿")}</button>}
    {state.expectedVersion>0&&!baseline&&!basisFailed&&<p role="status">{uiText("正在核对准确提交基准…")}</p>}
    {basisFailed&&<p className="callout warning" role="alert">{uiText("准确基准读取暂时失败，已暂停确认。")}<button type="button" className="text-link" onClick={()=>setBasisTick(n=>n+1)}>{uiText("重试准确基准")}</button></p>}
    {(!simple||!!state.snapshot.body)&&<label className="field"><span>{uiText("知识名称")}</span><input name="knowledgeName" required maxLength={400} value={state.snapshot.name} disabled={locked} onChange={e=>{rename(true);field('name',e.target.value)}}/></label>}
    {sameName!==null&&sameName>0&&<p className="callout knowledge-name-warning" role="status">{uiText("当前有 ")}{sameName}{uiText(" 份名称相同的知识；仍可按独立身份接收，不会合并或替换已有知识。")}</p>}
    {simple&&!!sameName&&<>
     <button type="button" className="text-link" onClick={()=>void compareNames()}>{uiText("对照同名知识")}</button>
     {matches?.map(d=><details open key={d.item.id}><summary>{d.version.snapshot.name} · v{d.version.version}</summary>
      <p className="body-copy">{d.version.snapshot.body}</p>
      <button type="button" className="text-link" disabled={locked||!!state.snapshot.sources?.length||!!state.snapshot.materials?.length||!!state.snapshot.outcomes?.length}
       onClick={()=>revise(d)}>{uiText("改为修订此版")}</button></details>)}</>}
    {compact&&!state.method&&baseline&&<details><summary>{uiText("对照原版 v")}{baseline.version.version}</summary><p className="body-copy">{baseline.version.snapshot.body}</p></details>}
    {nameFailed&&<p className="muted small" role="status">{uiText("名称核对暂时不可用；本次仍按独立身份接收，不会合并已有知识。")}</p>}
    <label className="field"><span>{state.method?uiText('方法正文'):uiText('已确认正文')}</span><textarea ref={bodyRef} name="knowledgeBody" placeholder={simple?uiText("粘贴或写下要接收的内容"):undefined} required maxLength={KNOWLEDGE_EDITOR_CHARACTERS} rows={8} value={state.snapshot.body} disabled={locked} onChange={e=>changeBody(e.target.value)}/><small>{uiText("保留已确认的业务背景、规则或口径，可使用 Markdown。")}</small></label>
    {simple&&<div className="sk-links">
     <label className="text-link">{uiText("选择文件")}<input type="file" aria-label={uiText("从文件带入正文")} disabled={locked||storageFailed} onChange={e=>{const f=e.target.files?.[0];if(f)void upload([f]);e.target.value=''}}/></label>
     <button type="button" disabled={locked||storageFailed} onClick={choosePackage}>{uiText("规范包与其他来源")}</button>
     {state.files.map(f=><span key={f.input.operationId}>{f.input.name}{f.content?'':uiText(' · 待核对')}</span>)}</div>}
    {state.method&&<MethodDraft {...{bodyRef,state,edit,locked,draftKey,close,baseline}}/>}
    {state.expectedVersion>0&&<label className="field"><span>{uiText("此次修改说明")}</span><input name="knowledgeReason" maxLength={5000} value={state.reason} disabled={locked} onChange={e=>edit({reason:e.target.value})}/><small>{uiText("正式内容有变化时需要说明；无变化不会新增确认版。")}</small></label>}
    {state.expectedVersion>0&&<label className="small"><input type="checkbox" disabled={locked} checked={state.reason.startsWith('【重大纠错】')} onChange={e=>edit({reason:e.target.checked?'【重大纠错】'+state.reason:state.reason.slice('【重大纠错】'.length)})}/>{uiText("重大纠错，提醒复核已完成工作")}</label>}
    {conflict&&<section className="knowledge-conflict callout warning" aria-label={uiText("知识版本冲突")}><h3>{uiText("当前已是 v")}{conflict.version.version}</h3><p>{uiText("下面是当前确认版。本稿的全部字段保持原输入；采用新基准后将按这份完整稿接收新版本。")}</p><details><summary>{uiText("查看当前正文与正式字段")}</summary><h4>{conflict.version.snapshot.name}</h4><MarkdownDocument text={conflict.version.snapshot.body}/><dl><div><dt>{uiText("分类 / 负责人")}</dt><dd>{uiText(conflict.version.snapshot.category)} · {conflict.version.snapshot.owner??uiText('待指定')}</dd></div><div><dt>{uiText("摘要 / 标签")}</dt><dd>{conflict.version.snapshot.summary||uiText('未记录')} · {conflict.version.snapshot.tags.join('、')||uiText('未记录')}</dd></div><div><dt>{uiText("来源 / 范围")}</dt><dd>{conflict.version.snapshot.source||uiText('未记录')} · {conflict.version.snapshot.scope||uiText('未记录')}</dd></div><div><dt>{uiText("条件 / 期限")}</dt><dd>{conflict.version.snapshot.conditions||uiText('未记录')} · {conflict.version.snapshot.validFrom??uiText('未记录')}—{conflict.version.snapshot.validUntil??uiText('未记录')}</dd></div></dl></details><button className="btn secondary small" type="button" disabled={locked} onClick={()=>{persist({...ref.current,expectedRevision:conflict.item.revision,expectedVersion:conflict.item.currentVersion});setConflict(null);setMessage('已明确采用新基准，完整本稿保持；仍需点击确认接收。');}}>{uiText("使用新基准，保留本稿")}</button></section>}
    <details className="knowledge-form-section"><summary>{compact?uiText('适用与分类'):uiText('分类、责任与适用条件')}</summary><div className="knowledge-field-grid"><label className="field"><span>{uiText("分类")}</span><select name="knowledgeCategory" value={state.snapshot.category} disabled={locked} onChange={e=>edit({snapshot:{...state.snapshot,category:e.target.value as KnowledgeDraftSnapshot['category']}})}>{KNOWLEDGE_CATEGORIES.map(x=><option key={x} value={x}>{uiText(x)}</option>)}</select></label><label className="field"><span>{uiText("负责人")}<small>{uiText("可待指定")}</small></span><input name="knowledgeOwner" value={state.snapshot.owner??''} maxLength={200} disabled={locked} onChange={e=>edit({snapshot:{...state.snapshot,owner:e.target.value.trim()?e.target.value:null}})}/></label></div>{optionalText('summary','摘要')}<label className="field"><span>{uiText("标签")}</span><input name="knowledgeTags" defaultValue={state.snapshot.tags.join(', ')} disabled={locked} onChange={e=>edit({snapshot:{...ref.current.snapshot,tags:[...new Set(e.target.value.split(/[,，]/u).map(x=>x.trim()).filter(Boolean))]}})}/><small>{uiText("多个标签以逗号分隔。")}</small></label>{!state.method&&optionalText('scope','适用范围')}<label className="field"><span>{uiText("适用条件")}</span><textarea name="knowledgeConditions" rows={3} value={state.snapshot.conditions} maxLength={40000} disabled={locked} onChange={e=>field('conditions',e.target.value)}/></label><div className="knowledge-field-grid">{(['validFrom','validUntil'] as const).map((key,i)=><label className="field" key={key}><span>{i?uiText('适用结束'):uiText('适用开始')}</span><input type="date" name={key} value={state.snapshot[key]??''} disabled={locked} onChange={e=>edit({snapshot:{...state.snapshot,[key]:e.target.value||null}})}/></label>)}</div></details>
    <details className="knowledge-form-section"><summary>{uiText("来源、原件与确认依据")}</summary><MaterialPicker workspaceId={state.workspaceId} selected={state.snapshot.materials??[]} known={baseline?.version.snapshot.materials??[]} disabled={locked||storageFailed||!verified} onChange={materials=>edit({snapshot:{...ref.current.snapshot,materials}})}/><KnowledgeSourcesField workspaceId={state.workspaceId} references={state.snapshot.sources??[]} names={state.sourceNames??[]} disabled={locked||storageFailed||!verified||!!state.method} onOpen={()=>!locked&&!storageFailed&&verified} onApply={applySources} onRemove={removeSource}/>{optionalText('source','来源说明')}<label className="knowledge-upload"><strong>{uiText("添加本地原件")}</strong><span>{uiText("MD/TXT 可读取正文；其他格式先保全原件，未解析内容不冒充全文。")}</span><input type="file" multiple aria-label={uiText("选择本地知识原件")} disabled={locked||storageFailed||!verified} onChange={e=>{const files=Array.from(e.currentTarget.files??[]);e.currentTarget.value='';void upload(files);}}/></label><small>{uiText("原件保存在当前工作空间，每份最多25MiB；接收正文与保存原件分别记录。")}</small>
    {!state.files.length&&<p className="muted">{uiText("未记录已保全原件，可独立接收确认正文。")}</p>}
    {state.files.map((f,index)=><article className="knowledge-file" key={f.input.operationId}><strong>{f.input.name}</strong><p>{f.content?`${uiText("原件字节已保全 · ")}${f.content.sizeBytes} bytes`:uiText('原件保存结果待核对')}</p>{!f.content&&<><button type="button" className="btn secondary small" disabled={locked} onClick={()=>void resolveFile(index)}>{uiText("核对原件保存结果")}</button><label className="knowledge-reselect">{uiText("补选同一原件")}<input type="file" aria-label={uiText('补选同一原件 ')+f.input.name} disabled={locked} onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void upload([file],index);}}/></label></>}{f.content&&textOriginal(f.content)&&<button type="button" className="btn secondary small" disabled={locked} onClick={()=>{setBusy(true);void originalText(f.content!,undefined,true).finally(()=>{if(alive.current)setBusy(false);});}}>{uiText("使用原件文本")}</button>}<button type="button" className="text-link" disabled={locked} onClick={()=>{const files=state.files.filter((_,i)=>i!==index);edit({files,snapshot:{...state.snapshot,originals:files.flatMap(x=>x.content?[x.content.id]:[])}});}}>{uiText("移出本稿")}</button><details><summary>{uiText("文件身份与实际范围")}</summary><p>{uiText("接收为原件字节，不承诺已解析全文。SHA-256：")}{f.input.sha256}</p></details></article>)}
    <div className="knowledge-field-grid">{(['by','at'] as const).map((key,i)=><label className="field" key={key}><span>{i?uiText('外部确认时间（原声明）'):uiText('外部确认人')}<small>{uiText("可选")}</small></span><input name={i?'externalConfirmedAt':'externalConfirmedBy'} maxLength={key==='by'?4000:200} value={state.snapshot.externalConfirmation[key]??''} disabled={locked} onChange={e=>edit({snapshot:{...state.snapshot,externalConfirmation:{...state.snapshot.externalConfirmation,[key]:e.target.value.trim()?e.target.value:null}}})}/></label>)}</div><small>{uiText("本地接收操作者和时间另行记录；未知外部时间不填今天。")}</small></details>
    <details className="knowledge-form-section"><summary>{uiText("可选概念、别名与关系")}</summary>{(['concepts','aliases','entities','mappings','relations','note','rawJson'] as const).map((key,i)=><label className="field" key={key}><span>{['概念','别名','业务实体','字段或指标映射','关系与依据','语义说明','外部结构化声明原文（JSON）'][i]}</span><textarea name={'knowledgeSemantic-'+key} rows={key==='rawJson'?4:2} maxLength={key==='rawJson'?262144:20000} value={state.snapshot.semantics[key]??''} disabled={locked} onChange={e=>edit({snapshot:{...state.snapshot,semantics:{...state.snapshot.semantics,[key]:key==='rawJson'&&!e.target.value.trim()?null:e.target.value}}})}/></label>)}<small>{uiText("这些内容只保留为用户明确接收的声明；未知结构不启用，不执行脚本，也不冒充语义图已就绪。")}</small></details>
    {!compact&&<p className="knowledge-form-note">{uiText("点击接收建立正式本地确认版；不会自动发布、外发任务或生成其他业务对象。")}</p>}
   </div><footer className="dialog-footer">
    {simple?<button type="button" className="text-link" disabled={locked||storageFailed||(!state.files.length&&!state.snapshot.body.trim())} onClick={()=>void material()}>{uiText("只存材料")}</button>:<button type="button" className="btn secondary" disabled={busy&&pending} onClick={close}>{state.method?uiText('稍后处理'):uiText('取消')}</button>}{pending?<button type="button" className="btn primary" disabled={busy||!verified} onClick={()=>void submit(true)}>{uiText("核对知识原结果")}</button>:<button type="submit" className="btn primary" disabled={busy||storageFailed||!verified||state.files.some(f=>!f.content)||!!state.expectedVersion&&(!baseline||basisFailed)}>{busy?uiText('正在保存…'):state.expectedVersion?uiText('确认接收新版本'):compact?uiText('确认为知识'):uiText('接收已确认知识')}</button>}</footer>
  </form>
 </Dialog>;
}
