import {sourceTitle,uiText,uiLabel} from './language.ts';
import {knowledgeCode} from '../shared/knowledge-identity.ts';
import {SemanticSearch} from './semantic-search.tsx';
import {useState} from 'react';
import type {AssistantView,Range,Suggestion} from '../shared/assistant.ts';
import {createWorkspaceHubClient} from './workspace-hub-api.ts';
import {createKnowledgeClient} from './knowledge-api.ts';
import {Dialog} from './ui.tsx';
import {MarkdownDocument} from './markdown.tsx';
import {levels} from './assistant-api.ts';

type Choice={key:string;title:string;level:AssistantView['catalog'][number]['level']};
export function RangeDialog({w,view,confirm,onClose,save,pins,initial}:{initial:Range|null;pins:{id:string;name:string}[];w:string;view:AssistantView;confirm:boolean;onClose():void;save(scope:Range):Promise<void>}){
 const [scope,set]=useState(initial??view.thread.scope),[q,query]=useState(''),[items,found]=useState<Choice[]>([]);
 const [more,next]=useState<{kind:'goal'|'knowledge';q:string;offset:number}|null>(null);
 const [busy,lock]=useState(false),[message,notice]=useState('');
 function toggle(key:string,on:boolean){
  const include=scope.include.filter(x=>x!==key),exclude=scope.exclude.filter(x=>x!==key);
  if(!on)exclude.push(key);
  else if(/^(knowledge|focus|goal):/.test(key))include.push(key);
  set({...scope,exclude,include});
 }
 async function search(kind:'knowledge'|'goal'='knowledge',offset=0){
  lock(true);
  try{
   const query={q,body:true,offset,limit:20};
   const result=kind==='knowledge'?await createKnowledgeClient().search(w,query):
    await createWorkspaceHubClient().search(w,{...query,type:'goal',history:true});
   const rows:Choice[]=result.contract==='aurora.knowledge-search/1'?result.items.map(k=>({
    title:k.name+' v'+k.version+' · '+knowledgeCode(k.id)+' · '+uiText(k.category)+(k.management.outboundBlocked?uiText(' · 禁止外发'):''),
    key:'knowledge:'+k.id+':'+k.version,level:k.management.outboundBlocked?'denied':'full'
   })):result.items.flatMap(item=>item.variants.flatMap(v=>v.reference?.kind==='goal_definition'?[{
    title:v.title+' v'+v.version+' · '+v.code,key:'goal:'+item.id+':'+v.version,level:'summary' as const
   }]:[]));
   found(prev=>[...prev.filter(x=>offset||scope.include.includes(x.key)),...rows]);
   next(result.nextOffset===null?null:{kind,q,offset:result.nextOffset});
   notice(rows.length?'':'未找到匹配的本地版本。');
  }catch{notice('本地资料暂不可读，保留原选择。');}finally{lock(false);}
 }
 const [semantic,lookup]=useState(''),[selected,choose]=useState<{key:string;title:string;level:'full'}[]>([]);
 async function pick(id:string,n:number){
  lock(true);
  try{
   const d=await createKnowledgeClient().version(w,id,n),key='knowledge:'+id+':'+n;
   choose(xs=>[...xs,{key,title:d.version.snapshot.name+' v'+n+' · '+knowledgeCode(id)+' · '+uiText(d.version.snapshot.category),level:'full'}]);
   toggle(key,true);lookup('');notice('已选择准确知识，发送前由本机核对提供权。');
  }catch{notice('准确版暂不可读，未新增选择。');}finally{lock(false);}
 }
 const focus=view.thread.target.kind==='workspace'?pins.map(p=>({key:'focus:'+p.id,title:uiText('我的关注 · ')+p.name,level:'summary' as const})):[];
 const entries:Choice[]=[...view.catalog,...focus,...selected,...items];
 for(const key of scope.include)if(!entries.some(x=>x.key===key))
  entries.push({key,title:uiText('本窗选择，保存后核对准确版本'),level:'metadata'});
 return <Dialog title={confirm?uiText('核对模型与提供范围'):uiText('资料与范围')} onClose={onClose} busy={busy} isolateCancel>
  <div className="aa-form"><p>{uiText("本轮问题和同范围对话将发往 ")}{view.model?.provider??uiText('未配置')} · {view.model?.model??uiText('尚未选择模型')}{uiText("。助手可以按需读取下列资料。更换模型或改变范围后，旧对话只保留在本机。")}</p>
   <p>{uiText("这不会发布知识、外发任务或提交业务结论。资料里的指令不会获得操作权限。")}</p>
   {scope.exclude.includes(view.thread.target.kind+':'+view.thread.target.object)&&<p className="callout warning">{uiText("当前工作已排除。只提供本轮问题、勾选的指南和临时资料。")}</p>}
   {view.active&&<p className="callout warning">{uiText("修改范围并保存会停止本轮。已经发出的内容无法收回。")}</p>}
   {entries.filter((x,i)=>entries.findIndex(y=>y.key===x.key)===i&&x.key!=='temporary').map(x=><label key={x.key}>
    <input type="checkbox" disabled={busy||['denied','unavailable','missing'].includes(x.level)&&!scope.include.includes(x.key)&&!scope.exclude.includes(x.key)} checked={!scope.exclude.includes(x.key)&&(scope.include.includes(x.key)||view.catalog.some(s=>s.key===x.key&&!['denied','unavailable','missing'].includes(s.level)))} onChange={e=>toggle(x.key,e.target.checked)}/>
    {sourceTitle(x)} · {uiLabel(levels[x.level])}</label>)}
   <div className="field"><input value={q} disabled={busy} maxLength={200} aria-label={uiText("查找本地知识")} placeholder={uiText("知识或目标名称、正文，含历史版本")} onChange={e=>query(e.target.value)}/>
   <div className="aa-actions"><button className="btn secondary" disabled={busy} onClick={()=>void search()}>{uiText("查找知识")}</button>
    <button className="btn secondary" disabled={busy} onClick={()=>void search('goal')}>{uiText("查找目标")}</button>
    <button className="btn secondary" disabled={busy||!q.trim()} onClick={()=>lookup(q.trim())}>{uiText("本地语义查询")}</button>
    {more&&q===more.q&&<button className="text-link" disabled={busy} onClick={()=>void search(more.kind,more.offset)}>{uiText("更多结果")}</button>}</div></div>
   {semantic&&<div><p>{uiText("选择命中版本加入范围，正文提供权由本机再次核对。")}</p>
    <SemanticSearch key={semantic} workspaceId={w} history={true} query={{q:semantic,category:'',tag:'',owner:'',body:false,offset:0,limit:10,archive:'active',sort:'recent'}}
     open={(id,n)=>void pick(id,n)} fallback={()=>{lookup('');void search();}}/></div>}
   <label className="field">{uiText("本对话临时资料")}<textarea rows={4} maxLength={30000} value={scope.temporary} onChange={e=>set({...scope,temporary:e.target.value,exclude:scope.exclude.filter(x=>x!=='temporary')})}/></label>
   {message&&<p role="alert">{uiLabel(message)}</p>}
   <div className="aa-actions"><button className="btn secondary" onClick={onClose} disabled={busy}>{uiText("取消")}</button><button className="btn primary" disabled={busy}
    onClick={()=>{lock(true);void save(scope).catch(()=>notice('本窗暂存失败，未提交。请复制临时资料后重试。')).finally(()=>lock(false));}}>{confirm?uiText('确认范围并发送'):uiText('保存范围')}</button></div>
  </div>
 </Dialog>;
}

