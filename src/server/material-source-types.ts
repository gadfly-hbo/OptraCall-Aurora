import type {MaterialSnapshot} from '../shared/material-contracts.ts';
export interface ResolvedMaterialSource {
 body:string;
 base:Omit<MaterialSnapshot,'reference'|'range'|'body'|'bodySha256'|'sourceBodySha256'>;
 currentVersion:number|null;currentState:string|null;warnings:string[];
}
