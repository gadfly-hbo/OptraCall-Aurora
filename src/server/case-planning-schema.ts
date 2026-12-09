/** Additive v10→11. Historical tables/bytes remain the authority for old refs. */
export const CASE_PLANNING_SCHEMA=`
CREATE TABLE retired_project_sources (
 workspace_id TEXT NOT NULL,case_id TEXT NOT NULL,project_id TEXT NOT NULL,original_json TEXT NOT NULL CHECK(json_valid(original_json) AND json_type(original_json)='object'),
 PRIMARY KEY(workspace_id,project_id),
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE case_plan_records (
 id TEXT NOT NULL PRIMARY KEY CHECK(length(id)=36),workspace_id TEXT NOT NULL,case_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('milestone','agreement')),source_project_id TEXT,
 UNIQUE(workspace_id,case_id,id),
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,source_project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE case_plan_versions (
 workspace_id TEXT NOT NULL,case_id TEXT NOT NULL,record_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version BETWEEN 1 AND 9007199254740991),
 case_round INTEGER CHECK(case_round IS NULL OR case_round>=1),name TEXT NOT NULL CHECK(length(name)<=200),due_date TEXT CHECK(due_date IS NULL OR length(due_date)=10),
 content TEXT NOT NULL CHECK(length(content)<=20000),state TEXT CHECK(state IN ('pending','done','cancelled')),
 action TEXT NOT NULL CHECK(action IN ('create_node','edit_node','correct_node','complete_node','uncomplete_node','cancel_node','restore_node','save_agreement')),
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,reason TEXT,refs_json TEXT NOT NULL CHECK(json_valid(refs_json) AND json_type(refs_json)='array'),
 source_version INTEGER,source_round INTEGER,
 CHECK((case_round IS NOT NULL AND source_version IS NULL AND source_round IS NULL) OR (case_round IS NULL AND source_version IS NOT NULL AND source_round IS NOT NULL AND source_version=version AND source_round>=1)),
 PRIMARY KEY(workspace_id,case_id,record_id,version),
 FOREIGN KEY(workspace_id,case_id,record_id) REFERENCES case_plan_records(workspace_id,case_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TRIGGER case_plan_version_kind BEFORE INSERT ON case_plan_versions
WHEN NOT EXISTS(SELECT 1 FROM case_plan_records r WHERE r.workspace_id=NEW.workspace_id AND r.case_id=NEW.case_id AND r.id=NEW.record_id
 AND ((r.kind='milestone' AND length(trim(NEW.name))>0 AND NEW.state IS NOT NULL AND NEW.action!='save_agreement')
 OR (r.kind='agreement' AND NEW.name='' AND NEW.state IS NULL AND NEW.due_date IS NULL AND NEW.action='save_agreement')))
BEGIN SELECT RAISE(ABORT,'invalid Case plan kind');END;
CREATE TRIGGER case_plan_exact_origin BEFORE INSERT ON case_plan_versions
WHEN NEW.source_version IS NOT NULL AND NOT EXISTS(SELECT 1 FROM case_plan_records r JOIN project_record_versions v ON v.workspace_id=r.workspace_id AND v.project_id=r.source_project_id AND v.record_id=r.id
 WHERE r.workspace_id=NEW.workspace_id AND r.case_id=NEW.case_id AND r.id=NEW.record_id AND v.version=NEW.source_version AND v.round=NEW.source_round
 AND v.name=NEW.name AND v.due_date IS NEW.due_date AND v.content=NEW.content AND v.state IS NEW.state AND v.action=NEW.action AND v.actor_id=NEW.actor_id AND v.actor_name=NEW.actor_name AND v.recorded_at=NEW.recorded_at AND v.reason IS NEW.reason AND NEW.refs_json='[]')
BEGIN SELECT RAISE(ABORT,'invalid original Project version');END;
CREATE TABLE case_plan_agreements (
 workspace_id TEXT NOT NULL,case_id TEXT NOT NULL,record_id TEXT NOT NULL,PRIMARY KEY(workspace_id,case_id),
 FOREIGN KEY(workspace_id,case_id,record_id) REFERENCES case_plan_records(workspace_id,case_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TRIGGER case_plan_current_agreement_kind BEFORE INSERT ON case_plan_agreements
WHEN NOT EXISTS(SELECT 1 FROM case_plan_records WHERE workspace_id=NEW.workspace_id AND case_id=NEW.case_id AND id=NEW.record_id AND kind='agreement')
BEGIN SELECT RAISE(ABORT,'invalid Case agreement head');END;
CREATE TABLE task_case_agreement_refs (
 workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,case_id TEXT NOT NULL,record_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>=1),
 PRIMARY KEY(workspace_id,task_id),FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,record_id,version) REFERENCES case_plan_versions(workspace_id,case_id,record_id,version) ON DELETE RESTRICT
) STRICT;
CREATE TRIGGER task_case_agreement_refs_scope BEFORE INSERT ON task_case_agreement_refs
WHEN NOT EXISTS(SELECT 1 FROM tasks t JOIN case_plan_records r ON r.workspace_id=t.workspace_id AND r.case_id=t.case_id
 WHERE t.workspace_id=NEW.workspace_id AND t.id=NEW.task_id AND t.case_id=NEW.case_id AND r.id=NEW.record_id AND r.kind='agreement')
BEGIN SELECT RAISE(ABORT,'invalid Task Case agreement');END;
CREATE TABLE case_plan_events (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind='case'),subject_id TEXT NOT NULL,case_id TEXT NOT NULL,
 project_id TEXT CHECK(project_id IS NULL),revision INTEGER NOT NULL CHECK(revision>=1),
 action TEXT NOT NULL CHECK(action IN ('milestone_created','milestone_changed','agreement_saved')),
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,operation_id TEXT NOT NULL,changes_json TEXT NOT NULL CHECK(json_valid(changes_json)),occurred_at TEXT NOT NULL,reason TEXT,record_id TEXT NOT NULL,
 CHECK(subject_id=case_id),UNIQUE(workspace_id,case_id,revision),
 FOREIGN KEY(workspace_id,case_id,record_id) REFERENCES case_plan_records(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE INDEX case_plan_events_by_case ON case_plan_events(workspace_id,case_id,occurred_at,id);
${['task_case_agreement_refs','retired_project_sources','case_plan_records','case_plan_versions','case_plan_agreements','case_plan_events'].map(table=>`
CREATE TRIGGER ${table}_immutable BEFORE UPDATE ON ${table} BEGIN SELECT RAISE(ABORT,'immutable Case plan');END;
CREATE TRIGGER ${table}_no_delete BEFORE DELETE ON ${table} BEGIN SELECT RAISE(ABORT,'immutable Case plan');END;`).join('\n')}
`;
