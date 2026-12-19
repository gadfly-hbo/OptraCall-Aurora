export type Agent='codex'|'qoder';
export type DeviceFile={name:string;sizeBytes:number;sha256:string;base64:string};
export const agentNames={codex:'Codex',qoder:'Qoder'};
export type DevicePeer={key:string;name:string;short:string;path:string;disabled:boolean;receiver:boolean;authorized:Agent[];agents:Agent[];paused:boolean;online:boolean;last:number;issue:string};
export type DeviceView={
 networkAllowed:boolean;networks:string[];network:string;candidates:string[];
 pending?:{renew?:boolean;label?:string;phrase:string;receiver:boolean;expires:number;invite?:string;confirmed:boolean};
 issue:string;peers:DevicePeer[];
 jobs:{key:string;task:string;version:number;files:string[];hours:number;minutes:number;step:number;name:string;title:string;status:string;updated:number;canStop:boolean;received:boolean;detail:string;follow?:{gap:string;note:string;body:string;target:string;names:string[]}}[];
};
