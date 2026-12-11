import type {DatabaseSync} from 'node:sqlite';
import {CONTENT_SCHEMA} from './content-schema.ts';
/** 19→20 replaces only the old 25MiB CHECK. Existing twelve columns, rows,
 * identities and receipts remain byte-for-byte; the exception is purpose gated
 * by the original immutable intent, never by MIME/name alone. */
export function migrateKnowledgePackageSchema(db:DatabaseSync){
 const old=CONTENT_SCHEMA.match(/CREATE TABLE stored_contents \([\s\S]*?\) STRICT;/u)?.[0];if(!old)throw Error('Missing bundled content schema');
 const replacement=old.replace('CREATE TABLE stored_contents (','CREATE TABLE stored_contents_kc20 (').replace('size_bytes BETWEEN 0 AND 26214400','size_bytes BETWEEN 0 AND 52428800');
 db.exec(replacement);
 db.exec(`INSERT INTO stored_contents_kc20 SELECT * FROM stored_contents;
DROP TABLE stored_contents;
ALTER TABLE stored_contents_kc20 RENAME TO stored_contents;`);
 for(const name of ['stored_contents_immutable','stored_contents_no_delete']){const trigger=CONTENT_SCHEMA.match(new RegExp('CREATE TRIGGER '+name+' [\\s\\S]*?END;','u'))?.[0];if(!trigger)throw Error('Missing bundled immutable trigger');db.exec(trigger);}
 db.exec(`CREATE TRIGGER stored_contents_package_cap BEFORE INSERT ON stored_contents
 WHEN (NEW.size_bytes>26214400 AND NOT EXISTS(SELECT 1 FROM content_intents i WHERE i.operation_id=NEW.operation_id AND json_extract(i.input_json,'$.purpose')='knowledge_package_transport'))
 OR (EXISTS(SELECT 1 FROM content_intents i WHERE i.operation_id=NEW.operation_id AND json_extract(i.input_json,'$.purpose')='knowledge_package_transport') AND (NEW.media_type<>'application/zip' OR NEW.representation<>'original_bytes' OR NEW.coverage IS NOT NULL))
 BEGIN SELECT RAISE(ABORT,'content purpose capacity mismatch');END;`);
 db.exec(KNOWLEDGE_PACKAGE_SCHEMA);
}
export const KNOWLEDGE_PACKAGE_SCHEMA=`
CREATE TABLE knowledge_package_intents (
 operation_id TEXT PRIMARY KEY CHECK(length(operation_id)=36),workspace_id TEXT NOT NULL REFERENCES workspaces(id),
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,request_digest TEXT NOT NULL CHECK(length(request_digest)=64),
 input_json TEXT NOT NULL CHECK(json_valid(input_json)),plan_json TEXT NOT NULL CHECK(json_valid(plan_json)),
 receipt_id TEXT NOT NULL UNIQUE CHECK(length(receipt_id)=36),started_at TEXT NOT NULL,
 UNIQUE(workspace_id,operation_id)
) STRICT;
CREATE INDEX knowledge_packages_by_actor ON knowledge_package_intents(workspace_id,actor_id,started_at DESC,operation_id);
CREATE TRIGGER knowledge_package_intents_immutable BEFORE UPDATE ON knowledge_package_intents BEGIN SELECT RAISE(ABORT,'immutable package intent');END;
CREATE TRIGGER knowledge_package_intents_no_delete BEFORE DELETE ON knowledge_package_intents BEGIN SELECT RAISE(ABORT,'immutable package intent');END;
CREATE TRIGGER knowledge_package_intents_no_collision BEFORE INSERT ON knowledge_package_intents WHEN EXISTS(SELECT 1 FROM root_operations WHERE id=NEW.operation_id) OR EXISTS(SELECT 1 FROM content_intents WHERE operation_id=NEW.operation_id) BEGIN SELECT RAISE(ABORT,'operation identity already used');END;
CREATE TRIGGER knowledge_package_content_no_collision BEFORE INSERT ON content_intents WHEN EXISTS(SELECT 1 FROM knowledge_package_intents WHERE operation_id=NEW.operation_id) BEGIN SELECT RAISE(ABORT,'operation identity already used');END;
CREATE TRIGGER knowledge_package_receipt_identity BEFORE INSERT ON root_operations WHEN EXISTS(SELECT 1 FROM knowledge_package_intents WHERE operation_id=NEW.id AND (workspace_id<>NEW.workspace_id OR actor_id<>NEW.actor_id OR request_digest<>NEW.request_digest)) BEGIN SELECT RAISE(ABORT,'operation identity reserved');END;
`;
