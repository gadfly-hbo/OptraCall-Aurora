import {uiText,uiLabel} from './language.ts';
import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import type {CaseRoot} from '../shared/root-contracts.ts';
import type {ManagementDirectory} from '../shared/management-contracts.ts';
import type {CaseStrategyView} from '../shared/case-strategy-contracts.ts';
import {useLinkChanges} from './link-changes.ts';
import {PlanHistory} from './gsa-plans.tsx';
import {CaseReceipt} from './gsa-receipt.tsx';
import {CaseDiscussions} from './gsa-discussion.tsx';
import {createCaseStrategyClient} from './case-strategy-api.ts';
import {CaseLinks} from './six-case-links.tsx';
import {CaseLink} from './link-plan.tsx';
import {GroupedCases,MainTarget} from './five-goals.tsx';
import {CaseGoalPanel} from './goals.tsx';
import {CaseNote} from './six-case-note.tsx';
import {selectWorkspaceAttention} from './workspace-attention.ts';
import {CasePlan,remainingPlan} from './case-plan.tsx';
import {CaseMaterials} from './case-materials.tsx';
import {recommendCase,nextNaturalDay} from './workspace-case-work.ts';
import {workspaceActivityLabel} from './workspace-activity-label.ts';
import {formatTime} from './ui.tsx';
import {useHub} from './workspace-hub-state.ts';
import {Selection} from './preparation.tsx';
import {AssistantEntry} from './assistant.tsx';
import {type useCaseRecordUI,CaseRecordSections} from './case-records.tsx';
import {type useCasePlanningUI,CasePlanningSections} from './case-planning.tsx';
import type {TaskFormRequest} from './task-forms.tsx';
import {Sheet,Spark,Option} from './six-layer.tsx';
import {Icon,readPreference,savePreference} from './ui.tsx';
import './six-cases.css';

export type Tools={directory:ManagementDirectory;menu():void;star(id?:string):void;go(path:string):void;form(r:TaskFormRequest):void;
 refresh:number;changed():void;pin:ReactNode;goals(path?:string):void;layout:string;change(s:string):void;rows:Map<string,string>;position:Map<string,number>};
