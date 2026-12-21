import type {Agent} from './devices.ts';
export const outputs=['','result.csv','report.md'] as const;
export type NativeJob={
 key:string;task:string;title:string;version:number;tool:Agent;status:string;events:string[];canStop:boolean;retry:boolean;
 output:string;files:string[];clarification?:string;requirement?:string;delivery?:{id:string;version:number};updated:number;question?:string;stage?:boolean;gap?:string;note?:string;
};
export type NativeView={
 self:string;code:string;peer:string;name:string;role:'sender'|'receiver'|'';enabled:Agent[];paused:Agent[];
 notice:string;jobs:NativeJob[];binding:string;
};
