import {uiText,uiLabel,inEnglish} from './language.ts';
import {TaskVisible,useLinkChanges} from './link-changes.ts';
import {LanguageButton} from './language-button.tsx';
import {GoalDialog,OpenGoal,type FocusGoal} from './five-goals.tsx';
import {TaskCalendar} from './task-calendar.tsx';
import {QuickNote} from './quick-note.tsx';
import './five.css';
import {Discussion} from './gsa-discussion.tsx';
import {begin,discussionPath} from './gsa-api.ts';
import './gsa.css';
import {generation} from './workspace-generation.ts';
import {KnowledgeActions,type Picked} from './six-knowledge.tsx';
import {CaseTools} from './six-cases.tsx';
import {Star,GoalShelf,type Camera} from './six-star.tsx';
import type {FormRequest} from './forms.tsx';
import {useDecisionFullscreen} from './decision-fullscreen.ts';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import type {ManagementDirectory} from '../shared/management-contracts.ts';
import type {useMailbox} from './mail.tsx';
import type {TaskFormRequest} from './task-forms.tsx';
import {type Theme,saveDevicePreferences} from './device-preferences.ts';
import {Icon,readPreference,savePreference} from './ui.tsx';
import {TaskHome} from './task-home.tsx';
import {SixSettings,defaults,sorts,views,type Display,type Panel} from './six-settings.tsx';
import {Sheet} from './six-layer.tsx';
import './six.css';

type Props={caseForm(r:FormRequest&{stay?:boolean}):void;refresh:number;topic:string;setTopic(id:string):void;caseAction:ReactNode;directory:ManagementDirectory;box:ReturnType<typeof useMailbox>;path:string;navigate(path:string):void;theme:Theme;
 setTheme(t:Theme):void;history():void;search(q?:string):void;form(r:TaskFormRequest&{stay?:boolean}):void;changed():void;children:ReactNode;alerts:ReactNode};
