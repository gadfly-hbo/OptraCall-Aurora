import {complete,reviewTree,type Content,type Decision,type PlanNode,type RewriteField,type Versions} from '../shared/gsa.ts';
import {Dialog} from './ui.tsx';
import {uiText} from './language.ts';

const workLabels={mode:'办理方式',recipient:'拟交给',day:'我的日历安排',condition:'待核条件',deliverable:'交付要求',acceptance:'验收方法',scope:'说明书保存范围',materials:'材料',providedBy:'提供人'};
const fields={...workLabels,title:'名称',brief:'说明',assignee:'负责人',due:'截止日期',parent:'所属策略',dependencies:'前提'};
function label(x:PlanNode,field:keyof typeof fields){
 return uiText(field==='brief'?(x.kind==='goal'?'判断标准':x.kind==='action'?'工作要求':'策略说明'):fields[field]);
}
const names=(c:Content)=>complete(c)?reviewTree(c.nodes!).labels:new Map(c.nodes?.map((x,i)=>[x.nodeId,'#'+(i+1)]));
function renderValue(value:string|string[]|null|undefined,labels:Map<string,string>,reference=false,field=''):string{
 if(field==='mode')return uiText(value==='self'?'自做':value==='handoff'?'拟外发':'待分工');
 if(field==='scope')return uiText(value==='task'?'随任务保存':'仅保留个人稿');
 if(Array.isArray(value))return value.map(x=>renderValue(x,labels,reference)).join(' · ')||'—';
 return value?(reference?labels.get(value)??'—':value):'—';
}
export function RewritePanel({decision,content,busy,choose}:{
 decision:Decision;content:Content;busy:boolean;choose(index:number|null):void;
}){
 const labels=names(content);
 return <section className="gs-panel gv-rewrite">
 <strong>{uiText(decision.options.length>1?'你想改哪一项？':'是否改动你填写的内容？')}</strong>
 {decision.options.map(({nodeId,field,value},i)=>{
  const node=content.nodes!.find(x=>x.nodeId===nodeId)!;
  return <div key={i}><p>{labels.get(nodeId)} · {node.title}</p>
   <p>{uiText('当前')}　{renderValue(node[field],labels,field==='parent',field)}　→　{uiText('建议')}　{renderValue(value,labels,field==='parent',field)}</p>
   <button disabled={busy} onClick={()=>choose(i)}>{uiText('仅改')} {labels.get(nodeId)} {label(node,field)}</button></div>
 })}
 <button disabled={busy} onClick={()=>choose(null)}>{uiText('保留原值')}</button></section>;
}

