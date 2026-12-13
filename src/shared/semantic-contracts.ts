export const semanticBases={concepts:'概念',aliases:'别名',entities:'业务实体',tags:'业务标签',name:'名称',scope:'适用范围',conditions:'适用条件',summary:'摘要',source:'所引知识'} as const;
export type SemanticBasis=keyof typeof semanticBases;
export interface SemanticRef {id:string;version:number;fingerprint:string;name:string}
export interface SemanticHit extends SemanticRef {
 basis:SemanticBasis;term:string;excerpt:string;from:SemanticRef|null;
 source:string;scope:string;conditions:string;recordedAt:string;validFrom:string|null;validUntil:string|null;
}
export type SemanticState='missing'|'stale'|'failed'|'busy'|'not_connected'|'limit'|'ready';
export interface SemanticResult {
 contract:'aurora.semantic/1';workspaceId:string;state:SemanticState;version:'0.7.0'|null;
 builtAt:string|null;builtBy:string|null;watermark:string|null;items:SemanticHit[];total:number|null;nextOffset:number|null;
}
