import {Icon} from './ui.tsx';

export type DispatchTab='email'|'agent'|'more';

export function DispatchTabs({active,choose,disabled,agentDisabled=false}:{
 active:DispatchTab;choose(tab:DispatchTab):void;disabled:boolean;agentDisabled?:boolean;
}){
 return <div className="op-tabs dispatch-tabs" role="group" aria-label="外发方式">
  {([['email','mail','发给邮箱'],['agent','sparkle','交给 Agent'],['more','menu','更多方式']] as const).map(([key,icon,label])=>
   <button type="button" key={key} aria-pressed={active===key} disabled={disabled||key==='agent'&&agentDisabled}
    onClick={()=>{if(active!==key)choose(key);}}><Icon name={icon}/>{label}</button>)}
 </div>;
}
