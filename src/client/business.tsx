import {useEffect,useState} from 'react';
import {inEnglish} from './language.ts';
import {Sheet,Option} from './six-layer.tsx';
import type {LearningStatus,LearningBudget,MaterialLog} from '../shared/assistant.ts';
import type {usePolicy} from './assistant-policy.tsx';

const t=(cn:string,en:string)=>inEnglish()?en:cn;
const n=(value:number)=>value.toLocaleString(inEnglish()?'en-US':'zh-CN');
type Access=ReturnType<typeof usePolicy>;
type Folder={tree:{path:string;task:string}[];defaultRoot:boolean;root:string;path:string;waiting:boolean;pending:boolean;copies:{hash:string;name:string}[]};
async function command(workspaceId:string,action:string,data:object={}):Promise<Folder>{
 const r=await fetch('/api/business',{method:'POST',headers:{'X-Aurora-Request':'1','Content-Type':'application/json'},
  body:JSON.stringify({workspaceId,action,...data})});
 if(r.status===404&&action==='status')return {tree:[],defaultRoot:false,root:'',path:'',waiting:false,pending:false,copies:[]};
 if(!r.ok)throw Error();
 return r.json();
}
export function BusinessFolder({w,task='',hashes,inline=false}:{w:string;task?:string;hashes?:string[];inline?:boolean}){
 const [folder,set]=useState<Folder>(),[failed,fail]=useState(false),[busy,wait]=useState(false);
 useEffect(()=>{
  let active=true,timer:number|undefined;set(undefined);fail(false);
  const read=()=>command(w,'status',{task}).then(v=>{if(active){set(v);fail(false);window.clearTimeout(timer);if(v.waiting||v.pending)timer=window.setTimeout(read,4000)}},()=>{if(active)fail(true)});
  void read();window.addEventListener('focus',read);window.addEventListener('aurora-copies',read);
  return ()=>{active=false;window.clearTimeout(timer);window.removeEventListener('focus',read);window.removeEventListener('aurora-copies',read)};
 },[w,task]);
 async function run(action:string,id=task){
  wait(true);fail(false);
  try{const next=await command(w,action,{task:id});if(id===task)set(next);}catch{fail(true);}finally{wait(false);}
 }
 if(!folder?.root&&!failed)return null;
 const copies=folder?.copies.filter(x=>inline||hashes?.includes(x.hash))??[];
 if(inline&&!copies.length&&!folder?.pending&&!folder?.waiting)return null;
 return <div className="business-files">
  {!task&&<><h3>{t('工作空间目录','Workspace folders')}</h3>
   <Option name={t('本机根目录','Local root')} value={folder?.defaultRoot?'~/Documents/Aurora':folder?.root} disabled={busy} click={()=>void run('choose')}/>
   <p className="sx-muted">{t('空间资料、独立任务和 Case 目录随业务更名。用户自放文件不包含在业务备份中。','Folders follow name changes. Files added manually are not part of the business backup.')}</p></>}
  {!task&&folder&&<div className="business-tree">
   <bdi>{folder.path.split('/').at(-1)} /</bdi>
   {folder.tree.map(item=>{
    const parts=item.path.split('/'),name=parts.at(-1);
    return <div key={item.path} style={{paddingInlineStart:parts.length*16}}>
     {item.task?<button className="text-link" type="button" disabled={busy} onClick={()=>void run('open',item.task)} aria-label={t('定位','Locate ')+name}>{name} / ↗</button>:<bdi>{name} /</bdi>}
    </div>
   })}
  </div>}
  {copies.map(x=>inline?<Option key={x.hash} name={x.name} value={t('已保存','Saved')} disabled={busy} click={()=>void run('open')}/>:<p key={x.hash}><bdi>{x.name}</bdi> · {t('已保存','Saved')}</p>)}
  {folder?.waiting&&<p className="sx-risk">{t('目录更新受阻，保留原文件。恢复后自动重试。','Folder update pending. Originals are retained and the move will retry.')}</p>}
  {folder?.pending&&<p className="sx-risk">{t('部分附件尚未保存，原信仍保留。','Some copies are pending. The original message is retained.')}</p>}
  {folder?.path&&<>{!!task&&<small>{folder.path.startsWith(folder.root+'/')?folder.path.slice(folder.root.length+1):folder.path}</small>}
   <button type="button" disabled={busy} className="text-link" onClick={()=>void run('open')}>{t('打开文件夹','Open folder')}</button></>}
  {failed&&<p role="alert">{t('目录操作未完成，请核对本机权限。','Folder action not completed. Check local permissions.')}</p>}
 </div>
}
function Device({w,budget,close,refresh}:{w:string;budget:LearningBudget;close():void;refresh():void}){
 const [enabled,enable]=useState(budget.cap!==null),[limit,set]=useState(String(budget.cap??1000000)),[failed,fail]=useState(false);
 const title=t('本机所有空间','All workspaces on this Mac');
 return <Sheet title={title} close={close} back={close}><form className="td-stack business-panel" onSubmit={async e=>{
  e.preventDefault();
  try{await command(w,'cap',{cap:enabled?Number(limit):null});refresh();close();}catch{fail(true);}
 }}>
 <p>{t('本月已用','Used this month')} {n(budget.device.used)} Token · {t('待核对','Pending')} {n(budget.device.held)}</p>
 <small>{t('仅汇总这台 Mac。总额用尽后，本机所有空间暂停后台调用。','Only this Mac is included. All background learning on it pauses at the limit.')}</small>
 <label><input type="checkbox" checked={enabled} onChange={e=>enable(e.target.checked)}/> {t('设置本机每月总上限','Set a monthly device limit')}</label>
 {enabled&&<label>Token<input required type="number" min={1} max={Number.MAX_SAFE_INTEGER} value={limit} onChange={e=>set(e.target.value)}/></label>}
 <button className="sx-main">{t('保存','Save')}</button>{failed&&<p role="alert">{t('保存失败','Could not save')}</p>}</form></Sheet>
}
const plans=[300000,1000000,5000000];
export function Monthly({w,state,close}:{w:string;state:Access;close():void}){
 const p=state.policy!,c=p.continuity;
 const [data,set]=useState<LearningStatus>(),[busy,wait]=useState(false),[device,show]=useState(false);
 const [risk,optIn]=useState(!!c?.risk),[review,delegate]=useState(!!c?.review);
 const [value,edit]=useState(c?.monthly??1000000),[custom,change]=useState(!plans.includes(value));
 const [failed,fail]=useState(false);
 const read=()=>state.api.learningStatus().then(set,()=>fail(true));
 useEffect(()=>{void read()},[w]);
 const b=data?.budget;
 const can=p.processorKey&&p.modelRevision&&p.discovery&&(p.state==='off'||p.state==='active'&&p.valid&&p.grant?.mode==='workspace'&&p.grant.memory&&p.grant.business&&p.grant.future);
 return <Sheet title={t('业务学习','Business learning')} close={close} back={close}>
 <form className="td-stack business-panel" onSubmit={async e=>{
  e.preventDefault();if(!can||busy)return;
  wait(true);
  const saved=await state.save({type:'continuity',workspace:true,monthly:value,requests:0,assist:c?.assist??false,review,risk,modelRevision:p.modelRevision!,processorKey:p.processorKey!});
  wait(false);if(saved)close();
 }}>
 <small>{p.workspace} · {t('仅本机','This Mac only')}</small>
 {c&&!c.monthly&&<p className="sx-risk">{t('仍按次授权，确认前维持原设置。剩余次数','Existing request limit remains until confirmed. Requests left')} {c.requests}</p>}
 <p>{t('允许以下处理方使用本空间获准的历史及新增业务资料，包括附件、交付、修订和你放入工作空间的文件。已排除的资料仍不参与。','Allow this processor to use authorized past and future business materials, including attachments, deliveries, revisions and local workspace files. Exclusions remain in effect.')}</p>
 <strong>{p.model}</strong>
 <small>{t('Agent 自主选材、回溯或暂缓。经验仅供本人使用，不自动发布。','The agent selects, revisits or defers materials. Insights remain private.')}</small>
 <label>{t('每月后台学习额度','Monthly learning budget')}
 <select value={custom?'custom':String(value)} onChange={e=>{change(e.target.value==='custom');if(e.target.value!=='custom')edit(Number(e.target.value))}}>
 {plans.map((v,i)=><option key={v} value={v}>{[t('节约','Economy'),t('均衡','Balanced'),t('深度','Deep')][i]} · {n(v)} Token</option>)}
 <option value="custom">{t('自定义','Custom')}</option></select></label>
 {custom&&<label>Token<input type="number" required min={1} max={Number.MAX_SAFE_INTEGER} value={value||''} onChange={e=>edit(Number(e.target.value))}/></label>}
 <small>{t('每月 1 日 00:00 自动恢复，不结转。改档保留已用与待核对占用。Token 上限不等于费用上限。','Resets on the first at midnight without rollover. Plan changes retain usage and holds. This is not a spending limit.')} {b?.zone}</small>
 <details><summary>{t('其他学习选项','Additional options')}</summary>
 <label><input type="checkbox" checked={review} onChange={e=>delegate(e.target.checked)}/>{t('已开启自动核对时，同时学习有用的业务经验','Learn from reviewed material during enabled automatic checks')}</label>
 <label><input type="checkbox" checked={risk} onChange={e=>optIn(e.target.checked)}/>{t('在工作台提醒临近且可能造成重大损失的依据变化','Show imminent material risks in the workspace')}</label></details>
 {b&&<Option name={t('本机总上限','Device limit')} value={b.cap?n(b.cap):t('不设','None')} click={()=>show(true)}/>}
 {!can&&<p>{t('请先核对模型、跨工作发现与授权范围。','Check the model, discovery and current grant first.')}</p>}
 <div><button disabled={!can||!b||busy} className="sx-main">{c?.monthly?t('保存额度','Save budget'):c?t('确认改为按月授权','Confirm monthly access'):t('确认并开启每月学习','Confirm monthly learning')}</button>
 <button type="button" onClick={close}>{t('取消','Cancel')}</button></div>
 {(failed||state.error)&&<p role="alert">{state.error||t('无法读取额度','Budget unavailable')}</p>}
 </form>
 {device&&b&&<Device w={w} budget={b} refresh={read} close={()=>show(false)}/>}</Sheet>
}
const labels=():Record<MaterialLog['status'],string>=>({
 unselected:t('本次未选读','Not selected'),skipped:t('已跳过','Skipped'),read:t('已读片段','Excerpt read'),corrected:t('本人已更正','Corrected'),
 history:t('历史资料 · 按需读取','History · on demand'),pending:t('待处理','Pending'),unknown:t('处理结果待核对','Outcome unknown'),
 unreadable:t('尚未读到','Not read'),learned:t('已保留经验','Insight retained'),deferred:t('暂缓','Deferred'),excluded:t('已排除','Excluded')
});
export function LearningPanel({w,state,data,refresh}:{w:string;state:Access;data:LearningStatus;refresh():void}){
 const [view,show]=useState(''),[failed,fail]=useState(false);
 const [source,inspect]=useState<MaterialLog>(),[missing,warn]=useState(false);
 const [selected,select]=useState<MaterialLog>(),[editing,edit]=useState<MaterialLog>(),[note,write]=useState('');
 const b=data.budget!,c=state.policy?.continuity;
 const deviceFull=b.cap!==null&&b.device.used+b.device.held+Math.max(1,b.required)>b.cap;
 const label=b.unbounded&&data.state==='ready'?t('用量上限待核实','Usage bound unknown'):data.state==='ready'?t('已开启','Active'):data.state==='paused'?t('已暂停','Paused'):data.state==='exhausted'?t('额度不足，自动暂缓','Insufficient budget'):t('授权或回执待核对','Check access or receipts');
 return <div className="business-panel">
 {c?.monthly&&<>
 <p>{state.policy?.workspace} · {t('本机','This Mac')} · {label}</p>
 <h2>{n(b.used)} / {n(c.monthly)} Token</h2>
 <progress max={c.monthly} value={Math.min(c.monthly,b.used+b.held)}/>
 <p>{b.month} · {t('可用','Available')} {n(b.available??0)} Token · {t('下月 1 日 00:00 恢复','Resets next month on day 1 at midnight')} ({b.zone})</p>
 {!!b.held&&<p>{t('预留或待核对','Reserved or unresolved')} {n(b.held)} Token</p>}
 {!!b.prior&&<p>{t('往月待核对','Prior months pending')} {n(b.prior)} Token</p>}
 {b.unbounded&&<p role="status">{t('无法核实本次请求的用量上限，月度学习暂缓。','Learning paused. This request has no verifiable usage bound.')}</p>}
 {data.state==='exhausted'&&<p>{deviceFull?t('本机额度不足','Device budget insufficient'):t('空间额度不足','Workspace budget insufficient')} · {t('文件仍可接收，前台助手不受影响。','Files and foreground assistance remain available.')}</p>}
 </>}
 <Option name={c?.monthly?t('本空间月度上限','Workspace limit'):t('业务学习','Business learning')} value={c?.monthly?n(c.monthly):c?t('按次','Per request'):''} click={()=>show('plan')}/>
 <Option name={t('本机所有空间','All workspaces on this Mac')} value={n(b.device.used)+' / '+(b.cap?n(b.cap):t('不限','No cap'))} click={()=>show('device')}/>
 {c?.monthly&&<div className="business-actions">
 <button className="text-link" onClick={()=>void state.save({type:'learningPause',value:!c.paused})}>{c.paused?t('恢复学习','Resume learning'):t('暂停学习','Pause learning')}</button>
 <button className="text-link" onClick={()=>show('stop')}>{t('关闭后台学习','Stop background learning')}</button></div>}
 {view==='stop'&&<Sheet title={t('关闭后台学习','Stop background learning')} close={()=>show('')}>
 <p>{t('撤销本空间持续学习授权，下月不会自动开启。已发生用量仍保留。','Monthly learning will stay off. Usage records remain.')}</p>
 <button className="sx-main" onClick={async()=>{if(await state.save({type:'endContinuity'}))show('')}}>{t('确认关闭','Confirm')}</button></Sheet>}
 {view==='plan'&&state.policy&&<Monthly w={w} state={state} close={()=>show('')}/>}
 {view==='device'&&<Device w={w} budget={b} refresh={refresh} close={()=>show('')}/>}
 {!!c?.monthly&&<p>{t('本月请求','Requests this month')} {n(b.calls)}{b.at?' · '+new Date(b.at).toLocaleString():''}</p>}
 {data.materials&&<><h3>{t('学习记录','Learning log')}</h3>
 {!!data.unreadable&&<p>{t('尚未读到','Unavailable')} {data.unreadable}</p>}
 {data.materials.map(row=><Option key={row.key} name={row.name} value={labels()[row.status]} click={()=>{warn(false);inspect(row)}}/>)}</>}
 {b.last&&<details><summary>{t('最近一次调用','Latest call')} · {n(b.last.input+b.last.output+b.last.cacheRead+b.last.cacheWrite)} Token</summary>
 <p>{t('普通输入','Input')} {n(b.last.input)} · {t('缓存读取','Cache read')} {n(b.last.cacheRead)} · {t('缓存写入','Cache write')} {n(b.last.cacheWrite)} · {t('输出','Output')} {n(b.last.output)}</p></details>}
 {source&&<Sheet title={t('学习依据','Learning source')} close={()=>inspect(undefined)} back={()=>inspect(undefined)}>
 <div className="td-stack business-source"><h3>{source.name}</h3><p>{labels()[source.status]}</p>
 {source.at&&<p>{t('页或表','Page or sheet')} {source.at.page} · {t('字符','Characters')} {source.at.start+1}–{source.at.start+source.at.size}</p>}
 {source.note&&<><p>{source.note}</p><blockquote>{source.quote}</blockquote><dl><dt>{t('业务采用','Adoption')}</dt><dd>{t('尚未确认','Unconfirmed')}</dd>
 <dt>{t('实际效果','Business impact')}</dt><dd>{t('未知','Unknown')}</dd></dl></>}
 {source.status!=='excluded'&&<Option name={t('查看来源','Show source in Finder')} click={async()=>{try{await command(w,'reveal',{key:source.key});warn(false);}catch{warn(true);}}}/>}
 {missing&&<p role="alert">{t('暂时无法定位这一版原件，请核对文件和权限。','Cannot locate this revision. Check the file and permissions.')}</p>}
 <div className="business-actions">{source.note&&<button className="text-link" onClick={()=>{edit(source);write(source.note)}}>{t('更正经验','Correct insight')}</button>}
 {source.status!=='excluded'&&<button className="text-link" onClick={()=>select(source)}>{t('排除此资料','Exclude material')}</button>}</div></div>
 </Sheet>}
 {editing&&<Sheet title={t('更正经验','Correct insight')} close={()=>edit(undefined)}>
 <p>{editing.name}</p><blockquote>{editing.quote}</blockquote>
 <label>{t('本人经验与适用范围','Insight and scope')}<textarea value={note} maxLength={900} onChange={e=>write(e.target.value)}/></label>
 <button className="sx-main" disabled={!note.trim()} onClick={async()=>{try{await command(w,'correct',{key:editing.key,prior:editing.note,note});edit(undefined);inspect(undefined);refresh();}catch{fail(true);}}}>{t('保存','Save')}</button>
 {failed&&<p role="alert">{t('更正未保存，请重新核对。','Correction not saved. Check the source.')}</p>}</Sheet>}
 {selected&&<Sheet title={t('排除资料','Exclude material')} close={()=>select(undefined)}>
 <p>{selected.name}</p><p>{t('后续学习不再使用相同内容，移除对应的本地经验，原件仍保留。','Future learning will exclude matching content. Its private note will be removed. Originals are retained.')}</p>
 <button className="sx-main" onClick={async()=>{try{await command(w,'exclude',{key:selected.key});inspect(undefined);refresh();}catch{fail(true);}finally{select(undefined)}}}>{t('确认排除','Confirm exclusion')}</button>
 </Sheet>}
 {!editing&&failed&&<p role="alert">{t('操作未确认','Exclusion not confirmed')}</p>}
 </div>
}
