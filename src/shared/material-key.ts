import {canonicalJson} from './canonical-json.ts';import type {MaterialSnapshot} from './material-contracts.ts';
/** Summary contents are identified by their hash, never embedded in a public key. */
export function materialReferenceKey(m:Pick<MaterialSnapshot,'reference'|'range'|'sourceFingerprint'|'sourceBodySha256'|'bodySha256'>){const range=m.range.kind==='excerpt'?m.range:{kind:m.range.kind};return 'material:'+canonicalJson({reference:m.reference,range,sourceFingerprint:m.sourceFingerprint,sourceBodySha256:m.sourceBodySha256,bodySha256:m.bodySha256});}
