/** Additive17→18. Accurate source links and accepted provenance are immutable. */
export const KNOWLEDGE_SOURCE_SCHEMA=`
CREATE TABLE knowledge_version_sources (
 workspace_id TEXT NOT NULL,knowledge_id TEXT NOT NULL,version INTEGER NOT NULL,ordinal INTEGER NOT NULL CHECK(ordinal BETWEEN 0 AND 63),
 source_kind TEXT NOT NULL CHECK(source_kind IN ('knowledge','delivery')),source_version INTEGER NOT NULL CHECK(source_version BETWEEN 1 AND 9007199254740991),
 source_knowledge_id TEXT,source_task_id TEXT,source_delivery_id TEXT,source_material_id TEXT,source_content_id TEXT,source_receipt_id TEXT,
 snapshot_json TEXT NOT NULL CHECK(json_valid(snapshot_json)),
 PRIMARY KEY(workspace_id,knowledge_id,version,ordinal),
 CHECK((source_kind='knowledge' AND source_knowledge_id IS NOT NULL AND source_task_id IS NULL AND source_delivery_id IS NULL AND source_material_id IS NULL AND source_content_id IS NULL AND source_receipt_id IS NULL)
 OR (source_kind='delivery' AND source_knowledge_id IS NULL AND source_task_id IS NOT NULL AND source_delivery_id IS NOT NULL AND source_material_id IS NOT NULL AND source_content_id IS NOT NULL)),
 FOREIGN KEY(workspace_id,knowledge_id,version) REFERENCES knowledge_versions(workspace_id,knowledge_id,version),
 FOREIGN KEY(workspace_id,source_knowledge_id,source_version) REFERENCES knowledge_versions(workspace_id,knowledge_id,version),
 FOREIGN KEY(workspace_id,source_task_id,source_delivery_id,source_version,source_material_id) REFERENCES delivery_materials(workspace_id,task_id,delivery_id,version,id),
 FOREIGN KEY(workspace_id,source_content_id) REFERENCES stored_contents(workspace_id,id),
 FOREIGN KEY(source_receipt_id) REFERENCES delivery_material_receipts(id)
) STRICT;
CREATE INDEX knowledge_sources_by_knowledge ON knowledge_version_sources(workspace_id,source_knowledge_id,source_version);
CREATE INDEX knowledge_sources_by_delivery ON knowledge_version_sources(workspace_id,source_task_id,source_delivery_id,source_version,source_material_id);
CREATE TRIGGER knowledge_source_scope BEFORE INSERT ON knowledge_version_sources WHEN
 json_extract(NEW.snapshot_json,'$.reference.workspaceId') IS NOT NEW.workspace_id
 OR json_extract(NEW.snapshot_json,'$.reference.kind') IS NOT NEW.source_kind
 OR json_extract(NEW.snapshot_json,'$.reference.version') IS NOT NEW.source_version
 OR (NEW.source_kind='knowledge' AND json_extract(NEW.snapshot_json,'$.reference.id') IS NOT NEW.source_knowledge_id)
 OR (NEW.source_kind='delivery' AND (json_extract(NEW.snapshot_json,'$.reference.taskId') IS NOT NEW.source_task_id
 OR json_extract(NEW.snapshot_json,'$.reference.deliveryId') IS NOT NEW.source_delivery_id
 OR json_extract(NEW.snapshot_json,'$.reference.materialId') IS NOT NEW.source_material_id
 OR json_extract(NEW.snapshot_json,'$.reference.contentId') IS NOT NEW.source_content_id
 OR json_extract(NEW.snapshot_json,'$.reference.receiptId') IS NOT NEW.source_receipt_id))
 BEGIN SELECT RAISE(ABORT,'source snapshot scope mismatch');END;
CREATE TRIGGER knowledge_source_delivery_receipt BEFORE INSERT ON knowledge_version_sources WHEN NEW.source_kind='delivery' AND
 ((NEW.source_receipt_id IS NULL AND NOT EXISTS(SELECT 1 FROM delivery_materials m WHERE m.workspace_id=NEW.workspace_id AND m.task_id=NEW.source_task_id AND m.delivery_id=NEW.source_delivery_id AND m.version=NEW.source_version AND m.id=NEW.source_material_id AND m.original_content_id=NEW.source_content_id))
 OR (NEW.source_receipt_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM delivery_material_receipts r WHERE r.id=NEW.source_receipt_id AND r.workspace_id=NEW.workspace_id AND r.task_id=NEW.source_task_id AND r.delivery_id=NEW.source_delivery_id AND r.version=NEW.source_version AND r.material_id=NEW.source_material_id AND r.content_id=NEW.source_content_id)))
 BEGIN SELECT RAISE(ABORT,'source receipt scope mismatch');END;
CREATE TRIGGER knowledge_version_sources_immutable BEFORE UPDATE ON knowledge_version_sources BEGIN SELECT RAISE(ABORT,'immutable knowledge source');END;
CREATE TRIGGER knowledge_version_sources_no_delete BEFORE DELETE ON knowledge_version_sources BEGIN SELECT RAISE(ABORT,'immutable knowledge source');END;
`;
