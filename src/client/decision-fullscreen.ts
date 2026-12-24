import {useEffect,useRef,useState} from 'react';
import type {RefObject} from 'react';
type Mode='off'|'requesting'|'native'|'focus';
interface RequestTicket {cancelled:boolean;granted:boolean;transitions:number;laterGesture:boolean;dispose():void}
/** Stable documentElement matches frozen04. A request ticket never owns a later user's fullscreen. */
export function useDecisionFullscreen(container:RefObject<HTMLElement|null>,delegateEscape=false){
 const [mode,setMode]=useState<Mode>('off'),live=useRef(true),current=useRef<Mode>('off'),generation=useRef(0),owned=useRef(false),active=useRef<RequestTicket|null>(null),entry=useRef<HTMLElement|null>(null),scroll=useRef({x:0,y:0,main:0});
 const update=(m:Mode)=>{current.current=m;if(live.current)setMode(m);};
 const restore=()=>{entry.current?.isConnected&&entry.current.focus({preventScroll:true});window.scrollTo(scroll.current.x,scroll.current.y);const main=document.getElementById('main-content');if(main)main.scrollTop=scroll.current.main;};
 const restoreSoon=(token:number)=>requestAnimationFrame(()=>{if(live.current&&current.current==='off'&&generation.current===token)restore();});
 const revoke=()=>{const t=active.current;if(t){t.granted||=owned.current&&document.fullscreenElement===document.documentElement;t.cancelled=true;}};
 const exit=()=>{const token=++generation.current,was=owned.current;revoke();owned.current=false;update('off');if(was&&document.fullscreenElement===document.documentElement)void document.exitFullscreen().then(()=>restoreSoon(token),()=>restoreSoon(token));else restoreSoon(token);};
 const enter=()=>{
  if(current.current!=='off'){exit();return;}if(document.fullscreenElement)return;
  entry.current=document.activeElement instanceof HTMLElement?document.activeElement:null;scroll.current={x:window.scrollX,y:window.scrollY,main:document.getElementById('main-content')?.scrollTop??0};const token=++generation.current;update('requesting');owned.current=true;
  // Keep this observer until the original promise settles, including after route unmount.
  const ticket:RequestTicket={cancelled:false,granted:false,transitions:0,laterGesture:false,dispose:()=>{}};
  const observed=()=>{ticket.transitions++;if(!ticket.cancelled&&document.fullscreenElement===document.documentElement)ticket.granted=true;};
  const gesture=(event:Event)=>{if(!event.isTrusted)return;if(ticket.cancelled){ticket.laterGesture=true;ticket.dispose();}else if(!ticket.granted&&active.current===ticket&&event.target instanceof Node&&!container.current?.contains(event.target)){ticket.cancelled=true;ticket.laterGesture=true;generation.current++;owned.current=false;update('off');ticket.dispose();}};
  document.addEventListener('fullscreenchange',observed);window.addEventListener('pointerdown',gesture,true);window.addEventListener('keydown',gesture,true);
  ticket.dispose=()=>{document.removeEventListener('fullscreenchange',observed);window.removeEventListener('pointerdown',gesture,true);window.removeEventListener('keydown',gesture,true);};active.current=ticket;
  let request:Promise<void>;try{request=document.documentElement.requestFullscreen();}catch{request=Promise.reject(new Error('fullscreen unavailable'));}
  void request.then(()=>{
   if(!live.current||generation.current!==token){
    // A grant already observed and released must never be exited again. Neither may
    // a later gesture/fullscreen round be claimed by this old promise's completion.
    if(!ticket.granted&&!ticket.laterGesture&&ticket.transitions<=1&&document.fullscreenElement===document.documentElement&&current.current==='off')void document.exitFullscreen().catch(()=>{});
    return;
   }
   if(document.fullscreenElement===document.documentElement){ticket.granted=true;update('native');}else {owned.current=false;update('focus');}
  },()=>{if(live.current&&generation.current===token){owned.current=false;update('focus');}}).finally(ticket.dispose);
 };
 useEffect(()=>{
  live.current=true;
  const change=()=>{if(owned.current&&document.fullscreenElement!==document.documentElement&&(current.current==='native'||active.current?.granted)){revoke();owned.current=false;const token=++generation.current;update('off');restoreSoon(token);}};
  const escape=(e:KeyboardEvent)=>{if(!delegateEscape&&e.key==='Escape'&&current.current!=='off'&&(!document.fullscreenElement||owned.current&&document.fullscreenElement===document.documentElement)){e.preventDefault();e.stopImmediatePropagation();exit();}};
  document.addEventListener('fullscreenchange',change);window.addEventListener('keydown',escape,true);
  return()=>{live.current=false;generation.current++;revoke();const was=owned.current;owned.current=false;current.current='off';if(was&&document.fullscreenElement===document.documentElement)void document.exitFullscreen().catch(()=>{});document.removeEventListener('fullscreenchange',change);window.removeEventListener('keydown',escape,true);};
 },[]);
 useEffect(()=>{if(mode==='off')return;const previous=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=previous;};},[mode!=='off']);
 return {mode,toggle:enter,exit};
}
