import {uiText,uiLabel} from './language.ts';
import {useContext} from 'react';
import {WritingContext} from './six-writing.tsx';
import {operationScope} from './management-api.ts';
import {KnowledgeInputError} from '../shared/knowledge-input.ts';
import {parseKnowledgeReception} from '../shared/knowledge-reception-input.ts';
import {ReceptionMetadataComparison} from './knowledge-reception-metadata.tsx';
import {projectKnowledgeDelivery} from '../shared/knowledge-reception-projection.ts';
import {KNOWLEDGE_CATEGORIES,KNOWLEDGE_EDITOR_CHARACTERS} from '../shared/knowledge-contracts.ts';
import {knowledgeWindow} from './knowledge-storage.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import {useState,useEffect,useRef} from 'react';
import {Dialog} from './ui.tsx';
import {KnowledgeDialogPortal,KnowledgeSourcePicker} from './knowledge-sources.tsx';
import {createKnowledgeReceptionClient} from './knowledge-reception-api.ts';
import {createKnowledgePackageClient,selectedPackageFiles} from './knowledge-package-api.ts';
import type {PackageSelectedFiles} from './knowledge-package-api.ts';
import {createKnowledgeClient} from './knowledge-api.ts';
import type {KnowledgePackageInspection,PackageMaterialInput,PackageMaterialDirectory} from '../shared/knowledge-package-contracts.ts';
import type {KnowledgeReceptionInput,KnowledgeReceptionSelection,KnowledgeReceptionOperation,KnowledgeReceptionDirectory} from '../shared/knowledge-reception-contracts.ts';
import type {KnowledgeDetail} from '../shared/knowledge-contracts.ts';
import {holdReception,pendingReceptions,settleReception,receptionEditors,saveReceptionEditor,removeReceptionEditor} from './knowledge-reception-storage.ts';
import type {ReceptionPending,ReceptionEditorRecord} from './knowledge-reception-storage.ts';
import {MarkdownDocument} from './markdown.tsx';
import {formatWorkspaceTime as formatTime} from './workspace-time.ts';
const api=createKnowledgeReceptionClient(),packages=createKnowledgePackageClient(),knowledge=createKnowledgeClient();
export interface ReceptionDraft {
material:PackageMaterialInput;
files:PackageSelectedFiles|null;
inspection:KnowledgePackageInspection;
editor?:ReceptionEditorRecord
}
const stateName={accepted:'已接收',
unchanged:'保持原准确版',
blocked:'受阻',
conflict:'冲突',
failed:'未确认成功',
unknown:'原结果待核对'};
function ReceptionForm({workspaceId,draft,pending:restored,verified,onClose,onSaved}:{
workspaceId:string;
draft:ReceptionDraft|null;
pending:ReceptionPending|null;
verified:boolean;
onClose():void;
onSaved(id:string):void
}){
 const compact=!!useContext(WritingContext);
 const [selections,setSelections]=useState<KnowledgeReceptionSelection[]>(()=>restored?.input.items??draft?.editor?.value.selections??draft!.inspection.items.map(i=>({index:i.index,
external:(()=>{
const d=draft!.inspection.declaration?.items[i.index];
return d?.item&&d.fingerprint?{namespace:d.item.namespace,
item_id:d.item.item_id,
item_version:d.item.item_version,
fingerprint:d.fingerprint}:null;
})(),
action:'new',
id:crypto.randomUUID(),
baseline:null,
scope:'body_declarations',
relation:'original',
snapshot:null,
reason:''}))),[selected,setSelected]=useState<number[]>(()=>draft?.editor?.value.selected??selections.filter(s=>!compact||!!restored||draft?.inspection.items[s.index]?.body==='available').map(s=>s.index)),[origin,setOrigin]=useState<string|null>(restored?.input.originOperationId??draft?.editor?.value.originOperationId??null),[sources,setSources]=useState<PackageMaterialDirectory|null>(null),[bases,setBases]=useState<Record<number,KnowledgeDetail>>({}),[picker,setPicker]=useState<number|null>(null),[pending,setPending]=useState(restored),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[files,setFiles]=useState<PackageSelectedFiles|null>(draft?.files??null),[editorFailed,setEditorFailed]=useState(false),[draftRetry,setDraftRetry]=useState(0);
 const dispatched=useRef(!!restored),attempted=useRef<KnowledgeReceptionInput|null>(restored?.input??null),working=useRef(false),alive=useRef(true),abort=useRef(new AbortController());
useEffect(()=>{
alive.current=true;
return()=>{
alive.current=false;
abort.current.abort();
};
},[]);
useEffect(()=>{
const c=new AbortController();
void packages.directory(workspaceId,0,c.signal).then(setSources).catch(()=>{});
return()=>c.abort();
},[workspaceId]);
 const [basisStates,setBasisStates]=useState<Record<number,{key:string;state:'loading'|'ready'|'changed'|'failed'}>>({}),[basisRetry,setBasisRetry]=useState(0);
 const basisKey=(s:KnowledgeReceptionSelection)=>canonicalJson([s.id,s.baseline]);
 const revisionSelections=selections.filter(s=>s.action==='revise'&&s.baseline!==null),revisionKey=canonicalJson(revisionSelections.map(s=>[s.index,s.id,s.baseline]));
 useEffect(()=>{
 const c=new AbortController();
 setBases({});
 setBasisStates(Object.fromEntries(revisionSelections.map(s=>[s.index,{key:basisKey(s),state:'loading' as const}])));
 for(const s of revisionSelections){
 const baseline=s.baseline!,key=basisKey(s);
 void knowledge.version(workspaceId,s.id,baseline.version,c.signal).then(v=>{
 if(c.signal.aborted)return;
 const exact=v.version.fingerprint===baseline.fingerprint;
 if(exact)setBases(rows=>({...rows,[s.index]:v}));
 setBasisStates(rows=>({...rows,[s.index]:{key,state:exact&&v.item.revision===baseline.revision&&v.item.currentVersion===baseline.version?'ready':'changed'}}));
 }).catch(()=>{if(!c.signal.aborted)setBasisStates(rows=>({...rows,[s.index]:{key,state:'failed'}}));});
 }
 return()=>c.abort();
 // Only the frozen identity/baseline changes the read; editing a reason never substitutes a target.
 },[workspaceId,revisionKey,basisRetry]);
 function basisReady(s:KnowledgeReceptionSelection){const state=basisStates[s.index];return state?.key===basisKey(s)&&state.state==='ready';}
 const picking=useRef(0);
const editor=useRef<ReceptionEditorRecord|null>(draft?.editor??null),editorId=useRef(draft?.editor?.value.operationId??crypto.randomUUID());
 useEffect(()=>{
if(!draft||attempted.current)return;
try{
editor.current=saveReceptionEditor({workspaceId,
windowId:knowledgeWindow(),
operationId:editorId.current,
material:draft.material,
inspection:draft.inspection,
selections,
selected,
originOperationId:origin,
submitted:false},editor.current?.raw??null);
setEditorFailed(false);
}catch{
setEditorFailed(true);
setMessage('知识选择稿未能可靠保存；当前输入保持，尚未派发正式接收。');
}
},[workspaceId,draft,selections,selected,origin,draftRetry]);
 async function reselect(chosen:File[],directory=false){
if(working.current||!draft&&!restored)return;
working.current=true;
setBusy(true);
setMessage('');
try{
const actual=await selectedPackageFiles(chosen,directory,abort.current.signal);
if(canonicalJson(actual.source)!==canonicalJson((draft?.material??restored!.input.material).source))throw Error('Original source differs');
const pre=await packages.inspect({workspaceId,
source:actual.source},actual.files,abort.current.signal);
if(pre.inspectionDigest!==(draft?.material??restored!.input.material).inspectionDigest)throw Error('Original inspection differs');
if(alive.current)setFiles(actual.files);
}catch{
if(alive.current)setMessage('所选文件与本稿原准确包不一致或当前不能核对；原选择与原操作保持，本次未续办。');
}finally{
working.current=false;
if(alive.current)setBusy(false);
}
}
 const locked=busy||!!attempted.current,originalFrozen=!!pending||dispatched.current;
 const missing=selections.find(s=>selected.includes(s.index)&&s.action==='revise'&&(!s.baseline||!s.reason.trim()));
function change(index:number,patch:Partial<KnowledgeReceptionSelection>){
if(!locked)setSelections(rows=>rows.map(s=>s.index===index?{...s,
...patch}:s));
}
 async function prepareAdaptation(index:number,relation:'adapted'|'derived'){
if(working.current||locked||!draft)return;
const row=draft.inspection.declaration?.items[index],item=row?.item;
if(!item||!row?.fingerprint){
setMessage('原准确声明当前不可核对，未准备适配内容。');
return;
}if(selections.find(s=>s.index===index)?.snapshot){
change(index,{relation});
return;
}working.current=true;
setBusy(true);
setMessage('');
try{
let snapshot:import('../shared/knowledge-contracts.ts').KnowledgeDraftSnapshot;
if(files!==null||draft.material.source.kind==='delivery'){
const prepared=await packages.draft({workspaceId,
source:draft.material.source,
index},files??[],abort.current.signal);
if(prepared.inspectionDigest!==draft.material.inspectionDigest||canonicalJson(prepared.external)!==canonicalJson(selections.find(s=>s.index===index)?.external)||prepared.bodySha256!==item.snapshot.body.sha256)throw Error('Original draft differs');
snapshot=prepared.snapshot;
}else{
const original=await packages.operation(workspaceId,draft.material.operationId,abort.current.signal);
if(original.input.inspectionDigest!==draft.material.inspectionDigest)throw Error('Original inspection differs');
const bodyIndex=original.materials.findIndex(m=>m.state==='saved'&&m.content?.sha256===item.snapshot.body.sha256);
if(bodyIndex<0)throw Error('Original body not saved');
const content=original.materials[bodyIndex]!.content!,blob=await packages.download(workspaceId,draft.material.operationId,bodyIndex,content,abort.current.signal);
const text=new TextDecoder('utf-8',{fatal:true,
ignoreBOM:true}).decode(await blob.arrayBuffer());
snapshot=projectKnowledgeDelivery(item,text);
}if(bases[index])snapshot={...snapshot,
owner:bases[index]!.version.snapshot.owner};
if(snapshot.body.length>KNOWLEDGE_EDITOR_CHARACTERS){
if(alive.current)setMessage('完整原文超过当前编辑器上限，未截断。可保原接收；本次未准备不完整的适配稿。');
return;
}if(alive.current&&!attempted.current)setSelections(rows=>rows.map(s=>s.index===index?{...s,
relation,
snapshot}:s));
}catch{
if(alive.current)setMessage('原准确正文当前不可准备；请补选同一原包或核对已保存材料。未截取片段作为完整适配正文。');
}finally{
working.current=false;
if(alive.current)setBusy(false);
}
}
 function accepted(p:ReceptionPending,id:string){
operationScope(workspaceId,id).finish();
try{
if(!settleReception(p))setMessage('其他窗口原标记保持，实际回执已保存。');
}catch{
setMessage('实际回执已保存，本机原标记未整理；可按原操作核对。');
}if(editor.current){
try{
removeReceptionEditor(editor.current);
}catch{
/* Preserve a changed or unreadable draft. */
}
}if(alive.current)onSaved(id);
}
 async function submit(resolve=false){
if(working.current||!verified||!attempted.current&&selections.some(s=>selected.includes(s.index)&&s.action==='revise'&&!basisReady(s)))return;
working.current=true;
setBusy(true);
setMessage('');
let held:ReceptionPending|null=null;
try{
const input=attempted.current??{workspaceId,
operationId:editorId.current,
intent:'receive_knowledge' as const,
material:draft!.material,
originOperationId:origin,
items:selections.filter(s=>selected.includes(s.index))};
parseKnowledgeReception(input);
attempted.current=input;
held=holdReception(input);
setPending(held);
if(editor.current)editor.current=saveReceptionEditor({...editor.current.value,
submitted:true},editor.current.raw);
const scope=operationScope(workspaceId,input.operationId);
if(resolve&&!scope.current()){
 const found=await api.operation(workspaceId,input.operationId,abort.current.signal);
 if(canonicalJson(found.input)!==canonicalJson(input))throw Error('Original reception differs');
 if(found.receipt)accepted(held,found.operationId);
 else if(alive.current)setMessage('原知识接收尚未完成，成功项保持。核对后可续办原知识接收。');
 return;
}
let r;
if(resolve||dispatched.current)r=await api.resume(input,abort.current.signal,files);
else{
dispatched.current=true;
scope.start();
r=await api.receive(input,files,abort.current.signal);
}accepted(held,r.operationId);
}catch(e){
if(alive.current)setMessage(dispatched.current?'原接收结果尚待核对。成功项与冻结请求保持；先核对原结果，不重复新建。':e instanceof KnowledgeInputError&&!held?'所选本地字段尚不完整或格式不正确，尚未派发接收；原草稿保持，可修正后提交。':held?'原接收结果尚待核对。成功项与冻结请求保持；先核对原结果，不重复新建。':'本机原请求未能可靠保存，未派发正式接收；原选择保持，请恢复存储后重试。');
}finally{
working.current=false;
if(alive.current)setBusy(false);
}
}
 function close(){
abort.current.abort();
onClose();
}
 return <KnowledgeDialogPortal><Dialog title={uiText("接收所选知识")} description={compact?undefined:uiText("材料将先可靠保存，再逐项建立本地确认版；不会启用语义或自动发布。")} wide className="knowledge-form knowledge-reception-form" onClose={close}><div className="dialog-body knowledge-form-body">{message&&<p role="alert" className="callout warning">{uiLabel(message)}{editorFailed&&<button className="text-link" onClick={()=>setDraftRetry(n=>n+1)}>{uiText("重试保存接收稿")}</button>}</p>}{pending&&<p className="callout warning">{uiText("原操作与选择已冻结；已成功项不重放。核对不成功也不代表从未执行。")}</p>}
 {(draft?.editor||restored)&&(draft?.material??restored!.input.material).source.kind!=='delivery'&&files===null&&<label>{uiText("如原材料尚未完成，补选本稿同一包")}<input aria-label={uiText("补选知识接收原包")} type="file" multiple={(draft?.material??restored!.input.material).source.kind==='directory'} ref={e=>{
if((draft?.material??restored!.input.material).source.kind==='directory')e?.setAttribute('webkitdirectory','');
}} disabled={busy} onChange={e=>{
const chosen=[...e.currentTarget.files??[]];
e.currentTarget.value='';
if(chosen.length)void reselect(chosen,(draft?.material??restored!.input.material).source.kind==='directory');
}}/></label>}<details open={!compact||!!origin}><summary>{uiText("来路与归属")}</summary><label>{uiText("这份包的来路")}<select aria-label={uiText("规范包来路")} disabled={locked} value={origin??''} onChange={e=>setOrigin(e.target.value||null)}><option value="">{uiText("独立来路（默认，不按名称或声明合并）")}</option>{sources?.items.filter(i=>i.status==='completed').map(i=><option key={i.operationId} value={i.operationId}>{uiText("明确归属同一来路：")}{i.name} · {formatTime(i.recordedAt)}</option>)}</select></label><p className="muted small">{uiText("同一来路由本次明确关联记录；包内作者、命名空间和摘要均不授信。")}</p></details>
 {selections.map(s=>{
const item=draft?.inspection.declaration?.items[s.index]?.item,preview=draft?.inspection.items[s.index],candidateBase=bases[s.index],base=candidateBase&&s.baseline&&candidateBase.version.id===s.id&&candidateBase.version.version===s.baseline.version&&candidateBase.version.fingerprint===s.baseline.fingerprint?candidateBase:undefined,basisState=basisStates[s.index]?.key===basisKey(s)?basisStates[s.index]?.state:'loading';
return <section className="package-item" key={s.index}><label className="package-selection"><input type="checkbox" checked={selected.includes(s.index)} disabled={locked||compact&&preview?.body==='blocked'&&!selected.includes(s.index)} onChange={e=>setSelected(rows=>e.target.checked?[...rows,s.index]:rows.filter(n=>n!==s.index))}/><strong>{item?.snapshot.name??`${uiText("原选第")}${s.index+1}${uiText("项")}${s.external?uiText('（原结果待核对）'):uiText('（身份待核对）')}`}</strong></label><p>{!preview?uiText('原包正文与声明尚待核对；实际接收结果以原回执为准。'):preview.body==='available'?uiText('实际正文已核对'):compact?uiText('此项缺件或声明受阻，请补齐后再接收。'):uiText('此项正文或声明受阻；不会从选择中悄悄移除。')}</p>{compact&&item&&<small>{uiText("外部版 ")}{String(item.item_version)}</small>}<details open={!compact||s.action!=='new'||!!s.snapshot}><summary>{uiText("核对正文与来源")}</summary><label>{uiText("接收动作")}<select aria-label={`${uiText("第")}${s.index+1}${uiText("项接收动作")}`} value={s.action} disabled={locked} onChange={e=>{
const action=e.target.value as KnowledgeReceptionSelection['action'];
change(s.index,{action,
id:crypto.randomUUID(),
baseline:null,
relation:action==='derive'?'derived':s.snapshot?'adapted':'original'});
}}><option value="new">{uiText("建立新本地知识")}</option><option value="revise">{uiText("修订已有准确本地版")}</option><option value="derive">{uiText("明确另建派生知识")}</option></select></label>{s.action==='revise'&&<><button type="button" className="btn secondary small" disabled={locked} onClick={()=>setPicker(s.index)}>{uiText("选择待修订的准确知识版")}</button>
 {selected.includes(s.index)&&!locked&&origin&&<p className="small muted">{uiText("同一来路的同一版本若内容不同，接收时将保留冲突，不会覆盖原知识。")}</p>}
 {s.baseline&&<p className="muted small">{uiText("原所选基准：")}{s.id} · v{s.baseline.version} · revision {s.baseline.revision} · {s.baseline.fingerprint}</p>}{s.baseline&&basisState==='loading'&&<p role="status">{uiText("正在读取原准确修订基准…")}</p>}{s.baseline&&basisState==='failed'&&<p role="alert" className="callout warning"><span>{originalFrozen?uiText('原准确修订基准暂不可核对；原请求与可能已提交的结果保持，请先核对原接收结果。'):uiText('原准确修订基准暂不可核对；原选择保持，未派发接收。')}</span><button className="text-link" onClick={()=>setBasisRetry(n=>n+1)}>{uiText("重试读取准确基准")}</button></p>}{s.baseline&&basisState==='changed'&&<p role="alert" className="callout warning">{originalFrozen?uiText('原准确修订基准已有后续变化；原请求保持，请先核对原接收结果，不换版或重发。'):uiText('原准确修订基准已发生变化；保留所选旧版比较，请明确重新选择当前基准。')}</p>}{base&&<p>{uiText("本地基准：")}{base.version.snapshot.name} · v{base.version.version} · revision {s.baseline?.revision}。{originalFrozen?uiText('原版保持；本次实际保存结果请核对原回执。'):uiText('原版保持，本次明确确认才追加。')}</p>}</>}
 {s.action==='derive'?<button type="button" className="btn secondary small" disabled={locked} onClick={()=>void prepareAdaptation(s.index,'derived')}>{uiText("编辑派生内容")}</button>:<label>{uiText("接收关系")}<select aria-label={`${uiText("第")}${s.index+1}${uiText("项接收关系")}`} disabled={locked} value={s.relation} onChange={e=>{
if(e.target.value==='adapted')void prepareAdaptation(s.index,'adapted');
else change(s.index,{relation:'original',
snapshot:null});
}}><option value="original">{uiText("保原正文与声明")}</option><option value="adapted">{uiText("明确适配本地内容")}</option></select></label>}
 {s.snapshot&&s.relation!=='original'&&<section className="knowledge-form-section"><p className="callout">{uiText("原字节及外部声明保持；下方为本次本地确认内容。原语义／验证声明不视为适配后已验证或启用。")}</p><label>{uiText("本地知识名称")}<input aria-label={`${uiText("第")}${s.index+1}${uiText("项本地名称")}`} maxLength={400} disabled={locked} value={s.snapshot.name} onChange={e=>change(s.index,{snapshot:{...s.snapshot!,
name:e.target.value}})}/></label><label>{uiText("本地确认正文")}<textarea aria-label={`${uiText("第")}${s.index+1}${uiText("项本地正文")}`} maxLength={KNOWLEDGE_EDITOR_CHARACTERS} disabled={locked} value={s.snapshot.body} onChange={e=>change(s.index,{snapshot:{...s.snapshot!,
body:e.target.value}})}/></label><label>{uiText("本地分类")}<select aria-label={`${uiText("第")}${s.index+1}${uiText("项本地分类")}`} disabled={locked} value={s.snapshot.category} onChange={e=>change(s.index,{snapshot:{...s.snapshot!,
category:e.target.value as typeof s.snapshot.category}})}>{KNOWLEDGE_CATEGORIES.map(c=><option key={c} value={c}>{uiText(c)}</option>)}</select></label><label>{uiText("本地负责人")}<input aria-label={`${uiText("第")}${s.index+1}${uiText("项本地负责人")}`} maxLength={200} disabled={locked} value={s.snapshot.owner??''} onChange={e=>change(s.index,{snapshot:{...s.snapshot!,
owner:e.target.value.trim()?e.target.value:null}})}/></label><details><summary>{uiText("本地适用条件与来源说明")}</summary>{(['scope','conditions','source'] as const).map(key=><label key={key}>{key==='scope'?uiText('本地适用范围'):key==='conditions'?uiText('本地适用条件'):uiText('本地来源说明')}<textarea aria-label={`${uiText("第")}${s.index+1}${uiText("项")}${key==='scope'?uiText('本地适用范围'):key==='conditions'?uiText('本地适用条件'):uiText('本地来源说明')}`} maxLength={key==='source'?20000:40000} disabled={locked} value={s.snapshot![key]} onChange={e=>change(s.index,{snapshot:{...s.snapshot!,
[key]:e.target.value}})}/></label>)}<p className="muted small">{uiText("此处为本地确认字段；原声明及原精度继续保留在准确来源。")}</p></details><label>{uiText("本地摘要")}<textarea aria-label={`${uiText("第")}${s.index+1}${uiText("项本地摘要")}`} maxLength={40000} disabled={locked} value={s.snapshot.summary} onChange={e=>change(s.index,{snapshot:{...s.snapshot!,
summary:e.target.value}})}/></label></section>}
 <label>{uiText("采用范围")}<select aria-label={`${uiText("第")}${s.index+1}${uiText("项采用范围")}`} disabled={locked} value={s.scope} onChange={e=>change(s.index,{scope:e.target.value as KnowledgeReceptionSelection['scope']})}><option value="body_declarations">{uiText("正文及已核声明材料")}</option><option value="body">{uiText("仅独立正文（明确排除语义/验证采用）")}</option></select></label>{(s.action!=='new'||s.relation==='adapted')&&<label>{uiText("本次说明")}<textarea value={s.reason} maxLength={5000} disabled={locked} onChange={e=>change(s.index,{reason:e.target.value})}/></label>}
 {(preview?.bodyPreview!==null&&preview?.bodyPreview!==undefined||base)&&<details><summary>{uiText("核对原准确版与本次内容")}</summary>{base&&<><h3>{uiText("原本地准确版（只读）")}</h3><MarkdownDocument text={base.version.snapshot.body} prefix={`reception-base-${s.index}`}/></>}<h3>{uiText("本次外部正文预览")}</h3><MarkdownDocument text={preview?.bodyPreview??uiText('原准确正文当前暂不可预览。')} prefix={`reception-next-${s.index}`}/><p className="muted small">{uiText("片段仅供预览；保存使用已核对的完整原始字节，外部内容版不作为本地版号。")}</p></details>}{base&&item&&<ReceptionMetadataComparison before={base.version.snapshot} after={s.snapshot??{...projectKnowledgeDelivery(item,preview?.bodyPreview??''),
owner:base.version.snapshot.owner}}/>}{item&&<details><summary>{uiText("原声明与精度（完整保留）")}</summary><pre>{JSON.stringify(item.snapshot,null,2)}</pre><p>{uiText("维护者、外部确认、未知分类及精度有效期按原声明保留，不自动成为本地负责人、制度或今日生效。")}</p></details>}</details></section>;
})}
 <p className="knowledge-local-note">{compact?uiText('只接收勾选项，保存原材料。'):uiText('本次只接收勾选知识；坏项单独回执，好项可继续。所选材料范围沿预检清单；未选择知识不会自动建立。')}</p></div><footer className="dialog-footer">
 {!locked&&missing&&<small role="status">{uiText("第")}{missing.index+1}{uiText("项 · ")}{missing.baseline?uiText('请填写本次说明，说明修订原因。'):uiText('请选择待修订的准确知识版。')}</small>}
 <button className="btn secondary" onClick={close}>{busy?uiText('取消后续并保留原操作'):uiText('取消')}</button>{pending&&<button className="btn secondary" disabled={busy||!verified} onClick={()=>void submit(true)}>{uiText("核对知识原结果")}</button>}<button className="btn primary" disabled={busy||editorFailed||!verified||!selected.length||selections.some(s=>selected.includes(s.index)&&(s.action==='revise'&&(!s.baseline||!s.reason.trim()||!pending&&!basisReady(s))||s.snapshot&&(!s.snapshot.name.trim()||!s.snapshot.body.trim())))} onClick={()=>void submit(false)}>{pending?uiText('续办原知识接收'):`${uiText("确认接收 ")}${selected.length}${uiText(" 项知识")}`}</button></footer>
 {picker!==null&&<KnowledgeSourcePicker workspaceId={workspaceId} initial={[]} single onClose={()=>{
picking.current++;
setPicker(null);
}} onApply={items=>{
const ref=items[0]?.snapshot.reference;
if(ref?.kind!=='knowledge'){
setMessage('请选择一份本地知识确认版作为修订基准。');
return false;
}const index=picker,generation=++picking.current;
void knowledge.version(workspaceId,ref.id,ref.version,abort.current.signal).then(v=>{
if(!alive.current||generation!==picking.current)return;
if(v.item.currentVersion!==ref.version){
setMessage('所选准确版已不是当前版，请重新核对当前基准。');
return;
}setBases(rows=>({...rows,
[index]:v}));
change(index,{id:ref.id,
baseline:{revision:v.item.revision,
version:ref.version,
fingerprint:ref.fingerprint}});
setPicker(null);
}).catch(()=>{
if(alive.current&&generation===picking.current)setMessage('此准确版当前不可核对，原选择保持。');
});
return false;
}}/>}</Dialog></KnowledgeDialogPortal>;
}
function ReceptionReader({workspaceId,id,onClose,navigate,onCompleted}:{
workspaceId:string;
onCompleted():void;
id:string;
onClose():void;
navigate(path:string):void
}){
const [data,setData]=useState<KnowledgeReceptionOperation|null>(null),[error,setError]=useState(''),[tick,setTick]=useState(0),[busy,setBusy]=useState(false);
const c=useRef(new AbortController());
useEffect(()=>()=>c.current.abort(),[]);
useEffect(()=>{
const a=new AbortController();
setData(null);
setError('');
void api.operation(workspaceId,id,a.signal).then(value=>{
if(a.signal.aborted)return;
setData(value);
if(value.status==='completed')onCompleted();
}).catch(()=>{
if(!a.signal.aborted)setError('原接收记录当前不可核对；没有取其他操作或新版替代。');
});
return()=>a.abort();
},[workspaceId,id,tick]);
async function resume(){
if(!data||busy)return;
setBusy(true);
try{
await api.resume(data.input,c.current.signal);
if(!c.current.signal.aborted)setTick(n=>n+1);
}catch{
if(!c.current.signal.aborted)setError('原结果仍待核对；已成功项保持，没有创建新操作。');
}finally{
if(!c.current.signal.aborted)setBusy(false);
}
}const receipt=data?.receipt,material=data?.materials,inspection=material?.inspection;
const outcomes=new Map((receipt?.items??data?.progress?.items??[]).map(item=>[item.index,item]));
const source=material&&({current:'原交付版本仍匹配',changed:'原交付已变更',unavailable:'原交付当前不可读',not_applicable:'本地选取'}[material.sourceQualification]);
return <KnowledgeDialogPortal><Dialog title={uiText("知识接收 · 准确回执")} drawer className="knowledge-reader" onClose={onClose}>
 <div className="dialog-body knowledge-reader-body">
 {error&&<p role="alert" className="callout warning">{uiLabel(error)}<button className="text-link" onClick={()=>setTick(n=>n+1)}>{uiText("重试原回执")}</button></p>}
 {!data&&!error&&<p role="status">{uiText("正在核对原知识接收…")}</p>}
 {data&&<>
  <p className="callout" role="status">{receipt?uiText('已形成逐项接收回执。材料、知识与语义分别记实。'):uiText('原接收仍待核对；查不到不代表从未执行。')}</p>
  <p>{uiText("材料：")}{material?.receipt?material.materials.some(m=>m.state!=='saved')?uiText('部分材料受阻，逐项事实保持'):uiText('所选材料已可靠保存'):uiText('原材料结果待核对')}{uiText(" · 完整性：")}{!inspection?uiText('待核对'):inspection.structure==='valid'&&inspection.files.every(f=>f.state==='verified')?uiText('包结构与文件摘要已核对'):uiText('包结构或文件未全部通过')}</p>
  <p>{uiText("来源：")}{source??uiText('待核对')}{uiText("，外部声明未经独立验证。专业质量未评估，企业效力未确认。云提供需另核授权。")}</p>
  {receipt?<p>{uiText("实际接收：")}{receipt.actor.name} · {formatTime(receipt.recordedAt)}</p>:<>
   <p>{uiText("已查到 ")}{outcomes.size} / {data.input.items.length}{uiText(" 项结果，整批回执尚未形成。续办将继续原选择。")}</p>
   <button className="btn secondary" disabled={busy} onClick={()=>void resume()}>{uiText("核对并续办原知识接收")}</button>
  </>}
  {data.input.items.map(({index})=>{
   const i=outcomes.get(index),name=inspection?.declaration?.items[index]?.item?.snapshot.name;
   const sources=inspection?.items[index]?.sources??[];
   return <article className="package-item" key={index}>
    <h2>{uiText("第")}{index+1}{uiText("项 · ")}{i?uiLabel(stateName[i.knowledge.state]):uiText('待核对')}</h2>
    {name&&<strong>{name}</strong>}
    {!i?<p>{uiText("结果待核对，未自动续办。")}</p>:<>
     <p>{i.reason??uiText('准确本地版本已保留。')}{sources.some(s=>s.material==='missing')?uiText('来源材料缺失。'):''}{sources.some(s=>s.rights==='unknown')?uiText('来源许可未知。'):sources.length?uiText('许可仅据外部声明。'):uiText('未提供来源许可依据。')}</p>
     <p>{uiText("接收时语义：")}{i.semantics.state==='not_requested'?uiText('未请求启用'):i.semantics.state==='unsupported'?uiText('声明未支持，未启用'):i.semantics.reason??uiText('该范围尚未启用')}{i.knowledge.local?uiText(' · 当前状态见准确版本'):''}</p>
     {i.knowledge.local&&<button className="btn secondary small" onClick={()=>navigate(`/knowledge?asset=${i.knowledge.local!.id}&version=${i.knowledge.local!.version}`)}>{uiText("打开准确知识 v")}{i.knowledge.local.version}</button>}
     {i.nextStep&&<p>{i.nextStep}</p>}
     <details><summary>{uiText("准确映射、范围与声明")}</summary><pre>{JSON.stringify({external:i.external,local:i.knowledge.local,
      sourceMapping:i.sourceMapping,actualScope:i.actualScope,externalConfirmation:i.externalConfirmation,
      materials:i.materials.map(m=>m.id),semantics:i.semantics},null,2)}</pre></details>
    </>}
   </article>;
  })}
  <details><summary>{uiText("接收凭据与材料明细")}</summary><pre>{JSON.stringify({
   receiptId:receipt?.receiptId??null,operationId:data.operationId,requestDigest:receipt?.requestDigest??data.progress?.requestDigest,
   workspaceRef:data.workspaceId,package:receipt?.package??null,actor:receipt?.actor??data.progress?.actor,
   startedAt:data.startedAt,recordedAt:receipt?.recordedAt??null,materialOperationId:data.input.material.operationId,
   materialReceiptId:material?.receipt?.receiptId??null,materials:material?.materials.map(({path,state,reason,content})=>({
    path,state,reason,id:content?.id,sizeBytes:content?.sizeBytes,sha256:content?.sha256
   }))},null,2)}</pre></details>
 </>}
 </div>
</Dialog></KnowledgeDialogPortal>;
}
export function KnowledgeReceptions({workspaceId,verified,id,draft,onDraftClose,onNavigate,navigate,onConfirmed}:{
workspaceId:string;
verified:boolean;
id:string|null;
draft:ReceptionDraft|null;
onDraftClose():void;
onConfirmed():void;
onNavigate(id:string|null):void;
navigate(path:string):void
}){
const [pending,setPending]=useState<ReceptionPending|null>(null),[held,setHeld]=useState<ReceptionPending[]>([]),[editors,setEditors]=useState<ReceptionEditorRecord[]>([]),[restoredDraft,setRestoredDraft]=useState<ReceptionDraft|null>(null),[error,setError]=useState(''),[history,setHistory]=useState<KnowledgeReceptionDirectory|null>(null),[tick,setTick]=useState(0),[offset,setOffset]=useState(0);
useEffect(()=>{
const update=()=>{
try{
setHeld(pendingReceptions(workspaceId));
setEditors(receptionEditors(workspaceId));
}catch{
setError('本机原知识请求暂不可读，原数据保持；未自动重放。');
}
};
update();
window.addEventListener('storage',update);
window.addEventListener('aurora:knowledge-reception-storage',update);
return()=>{
window.removeEventListener('storage',update);
window.removeEventListener('aurora:knowledge-reception-storage',update);
};
},[workspaceId]);
useEffect(()=>{
const c=new AbortController();
setHistory(null);
void api.directory(workspaceId,offset,c.signal).then(setHistory).catch(()=>{
if(!c.signal.aborted)setError('知识接收记录当前不可核对，没有显示为零。');
});
return()=>c.abort();
},[workspaceId,tick,offset]);
const activeDraft=draft??restoredDraft;
return <section className="knowledge-packages">{error&&<p role="alert" className="callout warning">{uiLabel(error)}</p>}{!!editors.filter(r=>!r.value.submitted).length&&<details><summary>{uiText("未提交的知识接收稿 · ")}{editors.filter(r=>!r.value.submitted).length}{uiText(" 份")}</summary>{editors.filter(r=>!r.value.submitted).map(r=><article key={r.key}><span>{r.value.material.source.kind==='delivery'?uiText('准确已接收包'):r.value.material.source.name}{uiText(" · 已选 ")}{r.value.selected.length}{uiText(" 项")}</span><button className="btn secondary small" onClick={()=>{
if(r.value.windowId===knowledgeWindow())setRestoredDraft({material:r.value.material,
files:null,
inspection:r.value.inspection,
editor:r});
else{
const value={...r.value,
windowId:knowledgeWindow(),
operationId:crypto.randomUUID(),
material:{...r.value.material,
operationId:crypto.randomUUID()},
selections:r.value.selections.map(s=>s.action==='revise'?s:{...s,
id:crypto.randomUUID()})};
try{
const copy=saveReceptionEditor(value,null);
setRestoredDraft({material:copy.value.material,
files:null,
inspection:copy.value.inspection,
editor:copy});
}catch{
setError('未能另存独立稿，其他窗口原稿保持。');
}
}
}}>{r.value.windowId===knowledgeWindow()?uiText('继续知识接收稿'):uiText('另存独立接收稿')}</button></article>)}</details>}{!!held.length&&<details><summary>{uiText("本机保留 ")}{held.length}{uiText(" 份知识原请求")}</summary>{held.map(p=><article key={p.key}><button className="btn secondary small" onClick={()=>setPending(p)}>{uiText("核对原知识请求")}</button><button className="text-link" onClick={()=>onNavigate(p.input.operationId)}>{uiText("查看原回执")}</button></article>)}</details>}<details><summary>{uiText("知识接收记录")}{history?` · ${history.total}${uiText(" 次")}`:uiText(' · 数量暂不可核对')}</summary>{history?.items.map(i=><article className="package-history-row" key={i.operationId}><span>{i.name} · {i.status==='completed'?uiText('已形成回执'):uiText('原操作待核对')} · {formatTime(i.recordedAt)}</span><button className="btn secondary small" onClick={()=>onNavigate(i.operationId)}>{uiText("查看知识接收")}</button></article>)}<button className="btn secondary small" disabled={!offset} onClick={()=>setOffset(n=>Math.max(0,n-50))}>{uiText("上一页接收")}</button><button className="btn secondary small" disabled={!history||history.nextOffset===null} onClick={()=>setOffset(history!.nextOffset!)}>{uiText("下一页接收")}</button></details>{(activeDraft||pending)&&<ReceptionForm key={pending?.input.operationId??activeDraft?.material.operationId} workspaceId={workspaceId} draft={activeDraft} pending={pending} verified={verified} onClose={()=>{
setPending(null);
setRestoredDraft(null);
onDraftClose();
setTick(n=>n+1);
}} onSaved={id=>{
setPending(null);
setRestoredDraft(null);
onDraftClose();
setTick(n=>n+1);
onNavigate(id);
}}/>}{id&&!activeDraft&&!pending&&<ReceptionReader key={id} workspaceId={workspaceId} id={id} onClose={()=>onNavigate(null)} navigate={navigate} onCompleted={onConfirmed}/>}</section>;
}
