import {uiText,uiLabel} from './language.ts';
import {GoalFacts} from './six-goal-facts.tsx';
import {useEffect,useLayoutEffect,useMemo,useRef,useState,type RefObject,type ComponentProps} from 'react';
import {decisionDestination,decisionKey,type DecisionMap,type DecisionNode} from '../shared/decision-map-contracts.ts';
import type {ManagementDirectory} from '../shared/management-contracts.ts';
import type {GoalDetail} from '../shared/goal-management-contracts.ts';
import type {CaseStrategyView} from '../shared/case-strategy-contracts.ts';
import type {FormRequest} from './forms.tsx';
import type {TaskFormRequest} from './task-forms.tsx';
import {materialTaskPreparation} from './material-preparation.ts';
import {GoalManagementForm} from './goal-management-form.tsx';
import {GoalDefinitionEditor} from './goal-definition-editor.tsx';
import {GoalRecords} from './goal-records.tsx';
import type {GoalDefinition} from '../shared/goal-contracts.ts';
import {createGoalManagementClient,goalDefinition} from './goal-management-api.ts';
import {createCaseStrategyClient} from './case-strategy-api.ts';
import {createTaskClient} from './task-api.ts';
import {CaseGoalPanel,GoalsPage} from './goals.tsx';
import {StrategyForm} from './case-strategies.tsx';
import {AssistantEntry} from './assistant.tsx';
import {readDecisionMap} from './decision-map-api.ts';
import {createManagementClient,ManagementClientError} from './management-api.ts';
import {columns,geometry,names,project} from './six-star-projection.ts';
import {Icon} from './ui.tsx';
import {Option,Sheet} from './six-layer.tsx';

