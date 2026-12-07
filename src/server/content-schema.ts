export const CONTENT_SCHEMA=`
CREATE TABLE content_intents (
 operation_id TEXT NOT NULL PRIMARY KEY CHECK(length(operation_id)=36),
 workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
 actor_id TEXT NOT NULL, actor_name TEXT NOT NULL,
 request_digest TEXT NOT NULL CHECK(length(request_digest)=64),
 input_json TEXT NOT NULL CHECK(json_valid(input_json)),
 content_id TEXT NOT NULL UNIQUE CHECK(length(content_id)=36),
 started_at TEXT NOT NULL,
 UNIQUE(workspace_id,operation_id), UNIQUE(workspace_id,content_id), UNIQUE(workspace_id,operation_id,content_id)
) STRICT;
CREATE TABLE stored_contents (
 id TEXT NOT NULL PRIMARY KEY CHECK(length(id)=36),
 workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
 operation_id TEXT NOT NULL UNIQUE,
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 255),
 size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 0 AND 26214400),
 sha256 TEXT NOT NULL CHECK(length(sha256)=64), media_type TEXT NOT NULL,
 representation TEXT NOT NULL CHECK(representation IN ('original_bytes','text')),
 coverage TEXT CHECK(coverage IN ('full','excerpt','summary')),
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,saved_at TEXT NOT NULL,
 CHECK((representation='original_bytes' AND coverage IS NULL) OR (representation='text' AND coverage IS NOT NULL)),
 UNIQUE(workspace_id,id),
 FOREIGN KEY(workspace_id,operation_id,id) REFERENCES content_intents(workspace_id,operation_id,content_id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES content_intents(workspace_id,operation_id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE INDEX content_intents_by_actor ON content_intents(workspace_id,actor_id,started_at);
CREATE TRIGGER content_intents_no_collision BEFORE INSERT ON content_intents
 WHEN EXISTS(SELECT 1 FROM root_operations WHERE id=NEW.operation_id)
 BEGIN SELECT RAISE(ABORT,'operation identity already used');END;
CREATE TRIGGER content_receipt_identity BEFORE INSERT ON root_operations
 WHEN EXISTS(SELECT 1 FROM content_intents WHERE operation_id=NEW.id AND
 (workspace_id<>NEW.workspace_id OR actor_id<>NEW.actor_id OR request_digest<>NEW.request_digest))
 BEGIN SELECT RAISE(ABORT,'operation identity reserved');END;
${['content_intents','stored_contents'].map(t=>`CREATE TRIGGER ${t}_immutable BEFORE UPDATE ON ${t} BEGIN SELECT RAISE(ABORT,'immutable content');END;
CREATE TRIGGER ${t}_no_delete BEFORE DELETE ON ${t} BEGIN SELECT RAISE(ABORT,'immutable content');END;`).join('\n')}
`;
