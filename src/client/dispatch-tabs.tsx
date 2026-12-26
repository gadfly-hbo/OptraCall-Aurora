import {uiText,uiLabel} from './language.ts';
import {Icon} from './ui.tsx';

export type DispatchTab='email'|'manual';
export function DispatchTabs({active,choose,disabled}:{
 active:DispatchTab;choose(tab:DispatchTab):void;disabled:boolean;
}){
 return <div className="op-tabs dispatch-tabs" role="group" aria-label={uiText("外发方式")}>
  {([['email','mail','邮件外发'],['manual','copy','人工交接']] as const).map(([key,icon,label])=>
   <button type="button" key={key} aria-pressed={active===key} disabled={disabled}
    onClick={()=>{if(active!==key)choose(key);}}><Icon name={icon}/>{uiLabel(label)}</button>)}
 </div>;
}
