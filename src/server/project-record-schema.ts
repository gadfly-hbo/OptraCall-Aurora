/** Additive v4→v5. Records are normalized, immutable versions, not nested JSON business state. */
export const PROJECT_RECORD_SCHEMA = `
CREATE TABLE project_records (
 id TEXT NOT NULL PRIMARY KEY CHECK(length(id)=36), workspace_id TEXT NOT NULL,
 case_id TEXT NOT NULL, project_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('milestone','agreement')),
 UNIQUE(workspace_id,project_id,id),
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT
) STRICT;
CREATE UNIQUE INDEX project_one_agreement ON project_records(workspace_id,project_id) WHERE kind='agreement';
CREATE TABLE project_record_versions (
 workspace_id TEXT NOT NULL, project_id TEXT NOT NULL, record_id TEXT NOT NULL,
 version INTEGER NOT NULL CHECK(version BETWEEN 1 AND 9007199254740991),
 round INTEGER NOT NULL CHECK(round>=1),
 name TEXT NOT NULL CHECK(length(name)<=200), due_date TEXT CHECK(due_date IS NULL OR length(due_date)=10),
 content TEXT NOT NULL CHECK(length(content)<=20000),
 state TEXT CHECK(state IN ('pending','done','cancelled')),
 action TEXT NOT NULL CHECK(action IN ('create_node','edit_node','correct_node','complete_node','uncomplete_node','cancel_node','restore_node','save_agreement')),
 actor_id TEXT NOT NULL, actor_name TEXT NOT NULL, recorded_at TEXT NOT NULL, reason TEXT,
 PRIMARY KEY(workspace_id,project_id,record_id,version),
 FOREIGN KEY(workspace_id,project_id,record_id) REFERENCES project_records(workspace_id,project_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TRIGGER project_record_kind BEFORE INSERT ON project_record_versions
WHEN NOT EXISTS (SELECT 1 FROM project_records r WHERE r.workspace_id=NEW.workspace_id AND r.project_id=NEW.project_id AND r.id=NEW.record_id
 AND ((r.kind='milestone' AND length(trim(NEW.name))>0 AND NEW.state IS NOT NULL AND NEW.action!='save_agreement')
 OR (r.kind='agreement' AND NEW.name='' AND NEW.state IS NULL AND NEW.due_date IS NULL AND NEW.action='save_agreement')))
BEGIN SELECT RAISE(ABORT,'invalid Project record kind'); END;
CREATE TABLE project_record_events (
 id TEXT NOT NULL PRIMARY KEY, workspace_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind='project'), subject_id TEXT NOT NULL, case_id TEXT NOT NULL,
 project_id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>=1),
 action TEXT NOT NULL CHECK(action IN ('milestone_created','milestone_changed','agreement_saved')),
 actor_id TEXT NOT NULL, actor_name TEXT NOT NULL, operation_id TEXT NOT NULL,
 changes_json TEXT NOT NULL CHECK(json_valid(changes_json)), occurred_at TEXT NOT NULL, reason TEXT, record_id TEXT NOT NULL,
 CHECK(subject_id=project_id), UNIQUE(workspace_id,project_id,revision),
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,project_id,record_id) REFERENCES project_records(workspace_id,project_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE INDEX project_record_events_by_case ON project_record_events(workspace_id,case_id,occurred_at,id);
${['project_records', 'project_record_versions', 'project_record_events'].map(table => `
CREATE TRIGGER ${table}_immutable BEFORE UPDATE ON ${table} BEGIN SELECT RAISE(ABORT,'immutable Project record'); END;
CREATE TRIGGER ${table}_no_delete BEFORE DELETE ON ${table} BEGIN SELECT RAISE(ABORT,'immutable Project record'); END;`).join('\n')}
`;