type Actions={caseForm(r:FormRequest):void;form(r:TaskFormRequest):void;go(p:string):void;refresh:number;changed():void};
type Shelf=Actions&{w:string;close():void};
export function GoalShelf({w,close,go,refresh,form,caseForm,start}:Shelf&{start:string}){
 const [path,move]=useState(start);
 return <Sheet title={uiText("所有目标")} close={close}><div className="sc-pad sc-goals"><GoalsPage compact workspaceId={w} form={form} caseForm={caseForm}
 path={path} revision={refresh} navigate={p=>p.startsWith('/goals')?move(p):go(p)}/></div></Sheet>
}
export type Camera={scope:string;q:string;zoom:number;list:boolean;kind:string;x:number;y:number};
type Props=Actions&{container:RefObject<HTMLDialogElement|null>;mode:string;toggle():void;close():void;initial:string;camera:Map<string,Camera>;directory:ManagementDirectory};
function label(n:DecisionNode){return n.title+(n.version?' · V'+n.version:'')}
const blank={scope:'',q:'',zoom:1,list:false,kind:'',x:0,y:0};
export function Star(props:Props){
 const {container,mode,toggle,initial,camera,directory,close,changed,refresh,caseForm,form}=props;
 const w=directory.workspace.id,scroller=useRef<HTMLDivElement>(null);
 const [view,set]=useState(()=>camera.get(initial)??{...blank,scope:initial,zoom:window.innerWidth<1000?0.84:1}),[page,show]=useState(''),[key,pick]=useState('');
 const [data,load]=useState<DecisionMap>(),[error,warn]=useState('');
 const {scope,q,zoom,list,kind}=view;
 const typeFilter=useRef<HTMLSelectElement>(null),switcher=useRef<HTMLButtonElement>(null);
 function retry(){switcher.current?.focus();changed()}
 function change(patch:Partial<Camera>){set(old=>({...old,...patch}))}
 useLayoutEffect(()=>{
  const el=container.current!,before=document.activeElement;
  el.showModal();el.querySelector('button')?.focus({preventScroll:true});
  return ()=>{el.close();if(before instanceof HTMLElement&&before.isConnected)before.focus({preventScroll:true})}
 },[]);
 useEffect(()=>{camera.set(initial,view)},[initial,view]);
 useEffect(()=>{
  const c=new AbortController();warn('');
  void readDecisionMap(w,c.signal).then(m=>{if(!c.signal.aborted)load(m.state==='unavailable'?{...m,nodes:[],edges:[]}:m)},e=>{
   if(!c.signal.aborted){load(undefined);warn(e instanceof ManagementClientError&&e.code==='FORBIDDEN'?'无权查看星图':'星图读取失败')}
  });
  return ()=>c.abort();
 },[w,refresh]);
 const slice=useMemo(()=>data?project(data,scope,q):{nodes:[],edges:[]},[data,scope,q]);
 // Narrow the rows, not the visible relationships of each matching object.
 const context=useMemo(()=>list&&q&&data?project(data,scope,''):slice,[list,q,data,scope,slice]);
 const {nodes,edges}=slice,rows=list&&kind?nodes.filter(n=>n.kind===kind):nodes;
 const layout=useMemo(()=>geometry(slice),[slice]);
 useLayoutEffect(()=>{
  if(!data||!scroller.current)return;
  scroller.current.scrollTo(view.x,view.y)
 },[data,scope,list,kind,q,zoom]);
 const cases=data?.nodes.filter(n=>n.kind==='case')??[],node=nodes.find(n=>n.key===key);
 const neighbors=useMemo(()=>{
  const items=new Map(context.nodes.map(x=>[x.key,x]));
  const result=new Map<string,string[]>();
  for(const e of context.edges)for(const [id,other] of [[e.from,e.to],[e.to,e.from]] as const){
   const entries=result.get(id)??[];
   entries.push((e.kind==='reference'?'引用 · ':'')+label(items.get(other)!));result.set(id,entries);
  }
  return result;
 },[context]);
 const related=new Set([key]);
 for(const e of edges)if(e.from===key||e.to===key){related.add(e.from);related.add(e.to)}
 function select(n:DecisionNode){pick(n.key);show('')}
 const dismiss=()=>show('');
 const origin=directory.cases.find(c=>c.id===scope);
 const missing=scope&&!cases.some(c=>c.objectId===scope);
 return <dialog aria-label={uiText("星图")} ref={container} className="sc-map" data-mode={mode} onCancel={e=>{
  if(e.target!==e.currentTarget)return;e.preventDefault();if(q)change({q:''});else close()
 }}>
 <header><button className="sx-icon" aria-label={uiText("退出星图")} onClick={close}><Icon name="back"/></button><strong>{uiText("星图")}</strong>
 <select aria-label={uiText("星图范围")} value={scope} onChange={e=>change({scope:e.target.value,q:'',x:0,y:0})}>
 <option value="">{uiText("全局")}</option>{missing&&<option value={scope}>{uiText("本案待核")}</option>}{cases.map(c=><option key={c.key} value={c.objectId}>{c.title}</option>)}</select>
 <label><Icon name="search"/><input aria-label={uiText("搜索星图")} type="search" placeholder={uiText("搜索")} value={q} onChange={e=>change({q:e.target.value,x:0,y:0})}/></label>
 <button ref={switcher} className="sx-icon" aria-label={list?uiText('关系图'):uiText('关系列表')} onClick={()=>change({list:!list,kind:'',x:0,y:0})}><Icon name="menu"/></button>
 <button className="sx-icon" aria-label={mode==='native'?uiText('退出原生全屏'):uiText('原生全屏')} onClick={toggle}>⛶</button>
 <button className="sx-icon" aria-label={uiText("星图新建")} onClick={()=>show('新建')}>＋</button></header>
 {(error||data?.state==='unavailable'||missing&&data)&&<p role="alert">{uiLabel(error)||uiText('当前范围暂不可读')}　<button onClick={retry}>{uiText("重试")}</button></p>}
 {data?.state==='partial'&&<p role="status">{[...new Set(data.issues.map(i=>({missing:'原件缺失',forbidden:'无权查看',unavailable:'暂不可读'})[i.state]))].join(' · ')}　<button onClick={retry}>{uiText("重试")}</button></p>}
 <div className="sc-canvas" ref={scroller} onScroll={e=>change({x:e.currentTarget.scrollLeft,y:e.currentTarget.scrollTop})}>
 {!data&&!error&&<p role="status">{uiText("正在读取…")}</p>}
 {!list&&data&&data.state!=='unavailable'&&!missing&&!nodes.length&&<p>{q?uiText('未找到匹配项'):uiText('暂无关系')}</p>}
 {list?<div className="sc-relations">
 {data&&data.state!=='unavailable'&&!missing&&<>
 <div className="sc-types"><select ref={typeFilter} aria-label={uiText("类型")} value={kind} onChange={e=>change({kind:e.target.value,x:0,y:0})}>
 <option value="">{uiText("全部类型")}</option>{columns.map(k=><option key={k} value={k}>{uiText(names[k])}</option>)}</select>
 <small role="status">{rows.length}{uiText(" 项")}</small></div>
 {!rows.length&&<p>{q||kind?<>{uiText("未找到匹配项　")}<button className="text-link" onClick={()=>{
  change({kind:'',q:'',x:0,y:0});typeFilter.current?.focus()
 }}>{uiText("清除筛选")}</button></>:uiText('暂无关系')}</p>}
 </>}
 {rows.map(n=><button key={n.key} onClick={()=>select(n)}>
 <strong>{label(n)}</strong>
 <small>{uiText(names[n.kind])} · {neighbors.get(n.key)?.join('、')||(n.independent?uiText('独立'):uiText('暂无可见关联'))}</small></button>)}</div>:
 <div className="sc-paper" style={{width:layout.width,zoom}}>
 <div className="sc-labels">{columns.map(k=><span key={k} data-kind={k}>{uiText(names[k])}　{nodes.filter(n=>n.kind===k).length}</span>)}</div>
 <div className="sc-graph" style={{height:layout.height,marginTop:"max(22px, calc((100dvh - 212px - "+layout.height+"px) / 2))"}}>
 <svg width={layout.width} height={layout.height} aria-hidden="true">{layout.lines.map(l=><path key={l.key} d={l.d} strokeDasharray={l.kind==='reference'?'5 5':undefined} className={l.from===key||l.to===key?'selected':''}/>)}</svg>
 {nodes.map(n=>{
  const pt=layout.positions.get(n.key)!;
  return <button className="sc-node" key={n.key} data-kind={n.kind} aria-label={n.title} aria-description={n.version?'V'+n.version:undefined} title={label(n)}
   style={{left:pt.x,top:pt.y,opacity:node&&!related.has(n.key)?0.34:1}} aria-pressed={!!node&&related.has(n.key)} onClick={()=>select(n)}>
   <i>{({goal:'◎',case:'▱',strategy:'⚐',task:'○'})[n.kind]}</i><strong>{n.title}</strong>
   {n.kind!=='task'&&<small>{n.version?'V'+n.version+' · ':''}{n.kind==='case'?uiLabel(({closed:'已结束',active:'推进中',observing:'待观察'} as Record<string,string>)[n.status??'']):n.code}</small>}</button>
 })}</div></div>}
 </div>
 {!list&&<footer><span>{uiText("── 主责与归属　┄┄ 引用")}</span>
 <button aria-label={uiText("缩小")} disabled={zoom<=.4} onClick={()=>change({zoom:zoom-.15})}>−</button>
 <button aria-label={uiText("复位镜头")} onClick={()=>change({zoom:1,x:0,y:0})}>{Math.round(zoom*100)}%</button>
 <button aria-label={uiText("放大")} disabled={zoom>=1.9} onClick={()=>change({zoom:zoom+.15})}>＋</button></footer>}
 {page==='新建'&&<Sheet style="panel" title={uiText("新建")} close={dismiss}>
 <Option name={uiText("新建目标")} click={()=>show('目标')}/><Option name={uiText("新建 Case")} click={()=>{dismiss();caseForm({kind:'case',mode:'create'})}}/>
 {origin&&origin.status!=='closed'&&<Option name={uiText("添加策略")} click={()=>show('策略')}/>}
 {(!scope||origin&&origin.status!=='closed')&&<Option name={uiText("新建任务")} click={()=>{dismiss();form({mode:'create',...(scope?{caseId:scope}:{})})}}/>}</Sheet>}
 {page==='目标'&&<GoalDefinitionEditor w={w} base={null} currentRevision={0} close={dismiss} saved={g=>{dismiss();changed();change({scope:'',q:'',kind:''});pick(decisionKey('goal',g.id,g.version))}}/>}
 {page==='策略'&&origin&&<StrategyForm request={{item:origin,kind:'create'}} changed={changed} close={dismiss}/>}
 {node&&data&&<NodeSheet key={node.key} node={node} data={data} {...props} w={w} choose={n=>{change({q:'',kind:'',...(scope&&!project(data,scope,'').nodes.some(x=>x.key===n.key)?{scope:''}:{})});pick(n.key)}} close={()=>pick('')}/>}
 </dialog>
}

