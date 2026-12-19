export type WebSource='mdn'|'wiki'|'web';
export type ResourceType=WebSource|'file'|'folder'|'output';
export type Resource={id:string;label:string;kind:ResourceType;enabled:boolean;revision:string};
export type Catalog={serial:number;at:number;resources:Resource[];tools:('codex'|'qoder')[]};
export type Access={mode:'research'|'custom';serial:number;resources:string[];query:string;share:boolean;confirmed:true};
export type Extra={title?:string;tool?:string;share?:boolean;sequence:number;job:string;notice:string;request:string;resource:string;reason:string;until:number;serial:number};
export type LocalReport={id:string;at:string;name:string;sha:string;size:number;stage:boolean};
export type AccessView={reports?:LocalReport[];ready:boolean;requested:boolean;catalog:Catalog;pending:Extra[];message:string;history:string[]};
export const kinds={mdn:'MDN 公开搜索',wiki:'英文维基百科搜索',web:'指定公开网页',file:'只读文本',folder:'只读目录',output:'新建成果目录'};
export function available(c:Catalog,choice:Access){
 return c.resources.filter(r=>r.enabled&&choice.resources.includes(r.id));
}
export function conflict(c:Catalog,f:Access,tool:string){
 if(!c.tools.some(x=>x===tool))return '接单端未启用此工具，请核对后同步目录。';
 if(f.serial!==c.serial||!c.at||Date.now()-c.at>86400000||c.at>Date.now()+30000)return '目录已变化或超过 24 小时，请重新同步并选择。';
 const selected=available(c,f),has=(...k:ResourceType[])=>selected.some(r=>k.includes(r.kind));
 if(!selected.length||selected.length!==f.resources.length)return '请选择当前可用的资源。';
 if(f.mode==='research'&&!has('wiki','mdn','web'))return '请选择已登记的公开来源。';
 if(has('wiki','mdn','web')&&has('file','folder'))return '请分单处理公开检索和本地原文，避免交叉外传。';
 if(has('mdn','wiki')?!/^[^\p{C}]{1,100}$/u.test(f.query.trim()):!!f.query)return '请核对唯一公开查询词，未选搜索服务时请留空。';
 return '';
}
