import {LearningPanel} from './business.tsx';
import {useEffect,useState} from 'react';
import type {LearningStatus,OwnerMemory,PolicyChange} from '../shared/assistant.ts';
import {usePolicy} from './assistant-policy.tsx';
import {inEnglish,locale,uiText,uiLabel} from './language.ts';
import {memoryDeletionNotice} from './memory-work.tsx';
import {Icon} from './ui.tsx';

export const memoryTabs=['业务经验与记忆','学习状态'];
const t=(cn:string,en:string)=>inEnglish()?en:cn;
export const memoryLabel=(s:string)=>s===memoryTabs[0]?t(s,'Experience and memory'):s===memoryTabs[1]?t(s,'Learning status'):uiText(s);
const time=(at?:string)=>at?new Date(at).toLocaleString(locale()):'—';

const states=()=>[t('全部状态','All statuses'),t('可用','Available'),t('待核','Unverified'),t('已停用','Stopped')];
const stateOf=(m:OwnerMemory)=>m.limited?2:m.stopped?3:['question','hypothesis','support','counter'].includes(m.detail?.kind??'')?2:1;
function summary(m:OwnerMemory){
 const d=m.detail;
 return [states()[stateOf(m)],d?.kind==='inference'?t('Agent 归纳','Agent inference'):'',d?.version?'v'+d.version:''].filter(Boolean).join(' · ');
}

function Progress({s}:{s:LearningStatus}){
 const state={
  disabled:t('未开启后台学习','Background learning is off'),paused:t('已暂停','Paused'),
  changed:t('当前授权或处理方不匹配','Authorization or processor changed'),
  exhausted:t('额度已用完','No requests left'),blocked:t('原请求边界待核，暂停接续','Waiting for the previous request boundary'),
  ready:t('可在下次运行时接续','Can resume on the next run')
 };
 return <><h2>{state[s.state]}</h2><dl>
  <dt>{t('授权范围','Scope')}</dt><dd>{s.state==='disabled'?'—':t('本人业务变化 · 后台学习','Personal business changes · background learning')}</dd>
  <dt>{t('处理进度','Progress')}</dt><dd>{s.processed?t('已处理过业务变化','Business changes processed'):t('暂无处理完成记录','No completed window recorded')}</dd>
  <dt>{t('待处理变化','Changes')}</dt><dd>{s.backlog==='unknown'?t('暂时无法核实','Unknown'):s.backlog==='unprocessed'?t('有新变化，合格数量待核','New changes, eligibility unknown'):t('未发现更新的记录','No newer records')}</dd>
  <dt>{t('最近请求记录','Latest receipt')}</dt><dd>{time(s.lastDispatch)}</dd>
  <dt>{t('请求总数','Requests')}</dt><dd>{s.sent} · {t('结果待核','Unresolved')} {s.pending} · {t('服务错误','Service errors')} {s.failed}</dd>
  <dt>{t('可见修订','Visible revisions')}</dt><dd>{['changed','paused','blocked'].includes(s.state)?'—':s.revised} · {time(s.lastRevision)}</dd>
  {s.requests!==undefined&&<><dt>{t('剩余请求','Requests left')}</dt><dd>{s.requests??'—'}</dd></>}
 </dl><p>{t('按本次授权统计。未决请求仍占额度。查看状态不会启动学习。','For this authorization. Unresolved requests use quota. Viewing status does not start learning.')}</p></>;
}