export const CaseTools=createContext<Tools|null>(null);
function MapButton({id}:{id?:string}){
 const tools=useContext(CaseTools)!;
 return <button aria-label={id?uiText('本案星图'):uiText('全局星图')} title={uiText("星图 · ⇧G")} className="sx-icon" onClick={()=>tools.star(id)}>
 <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
 <path d="M6 6h12M5 8l6 10m2 0 6-10"/><circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="6" r="2.5"/><circle cx="12" cy="19" r="2.5"/></svg></button>
}
function Mobile(){const t=useContext(CaseTools)!;return <button className="sx-icon sx-mobile" aria-label={uiText("打开导航")} onClick={t.menu}><Icon name="menu"/></button>}
const scopes=['未结束','我关注','推进中','待观察','已结束','全部'],sorts=['最近变化','最近创建','按名称'];
const status={active:'推进中',observing:'待观察',closed:'已结束'};
const defaults={scope:'未结束',sort:'最近变化',q:'',search:false};
function usePosition(id:string,ready=true){
 const t=useContext(CaseTools)!,ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const el=ref.current;if(!el||!ready)return;
  let frame=requestAnimationFrame(()=>{
   el.scrollTop=t.position.get(id)??0;
   frame=requestAnimationFrame(()=>{
    const row=t.rows.get(id);
    if(!row||!el.isConnected||el.contains(document.activeElement))return;
    el.querySelector<HTMLElement>('[data-origin="'+CSS.escape(row)+'"]')?.focus({preventScroll:true});
   })
  });
  const remember=()=>t.position.set(id,el.scrollTop);el.addEventListener('scroll',remember);
  return ()=>{cancelAnimationFrame(frame);el.removeEventListener('scroll',remember)};
 },[ready,id]);
 return ref;
}
export function CaseDirectory({pinned,path}:{pinned:string[];path:string}){
 const t=useContext(CaseTools)!,d=t.directory,w=d.workspace.id,a=d.actor.id;
 const hub=useHub();
 const pending=new Map<string,number>();
 if(hub?.data&&hub.complete){
  const owners=new Map(hub.data.tasks.map(x=>[x.id,x.caseId]));
  for(const notice of selectWorkspaceAttention(hub.data.attention,hub.personal)){
   const id=notice.objectKind==='case'?notice.objectId:notice.taskId&&owners.get(notice.taskId);
   if(id)pending.set(id,(pending.get(id)??0)+1);
  }
 }
 const h=hub?.data,rec=h&&hub.complete?recommendCase(h.cases,h.attention,hub.personal,true,Date.now(),h.caseLinks):null;
 const mine=d.cases.filter(x=>x.status!=='closed'&&pinned.includes(x.id));
 const key='aurora.case.filters.'+w+'.'+a;
 const [v,set]=useState(()=>readPreference(key,defaults,(x):x is typeof defaults=>{
  const y=x as typeof defaults;return scopes.includes(y?.scope)&&sorts.includes(y.sort)&&typeof y.q==='string'&&typeof y.search==='boolean'
 }));
 const [page,show]=useState(''),input=useRef<HTMLInputElement>(null),ref=usePosition('cases');
 function change(patch:Partial<typeof defaults>){const next={...v,...patch};set(next);savePreference(key,next)}
 useEffect(()=>{
  const p=new URLSearchParams(path.split('?')[1]);
  if(p.has('q')||p.has('status'))change({q:p.get('q')??'',search:!!p.get('q'),scope:({active:'推进中',observing:'待观察',closed:'已结束',all:'全部'} as Record<string,string>)[p.get('status')??'']??'未结束'});
 },[path]);
 const items=d.cases.filter(c=>(v.scope==='全部'||(v.scope==='我关注'?pinned.includes(c.id):v.scope==='未结束'?c.status!=='closed':status[c.status]===v.scope))&&
 [c.name,c.code,c.owner?.name,c.background,c.expectedOutcome].join(' ').toLowerCase().includes(v.q.trim().toLowerCase()))
 .sort((x,y)=>v.sort==='按名称'?x.name.localeCompare(y.name,'zh'):v.sort==='最近创建'?y.createdAt.localeCompare(x.createdAt):y.updatedAt.localeCompare(x.updatedAt));
 const group=new URLSearchParams(path.split('?')[1]).get('by');
 const open=(id:string)=>t.go('/cases/'+id),close=()=>show('');
 return <div className="sc-scroll" ref={ref}><section className="sc-body">
 <div className="sc-head"><Mobile/><button className="sc-title" aria-label={uiText("Case 菜单")} onClick={()=>show('Case')}>{group==='goal'?uiText('按目标查看'):group==='free'?uiText('未关联目标'):'Case'} <small>⌄</small></button>
 {items.length>1&&<Spark name={uiText("梳理多案")} click={()=>show('梳理多案')}/>}<MapButton/>
 {(!!d.cases.length||t.layout==="卡片")&&<button className="sx-icon" aria-label={uiText("查找 Case")} onClick={()=>{change({search:true});requestAnimationFrame(()=>input.current?.focus())}}><Icon name="search"/></button>}</div>
 {v.search&&<div className="sc-search"><input ref={input} type="search" aria-label={uiText("搜索 Case")} placeholder={uiText("搜索 Case")} value={v.q} onChange={e=>change({q:e.target.value})}/><button onClick={()=>change({q:'',search:false})}>{uiText("取消")}</button></div>}
 <CaseNote directory={d} open={open} saved={id=>{t.changed();open(id)}}/>
 {group==='goal'||group==='free'?<GroupedCases free={group==='free'} query={v.q} open={open}/>:<>
 {v.scope!=='未结束'&&<button className="sc-sub" onClick={()=>change({scope:'未结束'})}>{uiText(v.scope)} ×</button>}
 {!items.length&&!!d.cases.length&&<p className="sc-sub">{uiText("此范围没有匹配的 Case")}</p>}
 <div className={t.layout==='卡片'?'sc-grid':''}>{items.map(c=>{
 const count=d.taskCounts[c.id],signals=pending.get(c.id);
 return <button className="sc-row" data-origin={c.id} key={c.id} onClick={()=>{t.rows.set("cases",c.id);open(c.id)}}>
 <strong>{c.name}{pinned.includes(c.id)&&<small>{uiText("已关注")}</small>}</strong>
 {signals?<span>{signals}{uiText(" 件待处理")}</span>:!!count?.review&&<span>{count.review}{uiText(" 件待验收")}</span>}<small>{uiLabel(status[c.status])}</small></button>})}</div></>}
 </section>
 {page&&<Sheet key={page} title={uiText(page)} extra={page==='持续推进'&&<Spark name={uiText("梳理推进情况")} click={()=>show('梳理推进情况')}/>} style={page==='Case'?'panel':'side'} close={close} {...(page!=='Case'?{back:()=>show('Case')}:{})}>
 {page==='Case'?<>
 <Option name={uiText("按目标查看")} click={()=>{close();t.go('/cases?by=goal')}}/><Option name={uiText("未关联目标")} click={()=>{close();t.go('/cases?by=free')}}/>
 <div className="sc-chips">{scopes.map(s=><button key={s} aria-pressed={v.scope===s} onClick={()=>{change({scope:s});if(group)t.go('/cases');close()}}>{uiText(s)}</button>)}</div>
 <div className="sc-chips">{['列表','卡片'].map(s=><button key={s} aria-label={uiText(s)+uiText('视图')} aria-pressed={s===t.layout} onClick={()=>{t.change(s);close()}}>{uiText(s)}</button>)}</div>
 <div className="sc-chips">{sorts.map(s=><button key={s} aria-pressed={s===v.sort} onClick={()=>{change({sort:s});close()}}>{uiText(s)}</button>)}</div>
 <Option name={uiText("持续推进")} click={()=>show('持续推进')}/><Option name={uiText("所有目标")} click={()=>{close();t.goals()}}/></>:
 <div className="sc-pad">{page==='梳理多案'?<Selection items={items} w={w} actor={a} filter={[v.scope,v.q].join(' ')} navigate={t.go}/>:
 page==='梳理推进情况'?<Selection progress w={w} actor={a} items={d.cases.filter(c=>c.status!=='closed')} filter="未结束" navigate={t.go}/>:
 <>
 {!!mine.length&&<><small>{uiText("我关注的")}</small>{mine.map(x=><Option key={x.id} name={x.name} click={()=>open(x.id)}/>)}</>}
 {!hub?.complete&&<button onClick={t.changed}>{uiText("范围待核，重读")}</button>}
 {rec&&<><p><small>{uiText("按待处理和近期变化推荐")}</small></p>
 <Option name={rec.item.name} value={rec.pending.length?rec.pending.length+uiText(' 件待处理'):undefined} click={()=>open(rec.item.id)}/>
 <button className="text-link" disabled={!hub?.personalReady||hub.personalBusy}
 onClick={()=>void hub?.edit({kind:'recommendation_hide',id:rec.item.id,until:nextNaturalDay()})}>{uiText("今天暂隐")}</button></>}
 {hub?.personal?.recommendation.hiddenCases&&Object.keys(hub.personal.recommendation.hiddenCases).length>0&&
 <button className="text-link" disabled={hub.personalBusy} onClick={()=>void hub.edit({kind:'recommendation_restore'})}>{uiText("恢复暂隐")}</button>}
 {h&&!!h.activity.length&&<><p><small>{uiText("近期变化")}</small></p>{h.activity.slice(0,5).map(x=><Option key={x.id} name={x.title} value={uiLabel(workspaceActivityLabel(x.action))+' · '+formatTime(x.recordedAt)} click={()=>t.go(x.path)}/>)}</>}
 </>}</div>}
 </Sheet>}
 </div>
}
type DetailProps={item:CaseRoot;edit():void;status(value:'active'|'observing',revision:number):void;busy:boolean;
 lifecycle(value:'close'|'reopen'):void;reason:string|undefined;history:ReactNode;results:ReactNode;
 records:ReturnType<typeof useCaseRecordUI>;planning:ReturnType<typeof useCasePlanningUI>};