type NodeProps=Shelf&{data:DecisionMap;node:DecisionNode;choose(n:DecisionNode):void;directory:ManagementDirectory};
function NodeSheet({w,data,node:n,choose,go,close,caseForm,form,refresh,changed,directory}:NodeProps){
 const [page,show]=useState(''),[goal,read]=useState<GoalDetail>(),[view,load]=useState<CaseStrategyView>();
 const [request,edit]=useState<ComponentProps<typeof StrategyForm>['request']>(),[error,warn]=useState('');
 const c=n.kind==='case'?n.objectId:n.caseId;
 const [versions,history]=useState<GoalDefinition[]>([]);
 const [link,select]=useState(''),[filter,search]=useState('');
 useEffect(()=>{
  const a=new AbortController();
  warn('');read(undefined);load(undefined);
  const fail=()=>{if(!a.signal.aborted)warn('原件暂不可读，请重试。')};
  if(n.kind==='goal')void createGoalManagementClient().detail(w,n.objectId,n.version!,a.signal).then(x=>{if(!a.signal.aborted)read(x)},fail);
  if(c)void createCaseStrategyClient().view(w,c,a.signal).then(x=>{if(!a.signal.aborted)load(x)},fail);
  return ()=>a.abort();
 },[n.key,c,w,refresh]);
 useEffect(()=>{
  if(page!=='历史'||n.kind!=='goal')return;
  const a=new AbortController();history([]);
  void createManagementClient().request('/api/goals/'+n.objectId,(v):v is GoalDefinition[]=>Array.isArray(v)&&v.length>0&&
    v.every(g=>goalDefinition(g)&&g.workspaceId===w&&g.id===n.objectId),undefined,a.signal).then(v=>{if(!a.signal.aborted)history(v)},()=>{
     if(!a.signal.aborted)warn('历史读取失败，请重试。')
    });
  return ()=>a.abort();
 },[page,w,n.objectId,refresh]);
 const links=new Map(data.edges.filter(e=>e.from===n.key||e.to===n.key).map(e=>[e.from===n.key?e.to:e.from,e.kind]));
 const related=data.nodes.filter(x=>links.has(x.key));
 const item=view?.item,strategy=view?.strategies.find(s=>s.id===n.objectId),g=goal?.definition;
 const active=item&&item.status!=='closed',current=goal&&goal.item.tracking==='active'&&goal.item.currentVersion===g?.version;
 const destination=decisionDestination(n);
 function startLink(x:DecisionNode){
  if(!view||!strategy||strategy.version!==n.version)return;
  if(x.caseId===c){
   const task=view.tasks.find(t=>t.item.id===x.objectId);
   if(task)edit({kind:'assign',task:task.item,options:view.strategies,item:view.item,strategy});
  }else if(x.independent){
   const id=view.item.id;
   void createTaskClient().detail(w,x.objectId).then(task=>{
    if(task.item.caseId){warn('任务已有关联，请刷新核对。');return}
    form({mode:'associate',task,caseId:id,strategyId:strategy.id});
   },()=>warn('原任务不可读。'));
  }
 }
 const dismiss=()=>show('');
 const target=directory.cases.find(x=>x.id===link);
 return <Sheet title={n.title} close={close} extra={n.kind==='goal'?
 <AssistantEntry symbol={uiText("讨论目标")} className="sx-icon sx-spark" target={{kind:'goal',object:n.objectId,version:n.version!}}>✧</AssistantEntry>:
 strategy?<AssistantEntry symbol={uiText("讨论策略")} className="sx-icon sx-spark" target={{kind:'case',object:strategy.caseId,part:'strategy',version:strategy.version,record:strategy.id}}>✧</AssistantEntry>:null}>
 <div className="sc-pad"><small>{uiText(names[n.kind])} · {n.code} {n.version?' · V'+n.version:''}</small>
 {error&&<p role="alert">{uiLabel(error)} <button onClick={changed}>{uiText("刷新")}</button></p>}
 {goal&&g&&<><p>{g.purpose}</p><blockquote>{g.criterion}</blockquote><p>{g.scope} · {g.period}</p>
 <GoalFacts detail={goal} version={g.version}/>
 <div className="sc-actions">
 {current&&<button onClick={()=>show('修订')}>{uiText("修订目标")}</button>}
 {goal.item.tracking==='active'&&<><button onClick={()=>show('实绩')}>{uiText("记实绩")}</button><button onClick={()=>show('判断')}>{uiText("本人判断")}</button></>}
 <button onClick={()=>show('历史')}>{uiText("历史")}</button>
 <button onClick={()=>form(materialTaskPreparation({kind:'goal_definition',workspaceId:w,goalId:g.id,version:g.version},'围绕：'+g.name))}>{uiText("引用本版准备任务")}</button></div>
 <h3>{uiText("关联 Case")}</h3>
 {current&&<div className="sc-actions"><button onClick={()=>show('关联 Case')}>{uiText("关联 Case")}</button>
 <button onClick={()=>caseForm({kind:'case',mode:'create',goalOrigin:{goalId:g.id,version:g.version}})}>{uiText("新建关联 Case")}</button></div>}
 {page==='修订'&&<GoalDefinitionEditor w={w} base={g} currentRevision={goal.item.revision} close={dismiss} saved={next=>{dismiss();changed();choose({...n,key:decisionKey('goal',g.id,next.version),version:next.version})}}/>}
 {(page==='实绩'||page==='判断')&&<GoalManagementForm detail={goal} request={{kind:page==='判断'?'judgement':'observation',action:'record'}} onClose={dismiss} saved={()=>{dismiss();changed()}}/>}
 {page==='历史'&&<Sheet title={uiText("目标历史")} close={dismiss}>{versions.length?<GoalRecords detail={goal} versions={versions} changed={changed} navigate={go} recordId={null} prepareTask={form}/>:<p role="status">{uiLabel(error)||uiText("正在读取…")}</p>}</Sheet>}
 {page==='关联 Case'&&<Sheet title={uiText("关联 Case")} close={()=>{select('');dismiss()}}>
 {target?<><h3>{target.name}</h3><CaseGoalPanel key={target.id} item={target} navigate={go} changed={()=>{changed();select('');dismiss()}}/></>:
 directory.cases.filter(x=>x.status!=='closed').map(x=><Option key={x.id} name={x.name} click={()=>select(x.id)}/>)}</Sheet>}
 </>}
 {item&&n.kind==='case'&&<><p>{item.background}</p><p>{item.expectedOutcome}</p>
 {active&&<div className="sc-actions"><button onClick={()=>show('主目标')}>{uiText("主目标")}</button><button onClick={()=>edit({kind:'create',item})}>{uiText("添加策略")}</button>
 <button onClick={()=>form({mode:'create',caseId:item.id})}>{uiText("新建任务")}</button></div>}
 {page==='主目标'&&<Sheet title={uiText("主目标")} close={dismiss}><CaseGoalPanel item={item} navigate={go} changed={()=>{changed();dismiss()}}/></Sheet>}</>}
 {strategy&&item&&<>{strategy.version===n.version?<p>{strategy.body}</p>:<p role="alert">{uiText("策略版本已变化。")}<button onClick={changed}>{uiText("刷新")}</button></p>}
 {active&&strategy.version===n.version&&strategy.state==='active'&&<div className="sc-actions">
 <button onClick={()=>edit({kind:'edit',item,strategy})}>{uiText("修订策略")}</button><button onClick={()=>show('关联任务')}>{uiText("关联任务")}</button>
 <button onClick={()=>form({mode:'create',caseId:item.id,strategyId:strategy.id})}>{uiText("新建任务")}</button></div>}
 {page==='关联任务'&&<Sheet title={uiText("关联任务")} close={dismiss}>
 <div className="sc-search"><input aria-label={uiText("筛选任务")} placeholder={uiText("搜索任务")} value={filter} onChange={e=>search(e.target.value)}/></div>
 {data.nodes.filter(x=>x.kind==='task'&&(x.caseId===c||x.independent)&&x.strategyKey!==n.key&&x.title.includes(filter)).map(x=>
 <Option key={x.key} name={x.title} value={x.independent?uiText('首次归入本案'):uiText('本案')} click={()=>startLink(x)}/>)}</Sheet>}
 </>}
 {n.kind==='task'&&view&&active&&item&&<button className="text-link" onClick={()=>{
  const task=view.tasks.find(t=>t.item.id===n.objectId);if(!task)return;
  const s=view.strategies.find(x=>x.id===task.strategyId);
  edit({kind:'assign',item,task:task.item,options:view.strategies,strategy:s});
 }}>{uiText("调整策略")}</button>}
 {destination&&<Option name={uiText("打开原件")} click={()=>go(destination)}/>}
 {related.map(x=><Option key={x.key} name={label(x)} value={links.get(x.key)==='reference'?uiText('引用'):uiText(names[x.kind])} click={()=>choose(x)}/>)}
 {request&&<StrategyForm request={request} close={()=>edit(undefined)} changed={()=>{changed();dismiss()}}/>}
 </div></Sheet>
}
