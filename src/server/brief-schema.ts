/** Additive schema6→7. Old Tasks acquire no inferred Brief or actor/version. */
export const BRIEF_SCHEMA = `
CREATE TABLE brief_documents (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,case_id TEXT NOT NULL,
 current_version INTEGER NOT NULL CHECK(current_version>=1),
 UNIQUE(workspace_id,id),UNIQUE(workspace_id,task_id),
 FOREIGN KEY(workspace_id,case_id,task_id) REFERENCES tasks(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,id,current_version) REFERENCES brief_versions(workspace_id,document_id,version) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE brief_versions (
 workspace_id TEXT NOT NULL,document_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>=1),
 body TEXT NOT NULL,references_json TEXT NOT NULL CHECK(json_valid(references_json) AND json_type(references_json)='array'),
 reason TEXT NOT NULL,provided_by TEXT NOT NULL,saved_at TEXT NOT NULL,actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,
 PRIMARY KEY(workspace_id,document_id,version),
 FOREIGN KEY(workspace_id,document_id) REFERENCES brief_documents(workspace_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE brief_drafts (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,case_id TEXT NOT NULL,
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>=1),
 base_version INTEGER NOT NULL CHECK(base_version>=0),base_task_revision INTEGER NOT NULL CHECK(base_task_revision>=1),
 body TEXT NOT NULL,references_json TEXT NOT NULL CHECK(json_valid(references_json) AND json_type(references_json)='array'),
 reason TEXT NOT NULL,provided_by TEXT NOT NULL,updated_at TEXT NOT NULL,
 UNIQUE(workspace_id,task_id,actor_id),
 FOREIGN KEY(workspace_id,case_id,task_id) REFERENCES tasks(workspace_id,case_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE brief_events (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind='task'),subject_id TEXT NOT NULL,
 case_id TEXT NOT NULL,project_id TEXT,task_id TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>=1),
 action TEXT NOT NULL CHECK(action='brief_saved'),actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,
 operation_id TEXT NOT NULL,changes_json TEXT NOT NULL CHECK(json_valid(changes_json)),occurred_at TEXT NOT NULL,reason TEXT,
 CHECK(subject_id=task_id),
 FOREIGN KEY(workspace_id,case_id,task_id) REFERENCES tasks(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE INDEX brief_events_by_task ON brief_events(workspace_id,task_id,revision,id);
CREATE TRIGGER brief_document_identity BEFORE UPDATE OF id,workspace_id,task_id,case_id ON brief_documents BEGIN SELECT RAISE(ABORT,'immutable Brief identity'); END;
CREATE TRIGGER brief_document_no_delete BEFORE DELETE ON brief_documents BEGIN SELECT RAISE(ABORT,'formal Brief retained'); END;
CREATE TRIGGER brief_document_monotonic BEFORE UPDATE OF current_version ON brief_documents WHEN NEW.current_version!=OLD.current_version+1 BEGIN SELECT RAISE(ABORT,'Brief head advances by one saved version'); END;
CREATE TRIGGER brief_draft_identity BEFORE UPDATE OF id,workspace_id,task_id,case_id,actor_id ON brief_drafts BEGIN SELECT RAISE(ABORT,'immutable Brief draft identity'); END;
${['brief_versions','brief_events'].map(table=>`
CREATE TRIGGER ${table}_immutable BEFORE UPDATE ON ${table} BEGIN SELECT RAISE(ABORT,'immutable Brief history'); END;
CREATE TRIGGER ${table}_no_delete BEFORE DELETE ON ${table} BEGIN SELECT RAISE(ABORT,'immutable Brief history'); END;`).join('\n')}
`;
