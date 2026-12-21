import type {Agent} from './devices.ts';
export const outputs=['','result.csv','report.md'] as const;
export type NativeJob={
 key:string;task:string;title:string;version:number;tool:Agent;status:string;events:string[];canStop:boolean;
 output:string;files:string[];updated:number;question?:string;gap?:string;note?:string;
};
export type NativeView={
 self:string;code:string;peer:string;name:string;role:'sender'|'receiver'|'';enabled:Agent[];
 notice:string;jobs:NativeJob[];binding:string;
};