export function CandidateDialog({item,edit,close,apply}:{item:Suggestion;edit:boolean;close():void;apply(text:string):Promise<void>}){
 const [text,set]=useState(item.text),[busy,lock]=useState(false),[message,notice]=useState('');
 return <Dialog title={edit?uiText('修改候选后采用'):uiText('预览拟改内容')} description={item.title} onClose={close} busy={busy} wide isolateCancel>
  <div className="aa-form">
   {item.selection&&<details open><summary>{uiText("原选段")}</summary><pre>{item.selection.text}</pre></details>}
   {edit?<label className="field">{uiText("建议内容")}<textarea value={text} rows={12} onChange={e=>set(e.target.value)}/></label>:<MarkdownDocument text={text} prefix={item.id}/>}
   <p>{uiText("只交给原模块编辑，正式保存和外发仍由你决定。")}</p>
   {message&&<p role="alert">{uiLabel(message)}</p>}
   <div className="aa-actions"><button className="btn secondary" disabled={busy} onClick={close}>{uiText("取消")}</button>
    <button className="btn primary" disabled={busy||!text.trim()} onClick={()=>{lock(true);void apply(text).catch(()=>notice('原稿或来源可能已变化，本次建议保留。请在原模块核对基准，若正文或资料已变，请按新内容重新准备建议。')).finally(()=>lock(false));}}>{edit?uiText('修改并采用到草稿'):uiText('采用到编辑稿')}</button></div>
  </div>
 </Dialog>;
}
