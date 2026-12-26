import {uiText,uiLabel} from './language.ts';
import {useEffect,useRef,useState} from 'react';
import type {MaterialSnapshot} from '../shared/material-contracts.ts';
import type {SemanticResult} from '../shared/semantic-contracts.ts';
import type {KnowledgeSemanticObject,KnowledgeSemanticStatement,KnowledgeSemanticObjectRef} from '../shared/knowledge-delivery-contracts.ts';
import {messages} from './semantic-search.tsx';

type Target={workspaceId:string;id:string;version:number;fingerprint:string};
const types={concept:'概念',entity:'实体',metric:'指标',method:'方法',rule:'规则',field_mapping:'字段映射'};
const kinds={explicit:'明确声明',candidate:'候选关系',inference:'推断关系'};
const endpoint=(r:KnowledgeSemanticObjectRef)=>r.external?
 [r.external.namespace,r.external.item_id,'v'+r.external.item_version,r.object_id].join(' / '):r.id;
function Basis({item}:{item:KnowledgeSemanticObject|KnowledgeSemanticStatement}){
 return <>
  <p>{uiText("来源 ")}{item.source_refs?.map(r=>typeof r==='string'?r:JSON.stringify(r)).join('、')||uiText('未注明')}</p>
  <p>{uiText("条件 ")}{item.conditions?.join('、')||uiText('未注明')}{uiText(" · 有效期 ")}{item.validity?(item.validity.start?.value??uiText('起点未注明'))+uiText(' 至 ')+(item.validity.end?.value??(item.validity.end_open?uiText('开放'):uiText('终点未注明'))):uiText('未注明')}</p>
  <p>{uiText("局限 ")}{item.limitations?.join('、')||uiText('未注明')}</p>
  <details><summary>{uiText("查看原声明字段")}</summary><pre>{JSON.stringify(item,null,2)}</pre></details>
 </>;
}
export function MaterialDeclarations({material:m}:{material:MaterialSnapshot}){
 if(m.reference.kind!=='knowledge'||m.range.kind!=='full'||m.body===null)return null;
 return <KnowledgeDeclarations key={JSON.stringify(m.reference)} {...m.reference}/>;
}
export function KnowledgeDeclarations({workspaceId,id,version,fingerprint}:Target){
 const [reading,setReading]=useState(false),[notice,setNotice]=useState(''),[data,setData]=useState<SemanticResult|null>(null);
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>{active.current?.abort();active.current=null;},[]);
 function cancel(){
  active.current?.abort();active.current=null;setReading(false);setNotice('已取消本次核对。');
 }
 async function check(action:'status'|'rebuild'){
  const c=new AbortController();active.current=c;setReading(true);setData(null);setNotice('');
  try{
   const r=await fetch('/api/knowledge/semantic',{method:'POST',signal:AbortSignal.any([c.signal,AbortSignal.timeout(55000)]),
    headers:{'Content-Type':'application/json','X-Aurora-Request':'1'},body:JSON.stringify({workspaceId,action,target:{id,version,fingerprint}})});
   if(c.signal.aborted)return;
   if(r.status===403||r.status===409){setNotice(r.status===403?messages.forbidden:'当前无法核实原版身份，未切换到最新版本。');return;}
   const x:SemanticResult=await r.json();
   if(c.signal.aborted)return;
   if(!r.ok||x.contract!=='aurora.semantic/1'||x.workspaceId!==workspaceId)throw Error();
   if(x.state!=='ready'&&Object.hasOwn(messages,x.state))setNotice(messages[x.state]);
   else if(x.state!=='ready'||x.version!=='0.7.0'||!x.declaration)throw Error();
   if(x.declaration&&Array.isArray(x.declaration.files)&&Array.isArray(x.declaration.warnings))setData(x);
   else if(x.declaration)throw Error();
  }catch{if(!c.signal.aborted)setNotice(messages.failed);}
  finally{if(active.current===c){active.current=null;setReading(false);}}
 }
 const d=data?.declaration;
 return <section className="knowledge-declared">
  <h4>{uiText("本地声明 · v")}{version}</h4>
  <p className="muted">{uiText("单独核对本地准确版本。声明只读，不执行公式或脚本，不加入交接。")}</p>
  {reading?<><p role="status">{uiText("正在核对本地来源与索引…")}</p><button type="button" className="text-link" onClick={cancel}>{uiText("取消核对")}</button></>:
   <button type="button" className="text-link" onClick={()=>void check('status')}>{uiText("核对本版声明")}</button>}
  {notice&&<p role="status">{uiLabel(notice)}</p>}
  {d&&<>
   <p role="status">{d.reason}</p>
   {d.warnings.map((text,i)=><p key={i} className="muted">{text}</p>)}
   {d.state==='pending'&&data.state!=='not_connected'&&<>
    <p>{uiText("重建覆盖本空间可读且未停用的确认版，含归档与历史。")}</p>
    <button type="button" className="btn secondary small" onClick={()=>void check('rebuild')}>{uiText("重建本地语义索引")}</button>
   </>}
   {d.files.map((file,i)=><section key={i}>
    <p className="eyebrow">{uiText("声明 ")}{i+1} · {file.schema_version} · {file.objects?.length??0}{uiText(" 个对象 · ")}{file.statements?.length??0}{uiText(" 条关系")}</p>
    {file.objects?.map(o=><article key={o.id}>
     <h4>{o.name}</h4><p>{uiLabel(types[o.type])} · {o.id}{o.aliases?.length?uiText(' · 别名 ')+o.aliases.join('、'):''}</p>
     {o.definition&&<p>{o.definition}</p>}
     {o.formula_text&&<p>{uiText("公式原文 · ")}{o.formula_text}</p>}
     {o.type==='metric'&&<p>{uiText("单位 ")}{o.unit||uiText('未注明')}{uiText(" · 粒度 ")}{o.grain||uiText('未注明')}{uiText(" · 期间 ")}{o.period||uiText('未注明')}</p>}
     {o.inputs?.length?<p>{uiText("输入 ")}{o.inputs.join('、')}</p>:null}
     {o.preconditions?.length?<p>{uiText("前提 ")}{o.preconditions.join('、')}</p>:null}
     {o.field_pointer&&<p>{o.data_source} · {o.field_pointer}</p>}
     {o.business_meaning&&<p>{o.business_meaning}</p>}
     <Basis item={o}/>
    </article>)}
    {file.statements?.map(s=><article key={s.statement_id}>
     <h4>{uiLabel(kinds[s.assertion_kind])} · {s.statement_id}</h4>
     {d.omitted?.includes(s.statement_id)&&<p>{uiText("仅原声明 · 可选关联未核实，未用于索引")}</p>}
     <p>{endpoint(s.subject)} → {s.predicate} → {endpoint(s.object)}</p><Basis item={s}/>
    </article>)}
   </section>)}
  </>}
 </section>;
}
