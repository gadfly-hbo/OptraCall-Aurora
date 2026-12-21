import {developmentConflict,type Project,type Development,type ProjectReceipt} from './agent-mail-development.ts';
export type WebSource='mdn'|'wiki'|'web';
export type ResourceType=WebSource|'file'|'folder'|'output'|'dataset'|'privateData'|'guest'|'project';
export type Resource={count?:number;project?:Project;id:string;label:string;kind:ResourceType;enabled:boolean;revision:string};
export type Catalog={serial:number;at:number;resources:Resource[];tools:('codex'|'qoder')[]};
export type Compute={engine:'python'|'node'|'shell';local:boolean;visibility:'model'|'local'|'aggregate'};
export type Access={development?:Development;compute?:Compute;mode:'research'|'custom'|'analysis'|'development';serial:number;resources:string[];query:string;share:boolean;confirmed:true};
export type Extra={title?:string;tool?:string;share?:boolean;sequence:number;job:string;notice:string;request:string;resource:string;reason:string;until:number;serial:number};
export type LocalReport={id:string;at:string;name:string;sha:string;size:number;stage:boolean;source?:string;releasable?:boolean};
export type ProjectUpdate={job?:string;id:string;proof:string;phase:ProjectReceipt['phase'];message:string;at:number};
export type AccessView={updates?:ProjectUpdate[];projects?:ProjectReceipt[];releases?:FileRelease[];reports?:LocalReport[];ready:boolean;requested:boolean;catalog:Catalog;pending:Extra[];message:string;history:string[]};
export const kinds={project:'私有工程仓 · Python',mdn:'MDN 公开搜索',wiki:'英文维基百科搜索',web:'指定公开网页',file:'只读文本',folder:'只读目录',output:'新建成果目录',dataset:'本地明细 · 可核准固定汇总',privateData:'本地明细 · 禁止汇总外发',guest:'隔离终端 · Alpine 3.25.1'};
export function available(c:Catalog,choice:Access){
 return c.resources.filter(r=>r.enabled&&choice.resources.includes(r.id));
}
export function conflict(c:Catalog,f:Access,tool:string){
 if(!c.tools.some(x=>x===tool))return '接单端未启用此工具，请核对后同步目录。';
 if(f.serial!==c.serial||!c.at||Date.now()-c.at>86400000||c.at>Date.now()+30000)return '目录已变化或超过 24 小时，请重新同步并选择。';
 const selected=available(c,f),has=(...k:ResourceType[])=>selected.some(r=>k.includes(r.kind));
 if(!selected.length||selected.length!==f.resources.length)return '请选择当前可用的资源。';
 if(f.mode==='development'||f.mode==='custom'&&f.development){
  const p=selected.find(x=>x.kind==='project')?.project;
  if(!p||!f.development||f.query||f.compute||selected.length!==2||!has('guest'))return '请选择一个工程仓和一个隔离终端。';
  return developmentConflict(p,f.development);
 }
 if(f.development||has('project'))return '工程仓须单独授权。';
 if(f.mode==='analysis'||f.mode==='custom'&&f.compute){
  const p=f.compute;
  if(!p?.local||!['python','node','shell'].includes(p.engine))return '请选择隔离终端并确认允许本地计算。';
  if(f.query||selected.length!==3||!has('guest')||!has('output'))return '请选择一份输入、一个隔离终端和一个成果目录。计算时不能检索。';
  if(p.visibility==='model'?!has('file','folder'):p.visibility==='aggregate'?!has('dataset'):p.visibility!=='local'||!has('dataset','privateData'))
   return '输入与模型可见范围不符，请核对登记的资料用途。';
  if(p.visibility!=='aggregate'&&f.share)return '脚本成果须在 Mini 逐件核对并申请放行。';
  return '';
 }
 if(f.compute||has('guest','dataset','privateData'))return '此类资源须明确授权隔离计算。';
 if(f.mode==='research'&&!has('wiki','mdn','web'))return '请选择已登记的公开来源。';
 if(has('wiki','mdn','web')&&has('file','folder'))return '请分单处理公开检索和本地原文，避免交叉外传。';
 if(has('mdn','wiki')?!/^[^\p{C}]{1,100}$/u.test(f.query.trim()):!!f.query)return '请核对唯一公开查询词，未选搜索服务时请留空。';
 return '';
}

export type Retained={job:string;head:string;notice:string;tool:'codex'|'qoder'};
export type FileOffer=Retained&{parent:string;final:boolean;request:string;until:number;sha:string;size:number;type:string;audience:string;sequence:number};
export type FileRelease={offer:FileOffer;report?:string;state:'preview'|'requesting'|'pending'|'declined'|'approving'|'allowed'|'sending'|'sent';receipt?:string;approved?:boolean};