export function CaseDesk({item,edit,status:apply,busy,lifecycle,reason,history,results,records,planning}:DetailProps){
 const t=useContext(CaseTools)!,hub=useHub(),w=item.workspaceId,id=item.id,a=t.directory.actor.id;
 const [page,show]=useState(''),[view,load]=useState<CaseStrategyView>(),[failed,fail]=useState(false);
 const [source,planned]=useState(''),[preference,group]=useState<boolean>();
 const grouped=preference??source===id,ref=usePosition(id,!!view);
 useLinkChanges(source===id,kind=>{if(kind==='work')t.changed()});
 useEffect(()=>{
  const c=new AbortController();fail(false);
  void createCaseStrategyClient().view(w,id,c.signal).then(x=>{if(!c.signal.aborted)load(x)},()=>{if(!c.signal.aborted){load(undefined);fail(true)}});
  return ()=>c.abort();
 },[w,id,item.revision,t.refresh]);
 const closed=item.status==='closed'||view?.item.status==='closed',agreement=planning.view?.agreement;
 const [remaining,count]=useState(()=>remainingPlan(item,a));
 useEffect(()=>{if(!page)count(remainingPlan(item,a))},[page,id,a]);
 const own=view?.tasks??[],refs=view?.references??[],close=()=>show('');
 const disabled=busy||planning.stale||planning.saving;
 const action=(name:string)=> <Option key={name} name={uiText(name)} click={()=>show(name)}/>;
 const isFinished=(r:typeof own[number])=>['done','terminated'].includes(r.item.status);
 const active=own.filter(r=>!isFinished(r)),finished=own.filter(isFinished);
 function lines(strategy?:string|null,items=active){return items.filter(x=>strategy===undefined||x.strategyId===strategy).map(({item:x})=>
 <button className="sc-row" data-origin={x.id} key={x.id} onClick={()=>{t.rows.set(id,x.id);t.go('/tasks/'+x.id)}}><strong>{x.name}</strong>
 {x.status==='review'?<span>{uiText("待验收")}</span>:x.status==='done'?<small>{uiText("已完成")}</small>:x.status==='terminated'?<small>{uiText("已终止")}</small>:null}<small>{x.dueDate}</small></button>)}
 const sub=['决定与反馈','共同约定','关键节点','成果','全部历史'].includes(page);
 return <div className="sc-scroll" ref={ref}><section className="sc-body">
 <div className="sc-crumb"><Mobile/><button className="sc-back" aria-label={uiText("返回 Case")} onClick={()=>t.go(t.rows.get('returnGroup')||'/cases')}><Icon name="back" /> Case</button><CaseLink id={id} name={item.name} go={t.go} changed={t.changed}/></div>
 <CaseReceipt planned={()=>planned(id)} key={w+a+id} w={w} actor={a} id={id} go={t.go} names={new Map([...own,...refs.flatMap(r=>r.task.item?[{item:r.task.item}]:[])].map(x=>[x.item.id,x.item.name]))}/>
 <div className="sc-head"><h1>{item.name}</h1>
 {!closed&&<AssistantEntry className="sx-icon sx-spark" symbol={uiText("梳理本案")} sheetTitle={uiText("推进本案")} target={{kind:'case',object:id,version:item.revision}}>✧</AssistantEntry>}
 <MapButton id={id}/><button className="sx-icon" aria-label={uiText("更多")} onClick={()=>show('更多')}>···</button></div>
 <MainTarget id={id}/>
 {source===id&&<PlanHistory key={w+a+id} w={w} actor={a} caseId={id} go={t.go}/>}
 <CaseDiscussions key={id} id={id} closed={closed} go={t.go}/>
 {view&&!failed&&own.length>0&&<small className="sc-sub">{uiText("已完成")} {own.filter(t=>t.item.status==='done').length} / {own.length} · {uiText("本案任务")}</small>}
 {agreement&&<button className="sc-agreement" onClick={()=>show('共同约定')}>{agreement.content}</button>}
 {closed?<p className="sc-sub">{uiText("已结束 · ")}{reason??uiText('结束依据待核')}　<button disabled={disabled||!reason} onClick={()=>lifecycle('reopen')}>{uiText("重新推进")}</button></p>:
 view&&<CaseNote key={item.round} directory={t.directory} view={view} saved={t.changed} open={()=>{}}/>}
 {failed?<p role="alert">{uiText("案内任务读取失败。")}<button onClick={t.changed}>{uiText("重试")}</button></p>:!view?<p role="status">{uiText("正在读取…")}</p>:
 grouped?<>{view.strategies.filter(s=>active.some(x=>x.strategyId===s.id)).map(s=><div key={s.id}><h3>{s.name}</h3>{lines(s.id)}</div>)}{active.some(x=>!x.strategyId)&&<><h3>{uiText("未分组")}</h3>{lines(null)}</>}</>:lines()}
 {!failed&&!!finished.length&&<details open={finished.some(x=>x.item.id===t.rows.get(id))||undefined}>
 <summary className="sc-sub">{uiText("已完成与已终止 · ")}{finished.length}{uiText(" 件")}</summary>{lines(undefined,finished)}</details>}
 {view&&(!own.length||!!remaining)&&!closed&&<button className="sc-sub" onClick={()=>show('拆解任务')}>{remaining?uiText('继续拆解 · ')+remaining+uiText(' 项'):uiText('拆解任务')}</button>}
 {!!refs.length&&<button className="sc-sub" onClick={()=>show('引用')}>{uiText("引用　")}{refs.length}{uiText(" 件")}</button>}
 </section>
 {page&&<Sheet key={page} title={uiText(page)} extra={page==='成果'&&<AssistantEntry modal symbol={uiText("盘点成果")} className="sx-icon sx-spark" target={{kind:'case',object:id,version:item.revision}}
 input="请依据可核资料区分本案已确认的成果、自办与待验收工作，标明缺口，不替我验收或判断目标。">✧</AssistantEntry>} style={['更多','推进状态','拆解任务'].includes(page)?'panel':'side'} close={close}
 {...(page!=='更多'?{back:()=>show(sub?'记录与成果':'更多')}:{})}>
 <div className="sc-pad" data-closed={closed}>
 {page==='更多'&&<>{action('Case 详情')}{!closed&&action('拆解任务')}{action('策略与关联')}{action('记录与成果')}{action('推进状态')}{t.pin}</>}
 {page==='Case 详情'&&<><small>{item.code}{uiText(" · 第 ")}{item.round}{uiText(" 轮 · ")}{uiLabel(status[item.status])}</small><h3>{item.name}</h3>
 <p>{item.background}</p><h4>{uiText("预期")}</h4><p>{item.expectedOutcome}</p><p>{item.owner?.name}　{uiLabel({normal:'普通',high:'高',low:'低'}[item.priority])}</p>
 <button className="text-link" disabled={disabled} onClick={edit}>{closed?uiText('更正记录'):uiText('编辑详情')}</button>
 {['主目标','共同约定','关键节点','全部历史','推进状态','材料'].map(action)}</>}
 {page==='主目标'&&<CaseGoalPanel item={item} navigate={t.go} changed={t.changed}/>}
 {page==='材料'&&<CaseMaterials item={item} query="" onChanged={t.changed}/>}
 {page==='拆解任务'&&!closed&&hub?.data&&<CasePlan compact item={item} actor={a} existing={own.map(x=>x.item)} ready={!hub.loading&&!hub.readError&&!!view} changed={t.changed} form={t.form} navigate={t.go}/>}
 {page==='策略与关联'&&<><button className="text-link" onClick={()=>{group(!grouped);close()}}>{grouped?uiText('取消分组'):uiText('按策略分组')}</button>
 {view&&!failed?<CaseLinks view={view} tools={t}/>:<button onClick={t.changed}>{uiText("策略待核，重读")}</button>}</>}
 {page==='引用'&&refs.map(x=>x.task.state==='ready'?<Option key={x.reference.id} name={x.task.item.name} click={()=>t.go('/tasks/'+x.reference.taskId)}/>:<p key={x.reference.id}>{x.task.state==='forbidden'?uiText('无权查看'):x.task.state==='missing'?uiText('原件缺失'):uiText('暂不可读')}</p>)}
 {page==='记录与成果'&&<>{records.view?.summary&&<p>{records.view.summary.record.content}</p>}
 {!closed&&<>{(['decision','feedback'] as const).map(kind=><Option name={kind==='decision'?uiText('记录决定'):uiText('记录反馈')} key={kind} click={()=>records.open({action:'create',kind})}/>)}</>}
 {['决定与反馈','共同约定','关键节点','成果','全部历史'].map(action)}</>}
 {page==='决定与反馈'&&<CaseRecordSections control={records}/>}
 {(page==='共同约定'||page==='关键节点')&&<CasePlanningSections section={page} control={planning} navigate={t.go}/>}
 {page==='全部历史'&&history}{page==='成果'&&results}
 {page==='推进状态'&&<><p>{uiText("第 ")}{item.round}{uiText(" 轮 · ")}{uiLabel(status[item.status])}</p>
 {closed?<button disabled={disabled||!reason} onClick={()=>lifecycle('reopen')}>{uiText("重新推进")}</button>:<>
 <button className="sx-option" disabled={disabled} onClick={()=>{apply(item.status==='active'?'observing':'active',item.revision);close()}}>{item.status==='active'?uiText('设为待观察'):uiText('恢复推进')}</button>
 <button className="sx-option" disabled={disabled} onClick={()=>{close();lifecycle('close')}}>{uiText("结束 Case")}</button></>}{action('全部历史')}</>}
 </div></Sheet>}
 {records.dialogs}{planning.dialogs}</div>
}
