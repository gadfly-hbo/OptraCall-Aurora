import type {MaterialSnapshot} from '../shared/material-contracts.ts';
export interface ResolvedMaterialSource {
 body:string|null;
 base:Omit<MaterialSnapshot,'reference'|'range'|'body'|'bodySha256'|'sourceBodySha256'>;
 currentVersion:number|null;currentState:string|null;warnings:string[];
}

export interface QualifiedMaterial {preview:import('../shared/material-contracts.ts').MaterialPreview;verify():void}
export interface MaterialWritePort {qualify(workspaceId:string,reference:import('../shared/material-contracts.ts').MaterialRef,range?:import('../shared/material-contracts.ts').MaterialRange,signal?:AbortSignal):Promise<QualifiedMaterial>}
