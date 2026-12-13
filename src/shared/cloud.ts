export interface CloudIdentity {account:string;space:string;grant:string}
export interface CloudRoute extends CloudIdentity {key:string;address:string}
export type CloudState='saved'|'verified'|'denied'|'unavailable'|'credential'|'mismatch'|'disconnected';
export interface CloudRequest {
 workspaceId:string;actorId:string;operationId:string;expectedRevision:number;
 action:'save'|'verify'|'disconnect';target:string;name?:string;previous?:string;
}
export interface CloudReceipt {
 contract:'aurora.cloud-receipt/1';workspaceId:string;actorId:string;operationId:string;revision:number;
 name:string;route:CloudRoute;state:CloudState;recordedAt:string;
}
export interface CloudView {
 contract:'aurora.cloud-view/1';workspaceId:string;actorId:string;
 current:CloudReceipt|null;verifiedNow:boolean;routes:CloudRoute[];
}
export function identifier(value:unknown):value is string{
 return typeof value==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/u.test(value);
}
export function isIdentity(x:unknown):x is CloudIdentity{
 if(!x||typeof x!=='object')return false;
 const a=x as Partial<CloudIdentity>;
 return identifier(a.account)&&identifier(a.space)&&identifier(a.grant);
}
