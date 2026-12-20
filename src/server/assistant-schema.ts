// Native messages and tool responses belong to Pi. Only keep links, drafts and recovery state here.
export const ASSISTANT_SCHEMA=`
CREATE TABLE assistant_threads (
 conversation TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES workspaces(id),
 actor_id TEXT NOT NULL, target TEXT, revision INTEGER NOT NULL CHECK(revision>0),
 input TEXT NOT NULL, scope TEXT NOT NULL, updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX assistant_owner ON assistant_threads(workspace_id,actor_id,updated_at);
CREATE TABLE assistant_turns (
 sequence INTEGER PRIMARY KEY, conversation TEXT NOT NULL REFERENCES assistant_threads(conversation),
 operation_id TEXT NOT NULL UNIQUE REFERENCES root_operations(id) DEFERRABLE INITIALLY DEFERRED, revision INTEGER NOT NULL,
 model TEXT NOT NULL, started_at TEXT NOT NULL, finished_at TEXT,
 state TEXT NOT NULL CHECK(state IN ('unknown','cancelled','failed','done')),
 error TEXT NOT NULL, range_key TEXT NOT NULL, sources TEXT NOT NULL, suggestions TEXT NOT NULL, activity TEXT NOT NULL,
 CHECK((finished_at IS NULL)=(state='unknown'))
) STRICT;
CREATE INDEX assistant_history ON assistant_turns(conversation,sequence);
`;
export const ASSISTANCE_SCHEMA=`
 CREATE TABLE assistant_preferences (
  workspace_id TEXT NOT NULL, actor_id TEXT NOT NULL, settings TEXT NOT NULL CHECK(json_valid(settings)),
  PRIMARY KEY(workspace_id,actor_id)
 ) STRICT;
 CREATE TABLE assistant_usage (
  id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, actor_id TEXT NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload))
 ) STRICT;
`;
