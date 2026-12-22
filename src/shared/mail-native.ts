import type {Agent} from './devices.ts';
export const outputs=['','result.csv','report.md'] as const;
export type NativeJob={
 delegated?:boolean;binding:string;peer:string;name:string;key:string;task:string;title:string;version:number;tool:Agent|'delegate';status:string;events:string[];canStop:boolean;retry:boolean;
 output:string;files:string[];clarification?:string;requirement?:string;delivery?:{id:string;version:number};updated:number;question?:string;stage?:boolean;gap?:string;note?:string;
};
export type NativePeer={
 delegated?:boolean;choice?:Agent;supportsOpen?:boolean;binding:string;role:'sender'|'receiver';name:string;peer:string;held:boolean;ready:boolean;
 paused:Agent[];enabled:Agent[];pending:string[];revision:string;
};
export type NativeView={
 local?:{revision:string;enabled:Agent[];states:Record<Agent,string>};
 peers:NativePeer[];
 self:string;code:string;peer:string;name:string;role:'sender'|'receiver'|'';enabled:Agent[];paused:Agent[];
 notice:string;jobs:NativeJob[];binding:string;
};
