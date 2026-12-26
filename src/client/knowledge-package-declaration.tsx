import {uiText} from './language.ts';
import type {KnowledgeSourceOrigin} from '../shared/knowledge-source-contracts.ts';
/** Confirmed metadata remains readable even if the original source later loses qualification. */
export function KnowledgePackageDeclaration({origin}:{
origin:Extract<KnowledgeSourceOrigin,{
kind:'package'
}>
}){
const s=origin.declaration.snapshot,v=s.applicability?.validity,time=(t:{
value:string;
precision:'date'|'instant'
}|undefined)=>t?`${t.value}（${t.precision==='date'?'日期精度':'时刻精度'}）`:'未声明';
return <section className="knowledge-package-declaration"><p className="muted small">{uiText("以下为此确认版保留的原来源与接收关系。知识可独立修订；外部声明未核真，不自动成为企业制度或本地负责人。")}</p><dl className="knowledge-metadata"><div><dt>{uiText("原接收关系")}</dt><dd>{origin.relation==='original'?uiText('保原正文与声明'):origin.relation==='adapted'?uiText('已明确适配'):uiText('已明确另建派生')}</dd></div><div><dt>{uiText("原分类")}</dt><dd>{s.category??uiText('未声明')}{uiText("（本地分类投影不替代原值）")}</dd></div><div><dt>{uiText("外部版标签")}</dt><dd>{s.version_label??uiText('未声明')}</dd></div><div><dt>{uiText("正文范围")}</dt><dd>{s.body.coverage==='full'?uiText('外部声明完整正文'):s.body.coverage==='excerpt'?uiText('节选'):uiText('摘要')} · {s.language??uiText('语言未声明')}</dd></div><div><dt>{uiText("外部维护者")}</dt><dd>{s.maintainer?.name??s.maintainer?.id??uiText('未声明')}{s.maintainer?.contact?` · ${s.maintainer.contact}`:''}</dd></div><div><dt>{uiText("外部确认")}</dt><dd>{s.external_confirmation?.by??uiText('未声明')} · {time(s.external_confirmation?.at)}{s.external_confirmation?.basis?` · ${s.external_confirmation.basis}`:''}</dd></div><div><dt>{uiText("声明有效期")}</dt><dd>{time(v?.start)}{uiText(" 至 ")}{v?.end_open?uiText('明确开放结束'):time(v?.end)}</dd></div></dl>{s.applicability?.scope&&<p>{uiText("原适用范围：")}{s.applicability.scope}</p>}{s.applicability?.conditions?.length?<div><strong>{uiText("原条件")}</strong><ul>{s.applicability.conditions.map((c,i)=><li key={i}>{c}</li>)}</ul></div>:null}{s.limitations?.length?<div><strong>{uiText("原局限")}</strong><ul>{s.limitations.map((c,i)=><li key={i}>{c}</li>)}</ul></div>:null}<details><summary>{uiText("完整原声明、来源位置与许可")}</summary><pre>{JSON.stringify(origin.declaration,null,2)}</pre><p>{uiText("语义及验证材料按所选范围保留；公式、IR、脚本均未执行，接收时未启用语义引擎。")}</p></details></section>;
}
