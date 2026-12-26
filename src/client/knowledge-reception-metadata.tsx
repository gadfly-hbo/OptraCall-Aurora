import {uiText,uiLabel} from './language.ts';
import type {KnowledgeSnapshot,KnowledgeDraftSnapshot} from '../shared/knowledge-contracts.ts';
const display=(value:unknown)=>value===null||value===''?'未填写':typeof value==='string'?value:JSON.stringify(value,null,2);
/** Same formal fields as ordinary knowledge; source-only declarations remain visible separately. */
export function ReceptionMetadataComparison({before,after}:{
before:KnowledgeSnapshot;
after:KnowledgeDraftSnapshot
}){
 const fields=[['name','名称'],['category','本地分类'],['summary','摘要'],['owner','本地负责人'],['tags','标签'],['scope','本地适用范围'],['conditions','本地适用条件'],['validFrom','本地开始日期'],['validUntil','本地结束日期'],['source','本地来源说明'],['externalConfirmation','本地记录的外部确认'],['semantics','本地语义说明']] as const;
 return <details className="knowledge-form-section"><summary>{uiText("核对全部本地字段变化")}</summary><p className="muted small">{uiText("外部维护者不会成为本地负责人；默认保留本地负责人。原声明的精度、未知分类与完整元数据在准确来源中保留，未直接映射的字段不猜值。正文的新旧核对见上方。")}</p>{fields.map(([key,label])=><section className={`knowledge-diff-field ${JSON.stringify(before[key])===JSON.stringify(after[key])?'':'is-changed'}`} key={key}><header><strong>{uiLabel(label)}</strong><span>{JSON.stringify(before[key])===JSON.stringify(after[key])?uiText('保持'):uiText('将变化')}</span></header><div className="knowledge-diff-columns"><div><small>{uiText("原本地准确版")}</small><pre>{display(before[key])}</pre></div><div><small>{uiText("本次本地确认字段")}</small><pre>{display(after[key])}</pre></div></div></section>)}<p>{uiText("原版附加原件与来源仍留在原版；本次只保留明确选定的原件及准确包来源，不自动继承旧版提供范围。")}</p></details>;
}
