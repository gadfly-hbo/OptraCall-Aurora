import {workDay} from '../shared/daily.ts';
import {type PlanNode,type ActionEdit} from '../shared/gsa.ts';
import {uiText as t} from './language.ts';
import {actionBriefEditor} from './brief-editor-model.ts';

export type Available=ReadonlyArray<{key:string;title:string}>;
type Params={original:PlanNode|undefined;value:PlanNode;change(x:ActionEdit):void;actions:PlanNode[];materials:Available;labels:Map<string,string>};

export function WorkEditor({original,value:n,change,actions,materials,labels}:Params){
 const field=(k:'recipient'|'condition'|'deliverable'|'acceptance'|'providedBy',caption:string,rows=1)=>
  <label>{t(caption)}<textarea aria-label={t(caption)} rows={rows} value={n[k]??''} maxLength={k==='providedBy'?200:30000}
    onChange={e=>change({[k]:e.target.value})}/></label>;
 const date=(key:'day'|'due',caption:string)=>
  <label>{t(caption)}<input aria-label={t(caption)} type="date" min={original?.[key]&&original[key]===n[key]?undefined:workDay()} value={n[key]??''} onChange={e=>change({[key]:e.target.value})}/></label>;
 function choice(k:'dependencies'|'materials',id:string,title:string){
  const items=n[k]??[],checked=items.includes(id);
  return <label key={id} className="gw-check"><input type="checkbox" checked={checked} onChange={()=>
   change({[k]:checked?items.filter(x=>x!==id):[...items,id]})}/>{title}</label>;
 }
 const brief=actionBriefEditor(n);
 return <>
 <div className="gw-row">
 <label>{t('办理方式')}<select aria-label={t('办理方式')} value={n.mode??''} onChange={e=>{
  const mode=e.target.value as NonNullable<PlanNode['mode']>;
  change({mode,...(mode!=='handoff'&&n.recipient?{recipient:''}:{}),...(!mode&&n.day?{day:''}:{})});
 }}>
 <option value="">{t('待分工')}</option><option value="self">{t('自做')}</option>
 <option value="handoff">{t('拟外发')}</option></select></label>
 {n.mode==='handoff'&&field('recipient','拟交给（可稍后指定）')}
 </div>
 <div className="gw-row">{date('day','我的日历安排')}{date('due','任务截止日')}</div>
 <small>{t(n.mode==='handoff'?'准备交接':n.mode==='self'?'自做':'待分工')} · {t('留空暂不排期。截止日单独保留。')}</small>
 <details><summary>{t('开始条件与前提')} · {n.dependencies.length}{n.condition&&' · '+t('待核')}</summary>
 {field('condition','待核条件',2)}
 {actions.filter(a=>a.nodeId!==n.nodeId).map(a=>choice('dependencies',a.nodeId,labels.get(a.nodeId)+' · '+a.title))}
 </details>
 <details><summary>{t('说明书')} · {t(brief.draftOnly?'仅保留个人稿':'随任务保存')}</summary>
 {field('deliverable','交付要求',2)}{field('acceptance','验收方法',2)}{field('providedBy','提供人')}
 <p>{t('材料')}</p>
 {materials.length?materials.map(m=>choice('materials',m.key,m.title)):<small>{t('没有可选材料。')}</small>}
 <label>{t('提交时')}<select aria-label={t('提交时')} value={n.scope??'private'} onChange={e=>change({scope:e.target.value==='task'?'task':'private'})}>
 <option value="private">{t('仅保留个人稿')}</option><option value="task">{t('随任务保存')}</option></select></label>
 {brief.body&&<p className="gw-preview">{brief.body}</p>}
 </details></>;
}

export function WorkSummary({node:n}:{node:PlanNode}){
 return <small className="gw-summary">
 {t(n.mode==='handoff'?'准备交接':n.mode==='self'?'自做':'待分工')}
 {n.mode==='handoff'&&' · '+(n.recipient||t('待指定'))}
 {' · '+(n.day||t('未排期'))}{n.due&&' · '+t('截止日期')+' '+n.due}
 {' · '+t(n.scope==='task'?'随任务保存':'仅保留个人稿')}
 {n.condition&&' · '+t('待核')+' '+n.condition}</small>;
}