export function SixWorkspace({caseForm,refresh,topic,setTopic,caseAction,directory,box,path,navigate,theme,setTheme,history,search,form,changed,children,alerts}:Props){
 const [goal,showGoal]=useState<FocusGoal>();
 const [pending,pick]=useState<Picked>();
 const [menu,show]=useState(false),[panel,open]=useState<Panel|undefined>(()=>generation&&location.search==='?restored=1'?'backup':undefined),[issue,warn]=useState('');
 const key='aurora.display.'+directory.workspace.id+'.'+directory.actor.id;
 const [prefs,update]=useState(()=>readPreference(key,defaults,(v):v is Display=>{
  const d=v as Display;return !!d&&views.includes(d.view)&&sorts.includes(d.sort)&&['卡片','列表'].includes(d.cases)
 }));
 function change(patch:Partial<Display>){
  const next={...prefs,...patch};update(next);
  warn(savePreference(key,next)?'':'显示偏好未保存');
 }
 const caseList=path.split('?')[0]==='/cases';
 const params=new URLSearchParams(path.split('?')[1]);
 const layout=params.get('view');
 useEffect(()=>{
  if(caseList&&(layout==='cards'||layout==='list')){
   const cases=layout==='cards'?'卡片':'列表';
   if(prefs.cases!==cases)change({cases})
  }
 },[path]);
 function display(patch:Partial<Display>){
  change(patch);
  if(patch.cases&&caseList){
   params.set('view',patch.cases==='卡片'?'cards':'list');navigate('/cases?'+params);
  }
 }
 const target=/^\/tasks\/([a-f0-9-]{36})$/u.exec(path)?.[1]??'';
 const root=path.split('?')[0]==='/';
 const landing=root&&!params.has('view')&&!params.has('restored');
 const calendar=root&&layout==='calendar';
 const discussion=root&&layout==='discussion';
 const atHome=root&&!landing&&!calendar&&!discussion||!!target;
 const first=useRef(''),attempt=useRef<{text:string;operation:string}|undefined>(undefined);
 const locationKey=useRef(path);locationKey.current=path;
 async function discuss(text:string){
  if(attempt.current?.text!==text)attempt.current={text,operation:crypto.randomUUID()};
  const id=await begin(text,null,attempt.current.operation);
  attempt.current=undefined;
  if(locationKey.current!==path)return;
  first.current=id;
  go(discussionPath(id));
 }
 // The task rail has its own local directory, independent of the open detail.
 useLinkChanges(atHome||calendar,kind=>{if(kind==='work'||kind==='ready')box.retry()});
 // A Case can change while the task rail is inactive, even on the same tab.
 useEffect(()=>{if(calendar)box.retry()},[calendar]);
 const context=atHome?topic?'任务':'快记':path.startsWith('/knowledge')?'知识':path.startsWith('/starmap')?'星图':path.startsWith('/cases')?'Case':path.startsWith('/mail')?'协作':'任务';
 const [goals,shelf]=useState(''),positions=useRef(new Map<string,number>()),focus=useRef(''),rows=useRef(new Map<string,string>()),origin=useRef('');
 const [map,start]=useState<{id:string;temporary:boolean;source:string}|null>(null);
 const camera=useRef(new Map<string,Camera>()),container=useRef<HTMLDialogElement>(null);
 const screen=useDecisionFullscreen(container,true);
 const remembered=useRef(readPreference(key+'.map',false,(x):x is boolean=>typeof x==='boolean'));
 function remember(value:boolean){remembered.current=value;savePreference(key+'.map',value)}
 function launch(id='',temporary=false,source=path){
  if(id||temporary)camera.current.delete(id);
  start({id,temporary,source});if(!id&&!temporary)remember(true);
  if(screen.mode==='off')screen.toggle();
 }
 function leave(){
  if(!map)return;
  if(!map.temporary&&!map.id)remember(false);
  start(null);screen.exit();
 }
 function go(next:string){
  show(false);open(undefined);shelf('');showGoal(undefined);
  if(next.startsWith('/cases/')){
   if(path.startsWith('/cases?by='))rows.current.set('returnGroup',path);
   else if(!path.startsWith('/cases/'))rows.current.delete('returnGroup')
  }
  if(map){screen.exit();start(null)}
  if(next==='/cases'&&remembered.current&&!map&&!path.startsWith('/cases'))launch('',false,next);
  if(!next.startsWith('/tasks/'))origin.current='';
  else if(!target)origin.current=path.startsWith('/cases')||calendar?path:'';
  navigate(next==='/'?'/?view=tasks':next);
 }
 const compactCase=caseList||/^\/cases\/[a-f0-9-]{36}$/u.test(path);
 useEffect(()=>{if(map&&map.source!==path){start(null);screen.exit()}},[path]);

 useEffect(()=>{
  function keys(e:KeyboardEvent){
   if(document.querySelector('dialog[open]')||e.isComposing||e.keyCode===229)return;
   if(e.shiftKey&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!e.repeat&&e.key.toLowerCase()==='g'&&!(e.target instanceof HTMLElement&&
     (e.target.isContentEditable||e.target.closest('input,textarea,select,[role=textbox]')))){
    e.preventDefault();launch(compactCase&&!caseList?path.slice(7):'',true);return;
   }
   if(e.key==='F1'){e.preventDefault();open('help')}
   if(!atHome&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='n'){
    e.preventDefault();navigate('/?view=tasks');
    requestAnimationFrame(()=>document.querySelector<HTMLTextAreaElement>('.sx-quick textarea')?.focus());
   }
   if(!atHome&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();search()}
  }
  document.addEventListener('keydown',keys);return()=>document.removeEventListener('keydown',keys);
 },[path,search,map]);
 const selection=useRef<(()=>void)|null>(null);
 function retainEditor(){
  const el=document.activeElement;
  if(!(el instanceof HTMLTextAreaElement||el instanceof HTMLInputElement)||el.selectionStart===null)return;
  const {selectionStart,selectionEnd,selectionDirection,scrollTop,scrollLeft,value}=el;
  selection.current=()=>{
   if(!el.isConnected||el.value!==value)return;
   el.focus({preventScroll:true});el.setSelectionRange(selectionStart,selectionEnd,selectionDirection??'none');
   el.scrollTop=scrollTop;el.scrollLeft=scrollLeft;
  }
 }
 useEffect(()=>{
  if(!panel&&!menu&&selection.current){
   const restore=selection.current;selection.current=null;restore()
  }
 },[panel,menu]);
 const rail=<aside className="sx-rail">
 <div className="brand"><span className="brand-mark"><span/><i/></span><div><strong>OptraCall <em>Aurora</em></strong><span>{uiText("持续做出更好的决策")}</span></div></div>
 <nav aria-label={uiText("主要导航")}>{([['home','首页','/'],['task','任务','/?view=tasks'],['calendar','日历','/?view=calendar'],['folder','Case','/cases'],['book','知识','/knowledge']] as const).map(([icon,name,url])=>
 <button key={url} aria-current={(map?url==='/cases':url==='/'?landing:icon==='calendar'?calendar:icon==='task'?atHome||context==='协作':path.startsWith(url)||icon==='folder'&&(discussion||path.startsWith('/goals')))?'page':undefined} onClick={()=>{if(icon==='home'){show(false);navigate('/')}else go(url)}}><Icon name={icon} size={18}/>{inEnglish()?({home:'Home',task:'Tasks',calendar:'Calendar',folder:'Cases',book:'Knowledge'})[icon]:name}</button>)}</nav>
 <div className="sx-footer"><button className="sx-space" onPointerDown={retainEditor} aria-label={uiText("空间菜单")} onClick={()=>{show(false);open('space')}}><Icon name="screen"/><span>{directory.workspace.name}</span></button><LanguageButton/></div>
 </aside>;
 useEffect(()=>{if(pending&&target!==pending.task)pick(undefined)},[target]);
 return <KnowledgeActions.Provider value={{pending,pick,cloud:()=>open('cloud'),menu:()=>show(true)}}><div className="six mail-app" onPointerDownCapture={e=>{if((e.target as Element).closest('button.sx-mobile'))retainEditor()}}>
 {rail}
 <main id="main-content" tabIndex={-1} className={root||atHome||compactCase||context==='知识'?'sx-main-area':'content sx-destination'+(path.startsWith('/mail')?' mail-content':'')}>
 {issue&&<p role="alert">{uiLabel(issue)}</p>}{alerts}
 {calendar&&<TaskCalendar directory={directory} path={path} focus={focus} positions={positions.current} mail={box.data} failed={box.failed} retry={box.retry} go={go} menu={()=>show(true)} changed={changed}/>}
 {landing&&<QuickNote empty={false} landing={{task:()=>form({mode:'create'}),discuss,menu:()=>show(true),refresh,goal:value=>{go('/cases?by=goal');showGoal(value)}}} directory={directory} navigate={go} changed={changed}/>}
 <div className="sx-slot" hidden={!atHome}>
 <TaskVisible.Provider value={atHome}><TaskHome activeView={atHome&&!target?layout:null} fromCalendar={origin.current.startsWith('/?view=calendar')} target={target} directory={directory} box={box} navigate={next=>go(next==='/'&&target&&origin.current?origin.current:next)} changed={changed} form={form} globalSearch={search} menu={()=>show(true)} prefs={prefs} change={change} helpTopic={setTopic}/></TaskVisible.Provider>
 </div>
 <OpenGoal.Provider value={showGoal}><CaseTools.Provider value={{directory,refresh,pin:caseAction,go,form,star:launch,menu:()=>show(true),goals:(path='/goals')=>shelf(path),changed,layout:prefs.cases,change:cases=>change({cases}),position:positions.current,rows:rows.current}}>
 {discussion&&<Discussion key={path} draftId={params.get('draft')??''} caseId={params.get('case')??''} first={first} directory={directory} menu={()=>show(true)} go={go} home={()=>navigate('/')} changed={changed}/>}
 {compactCase&&children}
 {goals&&<GoalShelf start={goals} w={directory.workspace.id} caseForm={caseForm} form={form} close={()=>shelf('')} go={go} refresh={refresh} changed={changed}/>}
 {map&&<Star container={container} mode={screen.mode} toggle={screen.toggle} close={leave} initial={map.id} camera={camera.current} directory={directory} caseForm={r=>caseForm({...r,stay:true})} form={r=>form({...r,stay:true})} go={go} refresh={refresh} changed={changed}/>}
 {context==='知识'?children:!root&&!atHome&&!compactCase&&<><div className="sx-return"><button className="sx-icon sx-mobile" aria-label={uiText("打开导航")} onClick={()=>show(true)}><Icon name="menu"/></button>
 <button onClick={()=>go('/')}><Icon name="back"/>{uiText(" 任务")}</button>{caseAction}
 {(caseList||path.startsWith('/starmap'))&&<button onClick={()=>go('/goals')}>{uiText("目标管理")}</button>}<button className="sx-icon" aria-label={uiText("搜索工作空间")} onClick={()=>search()}><Icon name="search"/></button></div>{children}</>}
 {goal&&<GoalDialog key={'key' in goal?goal.key:goal.id+':'+goal.version} value={goal} close={()=>{showGoal(undefined);changed()}}/>}
 </CaseTools.Provider></OpenGoal.Provider>
 </main>
 {menu&&<Sheet title={uiText("导航")} style="nav" close={()=>show(false)}>{rail}</Sheet>}
 {panel&&<SixSettings caseId={compactCase&&!caseList?path.slice(7):''} task={target} panel={panel} directory={directory} open={open} close={()=>open(undefined)} changed={changed} history={history}
 prefs={prefs} change={display} theme={theme} apply={t=>{setTheme(t);warn(saveDevicePreferences({theme:t})?'':'主题偏好未保存')}} context={context}/>}
 </div></KnowledgeActions.Provider>
}
