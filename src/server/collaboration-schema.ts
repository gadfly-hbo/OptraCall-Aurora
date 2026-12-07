export const COLLABORATION_SCHEMA=`
CREATE TABLE collaboration_heads (
 workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>=0),
 current_handoff_id TEXT,adopted_handoff_id TEXT,
 PRIMARY KEY(workspace_id,task_id),
 FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,task_id,current_handoff_id) REFERENCES handoffs(workspace_id,task_id,id) DEFERRABLE INITIALLY DEFERRED,
 FOREIGN KEY(workspace_id,task_id,adopted_handoff_id) REFERENCES handoffs(workspace_id,task_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE handoffs (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,case_id TEXT NOT NULL,project_id TEXT,
 sequence INTEGER NOT NULL CHECK(sequence>=1),kind TEXT NOT NULL CHECK(kind IN ('initial','update','reassign')),predecessor_id TEXT,
 brief_id TEXT NOT NULL,brief_version INTEGER NOT NULL CHECK(brief_version>=1),
 recipient TEXT NOT NULL CHECK(length(recipient) BETWEEN 1 AND 200),visibility TEXT NOT NULL CHECK(visibility IN ('restricted','public')),
 public_summary TEXT NOT NULL,note TEXT NOT NULL,snapshot_json TEXT NOT NULL CHECK(json_valid(snapshot_json)),
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,prepared_at TEXT NOT NULL,operation_id TEXT NOT NULL,
 UNIQUE(workspace_id,task_id,id),UNIQUE(workspace_id,id),UNIQUE(workspace_id,task_id,sequence),UNIQUE(workspace_id,operation_id),
 FOREIGN KEY(workspace_id,case_id,task_id) REFERENCES tasks(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,task_id,predecessor_id) REFERENCES handoffs(workspace_id,task_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,brief_id,brief_version) REFERENCES brief_versions(workspace_id,document_id,version) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE handoff_contents (
 workspace_id TEXT NOT NULL,handoff_id TEXT NOT NULL,content_id TEXT NOT NULL,
 PRIMARY KEY(workspace_id,handoff_id,content_id),
 FOREIGN KEY(workspace_id,handoff_id) REFERENCES handoffs(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,content_id) REFERENCES stored_contents(workspace_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE collaboration_facts (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,handoff_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),kind TEXT NOT NULL,
 payload_json TEXT NOT NULL CHECK(json_valid(payload_json)),operation_id TEXT NOT NULL,
 UNIQUE(workspace_id,task_id,revision),
 FOREIGN KEY(workspace_id,task_id,handoff_id) REFERENCES handoffs(workspace_id,task_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE collaboration_requests (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,handoff_id TEXT NOT NULL,
 sequence INTEGER NOT NULL CHECK(sequence>=1),kind TEXT NOT NULL CHECK(kind IN ('stop','withdraw','clarification')),
 message TEXT NOT NULL,waiting_for TEXT NOT NULL CHECK(waiting_for IN ('local','external')),
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,created_at TEXT NOT NULL,operation_id TEXT NOT NULL,
 UNIQUE(workspace_id,id),UNIQUE(workspace_id,task_id,id),UNIQUE(workspace_id,handoff_id,sequence),
 FOREIGN KEY(workspace_id,task_id,handoff_id) REFERENCES handoffs(workspace_id,task_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE collaboration_request_events (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,request_id TEXT NOT NULL,
 action TEXT NOT NULL CHECK(action IN ('sent','cancel','answer')),response TEXT NOT NULL,occurred_at TEXT,
 recorded_at TEXT NOT NULL,actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>=1),operation_id TEXT NOT NULL,
 UNIQUE(workspace_id,task_id,revision),
 FOREIGN KEY(workspace_id,task_id,request_id) REFERENCES collaboration_requests(workspace_id,task_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE collaboration_events (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind='task'),subject_id TEXT NOT NULL,
 case_id TEXT NOT NULL,project_id TEXT,task_id TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>=1),
 action TEXT NOT NULL CHECK(action='collaboration_changed'),actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,operation_id TEXT NOT NULL,
 changes_json TEXT NOT NULL CHECK(json_valid(changes_json)),occurred_at TEXT NOT NULL,reason TEXT,
 UNIQUE(workspace_id,task_id,revision),CHECK(subject_id=task_id),
 FOREIGN KEY(workspace_id,case_id,task_id) REFERENCES tasks(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE INDEX handoffs_by_task ON handoffs(workspace_id,task_id,sequence);
CREATE INDEX collaboration_facts_by_handoff ON collaboration_facts(workspace_id,handoff_id,revision);
CREATE INDEX collaboration_events_by_task ON collaboration_events(workspace_id,task_id,occurred_at,id);
${['handoffs','handoff_contents','collaboration_facts','collaboration_requests','collaboration_request_events','collaboration_events'].map(t=>`CREATE TRIGGER ${t}_immutable BEFORE UPDATE ON ${t} BEGIN SELECT RAISE(ABORT,'immutable collaboration history');END;
CREATE TRIGGER ${t}_no_delete BEFORE DELETE ON ${t} BEGIN SELECT RAISE(ABORT,'immutable collaboration history');END;`).join('\n')}
`;
