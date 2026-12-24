import type {ReceptionDraft} from './knowledge-receptions.tsx';
import {useEffect,useRef,useState} from 'react';
import {Dialog,Icon,formatTime} from './ui.tsx';
import {MarkdownDocument} from './markdown.tsx';
import {KnowledgeSourcePicker} from './knowledge-sources.tsx';
import {createKnowledgePackageClient,selectedPackageFiles} from './knowledge-package-api.ts';
import type {PackageSelectedFiles} from './knowledge-package-api.ts';
import {holdPackage,pendingPackages,settlePackage,savePackageSelection,readPackageSelection} from './knowledge-package-storage.ts';
import type {PackagePending} from './knowledge-package-storage.ts';
import {canonicalJson} from '../shared/canonical-json.ts';
import {ManagementClientError,operationScope} from './management-api.ts';
import type {PackageSource,PackagePreflight,KnowledgePackageInspection,PackageMaterialDirectory,PackageMaterialOperation,PackageMaterialReceipt,PackageMaterialInput} from '../shared/knowledge-package-contracts.ts';
import './knowledge-packages.css';
const api=createKnowledgePackageClient();
const sourceName=(source:PackageSource)=>source.kind==='delivery'?'原选准确已接收文件':source.name;
const problemText:Record<string,string>={SCHEMA_INVALID:'条目的必需字段或格式不符合当前合同。',FINGERPRINT_MISMATCH:'本条目声明的内容指纹不一致，不覆盖已有内容。',ITEM_IDENTITY_CONFLICT:'同一准确外部身份出现冲突，不自动合并。',UNMAPPED_CATEGORY:'外部分类当前未映射，原分类值保留。',UNSUPPORTED_SEMANTICS:'当前不支持此语义格式，材料保全不等于语义启用。',MISSING_DECLARED_FILE:'声明引用的文件未列入清单，不使用同名材料替代。',INVALID_TIME:'外部时间或期限声明不可用，未猜测时区或默认今天。',INVALID_URL:'来源链接格式不可用，原声明保持。',SOURCE_ID_CONFLICT:'来源身份重复，不能认定为同一原件。',INVALID_LOCATION:'来源准确位置声明互相矛盾。',MEDIA_TYPE_MISMATCH:'正文类型与所引清单文件不一致。',FILE_MISSING:'缺少所声明的实际文件，尚不能可靠使用。',FILE_MISMATCH:'实际字节与清单声明不一致。',BODY_UNREADABLE:'正文无法可靠读为UTF-8，原件不冒充完整正文。',FRONTMATTER_INVALID:'正文头部声明不可可靠读取，请核对原件。',FRONTMATTER_CONFLICT:'正文头部身份或内容版与清单矛盾。',DEPENDENCY_MISSING:'缺少指定准确版本的依赖，不会自动改用其他版本。',DEPENDENCY_FINGERPRINT:'依赖的内容指纹与所需准确版本冲突。',DEPENDENCY_BLOCKED:'所需依赖当前受阻，独立合格材料保持。',DEPENDENCY_SCOPE_UNKNOWN:'尚未说明所需依赖范围。',SEMANTICS_INVALID:'所选语义声明未通过当前合同校验，正文与材料分别核对。'};
const errorText=(e:unknown)=>e instanceof ManagementClientError?({CONTENT_MISSING:'原准确材料字节当前缺失，历史回执保持，未取其他文件替代。',CONTENT_CHANGED:'原准确材料内容已变化，停止下载，原历史保持。',LIMIT_EXCEEDED:'超过规范包容量：ZIP 50 MiB、展开250 MiB、单载荷25 MiB、2000份载荷。原文件保持。',INVALID_ARCHIVE:'ZIP结构损坏或当前不支持，未解包或保存载荷。',UNSAFE_PATH:'包内含不安全路径，未解包或保存载荷。',UNSAFE_ENTRY:'包内含链接、特殊类型或加密内容，未解包或保存载荷。',DUPLICATE_PATH:'包内有规范化重名或覆盖风险，未保存载荷。',CRC_MISMATCH:'ZIP实际字节未通过CRC核对，未保存载荷。',CONTENT_MISMATCH:'所选文件和原请求的真实字节不同，未换包或换操作号。',FORBIDDEN:'当前空间或准确来源不可访问，原选择与定位保持。',REVISION_CONFLICT:'准确来源或预检结果已变化，原选择与请求保持。',NOT_FOUND:'尚未查到原记录，不据此判断未执行；请重试核对或补选同一包续办。',CONTENT_NOT_READY:'原材料尚未全部完成保存；已成功材料保持，可补选同一包续办原操作。',INTAKE_BUSY:'另一材料读取或保存仍在处理，请稍后核对原操作。',ABORTED:'读取或后续保存已取消；已发出的材料操作仍需核对原结果。',INVALID_INPUT:'输入或包资料不符合当前合同，原选择保持。'} as Record<string,string>)[e.code]??'结果暂不可核对，原请求和已保存材料保持；请核对原操作。':'当前选择或本机恢复信息不可用，原数据保持；尚未派发新的材料保存。';
function PackageInspectionView({inspection}:{inspection:KnowledgePackageInspection}){
 const header=inspection.declaration?.header;
 return <section className="package-preflight" aria-label="规范包预检结果"><header><h3>规范包预检完成</h3><span className="badge">{inspection.structure==='valid'?'结构与实际载荷已核对':inspection.structure==='partial'?'部分材料受阻':inspection.structure==='unsupported'?'核心合同未支持':'核心清单不可用'}</span></header>
  <p>{header?.package_name??header?.package_id??'原包材料'}{header?` · 外部包 v${header.package_version}`:''} · {inspection.files.filter(f=>f.state==='verified').length} 份清单载荷通过真实字节核对</p>
  <p className="callout">来源与许可仍为外部声明，尚未核真；预检不会建立正式知识或启用语义。</p>
  {inspection.items.map(item=>{const d=inspection.declaration?.items[item.index];return <article className="package-item" key={item.index}><div><strong>{d?.item?.snapshot.name??`第${item.index+1}条规范声明`}</strong><span className="badge">{item.body==='available'?'正文可读':'规范正文受阻'}</span></div><p>{item.bodyCharacters===null?'未得到可靠正文':`${item.bodyCharacters} 字符 · ${d?.item?.snapshot.body.coverage==='full'?'外部声明完整正文':d?.item?.snapshot.body.coverage==='excerpt'?'外部声明节选':'外部声明摘要'}`} · 语义{item.semantics.length?` ${item.semantics.map(s=>s.state==='checked'?'结构已核，未启用':s.state==='unsupported'?'未支持':'受阻').join('、')}`:'未提供'}</p>{item.problems.length>0&&<ul>{item.problems.map((p,n)=><li key={n}>{p.scope==='body'?'正文':p.scope==='semantics'?'语义':p.scope==='verification'?'验证材料':'材料'}：{problemText[p.code]??'该范围尚未通过可靠校验，请核对原材料。'}</li>)}</ul>}{item.bodyPreview!==null&&<details><summary>查看实际正文片段</summary><MarkdownDocument text={item.bodyPreview} prefix={`package-${item.index}`}/>{item.bodyCharacters!>item.bodyPreview.length&&<small>这里只预览片段；保存与下载使用原始字节。</small>}</details>}<details><summary>来源、依赖与准确外部身份</summary><pre>{JSON.stringify({external:d?.item?{namespace:d.item.namespace,item_id:d.item.item_id,item_version:d.item.item_version,fingerprint:d.fingerprint}:null,sources:item.sources,dependencies:item.dependencies,problems:item.problems},null,2)}</pre></details></article>;})}
  {!!inspection.undeclaredFiles.length&&<p className="callout warning">另有 {inspection.undeclaredFiles.length} 份未声明文件，{inspection.transport==='zip'?'仅保留在运输原包，不自动提取保存':'没有保存，仍保留在用户原目录'}。</p>}
  {inspection.declaration?.issues.length!==0&&<details><summary>核心清单校验说明</summary><pre>{JSON.stringify(inspection.declaration?.issues??inspection.problems,null,2)}</pre></details>}
 </section>;
}
function PackageForm({workspaceId,verified,initialPending,onClose,onSaved,onReceive,onOrdinary}:{workspaceId:string;onOrdinary():void;verified:boolean;onReceive(draft:ReceptionDraft):void;initialPending:PackagePending|null;onClose():void;onSaved(r:PackageMaterialReceipt,notice:string):void}){
 const [renew,setRenew]=useState(false);
 const [restored]=useState(()=>{try{return {source:initialPending?.input.source??readPackageSelection(workspaceId),error:''};}catch{return {source:null,error:'本机规范包选择稿暂不可读，原数据保持；可重新选择材料，未自动覆盖或重放。'};}});
 const [source,setSource]=useState<PackageSource|null>(restored.source),[files,setFiles]=useState<PackageSelectedFiles>([]),[pre,setPre]=useState<PackagePreflight|null>(null),[selected,setSelected]=useState<string[]>(initialPending?.input.selectedPaths??[]),[pending,setPending]=useState(initialPending),[message,setMessage]=useState(restored.error),[busy,setBusy]=useState(false),[picker,setPicker]=useState(false);
 const alive=useRef(true),controller=useRef(new AbortController()),working=useRef(false),attempted=useRef<PackageMaterialInput|null>(initialPending?.input??null);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;controller.current.abort();};},[]);
 function close(){controller.current.abort();onClose();}
 async function inspectSource(next:PackageSource,chosen:PackageSelectedFiles){
  if(working.current||!verified)return;working.current=true;setBusy(true);setMessage('');setPre(null);
  try{if(attempted.current&&canonicalJson(next)!==canonicalJson(attempted.current.source))throw new ManagementClientError('CONTENT_MISMATCH');
   setSource(next);setFiles(chosen);try{savePackageSelection(workspaceId,next);}catch{setMessage('本机选择稿未能保存；正式材料保存仍须先保全原请求。');}
   const result=await api.inspect({workspaceId,source:next},chosen,controller.current.signal);if(!alive.current)return;if(attempted.current&&result.inspectionDigest!==attempted.current.inspectionDigest)throw new ManagementClientError('REVISION_CONFLICT');setPre(result);setSelected(attempted.current?.selectedPaths??['manifest.json',...result.inspection.files.map(f=>f.path)]);
  }catch(e){if(alive.current)setMessage(errorText(e));}finally{working.current=false;if(alive.current)setBusy(false);}
 }
 async function choose(chosen:File[],directory=false){if(working.current||!verified)return;setMessage('');working.current=true;setBusy(true);let result:Awaited<ReturnType<typeof selectedPackageFiles>>|null=null;try{result=await selectedPackageFiles(chosen,directory,controller.current.signal);}catch(e){if(alive.current)setMessage(errorText(e));}finally{working.current=false;if(alive.current)setBusy(false);}if(result&&alive.current)await inspectSource(result.source,result.files);}
 function accepted(p:PackagePending,r:PackageMaterialReceipt){operationScope(workspaceId,p.input.operationId).finish();let notice='';try{if(!settlePackage(p))notice='材料已保存；其他窗口的原请求标记仍保留，没有改动其恢复信息。';}catch{notice='材料已保存，但本机原请求标记未能整理；原标记与实际后端回执均保留，可恢复存储后继续核对。';}if(alive.current)onSaved(r,notice);}
 async function save(){if(working.current||!verified||!source||!pre||!selected.length)return;working.current=true;setBusy(true);setMessage('');let held:PackagePending|null=null;
  try{
   const prior=attempted.current;
   if(prior&&pending&&!renew&&!operationScope(workspaceId,prior.operationId).current()){
    try{
     const found=await api.operation(workspaceId,prior.operationId,controller.current.signal);
     if(canonicalJson(found.input)!==canonicalJson(prior))throw new ManagementClientError('REVISION_CONFLICT');
     if(found.receipt){accepted(pending,found.receipt);return;}
    }catch(e){
     if(!alive.current)return;
     if(e instanceof ManagementClientError&&e.code==='NOT_FOUND'){
      setRenew(true);setMessage('恢复后未找到原材料记录，未保存。请核对原包和保存范围，再决定是否作为新操作重新保存。');
     }else setMessage(errorText(e));
     return;
    }
   }
   const input=prior&&!renew?prior:{workspaceId,source,operationId:crypto.randomUUID(),intent:'save_materials' as const,inspectionDigest:pre.inspectionDigest,selectedPaths:selected};
   held=holdPackage(input);attempted.current=input;setPending(held);setRenew(false);
   if(renew&&pending)settlePackage(pending);
   operationScope(workspaceId,input.operationId).start();
   const receipt=await api.save(input,files,controller.current.signal);accepted(held,receipt);
  }
  catch(e){if(alive.current)setMessage(held?errorText(e)+' 原请求已保全，请核对材料原结果。':'本机未能安全保全原请求，尚未派发材料保存；原选择与输入保持，可恢复存储后重试。');}
  finally{working.current=false;if(alive.current)setBusy(false);}
 }
 async function resolve(){if(working.current||!pending)return;working.current=true;setBusy(true);setMessage('');try{
  const input=pending.input;
  if(operationScope(workspaceId,input.operationId).current())accepted(pending,await api.resume(input,controller.current.signal));
  else{
   const found=await api.operation(workspaceId,input.operationId,controller.current.signal);
   if(canonicalJson(found.input)!==canonicalJson(input))throw new ManagementClientError('REVISION_CONFLICT');
   if(found.receipt)accepted(pending,found.receipt);
   else if(alive.current){setRenew(false);setMessage('已核对原材料请求，请补选同一包后续办。');}
  }
 }catch(e){if(alive.current)setMessage(errorText(e));}finally{working.current=false;if(alive.current)setBusy(false);}}
 return <Dialog title="接收规范知识包" description="选择本地 ZIP、同结构目录或已实际接收的准确文件；先核对材料，保存不会自动确认知识。" wide className="knowledge-form knowledge-package-form" onClose={close}>
  <div className="dialog-body knowledge-form-body">
   {message&&<p className="callout warning" role="alert">{message}</p>}{!verified&&<p role="alert" className="callout warning">工作空间尚未核对，已暂停新预检与保存。</p>}
   {pending&&!renew&&<p className="callout warning">原材料操作待核对，选择与操作号已冻结；补选须为同一包，不会覆盖已成功材料。</p>}
   <div className="package-inputs"><label className="package-file-choice"><Icon name="file"/><strong>{pending?'补选原 ZIP 续办':'本地 ZIP'}</strong><small>运输包最多50 MiB</small><input type="file" accept=".zip,application/zip" aria-label="选择规范知识 ZIP" disabled={busy||!verified} onChange={e=>{const chosen=[...e.currentTarget.files??[]];e.currentTarget.value='';if(chosen.length)void choose(chosen);}}/></label><label className="package-file-choice"><Icon name="folder"/><strong>同结构本地目录</strong><small>根部包含manifest.json</small><input type="file" multiple ref={e=>{e?.setAttribute('webkitdirectory','');}} aria-label="选择规范知识目录" disabled={busy||!verified} onChange={e=>{const chosen=[...e.currentTarget.files??[]];e.currentTarget.value='';if(chosen.length)void choose(chosen,true);}}/></label></div>
   <div className="knowledge-source-choice"><div><strong>已有交付中的准确包文件</strong><p>沿原材料版本、接收回执与当前资格读取，不取最新或同名替代。</p></div><button type="button" className="btn secondary small" disabled={busy||!verified} onClick={()=>setPicker(true)}>选择已接收包文件</button></div>
   {source&&<p className="knowledge-source-note">当前选择：{sourceName(source)}{!pre&&!busy?'；请重选原文件继续预检。':''}</p>}{busy&&<p role="status">正在核对规范包或保存原材料…</p>}
   {pre&&<>{pre.inspection.structure==='unsupported'&&<p className="callout warning">当前不支持此核心合同；可保原材料，不会完整导入。<button type="button" className="text-link" disabled={busy} onClick={onOrdinary}>用普通方式接收内容</button></p>}<PackageInspectionView inspection={pre.inspection}/><details className="knowledge-form-section"><summary>本次保存范围 · 已选{selected.length}项</summary>{['manifest.json',...pre.inspection.files.map(f=>f.path)].map(path=><label className="package-selection" key={path}><input type="checkbox" checked={selected.includes(path)} disabled={busy||!!attempted.current} onChange={e=>setSelected(rows=>e.target.checked?[...rows,path]:rows.filter(p=>p!==path))}/><span>{path}<small>{path==='manifest.json'?'原清单字节':pre.inspection.files.find(f=>f.path===path)?.state==='verified'?'实际字节已核对':'此项受阻，保留选择与原因'}</small></span></label>)}<p className="muted small">ZIP运输原包一并保存；目录只保存所选清单材料。正式知识接收与语义启用各自另有操作。</p></details></>}
  </div><footer className="dialog-footer"><button type="button" className="btn secondary" onClick={close}>{busy?'取消后续并保留原操作':'取消'}</button>{pending&&<button type="button" className="btn secondary" disabled={busy} onClick={()=>void resolve()}>核对材料原结果</button>}<button type="button" className="btn secondary" disabled={busy||!verified||!pre||!pre.inspection.items.length||!!attempted.current} onClick={()=>{if(source&&pre)onReceive({material:{workspaceId,source,operationId:crypto.randomUUID(),intent:'save_materials',inspectionDigest:pre.inspectionDigest,selectedPaths:selected},files,inspection:pre.inspection});}}>接收所选知识</button><button type="button" className="btn primary" disabled={busy||!verified||!pre||!selected.length} onClick={()=>void save()}>{renew?'重新保存所选材料':pending?'续办原材料保存':'保存所选材料'}</button></footer>
  {picker&&<KnowledgeSourcePicker workspaceId={workspaceId} initial={source?.kind==='delivery'?[source.reference]:[]} onlyDelivery single onClose={()=>setPicker(false)} onApply={items=>{const one=items[0];if(items.length!==1||one?.snapshot.reference.kind!=='delivery'||!one.snapshot.content){setMessage('请选择一份已实际接收的准确包文件。');return false;}setPicker(false);void inspectSource({kind:'delivery',reference:one.snapshot.reference},[]);return true;}}/>}
 </Dialog>;
}
function PackageReader({workspaceId,operationId,onClose,onContinue,onReceive,onOrdinary}:{workspaceId:string;onOrdinary():void;operationId:string;onReceive(draft:ReceptionDraft):void;onClose():void;onContinue(input:PackageMaterialInput):void}){
 const [data,setData]=useState<PackageMaterialOperation|null>(null),[error,setError]=useState(''),[tick,setTick]=useState(0),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const writeAbort=useRef(new AbortController()),alive=useRef(true);useEffect(()=>{alive.current=true;return()=>{alive.current=false;writeAbort.current.abort();};},[]);
 useEffect(()=>{const c=new AbortController();setData(null);setError('');void api.operation(workspaceId,operationId,c.signal).then(x=>{if(!c.signal.aborted)setData(x);}).catch(e=>{if(!c.signal.aborted)setError(errorText(e));});return()=>c.abort();},[workspaceId,operationId,tick]);
 async function resume(){if(!data||busy)return;setBusy(true);setNotice('');try{await api.resume(data.input,writeAbort.current.signal);if(alive.current)setTick(x=>x+1);}catch(e){if(alive.current)setNotice(errorText(e));}finally{if(alive.current)setBusy(false);}}
 async function download(index:number){const content=data?.materials[index]?.content;if(!content||busy)return;setBusy(true);setNotice('');try{const blob=await api.download(workspaceId,operationId,index,content,writeAbort.current.signal);if(!alive.current)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=content.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){if(alive.current)setNotice(errorText(e)+' 未将错误响应保存为原件。');}finally{if(alive.current)setBusy(false);}}
 return <Dialog title="规范包材料 · 准确接收记录" drawer className="knowledge-reader package-reader" onClose={()=>{writeAbort.current.abort();onClose();}}><div className="dialog-body knowledge-reader-body">{error&&<section role="alert" className="callout warning"><p>{error}</p><button type="button" className="btn secondary small" onClick={()=>setTick(n=>n+1)}>重试原接收记录</button></section>}{!data&&!error&&<p role="status">正在核对原材料记录…</p>}{data&&<><span className="eyebrow">准确材料记录 · 仅本地</span><h2 className="knowledge-reader-title">{data.receipt?.origin.delivery?.title??sourceName(data.input.source)}</h2><p className="callout" role="status">{data.status==='completed'?'材料已保存；尚未正式接收知识或启用语义。':'原材料操作仍待核对；已成功材料保持，未将查不到当作未执行。'}</p>{notice&&<p role="alert" className="callout warning">{notice}</p>}{['changed','unavailable'].includes(data.sourceQualification)&&<p className="callout warning" role="alert">原保存回执保持；所选准确来源的当前绑定或资格已变化，继续读取和续办须先核对，没有取最新材料替代。</p>}
  {data.receipt&&<dl className="knowledge-metadata"><div><dt>实际材料接收</dt><dd>{data.receipt.actor.name} · {formatTime(data.receipt.recordedAt)}</dd></div><div><dt>来源核验</dt><dd>未核真；包内作者与许可为外部声明</dd></div></dl>}
  {data.inspection.structure==='unsupported'&&<button className="btn secondary" disabled={busy} onClick={onOrdinary}>用普通方式接收内容</button>}{data.receipt&&data.inspection.items.length>0&&<button className="btn primary" disabled={busy} onClick={()=>onReceive({material:data.input,files:null,inspection:data.inspection})}>从此准确包接收知识</button>}<PackageInspectionView inspection={data.inspection}/><section className="package-material-list"><h3>本次实际材料范围</h3>{data.materials.map((m,index)=><article key={index}><strong>{m.role==='transport'?'运输原包':m.role==='manifest'?'原清单':m.path}</strong><p>{m.state==='saved'?'已可靠保存':m.state==='blocked'?'此项受阻':'原保存结果待核对'}{m.reason?` · ${m.reason}`:''}</p>{m.content&&<><small>{m.content.name} · {m.content.sizeBytes} bytes</small><a className="btn secondary small" href={`/api/knowledge-packages/operations/${operationId}/materials/${index}`} aria-disabled={busy} onClick={e=>{e.preventDefault();void download(index);}} download>{m.role==='transport'?'下载运输原包':m.role==='manifest'?'下载原清单':'下载此准确材料'}</a></>}</article>)}</section>
  {data.status==='pending'&&<div className="package-recovery-actions"><button className="btn secondary" disabled={busy} onClick={()=>void resume()}>核对并续办原材料</button><button className="btn secondary" disabled={busy} onClick={()=>onContinue(data.input)}>补选同一包续办</button></div>}
  <details><summary>准确请求与运输身份</summary><pre>{JSON.stringify({operationId:data.operationId,source:data.input.source,inspectionDigest:data.input.inspectionDigest,manifestDigest:data.inspection.declaration?.manifestDigest??null,transportSha256:data.inspection.transportSha256},null,2)}</pre></details>
 </>}</div></Dialog>;
}
export function KnowledgePackages({start,started,workspaceId,verified,refresh,operationId,onNavigate,onReceive,onOrdinary}:{start?:boolean;started?():void;workspaceId:string;onOrdinary():void;onReceive(draft:ReceptionDraft):void;verified:boolean;refresh:number;operationId:string|null;onNavigate(id:string|null):void}){
 const [open,setOpen]=useState(false),[pending,setPending]=useState<PackagePending|null>(null),[allPending,setAllPending]=useState<PackagePending[]>([]),[storageError,setStorageError]=useState(''),[data,setData]=useState<PackageMaterialDirectory|null>(null),[failed,setFailed]=useState(false),[tick,setTick]=useState(0),[offset,setOffset]=useState(0),[notice,setNotice]=useState('');
 useEffect(()=>{const update=()=>{try{setAllPending(pendingPackages(workspaceId));setStorageError('');}catch{setStorageError('本地规范包原请求暂不可读，原始记录保持；未自动重放。');}};update();window.addEventListener('storage',update);window.addEventListener('aurora:knowledge-package-storage',update);return()=>{window.removeEventListener('storage',update);window.removeEventListener('aurora:knowledge-package-storage',update);};},[workspaceId]);
 useEffect(()=>{const c=new AbortController();setData(null);setFailed(false);void api.directory(workspaceId,offset,c.signal).then(x=>{if(!c.signal.aborted)setData(x);}).catch(()=>{if(!c.signal.aborted)setFailed(true);});return()=>c.abort();},[workspaceId,refresh,tick,offset]);
 function continueInput(input:PackageMaterialInput){try{setPending(holdPackage(input));setOpen(true);}catch{setStorageError('本机未能保全原材料请求，尚未续办；后端原操作与已保存材料保持。');}}
 useEffect(()=>{if(start){setOpen(true);started?.()}},[start]);
 return <section className="knowledge-packages"><div className="package-entry"><div><strong>规范包与已接收材料</strong><p>先核对原件与准确版本，材料保存、知识确认和语义启用分别记录。</p></div><button className="btn secondary small" disabled={!verified} onClick={()=>{setPending(null);setOpen(true);}}>接收规范包</button></div>
  {notice&&<p className="callout" role="status">{notice}</p>}{storageError&&<p className="callout warning" role="alert">{storageError}</p>}{!!allPending.length&&<details><summary>本机保留 {allPending.length} 份材料原请求</summary>{allPending.map(p=><article className="package-pending" key={p.key}><span>{sourceName(p.input.source)}</span><button className="btn secondary small" onClick={()=>{setPending(p);setOpen(true);}}>核对原材料请求</button><button className="text-link" onClick={()=>onNavigate(p.input.operationId)}>查看原记录</button></article>)}</details>}
  <details className="package-history"><summary>材料接收记录{data?` · ${data.total} 次`:' · 数量暂不可核对'}</summary>{failed?<p role="alert" className="callout warning">材料记录读取暂时失败，未显示为0。<button className="text-link" onClick={()=>setTick(n=>n+1)}>重试材料记录</button></p>:!data?<p role="status">正在读取材料记录…</p>:<>{!data.items.length&&<p className="muted">尚无材料接收记录；普通已确认知识独立保留。</p>}{data.items.map(row=><article className="package-history-row" key={row.operationId}><div><strong>{row.name}</strong><small>{row.status==='completed'?'材料已保存':'原操作待核对'} · {formatTime(row.recordedAt)}</small></div><button className="btn secondary small" onClick={()=>onNavigate(row.operationId)}>查看材料记录</button></article>)}<nav className="knowledge-pagination" aria-label="材料接收分页"><button className="btn secondary small" disabled={!offset} onClick={()=>setOffset(n=>Math.max(0,n-50))}>上一页材料</button><button className="btn secondary small" disabled={data.nextOffset===null} onClick={()=>setOffset(data.nextOffset!)}>下一页材料</button></nav></>}</details>
  {operationId&&!open&&<PackageReader key={operationId} workspaceId={workspaceId} operationId={operationId} onClose={()=>onNavigate(null)} onContinue={continueInput} onReceive={onReceive} onOrdinary={onOrdinary}/>}
  {open&&<PackageForm onOrdinary={()=>{setOpen(false);onOrdinary();}} onReceive={draft=>{setOpen(false);onReceive(draft);}} workspaceId={workspaceId} verified={verified} initialPending={pending} onClose={()=>{setOpen(false);setTick(n=>n+1);}} onSaved={(r,message)=>{setNotice(message);setOpen(false);setTick(n=>n+1);onNavigate(r.operationId);}}/>}
 </section>;
}
