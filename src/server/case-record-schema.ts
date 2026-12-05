/** Additive v3→v4: old root/CP schemas and their immutable receipts stay intact. */
export const CASE_RECORD_SCHEMA = `
CREATE TABLE case_record_counters (
 workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
 kind TEXT NOT NULL CHECK(kind IN ('decision','feedback')),
 value INTEGER NOT NULL CHECK(value BETWEEN 1 AND 9007199254740991),
 PRIMARY KEY(workspace_id,kind)
) STRICT;
CREATE TABLE case_records (
 id TEXT NOT NULL PRIMARY KEY CHECK(length(id)=36), workspace_id TEXT NOT NULL,
 case_id TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('decision','feedback')),
 code TEXT NOT NULL, round INTEGER NOT NULL CHECK(round>=1),
 UNIQUE(workspace_id,case_id,id), UNIQUE(workspace_id,kind,code),
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE case_record_versions (
 workspace_id TEXT NOT NULL, case_id TEXT NOT NULL, record_id TEXT NOT NULL,
 version INTEGER NOT NULL CHECK(version BETWEEN 1 AND 9007199254740991),
 state TEXT NOT NULL CHECK(state IN ('active','replaced','withdrawn','inactive')),
 content TEXT NOT NULL CHECK(length(trim(content)) BETWEEN 1 AND 20000),
 detail TEXT NOT NULL, person TEXT NOT NULL CHECK(length(trim(person)) BETWEEN 1 AND 200),
 fact_at TEXT NOT NULL, recorded_at TEXT NOT NULL, actor_id TEXT NOT NULL, actor_name TEXT NOT NULL,
 change_kind TEXT NOT NULL CHECK(change_kind IN ('created','corrected','replaced','withdrawn','inactivated')),
 change_reason TEXT, supersedes_record_id TEXT, supersedes_version INTEGER, replaced_by_id TEXT,
 PRIMARY KEY(workspace_id,case_id,record_id,version),
 CHECK((supersedes_record_id IS NULL AND supersedes_version IS NULL) OR (supersedes_record_id IS NOT NULL AND supersedes_version IS NOT NULL)),
 FOREIGN KEY(workspace_id,case_id,record_id) REFERENCES case_records(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,supersedes_record_id,supersedes_version) REFERENCES case_record_versions(workspace_id,case_id,record_id,version) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,replaced_by_id) REFERENCES case_records(workspace_id,case_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE case_summary_selections (
 id TEXT NOT NULL PRIMARY KEY, workspace_id TEXT NOT NULL, case_id TEXT NOT NULL,
 record_id TEXT NOT NULL, version INTEGER NOT NULL, previous_id TEXT,
 revision INTEGER NOT NULL CHECK(revision>=1), selected_at TEXT NOT NULL,
 actor_id TEXT NOT NULL, actor_name TEXT NOT NULL, reason TEXT,
 UNIQUE(workspace_id,case_id,id), UNIQUE(workspace_id,case_id,revision),
 FOREIGN KEY(workspace_id,case_id,record_id,version) REFERENCES case_record_versions(workspace_id,case_id,record_id,version) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,previous_id) REFERENCES case_summary_selections(workspace_id,case_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE case_record_events (
 id TEXT NOT NULL PRIMARY KEY, workspace_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind='case'), subject_id TEXT NOT NULL, case_id TEXT NOT NULL,
 project_id TEXT CHECK(project_id IS NULL), revision INTEGER NOT NULL CHECK(revision>=1),
 action TEXT NOT NULL CHECK(action IN ('decision_created','decision_corrected','decision_replaced','decision_withdrawn','feedback_created','feedback_corrected','feedback_inactivated','summary_selected')),
 actor_id TEXT NOT NULL, actor_name TEXT NOT NULL, operation_id TEXT NOT NULL,
 changes_json TEXT NOT NULL CHECK(json_valid(changes_json)), occurred_at TEXT NOT NULL,
 reason TEXT, record_id TEXT NOT NULL,
 CHECK(subject_id=case_id), UNIQUE(workspace_id,case_id,revision),
 FOREIGN KEY(workspace_id,case_id,record_id) REFERENCES case_records(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE INDEX case_records_by_case ON case_records(workspace_id,case_id,kind);
CREATE INDEX case_record_events_by_case ON case_record_events(workspace_id,case_id,occurred_at,id);
CREATE TRIGGER case_record_kind BEFORE INSERT ON case_record_versions
WHEN EXISTS (SELECT 1 FROM case_records r WHERE r.workspace_id=NEW.workspace_id AND r.case_id=NEW.case_id AND r.id=NEW.record_id
 AND ((r.kind='decision' AND NEW.state='inactive') OR (r.kind='feedback' AND (NEW.state NOT IN ('active','inactive') OR length(trim(NEW.detail))=0 OR NEW.supersedes_record_id IS NOT NULL OR NEW.replaced_by_id IS NOT NULL))))
BEGIN SELECT RAISE(ABORT,'invalid record kind or content'); END;
CREATE TRIGGER case_summary_feedback BEFORE INSERT ON case_summary_selections
WHEN NOT EXISTS (SELECT 1 FROM case_records r JOIN case_record_versions v
 ON v.workspace_id=r.workspace_id AND v.case_id=r.case_id AND v.record_id=r.id
 WHERE r.workspace_id=NEW.workspace_id AND r.case_id=NEW.case_id AND r.id=NEW.record_id
 AND r.kind='feedback' AND v.version=NEW.version AND v.state='active'
 AND (SELECT state FROM case_record_versions WHERE workspace_id=r.workspace_id AND case_id=r.case_id AND record_id=r.id ORDER BY version DESC LIMIT 1)='active')
BEGIN SELECT RAISE(ABORT,'summary requires an active exact feedback'); END;
${['case_records', 'case_record_versions', 'case_summary_selections', 'case_record_events'].map(table => `
CREATE TRIGGER ${table}_immutable BEFORE UPDATE ON ${table} BEGIN SELECT RAISE(ABORT,'immutable Case record'); END;
CREATE TRIGGER ${table}_no_delete BEFORE DELETE ON ${table} BEGIN SELECT RAISE(ABORT,'immutable Case record'); END;`).join('\n')}
`;
