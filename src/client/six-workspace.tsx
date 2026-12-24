import {useEffect,useState,type ReactNode} from 'react';
import type {ManagementDirectory} from '../shared/management-contracts.ts';
import type {useMailbox} from './mail.tsx';
import type {TaskFormRequest} from './task-forms.tsx';
import {type Theme,saveDevicePreferences} from './device-preferences.ts';
import {Icon,readPreference,savePreference} from './ui.tsx';
import {TaskHome} from './task-home.tsx';
import {SixSettings,defaults,sorts,views,type Display,type Panel} from './six-settings.tsx';
import {Sheet} from './six-layer.tsx';
import './six.css';

type Props={topic:string;setTopic(id:string):void;caseAction:ReactNode;directory:ManagementDirectory;box:ReturnType<typeof useMailbox>;path:string;navigate(path:string):void;theme:Theme;
 setTheme(t:Theme):void;profile():void;history():void;search(q?:string):void;form(r:TaskFormRequest):void;changed():void;children:ReactNode;alerts:ReactNode};
export function SixWorkspace({topic,setTopic,caseAction,directory,box,path,navigate,theme,setTheme,profile,history,search,form,changed,children,alerts}:Props){
 const [menu,show]=useState(false),[panel,open]=useState<Panel>(),[issue,warn]=useState('');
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
 const atHome=path.split('?')[0]==='/'||!!target;
 const context=atHome?topic?'任务':'快记':path.startsWith('/knowledge')?'知识':path.startsWith('/starmap')?'星图':path.startsWith('/cases')?'Case':path.startsWith('/mail')?'协作':'任务';
 function go(target:string){show(false);open(undefined);navigate(target)}
 useEffect(()=>{
  function keys(e:KeyboardEvent){
   if(document.querySelector('dialog[open]'))return;
   if(e.key==='F1'){e.preventDefault();open('help')}
   if(!atHome&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='n'){
    e.preventDefault();navigate('/');
    requestAnimationFrame(()=>document.querySelector<HTMLTextAreaElement>('.sx-quick textarea')?.focus());
   }
   if(!atHome&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();search()}
  }
  document.addEventListener('keydown',keys);return()=>document.removeEventListener('keydown',keys);
 },[path,search]);
 const rail=<aside className="sx-rail">
 <div className="brand"><span className="brand-mark"><span/><i/></span><div><strong>OptraCall <em>Aurora</em></strong><span>持续做出更好的决策</span></div></div>
 <nav aria-label="主要导航">{([['task','任务','/'],['folder','Case','/cases'],['sparkle','星图','/starmap'],['book','知识','/knowledge']] as const).map(([icon,name,url])=>
 <button key={url} aria-current={(url==='/'?atHome||context==='任务'||context==='协作':path.startsWith(url))?'page':undefined} onClick={()=>go(url)}><Icon name={icon} size={18}/>{name}</button>)}</nav>
 <button className="sx-space" aria-label="空间菜单" onClick={()=>{show(false);open('space')}}><Icon name="screen"/><span>{directory.workspace.name}</span>﹀</button>
 </aside>;
 return <div className="six mail-app">
 {rail}
 <main id="main-content" tabIndex={-1} className={atHome?'sx-main-area':'content sx-destination'+(path.startsWith('/mail')?' mail-content':'')}>
 {issue&&<p role="alert">{issue}</p>}{alerts}
 <div className="sx-slot" hidden={!atHome}>
 <TaskHome target={target} directory={directory} box={box} navigate={go} changed={changed} form={form} globalSearch={search} menu={()=>show(true)} prefs={prefs} change={change} helpTopic={setTopic}/>
 </div>
 {!atHome&&<><div className="sx-return"><button className="sx-icon sx-mobile" aria-label="打开导航" onClick={()=>show(true)}><Icon name="menu"/></button>
 <button onClick={()=>go('/')}><Icon name="back"/> 任务</button>{caseAction}
 {(caseList||path.startsWith('/starmap'))&&<button onClick={()=>go('/goals')}>目标管理</button>}<button className="sx-icon" aria-label="搜索工作空间" onClick={()=>search()}><Icon name="search"/></button></div>{children}</>}
 </main>
 {menu&&<Sheet title="导航" style="nav" close={()=>show(false)}>{rail}</Sheet>}
 {panel&&<SixSettings panel={panel} directory={directory} open={open} close={()=>open(undefined)} profile={profile} history={history}
 prefs={prefs} change={display} theme={theme} apply={t=>{setTheme(t);warn(saveDevicePreferences({theme:t})?'':'主题偏好未保存')}} context={context}/>}
 </div>
}
