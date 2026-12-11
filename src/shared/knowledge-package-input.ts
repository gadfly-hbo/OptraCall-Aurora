import {knowledgeObject as record,knowledgeId as uuid,knowledgeInteger as integer,parseKnowledgeSourceRef,KnowledgeInputError} from './knowledge-input.ts';
import {KNOWLEDGE_DELIVERY_LIMITS as limits} from './knowledge-delivery-contracts.ts';
import type {PackagePreflightInput,PackageMaterialInput,PackageSource} from './knowledge-package-contracts.ts';
const bad=():never=>{throw new KnowledgeInputError();};
function keys(value:unknown,allowed:string[]):asserts value is Record<string,unknown>{if(!record(value)||Object.keys(value).length!==allowed.length||Object.keys(value).some(k=>!allowed.includes(k)))bad();}
function name(x:unknown):asserts x is string{if(typeof x!=='string'||!x.trim()||x.length>255||/[/\\\u0000-\u001f\u007f\uD800-\uDFFF]/u.test(x)||x==='.'||x==='..')bad();}
const digest=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/u.test(x);
export function parsePackageSource(x:unknown):PackageSource{
 if(!record(x))return bad();
 if(x.kind==='zip'){keys(x,['kind','name','sizeBytes','sha256']);name(x.name);if(!x.name.toLowerCase().endsWith('.zip')||!integer(x.sizeBytes)||x.sizeBytes>limits.zipBytes||!digest(x.sha256))bad();}
 else if(x.kind==='directory'){keys(x,['kind','name','files']);name(x.name);if(!Array.isArray(x.files)||!x.files.length||x.files.length>limits.files+1)bad();let total=0;for(const raw of x.files as unknown[]){keys(raw,['path','sizeBytes','sha256']);if(typeof raw.path!=='string'||!raw.path||raw.path.length>1000||/[\uD800-\uDFFF]/u.test(raw.path)||!integer(raw.sizeBytes)||raw.sizeBytes>(raw.path==='manifest.json'?limits.manifestBytes:limits.fileBytes)||!digest(raw.sha256))bad();total+=raw.sizeBytes as number;}if(total>limits.expandedBytes)bad();}
 else if(x.kind==='delivery'){keys(x,['kind','reference']);const r=parseKnowledgeSourceRef(x.reference);if(r.kind!=='delivery')bad();}
 else bad();return structuredClone(x) as unknown as PackageSource;
}
export function parsePackagePreflight(x:unknown):PackagePreflightInput{keys(x,['workspaceId','source']);if(!uuid(x.workspaceId))bad();return {workspaceId:x.workspaceId as string,source:parsePackageSource(x.source)};}
export function parsePackageMaterialInput(x:unknown):PackageMaterialInput{keys(x,['workspaceId','source','operationId','intent','inspectionDigest','selectedPaths']);const p=parsePackagePreflight({workspaceId:x.workspaceId,source:x.source});if(!uuid(x.operationId)||x.intent!=='save_materials'||!digest(x.inspectionDigest)||!Array.isArray(x.selectedPaths)||!x.selectedPaths.length||x.selectedPaths.length>limits.files+1||x.selectedPaths.some(p=>typeof p!=='string'||!p||p.length>1000||/[\uD800-\uDFFF]/u.test(p))||new Set(x.selectedPaths).size!==x.selectedPaths.length)bad();return {...p,operationId:x.operationId as string,intent:'save_materials',inspectionDigest:x.inspectionDigest as string,selectedPaths:[...x.selectedPaths as string[]]};}

export function parsePackageKnowledgeDraft(value:unknown):import('./knowledge-package-contracts.ts').PackageKnowledgeDraftInput{keys(value,['workspaceId','source','index']);if(!integer(value.index)||value.index>=2000)throw new KnowledgeInputError();return {...parsePackagePreflight({workspaceId:value.workspaceId,source:value.source}),index:value.index as number};}
