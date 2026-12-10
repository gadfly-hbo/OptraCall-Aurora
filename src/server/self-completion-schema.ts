export const SELF_COMPLETION_SCHEMA=`
CREATE TABLE task_self_completions (
 id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,case_id TEXT,project_id TEXT,
 task_revision INTEGER NOT NULL CHECK(task_revision BETWEEN 1 AND 9007199254740991),
 action TEXT NOT NULL CHECK(action IN ('complete','correct')),original_status TEXT NOT NULL CHECK(original_status IN ('draft','ready')),
 note TEXT,reason TEXT,corrects_id TEXT,actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,operation_id TEXT NOT NULL,
 changes_json TEXT NOT NULL CHECK(json_valid(changes_json)),
 UNIQUE(workspace_id,task_id,id),UNIQUE(workspace_id,task_id,task_revision),UNIQUE(workspace_id,task_id,corrects_id),
 CHECK((action='complete' AND note IS NOT NULL AND length(trim(note)) BETWEEN 1 AND 20000 AND reason IS NULL AND corrects_id IS NULL)
 OR (action='correct' AND note IS NULL AND reason IS NOT NULL AND length(trim(reason)) BETWEEN 1 AND 5000 AND corrects_id IS NOT NULL)),
 FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id),
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id),
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id),
 FOREIGN KEY(workspace_id,task_id,corrects_id) REFERENCES task_self_completions(workspace_id,task_id,id),
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE INDEX self_completions_by_task ON task_self_completions(workspace_id,task_id,task_revision);
CREATE TRIGGER self_completion_task_scope BEFORE INSERT ON task_self_completions WHEN NOT EXISTS(
 SELECT 1 FROM tasks WHERE workspace_id=NEW.workspace_id AND id=NEW.task_id AND case_id IS NEW.case_id AND project_id IS NEW.project_id AND revision=NEW.task_revision AND status=CASE NEW.action WHEN 'complete' THEN 'done' ELSE NEW.original_status END
) BEGIN SELECT RAISE(ABORT,'invalid Task completion scope');END;
CREATE TRIGGER self_completion_correction BEFORE INSERT ON task_self_completions WHEN NEW.action='correct' AND NOT EXISTS(
 SELECT 1 FROM task_self_completions WHERE workspace_id=NEW.workspace_id AND task_id=NEW.task_id AND id=NEW.corrects_id AND action='complete' AND original_status=NEW.original_status
) BEGIN SELECT RAISE(ABORT,'invalid original self completion');END;
CREATE TRIGGER self_completion_immutable BEFORE UPDATE ON task_self_completions BEGIN SELECT RAISE(ABORT,'immutable local completion fact');END;
CREATE TRIGGER self_completion_no_delete BEFORE DELETE ON task_self_completions BEGIN SELECT RAISE(ABORT,'immutable local completion fact');END;
`;
/** Same immutable source projects into Task and occurrence-Case history; old event tables stay unchanged. */
export const SELF_COMPLETION_EVENTS=`SELECT id,workspace_id,'task' AS kind,task_id AS subject_id,case_id,project_id,task_id,task_revision AS revision,
 CASE action WHEN 'complete' THEN 'self_completed' ELSE 'self_corrected' END AS action,actor_id,actor_name,operation_id,changes_json,recorded_at AS occurred_at,reason
 FROM task_self_completions`;
