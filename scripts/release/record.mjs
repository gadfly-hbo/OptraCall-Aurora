import assert from 'node:assert/strict';

// Private, explicit lookup on the trusted desk. Never a selector or installation permission.
export function releaseRecord(db,{line,rc,stage,platform,arch}){
 assert(['preview','stable'].includes(stage),'Missing stage');
 const history=db.history(line);
 const events=history.filter(e=>e.rc===rc);
 const object=events.find(e=>e.kind==='register')?.object;
 assert(object,'Unknown candidate');
 const {source,artifacts,packet}=object;
 const {product,target,commit,tree,lockSha256}=source;
 const artifact=artifacts.find(a=>a.identity.platform===platform && a.identity.arch===arch);
 assert(artifact,'Unsupported platform');
 const plan=events.find(e=>e.kind==='intent' && e.plan.stage===stage)?.plan;
 const stopped=events.find(e=>e.kind==='withdraw'||e.kind==='reject');
 const check=plan?db.readback({line,rc,stage,channel:plan.channel,audience:plan.audience}):null;
 // Do not combine inventory or delivery evidence with a stale decision.
 assert.equal(db.history(line).length,history.length,'Revision changed');
 const status=stopped?.kind==='withdraw'?'withdrawn':stopped?'rejected':check?.state??'candidate';
 return {product,target,rc,stage,platform,arch,commit,tree,lockSha256,revision:history.length,
  form:artifact.form,artifact:artifact.sha256,buildId:artifact.identity.buildId,
  compatibility:packet.private.report.compatibility,limitations:packet.private.report.limitations,
  channel:plan?.channel??null,audience:plan?.audience??null,status,
  accepted:events.some(e=>e.kind==='accept'),recommended:!stopped && check?.recommended===true,
  reason:stopped?.decision.reason??(status==='verified'?null:plan?status:'no delivery'),
  replacement:stopped?.decision.replacement??null,check};
}
