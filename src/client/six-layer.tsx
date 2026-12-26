import {uiText} from './language.ts';
import {useLayoutEffect,useRef} from 'react';
import type {ReactNode} from 'react';
import {Icon} from './ui.tsx';

export function Sheet({title,back,close,children,style='side',extra}:{title:string;back?:(()=>void)|undefined;close():void;children:ReactNode;style?:'side'|'panel'|'popup'|'workspace'|'nav'|'search';extra?:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null);
 useLayoutEffect(()=>{
  const current=ref.current!,before=document.activeElement;
  current.showModal();
  (current.querySelector<HTMLElement>('[data-focus]')??current).focus({preventScroll:true});
  return ()=>{current.close();if(before instanceof HTMLElement&&before.isConnected)before.focus({preventScroll:true})};
 },[]);
 return <dialog aria-label={title} ref={ref} className={'six-layer '+style}
  onCancel={e=>{if(e.target===e.currentTarget){e.preventDefault();close()}}}
  onClick={e=>{if(e.target!==e.currentTarget)return;const r=e.currentTarget.getBoundingClientRect();
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}}>
  {!['nav','popup','workspace','search'].includes(style)&&<header>{back&&<button aria-label={uiText("上一级")} className="sx-icon" onClick={back}><Icon name="back"/></button>}
  <h2>{title}</h2>{extra}<button className="sx-icon" aria-label={uiText("关闭")} onClick={close}><Icon name="close"/></button></header>}
  {children}
 </dialog>
}

export function Option({name,value,click,selected,disabled}:{disabled?:boolean;name:string;value?:ReactNode;click():void;selected?:boolean}){
 return <button className="sx-option" type="button" disabled={disabled} onClick={click}><span>{name}</span>{value&&<small>{value}</small>}{selected===undefined?<span aria-hidden="true">›</span>:selected?<Icon name="check"/>:null}</button>
}
export function Spark({name,click,disabled=false}:{name:string;click():void;disabled?:boolean}){
 return <button type="button" title={name} aria-label={name} disabled={disabled} className="sx-icon sx-spark" onClick={click}>✧</button>
}