type CaseLabel=(id:string)=>string|undefined;
function Differences({before,after,caseLabel}:{before:Content;after:Content;caseLabel:CaseLabel}){
 const old=new Map(before.nodes?.map(x=>[x.nodeId,x])),left=names(before),right=names(after);
 const lines:string[]=[];
 function compare(key:string,a:string|string[]|null|undefined,b:string|string[]|null|undefined,reference=false,field=''){
  if(JSON.stringify(a)!==JSON.stringify(b))lines.push(key+'　'+renderValue(a,left,reference,field)+' → '+renderValue(b,right,reference,field));
 }
 compare(uiText('已记录的条件'),before.constraints,after.constraints);
 compare(uiText('待定'),before.questions,after.questions);
 compare(uiText('独立任务'),before.single?.title,after.single?.title);
 compare(uiText('本人安排'),before.single?.day||'',after.single?.day||'');
 compare(uiText('截止日期'),before.single?.due||'',after.single?.due||'');
 if(JSON.stringify(before.cases)!==JSON.stringify(after.cases)){
  const labels=(items?:string[])=>items?.map(id=>caseLabel(id)??uiText('待核对')).join(' · ')||'—';
  lines.push(uiText('归属候选')+'　'+labels(before.cases)+' → '+labels(after.cases));
 }
 for(const n of after.nodes??[]){
  const prior=old.get(n.nodeId),id=right.get(n.nodeId);
  if(!prior){lines.push(uiText('新增')+' '+id+' · '+n.title);continue;}
  old.delete(n.nodeId);
  for(const field of Object.keys(fields) as (keyof typeof fields)[])
   compare(id+' '+label(n,field),prior[field],n[field],field==='parent'||field==='dependencies',field);
 }
 for(const x of old.values())lines.push(uiText('移除')+' '+left.get(x.nodeId)+' · '+x.title);
 return <>{lines.length?lines.map((line,i)=><p key={i}>{line}</p>):<p>{uiText('方案内容相同')}</p>}</>;
}
function Snapshot({value,caseLabel}:{value:Content;caseLabel:CaseLabel}){
 const labels=names(value);
 return <details><summary>{uiText('查看这份草稿')}</summary><p>{value.intent}</p>
 {value.single&&<p>{uiText('独立任务')} · {value.single.title}<br/>{uiText('本人安排')} · {value.single.day||'—'}<br/>{uiText('截止日期')} · {value.single.due||'—'}</p>}
 {!!value.cases?.length&&<p>{uiText('归属候选')} · {value.cases.map(id=>caseLabel(id)??uiText('待核对')).join(' · ')}</p>}
 {value.nodes?.map(x=><p key={x.nodeId}><strong>{labels.get(x.nodeId)} · {x.title}</strong>
 {x.parent&&' · '+labels.get(x.parent)}{x.kind==='action'&&' · '+(x.assignee||uiText('待分工'))}
 {x.due&&' · '+uiText('截止日期')+' '+x.due}
 {!!x.dependencies.length&&' · '+uiText('前提')+' '+renderValue(x.dependencies,labels,true)}
 {(Object.keys(workLabels) as (keyof typeof workLabels)[]).map(k=>x[k]&&<span key={k}><br/>{label(x,k)} · {renderValue(x[k],labels,false,k)}</span>)}
 {x.brief&&<><br/>{x.brief}</>}</p>)}
 {value.constraints.map((s,i)=><p key={i}>{uiText('已记录的条件')} · {s}</p>)}
 {value.questions.map((s,i)=><p key={i}>{uiText('待定')} · {s}</p>)}
 </details>;
}

const sources:Record<string,string>={owner:'本人修改',agent:'讨论建议',generated:'生成初稿',pending:'待选择的建议',resolved:'本人选择'};
const source=(s:string)=>sources[s]?uiText(sources[s]!):uiText('恢复自')+' '+reference(s);
const reference=(key:string)=>key.startsWith('c')?uiText('旧窗口副本')+' '+key.slice(1):key.toUpperCase();
export function VersionDialog({entries,selected,current,revision,busy,close,select,restore,caseLabel}:{
 caseLabel:CaseLabel;
 entries:Versions;selected:string;current:Content;revision:number;busy:boolean;
 close():void;select(key:string):void;restore(key:string):void;
}){
 const row=entries.items.find(x=>x.key===selected),head='v'+revision;
 const old=selected!==head&&!!entries.content&&complete(entries.content);
 return <Dialog key={selected} title={row?reference(row.key):uiText('草稿版本')} busy={busy} className="gr-dialog gv-dialog" isolateCancel onClose={close}>
 {row&&entries.content?<section className="gv-detail">
 {entries.previous&&<><strong>{uiText('与前版相比')} · V{row.base}</strong>
 <Differences caseLabel={caseLabel} before={entries.previous} after={entries.content}/></>}
 <Snapshot value={entries.content} caseLabel={caseLabel}/>
 {old&&<><strong>{uiText('恢复后相对当前版本的变化')} · V{revision}</strong>
 <Differences caseLabel={caseLabel} before={current} after={entries.content}/><small>{uiText('当前版本会保留，不重发讨论。')}</small></>}
 <button className="text-link" disabled={busy} onClick={()=>select('')}>{uiText('返回版本列表')}</button>
 </section>:<div className="gv-list">{entries.items.map(r=>
 <button key={r.key} aria-current={r.key===head} disabled={busy} onClick={()=>select(r.key)}>
 {reference(r.key)} · {r.source==='conflict'?uiText('基于')+' V'+r.base:source(r.source)}{r.key===head&&'（'+uiText('当前')+'）'}
 {r.at&&<small>{new Date(r.at).toLocaleString()}</small>}</button>)}</div>}
 <div className="gr-controls"><button disabled={busy} onClick={close}>{uiText(old?'取消':'关闭')}</button>
 {old&&<button className="gs-primary" disabled={busy} onClick={()=>restore(selected)}>{uiText('恢复为新版本')}</button>}</div>
 </Dialog>;
}