export function KnowledgeMemory({w,actor,status}:{w:string;actor:string;status:boolean}){
 const access=usePolicy(w,actor),{api,policy,error,save}=access;
 const [data,set]=useState<OwnerMemory[]|LearningStatus>(),[failed,fail]=useState(false),[tick,reload]=useState(0);
 const [search,query]=useState(''),[selected,select]=useState(''),[edit,mode]=useState(''),[text,write]=useState('');
 const [filter,choose]=useState(0);
 const [editingKey,bind]=useState('');
 const [allow,permit]=useState(false),[busy,wait]=useState(false),[notice,report]=useState('');
 useEffect(()=>{
  let seq=0;
  const controller=new AbortController();
  function read(){
   const n=++seq;
   (status?api.learningStatus():api.directory()).then(v=>{if(n===seq){set(v);fail(false)}},()=>{if(n===seq){set(undefined);fail(true)}});
  }
  read();window.addEventListener('focus',read);
  void api.watchTasks(controller.signal,read).catch(()=>{if(!controller.signal.aborted)read()});
  return ()=>{seq++;controller.abort();window.removeEventListener('focus',read)};
 },[api,status,policy?.revision,tick]);
 async function change(key:string,action:Extract<PolicyChange,{type:'memory'}>['action']){
  wait(true);
  const result=await save({type:'memory',key,action,qualification:action==='correct'?text:'',...(action==='delete'?{relearn:allow?'allow':'block'}:{})});
  wait(false);
  if(result){
   mode('');permit(false);write('');set(undefined);query('');
   report(action==='delete'?(allow?t('已删除，允许重新学习。其他副本待核。','Deleted. Relearning allowed. Other copies unverified.'):t('已删除，已阻止同源重学。其他副本待核。','Deleted. Relearning blocked. Other copies unverified.')):
    action==='stop'?t('已停用，保留原件和历史交接。','Stopped. Originals and handoffs retained.'):
    action==='restore'?t('已核对来源，恢复使用。','Source checked. Use restored.'):t('已更正适用范围，原稿未改动。','Conditions updated. Draft unchanged.'));
   reload(n=>n+1);
  }
 }
 const rows=Array.isArray(data)?data:[],m=rows.find(x=>x.key.split(':')[2]===selected),d=m?.detail;
 const matches=rows.filter(x=>(!filter||stateOf(x)===filter)&&[x.name,summary(x),x.qualification,x.detail?.quote,x.detail?.boundary,...(x.detail?.uses.map(u=>u.title)??[])].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
 return <section className="km">
  {status&&<h1>{memoryLabel(memoryTabs[1]!)}</h1>}
  {error&&<p role="alert">{uiLabel(error)}</p>}
  {notice&&<p role="status">{notice}</p>}
  {failed?<p role="alert">{t('暂时无法读取本机记录','Records unavailable')} <button className="text-link" onClick={()=>reload(n=>n+1)}>{uiText('重试')}</button></p>:
   !data?<p role="status">{t('正在读取','Loading')}</p>:!Array.isArray(data)?<>{data.budget&&<LearningPanel w={w} state={access} data={data} refresh={()=>reload(x=>x+1)}/>}{(!data.budget||!policy?.continuity?.monthly)&&<Progress s={data}/>}</>:
   m&&d?<article>
    <button className="text-link" onClick={()=>{select('');mode('');permit(false);report('')}}>‹ {memoryLabel(memoryTabs[0]!)}</button>
    <h2>{d.title}</h2><small>{summary(m)}</small><p>{d.text}</p>
    {(m.qualification||d.boundary)&&<p>{t('适用范围','Conditions')}</p>}
    {!m.qualification&&<p>{d.boundary}</p>}
    {m.qualification&&<strong>{m.qualification}</strong>}
    <p>{t('最近修订','Revised')} {time(d.at)}</p>
    <details><summary>{t('查看来源和去向','Source and uses')}</summary>
     <blockquote>{d.quote}</blockquote>{d.link!=='/'&&<a href={d.link}>{t('查看来源','View source')} {d.version?'v'+d.version:''}</a>}
     {d.uses.length?d.uses.map((u,i)=><p key={i}><a href={u.link}>{u.title}</a></p>):
      <p>{t('未查到可显示的说明书引用','No visible brief references found')}</p>}
    </details>
    {edit&&editingKey!==m.key&&<p role="alert">{t('记录已更新，请返回列表重新核对。','Record changed. Reopen from the list.')}</p>}
    <fieldset className={edit==='delete'?'km-delete':undefined} disabled={!policy||busy||!!edit&&editingKey!==m.key}>
     {edit==='correct'?<><textarea maxLength={800} aria-label={t('适用条件','Conditions')} value={text} onChange={e=>write(e.target.value)}/>
      <button className="sx-main" disabled={!text.trim()||text.trim()===(m.qualification||d.boundary)} onClick={()=>change(m.key,'correct')}>{uiText('保存')}</button></>:
      edit==='delete'?<><h3>{t('删除这条经验？','Delete this insight?')}</h3><p>{memoryDeletionNotice()}</p>
      <label><input type="checkbox" checked={allow} onChange={e=>permit(e.target.checked)}/>{t('允许以后从同一来源重新学习','Allow relearning from this source')}</label></>:
      <>{m.limited?<p>{t('无法核实期限，已停止使用。','Term unverified. Use suspended.')}</p>:m.stopped?<button className="text-link" onClick={()=>change(m.key,'restore')}>{t('恢复使用','Restore')}</button>:<>
       <button className="text-link" onClick={()=>{bind(m.key);mode('correct');write(m.qualification||d.boundary)}}>{t('纠正','Correct')}</button>
       <button className="text-link" onClick={()=>change(m.key,'stop')}>{uiText('停用')}</button></>}
       <button className="text-link" onClick={()=>{bind(m.key);mode('delete')}}>{t('删除经验','Delete memory')}</button></>}
     {edit&&<button className="text-link" onClick={()=>{mode('');permit(false)}}>{uiText('取消')}</button>}
     {edit==='delete'&&<button className="text-link km-confirm-delete" onClick={()=>change(m.key,'delete')}>{t('确认删除','Confirm deletion')}</button>}
    </fieldset>
   </article>:<>
    <div className="knowledge-search-line"><Icon name="search"/><input type="search" aria-label={t('搜索问题、来源或 Case','Search by question, source or case')} placeholder={t('搜索问题、来源或 Case','Search by question, source or case')} value={search} onChange={e=>query(e.target.value)}/>
     <select aria-label={t('经验状态','Memory status')} value={filter} onChange={e=>choose(Number(e.target.value))}>
      {states().map((s,i)=><option key={s} value={i}>{s}</option>)}
     </select>
    </div>
    {!matches.length&&<p>{t('暂无匹配的可见经验','No matching records available')}</p>}
    {matches.map(x=><button key={x.key} className="sk-row" onClick={()=>{select(x.key.split(':')[2]!);mode('');permit(false);report('')}}>
     <strong>{x.detail?.title}</strong><time>{time(x.detail?.at)}</time>
     <span>{x.detail?.text}</span><span>{summary(x)} · {x.qualification||x.detail?.boundary}</span>
    </button>)}
   </>}
 </section>;
}
