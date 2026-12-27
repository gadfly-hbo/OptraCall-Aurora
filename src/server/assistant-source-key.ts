import {createHash} from 'node:crypto';
import {canonical} from '../shared/reliable-request-json.ts';

export const digest=(data:unknown)=>createHash('sha256').update(canonical(data)).digest('hex');
// Keep exact selection identity without putting an entire serialized reference in the tool key.
export function materialSourceKey(m:Pick<import('../shared/material-contracts.ts').MaterialReference,'key'|'reference'>){
 const r=m.reference;
 return 'material:'+(r.kind==='knowledge'?r.id+':'+r.version+':':'')+digest(m.key);
}
