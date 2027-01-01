// v38. The unique draft reference is its submitted terminal state, distinct from discard.
export const GSA_DECISION_SCHEMA=`
CREATE TABLE gsa_decisions(
 id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, actor_id TEXT NOT NULL,
 draft_id TEXT NOT NULL UNIQUE, revision INTEGER NOT NULL,
 case_id TEXT NOT NULL, round_id TEXT NOT NULL, version INTEGER NOT NULL CHECK(version>=1),
 previous TEXT UNIQUE REFERENCES gsa_decisions(id),
 snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),
 UNIQUE(workspace_id,case_id,round_id,version),
 FOREIGN KEY(workspace_id,id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED,
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id),
 FOREIGN KEY(draft_id,revision) REFERENCES gsa_revisions(draft_id,revision)
) STRICT;
CREATE TABLE gsa_bindings(
 decision_id TEXT NOT NULL REFERENCES gsa_decisions(id), node_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('goal','strategy','action')),
 object_id TEXT NOT NULL, effect TEXT NOT NULL CHECK(effect IN ('new','reuse','reference')),
 version INTEGER NOT NULL CHECK(version>=0), revision INTEGER NOT NULL CHECK(revision>=1),
 operation_id TEXT REFERENCES root_operations(id),
 PRIMARY KEY(decision_id,node_id), UNIQUE(decision_id,kind,object_id)
) STRICT;
CREATE UNIQUE INDEX gsa_creation ON gsa_bindings(kind,object_id) WHERE effect='new';
CREATE INDEX gsa_reverse ON gsa_bindings(kind,object_id);
CREATE TABLE gsa_intents(
 decision_id TEXT NOT NULL, node_id TEXT NOT NULL, task_id TEXT NOT NULL REFERENCES tasks(id),
 action TEXT NOT NULL CHECK(action IN ('self','prepare')), day TEXT NOT NULL,
 PRIMARY KEY(decision_id,node_id),
 FOREIGN KEY(decision_id,node_id) REFERENCES gsa_bindings(decision_id,node_id)
) STRICT;
${['gsa_decisions','gsa_bindings','gsa_intents'].map(t=>`
CREATE TRIGGER ${t}_immutable BEFORE UPDATE ON ${t} BEGIN SELECT RAISE(ABORT,'immutable GSA history'); END;
CREATE TRIGGER ${t}_no_delete BEFORE DELETE ON ${t} BEGIN SELECT RAISE(ABORT,'immutable GSA history'); END;`).join('')}
`;
