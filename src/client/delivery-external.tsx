import {uiText,uiLabel} from './language.ts';
import type {DeliveryBasis,ExternalVerification} from '../shared/delivery-contracts.ts';
import {validExternal} from '../shared/delivery-verification.ts';

export type ExternalDraft=Pick<ExternalVerification,'url'|'revision'|'description'|'evidence'>;
export const emptyProof:ExternalDraft={url:'',revision:'',description:'',evidence:''};
export function externalProof(draft:ExternalDraft,confirmed:boolean){
 const value={...draft,accessible:true,permitted:true};
 return confirmed&&validExternal(value)?value:null;
}
export function ExternalFields({draft,edit,disabled,confirmed,confirm}:{draft:ExternalDraft;edit(d:ExternalDraft):void;disabled:boolean;confirmed:boolean;confirm(b:boolean):void}){
 const github=/^https?:\/\/(?:www\.)?github\.com\//iu.test(draft.url);
 function field(key:keyof ExternalDraft,label:string,max:number,placeholder=''){
  return <label className="field"><span>{uiLabel(label)}</span>
   <input aria-label={uiLabel(label)} maxLength={max} value={draft[key]} placeholder={placeholder} disabled={disabled}
    onChange={e=>{confirm(false);edit({...draft,[key]:e.target.value});}}/></label>;
 }
 return <details className="external-verification">
  <summary>{uiText("核验外部成果")}</summary>
  <div className="stack">
   {field('url','成果地址',2000,'PR、提交或已核实的成果页')}
   {field('revision','核实后的版本',300,github?'完整的 40 位提交 SHA':'准确版本或核验时所见的固定标识')}
   {github&&draft.revision&&!/^[a-f\d]{40}$/iu.test(draft.revision)&&<small>{uiText("请输入完整提交 SHA，不能只填短编号或分支名。")}</small>}
   {field('description','交付说明',2000,'交付范围、运行说明与限制')}
   {field('evidence','核验依据',4000,'实际核对的内容和测试结果')}
   <label><input type="checkbox" checked={confirmed} disabled={disabled} onChange={e=>confirm(e.target.checked)}/>{uiText(" 已核实约定允许外部交付，并可访问这个准确版本")}</label>
   {confirmed&&!externalProof(draft,true)&&<small role="alert">{uiText("请核对版本、说明、依据和地址。地址不能带账号、参数或片段。")}</small>}
   <small>{uiText("只记录本次核验，不自动访问或备份远端内容。")}</small>
  </div>
 </details>;
}
export function ExternalRecord({proof}:{proof:DeliveryBasis['external']}){
 if(!proof)return null;
 return <section className="external-verification">
  <strong>{uiText("已核验外部成果")}</strong>
  <p>{proof.description}</p><p><bdi>{proof.url}</bdi></p>
  <p>{uiText("核验版本　")}<code>{proof.revision}</code></p>
  <p>{uiText("核验依据　")}{proof.evidence}</p>
  <small>{proof.verifiedBy.name} · {new Date(proof.verifiedAt).toLocaleString()}{uiText(" · 远端内容未在本机保存")}</small>
 </section>;
}
