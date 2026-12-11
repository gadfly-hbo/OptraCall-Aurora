/** Additive20→21: accepted external declarations are source snapshots, never another knowledge store. */
export const KNOWLEDGE_RECEPTION_SCHEMA=`
CREATE TABLE knowledge_reception_intents (
 operation_id TEXT PRIMARY KEY CHECK(length(operation_id)=36),workspace_id TEXT NOT NULL REFERENCES workspaces(id),
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,request_digest TEXT NOT NULL CHECK(length(request_digest)=64),
 input_json TEXT NOT NULL CHECK(json_valid(input_json)),
 receipt_id TEXT NOT NULL UNIQUE CHECK(length(receipt_id)=36),started_at TEXT NOT NULL,UNIQUE(workspace_id,operation_id)
) STRICT;
CREATE TABLE knowledge_package_sources (
 id TEXT PRIMARY KEY CHECK(length(id)=36),workspace_id TEXT NOT NULL,actor_id TEXT NOT NULL,
 material_operation_id TEXT NOT NULL,item_index INTEGER NOT NULL CHECK(item_index>=0),body_content_id TEXT NOT NULL,
 snapshot_json TEXT NOT NULL CHECK(json_valid(snapshot_json)),UNIQUE(workspace_id,id),
 FOREIGN KEY(workspace_id,material_operation_id) REFERENCES knowledge_package_intents(workspace_id,operation_id),
 FOREIGN KEY(workspace_id,body_content_id) REFERENCES stored_contents(workspace_id,id)
) STRICT;
CREATE TABLE knowledge_version_package_sources (
 workspace_id TEXT NOT NULL,knowledge_id TEXT NOT NULL,version INTEGER NOT NULL,
 ordinal INTEGER NOT NULL CHECK(ordinal BETWEEN 0 AND 63),source_id TEXT NOT NULL,
 snapshot_json TEXT NOT NULL CHECK(json_valid(snapshot_json)),PRIMARY KEY(workspace_id,knowledge_id,version,ordinal),
 FOREIGN KEY(workspace_id,knowledge_id,version) REFERENCES knowledge_versions(workspace_id,knowledge_id,version),
 FOREIGN KEY(workspace_id,source_id) REFERENCES knowledge_package_sources(workspace_id,id)
) STRICT;
CREATE TABLE knowledge_reception_steps (
 operation_id TEXT PRIMARY KEY CHECK(length(operation_id)=36),workspace_id TEXT NOT NULL,actor_id TEXT NOT NULL,
 request_digest TEXT NOT NULL CHECK(length(request_digest)=64),parent_operation_id TEXT NOT NULL,item_index INTEGER NOT NULL CHECK(item_index>=0),
 UNIQUE(workspace_id,parent_operation_id,item_index),
 FOREIGN KEY(workspace_id,parent_operation_id) REFERENCES knowledge_reception_intents(workspace_id,operation_id)
) STRICT;
CREATE TABLE knowledge_reception_writes (
 operation_id TEXT PRIMARY KEY CHECK(length(operation_id)=36),workspace_id TEXT NOT NULL,actor_id TEXT NOT NULL,
 request_digest TEXT NOT NULL CHECK(length(request_digest)=64),parent_operation_id TEXT NOT NULL,item_index INTEGER NOT NULL CHECK(item_index>=0),
 source_id TEXT NOT NULL,relation TEXT NOT NULL CHECK(relation IN ('original','adapted','derived')),scope_json TEXT NOT NULL CHECK(json_valid(scope_json)),input_json TEXT NOT NULL CHECK(json_valid(input_json)),
 FOREIGN KEY(workspace_id,parent_operation_id) REFERENCES knowledge_reception_intents(workspace_id,operation_id),
 FOREIGN KEY(workspace_id,source_id) REFERENCES knowledge_package_sources(workspace_id,id)
) STRICT;
CREATE TABLE knowledge_reception_mappings (
 operation_id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,parent_operation_id TEXT NOT NULL,item_index INTEGER NOT NULL,
 source_id TEXT NOT NULL,knowledge_id TEXT NOT NULL,version INTEGER NOT NULL,fingerprint TEXT NOT NULL CHECK(length(fingerprint)=64),
 relation TEXT NOT NULL,scope_json TEXT NOT NULL CHECK(json_valid(scope_json)),
 FOREIGN KEY(operation_id) REFERENCES root_operations(id),
 FOREIGN KEY(operation_id) REFERENCES knowledge_reception_writes(operation_id),
 FOREIGN KEY(workspace_id,source_id) REFERENCES knowledge_package_sources(workspace_id,id),
 FOREIGN KEY(workspace_id,knowledge_id,version) REFERENCES knowledge_versions(workspace_id,knowledge_id,version)
) STRICT;
CREATE INDEX knowledge_reception_by_actor ON knowledge_reception_intents(workspace_id,actor_id,started_at DESC,operation_id);
CREATE INDEX knowledge_reception_by_source ON knowledge_reception_mappings(workspace_id,source_id,knowledge_id,version);
CREATE TRIGGER knowledge_package_source_scope BEFORE INSERT ON knowledge_package_sources WHEN
 json_extract(NEW.snapshot_json,'$.reference.workspaceId') IS NOT NEW.workspace_id
 OR json_extract(NEW.snapshot_json,'$.reference.id') IS NOT NEW.id
 OR json_extract(NEW.snapshot_json,'$.reference.kind') IS NOT 'package'
 OR json_extract(NEW.snapshot_json,'$.content.id') IS NOT NEW.body_content_id
 OR json_extract(NEW.snapshot_json,'$.origin.kind') IS NOT 'package'
 OR json_extract(NEW.snapshot_json,'$.origin.actor.id') IS NOT NEW.actor_id
 OR json_extract(NEW.snapshot_json,'$.origin.materialOperationId') IS NOT NEW.material_operation_id
 OR json_extract(NEW.snapshot_json,'$.origin.operationId') IS NOT NEW.material_operation_id
 OR json_extract(NEW.snapshot_json,'$.origin.trust') IS NOT 'unverified'
 OR coalesce(json_extract(NEW.snapshot_json,'$.origin.relation'),'') NOT IN ('original','adapted','derived')
 OR json_type(NEW.snapshot_json,'$.origin.actualScope') IS NOT 'array'
 OR NOT EXISTS(SELECT 1 FROM json_each(NEW.snapshot_json,'$.origin.actualScope') WHERE value='body')
 OR json_type(NEW.snapshot_json,'$.reference.version') IS NOT 'integer'
 OR json_extract(NEW.snapshot_json,'$.reference.version')<1
 OR json_extract(NEW.snapshot_json,'$.reference.version') IS NOT json_extract(NEW.snapshot_json,'$.origin.declaration.item_version')
 OR NOT EXISTS(SELECT 1 FROM knowledge_package_intents p WHERE p.operation_id=NEW.material_operation_id AND p.workspace_id=NEW.workspace_id AND p.actor_id=NEW.actor_id
 AND json_extract(NEW.snapshot_json,'$.reference.fingerprint')=json_extract(p.plan_json,'$.inspection.declaration.items['||NEW.item_index||'].fingerprint')
 AND json_extract(NEW.snapshot_json,'$.origin.declaration')=json_extract(p.plan_json,'$.inspection.declaration.items['||NEW.item_index||'].item')
 AND json_extract(NEW.snapshot_json,'$.origin.package.manifestDigest')=json_extract(p.plan_json,'$.inspection.declaration.manifestDigest')
 AND json_extract(NEW.snapshot_json,'$.origin.package.producer_id')=json_extract(p.plan_json,'$.inspection.declaration.header.producer_id')
 AND json_extract(NEW.snapshot_json,'$.origin.package.package_id')=json_extract(p.plan_json,'$.inspection.declaration.header.package_id')
 AND json_extract(NEW.snapshot_json,'$.origin.package.package_version')=json_extract(p.plan_json,'$.inspection.declaration.header.package_version'))
 OR NOT EXISTS(SELECT 1 FROM root_operations o,json_each(o.result_json,'$.materials') m WHERE o.id=NEW.material_operation_id AND o.workspace_id=NEW.workspace_id AND o.actor_id=NEW.actor_id
 AND json_extract(o.result_json,'$.contract')='aurora.knowledge-package-material-receipt/1' AND json_extract(m.value,'$.state')='saved' AND json_extract(m.value,'$.content.id')=NEW.body_content_id
 AND json_extract(m.value,'$.content.sha256')=json_extract(NEW.snapshot_json,'$.origin.declaration.snapshot.body.sha256')
 AND json_extract(m.value,'$.content.sha256')=json_extract(NEW.snapshot_json,'$.textSha256')
 AND json_extract(m.value,'$.content.workspaceId')=NEW.workspace_id)
 OR (json_extract(NEW.snapshot_json,'$.origin.originOperationId') IS NULL AND NOT EXISTS(SELECT 1 FROM knowledge_package_intents p WHERE p.operation_id=NEW.material_operation_id AND json_extract(p.plan_json,'$.origin.id')=json_extract(NEW.snapshot_json,'$.origin.originId')))
 OR (json_extract(NEW.snapshot_json,'$.origin.originOperationId') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM knowledge_package_intents p WHERE p.workspace_id=NEW.workspace_id AND p.actor_id=NEW.actor_id AND p.operation_id=json_extract(NEW.snapshot_json,'$.origin.originOperationId') AND json_extract(p.plan_json,'$.origin.id')=json_extract(NEW.snapshot_json,'$.origin.originId')))
 BEGIN SELECT RAISE(ABORT,'package source scope mismatch');END;
CREATE TRIGGER knowledge_package_version_scope BEFORE INSERT ON knowledge_version_package_sources WHEN
 NOT EXISTS(SELECT 1 FROM knowledge_package_sources s WHERE s.workspace_id=NEW.workspace_id AND s.id=NEW.source_id AND s.snapshot_json=NEW.snapshot_json)
 OR EXISTS(SELECT 1 FROM knowledge_version_sources s WHERE s.workspace_id=NEW.workspace_id AND s.knowledge_id=NEW.knowledge_id AND s.version=NEW.version AND s.ordinal=NEW.ordinal)
 BEGIN SELECT RAISE(ABORT,'package source snapshot mismatch');END;
CREATE TRIGGER knowledge_package_same_version BEFORE INSERT ON knowledge_version_package_sources WHEN EXISTS(
 SELECT 1 FROM knowledge_package_sources candidate JOIN knowledge_package_sources previous
 ON previous.workspace_id=candidate.workspace_id AND json_extract(previous.snapshot_json,'$.origin.originId')=json_extract(candidate.snapshot_json,'$.origin.originId')
 JOIN knowledge_version_package_sources accepted ON accepted.workspace_id=previous.workspace_id AND accepted.source_id=previous.id
 WHERE candidate.id=NEW.source_id AND (
 (json_extract(previous.snapshot_json,'$.origin.package.producer_id')=json_extract(candidate.snapshot_json,'$.origin.package.producer_id') AND json_extract(previous.snapshot_json,'$.origin.package.package_id')=json_extract(candidate.snapshot_json,'$.origin.package.package_id') AND json_extract(previous.snapshot_json,'$.origin.package.package_version')=json_extract(candidate.snapshot_json,'$.origin.package.package_version') AND json_extract(previous.snapshot_json,'$.origin.package.manifestDigest')<>json_extract(candidate.snapshot_json,'$.origin.package.manifestDigest'))
 OR (json_extract(previous.snapshot_json,'$.origin.declaration.namespace')=json_extract(candidate.snapshot_json,'$.origin.declaration.namespace') AND json_extract(previous.snapshot_json,'$.origin.declaration.item_id')=json_extract(candidate.snapshot_json,'$.origin.declaration.item_id') AND json_extract(previous.snapshot_json,'$.reference.version')=json_extract(candidate.snapshot_json,'$.reference.version') AND json_extract(previous.snapshot_json,'$.reference.fingerprint')<>json_extract(candidate.snapshot_json,'$.reference.fingerprint'))))
 BEGIN SELECT RAISE(ABORT,'external same-version conflict');END;
CREATE TRIGGER knowledge_package_material_same_version BEFORE INSERT ON knowledge_version_package_sources WHEN EXISTS(
 SELECT 1 FROM knowledge_package_sources candidate JOIN knowledge_package_intents p ON p.workspace_id=candidate.workspace_id AND p.actor_id=candidate.actor_id
 JOIN root_operations o ON o.id=p.operation_id AND o.workspace_id=p.workspace_id AND o.actor_id=p.actor_id
 WHERE candidate.workspace_id=NEW.workspace_id AND candidate.id=NEW.source_id
 AND json_extract(o.result_json,'$.contract')='aurora.knowledge-package-material-receipt/1'
 AND json_extract(p.plan_json,'$.origin.id')=json_extract(candidate.snapshot_json,'$.origin.originId')
 AND json_extract(p.plan_json,'$.inspection.declaration.header.producer_id')=json_extract(candidate.snapshot_json,'$.origin.package.producer_id')
 AND json_extract(p.plan_json,'$.inspection.declaration.header.package_id')=json_extract(candidate.snapshot_json,'$.origin.package.package_id')
 AND json_extract(p.plan_json,'$.inspection.declaration.header.package_version')=json_extract(candidate.snapshot_json,'$.origin.package.package_version')
 AND json_extract(p.plan_json,'$.inspection.declaration.manifestDigest')<>json_extract(candidate.snapshot_json,'$.origin.package.manifestDigest'))
 BEGIN SELECT RAISE(ABORT,'external same-version conflict');END;
CREATE TRIGGER knowledge_reception_default_once BEFORE INSERT ON knowledge_version_package_sources WHEN EXISTS(
 SELECT 1 FROM knowledge_versions v JOIN knowledge_reception_writes w ON w.operation_id=v.operation_id
 JOIN knowledge_reception_intents p ON p.operation_id=w.parent_operation_id,json_each(p.input_json,'$.items') selection,
 knowledge_package_sources candidate,knowledge_package_sources previous,knowledge_reception_mappings adopted
 WHERE v.workspace_id=NEW.workspace_id AND v.knowledge_id=NEW.knowledge_id AND v.version=NEW.version
 AND w.source_id=NEW.source_id AND json_extract(selection.value,'$.index')=w.item_index
 AND json_extract(selection.value,'$.action')='new' AND json_type(selection.value,'$.snapshot')='null'
 AND candidate.id=NEW.source_id AND candidate.workspace_id=NEW.workspace_id
 AND previous.workspace_id=NEW.workspace_id AND adopted.workspace_id=NEW.workspace_id AND adopted.source_id=previous.id
 AND adopted.operation_id<>w.operation_id AND adopted.relation=w.relation AND adopted.scope_json=w.scope_json
 AND json_extract(previous.snapshot_json,'$.origin.originId')=json_extract(candidate.snapshot_json,'$.origin.originId')
 AND json_extract(previous.snapshot_json,'$.origin.declaration.namespace')=json_extract(candidate.snapshot_json,'$.origin.declaration.namespace')
 AND json_extract(previous.snapshot_json,'$.origin.declaration.item_id')=json_extract(candidate.snapshot_json,'$.origin.declaration.item_id')
 AND json_extract(previous.snapshot_json,'$.reference.version')=json_extract(candidate.snapshot_json,'$.reference.version')
 AND json_extract(previous.snapshot_json,'$.reference.fingerprint')=json_extract(candidate.snapshot_json,'$.reference.fingerprint'))
 BEGIN SELECT RAISE(ABORT,'external already adopted');END;
CREATE TRIGGER knowledge_package_source_ordinal BEFORE INSERT ON knowledge_version_sources WHEN EXISTS(SELECT 1 FROM knowledge_version_package_sources s WHERE s.workspace_id=NEW.workspace_id AND s.knowledge_id=NEW.knowledge_id AND s.version=NEW.version AND s.ordinal=NEW.ordinal)
 BEGIN SELECT RAISE(ABORT,'duplicate source ordinal');END;
CREATE TRIGGER knowledge_reception_parent_reservation BEFORE INSERT ON knowledge_reception_intents WHEN
 EXISTS(SELECT 1 FROM root_operations WHERE id=NEW.operation_id) OR EXISTS(SELECT 1 FROM content_intents WHERE operation_id=NEW.operation_id) OR EXISTS(SELECT 1 FROM knowledge_package_intents WHERE operation_id=NEW.operation_id) OR EXISTS(SELECT 1 FROM knowledge_reception_writes WHERE operation_id=NEW.operation_id) OR EXISTS(SELECT 1 FROM knowledge_reception_steps WHERE operation_id=NEW.operation_id)
 BEGIN SELECT RAISE(ABORT,'reception identity reserved');END;
${['content_intents','knowledge_package_intents'].map(t=>`CREATE TRIGGER ${t}_reception_reservation BEFORE INSERT ON ${t} WHEN EXISTS(SELECT 1 FROM knowledge_reception_intents WHERE operation_id=NEW.operation_id) OR EXISTS(SELECT 1 FROM knowledge_reception_writes WHERE operation_id=NEW.operation_id) OR EXISTS(SELECT 1 FROM knowledge_reception_steps WHERE operation_id=NEW.operation_id) BEGIN SELECT RAISE(ABORT,'reception identity reserved');END;`).join('\n')}
CREATE TRIGGER knowledge_reception_step_reservation BEFORE INSERT ON knowledge_reception_steps WHEN
 EXISTS(SELECT 1 FROM root_operations WHERE id=NEW.operation_id) OR EXISTS(SELECT 1 FROM content_intents WHERE operation_id=NEW.operation_id) OR EXISTS(SELECT 1 FROM knowledge_package_intents WHERE operation_id=NEW.operation_id) OR EXISTS(SELECT 1 FROM knowledge_reception_intents WHERE operation_id=NEW.operation_id) OR EXISTS(SELECT 1 FROM knowledge_reception_writes WHERE operation_id=NEW.operation_id)
 OR NOT EXISTS(SELECT 1 FROM knowledge_reception_intents p WHERE p.operation_id=NEW.parent_operation_id AND p.workspace_id=NEW.workspace_id AND p.actor_id=NEW.actor_id)
 BEGIN SELECT RAISE(ABORT,'reception step reserved');END;
CREATE TRIGGER knowledge_reception_step_receipt BEFORE INSERT ON root_operations WHEN EXISTS(SELECT 1 FROM knowledge_reception_steps s WHERE s.operation_id=NEW.id AND (s.workspace_id<>NEW.workspace_id OR s.actor_id<>NEW.actor_id OR s.request_digest<>NEW.request_digest OR json_extract(NEW.result_json,'$.contract') IS NOT 'aurora.knowledge-reception-item-receipt/1' OR json_extract(NEW.result_json,'$.workspaceId') IS NOT s.workspace_id OR json_extract(NEW.result_json,'$.operationId') IS NOT NEW.id OR json_extract(NEW.result_json,'$.parentOperationId') IS NOT s.parent_operation_id OR json_extract(NEW.result_json,'$.result.index') IS NOT s.item_index)) BEGIN SELECT RAISE(ABORT,'reception step identity reserved');END;
CREATE TRIGGER knowledge_reception_parent_receipt BEFORE INSERT ON root_operations WHEN EXISTS(SELECT 1 FROM knowledge_reception_intents p WHERE p.operation_id=NEW.id AND (p.workspace_id<>NEW.workspace_id OR p.actor_id<>NEW.actor_id OR p.request_digest<>NEW.request_digest OR json_extract(NEW.result_json,'$.contract') IS NOT 'aurora.knowledge-reception-receipt/1')) BEGIN SELECT RAISE(ABORT,'reception identity reserved');END;
CREATE TRIGGER knowledge_reception_write_reservation BEFORE INSERT ON knowledge_reception_writes WHEN
 EXISTS(SELECT 1 FROM root_operations WHERE id=NEW.operation_id)
 OR EXISTS(SELECT 1 FROM content_intents WHERE operation_id=NEW.operation_id)
 OR EXISTS(SELECT 1 FROM knowledge_package_intents WHERE operation_id=NEW.operation_id)
 OR EXISTS(SELECT 1 FROM knowledge_reception_intents WHERE operation_id=NEW.operation_id)
 OR EXISTS(SELECT 1 FROM knowledge_reception_steps WHERE operation_id=NEW.operation_id)
 OR NOT EXISTS(SELECT 1 FROM knowledge_reception_intents p,json_each(p.input_json,'$.items') selection,knowledge_package_sources s
 WHERE p.operation_id=NEW.parent_operation_id AND p.workspace_id=NEW.workspace_id AND p.actor_id=NEW.actor_id
 AND json_extract(selection.value,'$.index')=NEW.item_index AND json_extract(selection.value,'$.relation')=NEW.relation
 AND json_extract(selection.value,'$.id')=json_extract(NEW.input_json,'$.id')
 AND s.workspace_id=NEW.workspace_id AND s.id=NEW.source_id AND s.actor_id=NEW.actor_id
 AND json_extract(s.snapshot_json,'$.reference.fingerprint')=json_extract(selection.value,'$.external.fingerprint')
 AND json_extract(s.snapshot_json,'$.origin.relation')=NEW.relation
 AND json_extract(s.snapshot_json,'$.origin.actualScope')=json(NEW.scope_json))
 OR json_extract(NEW.input_json,'$.workspaceId') IS NOT NEW.workspace_id
 OR json_extract(NEW.input_json,'$.operationId') IS NOT NEW.operation_id
 BEGIN SELECT RAISE(ABORT,'reception write identity reserved');END;
CREATE TRIGGER knowledge_reception_settled BEFORE INSERT ON root_operations WHEN EXISTS(
 SELECT 1 FROM knowledge_reception_writes w JOIN knowledge_reception_steps step ON step.workspace_id=w.workspace_id AND step.parent_operation_id=w.parent_operation_id AND step.item_index=w.item_index
 JOIN root_operations outcome ON outcome.id=step.operation_id WHERE w.operation_id=NEW.id)
 BEGIN SELECT RAISE(ABORT,'reception item already settled');END;
CREATE TRIGGER knowledge_reception_receipt_scope BEFORE INSERT ON root_operations WHEN
 EXISTS(SELECT 1 FROM knowledge_reception_writes w WHERE w.operation_id=NEW.id AND (
 w.workspace_id<>NEW.workspace_id OR w.actor_id<>NEW.actor_id OR w.request_digest<>NEW.request_digest
 OR json_extract(NEW.result_json,'$.contract') IS NOT 'aurora.knowledge-receipt/1'
 OR json_extract(NEW.result_json,'$.workspaceId') IS NOT w.workspace_id
 OR json_extract(NEW.result_json,'$.operationId') IS NOT NEW.id
 OR NOT EXISTS(SELECT 1 FROM knowledge_versions v JOIN knowledge_version_package_sources s ON s.workspace_id=v.workspace_id AND s.knowledge_id=v.knowledge_id AND s.version=v.version
 WHERE v.workspace_id=w.workspace_id AND v.knowledge_id=json_extract(NEW.result_json,'$.id') AND v.version=json_extract(NEW.result_json,'$.version.version') AND v.fingerprint=json_extract(NEW.result_json,'$.version.fingerprint') AND s.source_id=w.source_id)))
 BEGIN SELECT RAISE(ABORT,'reception receipt scope mismatch');END;
CREATE TRIGGER knowledge_reception_map AFTER INSERT ON root_operations WHEN EXISTS(SELECT 1 FROM knowledge_reception_writes WHERE operation_id=NEW.id)
 BEGIN INSERT INTO knowledge_reception_mappings SELECT operation_id,workspace_id,parent_operation_id,item_index,source_id,
 json_extract(NEW.result_json,'$.id'),json_extract(NEW.result_json,'$.version.version'),json_extract(NEW.result_json,'$.version.fingerprint'),relation,scope_json FROM knowledge_reception_writes WHERE operation_id=NEW.id;END;
${['knowledge_reception_intents','knowledge_package_sources','knowledge_version_package_sources','knowledge_reception_writes','knowledge_reception_steps','knowledge_reception_mappings'].map(t=>`CREATE TRIGGER ${t}_immutable BEFORE UPDATE ON ${t} BEGIN SELECT RAISE(ABORT,'immutable reception fact');END;
CREATE TRIGGER ${t}_no_delete BEFORE DELETE ON ${t} BEGIN SELECT RAISE(ABORT,'immutable reception fact');END;`).join('\n')}
`;
