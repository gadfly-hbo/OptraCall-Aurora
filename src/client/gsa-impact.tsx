import {useLayoutEffect,useRef,useState} from 'react';
import {reviewTree,briefForAction,type Impact,type Content,type PreviewTask} from '../shared/gsa.ts';
import {uiText as t} from './language.ts';
import {Dialog} from './ui.tsx';
import {WorkSummary,type Available} from './gsa-work.tsx';

const progress:Record<PreviewTask['status'],string>={draft:'草稿',ready:'待办理',queued:'已排队',running:'办理中',
 review:'待验收',changes:'待修改',done:'已完成',terminated:'已终止'};
const outcome={new:'新建任务',reuse:'复用任务',reference:'只读参考',pending:'待选择'};
type Props={submit():void;occupied:boolean;reset():void;value:Impact;content:Content;materials:Available;busy:boolean;
 choose(id:string,value:string):void;back():void;later():void;discard():void};
export function ImpactReview({submit,occupied,reset,value:v,content,materials,busy,choose,back,later,discard}:Props){
 const [confirm,ask]=useState(false),top=useRef<HTMLHeadingElement>(null);
 useLayoutEffect(()=>{top.current?.focus();top.current?.scrollIntoView({block:'start'})},[]);
 const {labels}=reviewTree(content.nodes!),nodes=new Map(content.nodes!.map(n=>[n.nodeId,n]));
 const c=v.counts;
 function choice(node:string,id:string,pick:string,text:string){
  return <button disabled={busy||id!=='new'&&Object.entries(v.picks).some(([n,x])=>n!==node&&x===id)}
   aria-pressed={pick===id} onClick={()=>{if(pick!==id)choose(node,id)}}>{t(text)}</button>;
 }
 return <section className="gr gi-impact">
 <h2 ref={top} tabIndex={-1}>{t('提交影响')}</h2>
 <div className="gi-total" role="status">
 {t('新增')} {c.new} · {t('复用')} {c.reuse} · {t('只读参考')} {c.reference} · {t('本人安排')} {c.scheduled} · {t('未排期')} {c.unscheduled}
 {!!c.pending&&<strong> · {t('待选择')} {c.pending}</strong>}</div>
 <p>{v.target?t('追加到原 Case')+' · '+v.target.name+' r'+v.target.revision:t('新建 Case')+' · '+v.goal.name}</p>
 {!!v.alternatives?.length&&v.goalNode&&<label>{t('关联主目标')} <select disabled={busy} value={v.goal.id??'new'}
 onChange={e=>choose(v.goalNode!,e.target.value)}>
 <option value="new">{t('新建目标')}</option>
 {v.alternatives.map(g=><option key={g.id} value={g.id}>{g.name} · V{g.version}</option>)}</select></label>}
 {v.target&&v.goalNode&&v.alternatives&&(!v.goal.id||v.picks[v.goalNode])&&<strong>{t('本案尚无主目标，提交时一并关联。')}</strong>}
 <p>{v.goal.id?t(v.goalNode&&v.picks[v.goalNode]?'关联主目标':'沿用主目标')+' V'+v.goal.version:t('新建目标')} · {v.goal.name}</p>
 {v.goal.criterion&&<small>{v.goal.criterion}</small>}
 {v.strategies.map(s=><div key={s.nodeId} className="gi-strategy">
 <strong>{labels.get(s.nodeId)}　{s.title}</strong> · {t(!s.pick?'待选择':s.pick==='new'?'新建策略':'复用原策略')}
 {s.candidates.map(x=><div key={x.id} className="gi-found">{x.name} · V{x.version}<p>{x.body}</p>
 {choice(s.nodeId,x.id,s.pick,'复用原策略')}</div>)}
 {!!s.candidates.length&&choice(s.nodeId,'new',s.pick,'另建策略')}
 {v.actions.map(a=>{
  const n=nodes.get(a.nodeId)!;
  if(n.parent!==s.nodeId)return null;
  const saving=a.effect==='new',proposed=saving||!a.pick;
  return <div key={a.nodeId} className="gi-item"><strong>{labels.get(n.nodeId)}　{n.title}</strong>
  <p><b>{t(outcome[a.effect])}</b>{proposed&&<> · {t('负责人')} {n.assignee||t('待分工')}</>}</p>
  {proposed?<><WorkSummary node={n}/>
   {!!n.dependencies.length&&<small>{t('前提行动')} · {n.dependencies.map(k=>labels.get(k)).join('、')}</small>}
   {n.scope==='task'&&<details><summary>{t('查看说明书内容')}</summary><p>{briefForAction(n).body}</p>
    {n.providedBy&&<p>{n.providedBy}</p>}{n.materials?.map(k=><p key={k}>{materials.find(m=>m.key===k)?.title}</p>)}</details>}</>:
   <p>{t('保留原归属，不改写或重派。')}</p>}
  {a.candidates.map(x=>{
   const same=v.target&&v.target.id===x.caseId;
   return <div className="gi-found" key={x.id}>
    <strong>{x.name}</strong> · r{x.revision} · {t(progress[x.status])}
    {x.sent&&' · '+t('已有发送记录')} · {t(same?'本案':x.caseId?'其他 Case':'独立任务')}
    {x.referenced&&' · '+t('已有参考')}
    {x.summary&&<p>{x.summary}</p>}{x.purpose&&<p>{x.purpose}</p>}
    {x.reason?<p>{t('模型建议')} · <span>{x.reason}</span></p>:<p>{t('标题相同，请核对工作内容。')}</p>}
    {choice(n.nodeId,x.id,a.pick,same?'复用任务':'只读参考')}</div>
  })}
  {!!a.candidates.length&&choice(n.nodeId,'new',a.pick,'另建不同工作')}
  </div>;
 })}
 </div>)}
 {!!content.questions.length&&<p>{t('待定')} · {content.questions.join(' · ')}</p>}
 {content.constraints.map((x,i)=><p key={i}>{x}</p>)}
 <p className="gr-hint">{t('本人安排另列待办。本次不写日历、不交接、不触达客户。')}</p>
 {!v.goal.criterion.trim()&&<p role="alert">{t('请返回审阅补充目标判断标准。')}</p>}
 {v.needsDate&&<p role="alert">{t('请返回审阅调整已过期的日期。')}</p>}
 {occupied&&!confirm&&<p role="alert">{t(navigator.locks?'另一窗口正在编辑，请先处理那里的内容。':'无法核对其他窗口，草稿已保留。')}</p>}
 <footer><button disabled={busy} onClick={back}>{t('返回审阅')}</button>
 <button disabled={busy} className="text-link" onClick={()=>{reset();ask(true)}}>{t('放弃草稿')}</button>
 <button disabled={busy} onClick={later}>{t('稍后提交')}</button>
 <button className="gi-open" disabled={busy||!!c.pending||!v.goal.criterion.trim()||v.needsDate} onClick={submit}>{t('确认提交')}</button></footer>
 {confirm&&<Dialog className="gr-dialog" title={t('放弃这份草稿？')} busy={busy} isolateCancel onClose={()=>ask(false)}>
 <p>{t('将从本人讨论列表移除，不能继续编辑。已有任务不变，未创建 Case。')}</p>
 {occupied&&<p role="alert">{t(navigator.locks?'另一窗口正在编辑，请先处理那里的内容。':'无法核对其他窗口，草稿已保留。')}</p>}
 <div className="gr-controls"><button disabled={busy} onClick={()=>ask(false)}>{t('取消')}</button>
 <button disabled={busy} onClick={discard}>{t('确认放弃')}</button></div></Dialog>}
 </section>
}
