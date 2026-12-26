import {uiText,uiLabel} from './language.ts';
import {useEffect,useRef,useState} from 'react';
import type {Contact} from '../shared/dispatch-accounts.ts';
import {createManagementClient,managementValidation as v} from './management-api.ts';
import {Dialog,Icon} from './ui.tsx';

const api=createManagementClient(),path='/api/dispatch/contacts';
const blank:Contact={key:'',rev:0,name:'',email:'',note:'',enabled:true};
function contact(x:unknown):x is Contact{
 return v.record(x)&&v.id(x.key)&&v.integer(x.rev)&&v.str(x.name)&&v.str(x.email)&&v.str(x.note)&&typeof x.enabled==='boolean';
}
export function useContacts(){
 const [items,set]=useState<Contact[]>(),[error,fail]=useState(false),[epoch,change]=useState(0);
 useEffect(()=>{
  const c=new AbortController();
  void api.request(path,(x):x is {items:Contact[]}=>v.record(x)&&Array.isArray(x.items)&&x.items.every(contact),undefined,c.signal)
   .then(result=>{if(!c.signal.aborted){set(result.items);fail(false);}},()=>{if(!c.signal.aborted)fail(true);});
  return ()=>c.abort();
 },[epoch]);
 return {items,error,refresh:()=>change(n=>n+1)};
}
export function ContactDialog({workspace,initial=blank,onClose,onSaved}:{workspace:string;initial?:Contact;onClose():void;onSaved(value:Contact):void}){
 const [value,edit]=useState(initial),[busy,working]=useState(false),[error,fail]=useState('');
 const sending=useRef(false);
 async function save(next:Contact){
  if(sending.current)return;
  sending.current=true;working(true);fail('');
  try{
   const result=await api.request(path,(x):x is {value:Contact}|{problem:string}=>v.record(x)&&(contact(x.value)||v.str(x.problem)),
    {workspaceId:workspace,operationId:crypto.randomUUID(),value:next});
   if('value' in result){onSaved(result.value);return;}
   fail(({SELF:'不能使用本人的发件地址。',CONTACT_EXISTS:'邮箱已存在，请选择或恢复原联系人。',REVISION_CONFLICT:'联系人已变化，请重新打开。'} as Record<string,string>)[result.problem]??'请核对姓名和单个完整邮箱地址。');
  }catch{fail('未能核对保存结果，请重新读取联系人。');}
  finally{sending.current=false;working(false);}
 }
 return <Dialog className="dispatch-sheet" title={initial.key?uiText('编辑联系人'):uiText('新建联系人')} busy={busy} isolateCancel onClose={onClose}>
  <div className="dialog-body packet-body">
   <label className="packet-line"><span>{uiText("姓名")}</span><input autoComplete="off" maxLength={80} disabled={busy} value={value.name} onChange={e=>edit({...value,name:e.target.value})}/></label>
   <label className="packet-line"><span>{uiText("邮箱地址")}</span><input type="email" autoComplete="off" disabled={busy} value={value.email} onChange={e=>edit({...value,email:e.target.value})}/></label>
   <label className="packet-line"><span>{uiText("备注（选填）")}</span><input maxLength={500} disabled={busy} value={value.note} onChange={e=>edit({...value,note:e.target.value})}/></label>
   {error&&<p role="alert" className="callout warning">{uiLabel(error)}</p>}
  </div>
  <footer className="dialog-footer">{initial.key?<button className="text-link" disabled={busy} onClick={()=>void save({...initial,enabled:!initial.enabled})}>{initial.enabled?uiText('停用'):uiText('恢复使用')}</button>:<button className="text-link" disabled={busy} onClick={onClose}>{uiText("取消")}</button>}
   <button className="btn primary" disabled={busy||!value.name.trim()||!value.email.trim()} onClick={()=>void save(value)}>{uiText("保存")}</button></footer>
 </Dialog>;
}
export function Contacts({workspace}:{workspace:string}){
 const {items,error,refresh}=useContacts();
 const [edit,set]=useState<Contact>();
 return <section className="ol-card"><header><h2>{uiText("联系人")}</h2><button className="text-link" disabled={!items||error} onClick={()=>set(blank)}>{uiText("＋ 新建联系人")}</button></header>
  <div>{error?<p role="alert">{uiText("联系人暂不可读。")}<button className="text-link" onClick={refresh}>{uiText("重试")}</button></p>:!items?<p role="status">{uiText("正在读取本机联系人…")}</p>:
   items.length?items.map(c=><button key={c.key} className="account-row" onClick={()=>set(c)}><Icon name="person"/><span>{c.name}{!c.enabled&&uiText(' · 已停用')}<small>{c.email}</small></span>›</button>):<p className="small muted">{uiText("暂无联系人")}</p>}</div>
  {edit&&<ContactDialog workspace={workspace} initial={edit} onClose={()=>set(undefined)} onSaved={()=>{set(undefined);refresh();}}/>}
 </section>;
}
