import type {Catalog,Resource,LocalReport,Access} from './agent-mail-access.ts';
import type {ProjectReceipt} from './agent-mail-development.ts';
export type PendingAccess={request:string;resource:string;label:string;reason:string;until:number;sequence:number;allow?:boolean};
export type Offer={request:string;file:LocalReport;final:boolean;until:number;allow?:boolean};
export type Activity={labels:string[];choice:Access;history:string[];pending?:PendingAccess;offer?:Offer;reports?:LocalReport[];projects?:ProjectReceipt[]};
export type Agent='codex'|'qoder';
export type DeviceFile={name:string;sizeBytes:number;sha256:string;base64:string};
export const agentNames={codex:'Codex',qoder:'Qoder'};
export type DevicePeer={catalog?:Catalog;synced?:boolean;key:string;name:string;short:string;disabled:boolean;receiver:boolean;authorized:Agent[];agents:Agent[];paused:boolean;online:boolean;last:number;issue:string};
export type DeviceView={
 pending?:{renew?:boolean;phrase:string;receiver:boolean;expires:number;invite?:string;confirmed:boolean};
 sources?:(Resource&{changed?:boolean;own?:boolean})[];issue:string;peers:DevicePeer[];
 jobs:{activity?:Activity;key:string;task:string;version:number;files:string[];hours:number;minutes:number;step:number;name:string;title:string;status:string;updated:number;canStop:boolean;received:boolean;detail:string;follow?:{gap:string;note:string;body:string;target:string;names:string[]}}[];
};
