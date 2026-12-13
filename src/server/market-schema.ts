export const MARKET_SCHEMA=`
CREATE TABLE market_intents(
 operation TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, task_id TEXT NOT NULL, handoff_id TEXT NOT NULL,
 actor_id TEXT NOT NULL, connection TEXT NOT NULL, request_hash TEXT NOT NULL, parent TEXT NOT NULL,
 event TEXT NOT NULL CHECK(json_valid(event)), state TEXT NOT NULL CHECK(state IN('pending','unknown','confirmed','cancelled','conflict')),
 created_at TEXT NOT NULL, checked_at TEXT,
 FOREIGN KEY(workspace_id,task_id,handoff_id) REFERENCES handoffs(workspace_id,task_id,id)
) STRICT;
CREATE UNIQUE INDEX market_current ON market_intents(workspace_id,task_id) WHERE state IN('pending','unknown');
CREATE TABLE market_receipts(
 workspace_id TEXT NOT NULL, task_id TEXT NOT NULL, handoff_id TEXT NOT NULL,
 operation TEXT NOT NULL, sha TEXT NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload)), recorded_at TEXT NOT NULL,
 PRIMARY KEY(workspace_id,task_id,operation), UNIQUE(sha),
 FOREIGN KEY(workspace_id,task_id,handoff_id) REFERENCES handoffs(workspace_id,task_id,id)
) STRICT;`;
