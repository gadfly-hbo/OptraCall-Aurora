/** v5→6 only adds Task-owned context/source/event tables. No old facts are inferred. */
export const TASK_SCHEMA = `
CREATE TABLE task_origins (
 workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,case_id TEXT NOT NULL,followup_of TEXT,
 PRIMARY KEY(workspace_id,task_id),
 FOREIGN KEY(workspace_id,case_id,task_id) REFERENCES tasks(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,followup_of) REFERENCES tasks(workspace_id,case_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE task_decision_refs (
 workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,case_id TEXT NOT NULL,record_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>=1),
 PRIMARY KEY(workspace_id,task_id),
 FOREIGN KEY(workspace_id,case_id,task_id) REFERENCES tasks(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,record_id,version) REFERENCES case_record_versions(workspace_id,case_id,record_id,version) ON DELETE RESTRICT
) STRICT;
CREATE TABLE task_agreement_refs (
 workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,case_id TEXT NOT NULL,project_id TEXT NOT NULL,record_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>=1),
 PRIMARY KEY(workspace_id,task_id),
 FOREIGN KEY(workspace_id,case_id,task_id) REFERENCES tasks(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,project_id,record_id,version) REFERENCES project_record_versions(workspace_id,project_id,record_id,version) ON DELETE RESTRICT
) STRICT;
CREATE TRIGGER task_decision_kind BEFORE INSERT ON task_decision_refs WHEN NOT EXISTS (
 SELECT 1 FROM case_records WHERE workspace_id=NEW.workspace_id AND case_id=NEW.case_id AND id=NEW.record_id AND kind='decision'
) BEGIN SELECT RAISE(ABORT,'invalid Task decision reference'); END;
CREATE TRIGGER task_agreement_kind BEFORE INSERT ON task_agreement_refs WHEN NOT EXISTS (
 SELECT 1 FROM project_records WHERE workspace_id=NEW.workspace_id AND case_id=NEW.case_id AND project_id=NEW.project_id AND id=NEW.record_id AND kind='agreement'
) BEGIN SELECT RAISE(ABORT,'invalid Task agreement reference'); END;
CREATE TABLE task_events (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind='task'),subject_id TEXT NOT NULL,
 case_id TEXT NOT NULL,project_id TEXT,task_id TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>=1),
 action TEXT NOT NULL CHECK(action IN ('updated','renamed','task_organized','task_terminated','task_restored')),
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,operation_id TEXT NOT NULL,changes_json TEXT NOT NULL CHECK(json_valid(changes_json)),occurred_at TEXT NOT NULL,reason TEXT,
 UNIQUE(workspace_id,task_id,revision),CHECK(subject_id=task_id),
 FOREIGN KEY(workspace_id,case_id,task_id) REFERENCES tasks(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE INDEX task_events_by_task ON task_events(workspace_id,task_id,occurred_at,id);
CREATE INDEX task_root_events_by_task ON root_events(workspace_id,task_id,occurred_at,id);
${['task_origins','task_decision_refs','task_agreement_refs','task_events'].map(table=>`
CREATE TRIGGER ${table}_immutable BEFORE UPDATE ON ${table} BEGIN SELECT RAISE(ABORT,'immutable Task source history'); END;
CREATE TRIGGER ${table}_no_delete BEFORE DELETE ON ${table} BEGIN SELECT RAISE(ABORT,'immutable Task source history'); END;`).join('\n')}
`;
