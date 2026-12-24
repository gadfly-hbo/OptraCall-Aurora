import type {Outcome} from './knowledge-contracts.ts';
export const outcomeKey=(o:Outcome)=>[o.kind,o.taskId,o.record,o.version].join(':');
export interface KnowledgeImpact {
 id:string;current:number;restricted:boolean;scope:string;
 alerts:{kind:'重大纠错'|'停用'|'禁止外发'|'来源受限';version:number}[];
 references:{task:string;name:string;version:number;brief:number;current:boolean;range:string}[];
 drafts?:{task:string;name:string;version:number;range:string}[];
 handoffs:{task:string;name:string;version:number;sequence:number;sent:boolean;provided:boolean}[];
 usage:{work:string;at:string;version:number;purpose:string;kind:'辅助使用'|'本机检索'}[];
}
