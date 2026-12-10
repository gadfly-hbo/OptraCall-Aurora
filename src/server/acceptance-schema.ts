/** Additive15→16; prior schema/rows/original bytes remain untouched. */
export const ACCEPTANCE_SCHEMA=`
CREATE TABLE delivery_reviews (
 id TEXT PRIMARY KEY CHECK(length(id)=36),workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,delivery_id TEXT NOT NULL,version INTEGER NOT NULL,
 task_revision INTEGER NOT NULL,decision TEXT NOT NULL CHECK(decision IN ('accepted','supplement','rejected')),note TEXT NOT NULL,
 complete_task INTEGER NOT NULL CHECK(complete_task IN (0,1)),corrects_id TEXT REFERENCES delivery_reviews(id),correction_reason TEXT,
 state_effect TEXT NOT NULL CHECK(state_effect IN ('keep','reopen')),before_status TEXT NOT NULL,after_status TEXT NOT NULL,
 basis_json TEXT NOT NULL CHECK(json_valid(basis_json)),verified_json TEXT NOT NULL CHECK(json_valid(verified_json)),
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,operation_id TEXT NOT NULL,
 UNIQUE(workspace_id,task_id,task_revision),UNIQUE(workspace_id,task_id,delivery_id,version,id),
 CHECK(decision='accepted' OR length(trim(note))>0),CHECK(complete_task=0 OR decision='accepted'),
 CHECK((corrects_id IS NULL AND correction_reason IS NULL AND state_effect='keep') OR (corrects_id IS NOT NULL AND length(trim(correction_reason))>0)),
 FOREIGN KEY(workspace_id,task_id,delivery_id,version) REFERENCES delivery_versions(workspace_id,task_id,delivery_id,version),
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE delivery_gaps (
 id TEXT PRIMARY KEY CHECK(length(id)=36),workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,delivery_id TEXT NOT NULL,version INTEGER NOT NULL,review_id TEXT NOT NULL UNIQUE,
 note TEXT NOT NULL CHECK(length(trim(note))>0),basis_json TEXT NOT NULL CHECK(json_valid(basis_json)),actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,
 UNIQUE(workspace_id,task_id,id),FOREIGN KEY(workspace_id,task_id,delivery_id,version,review_id) REFERENCES delivery_reviews(workspace_id,task_id,delivery_id,version,id)
) STRICT;
CREATE TABLE gap_communications (
 id TEXT PRIMARY KEY CHECK(length(id)=36),workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,gap_id TEXT NOT NULL,
 task_revision INTEGER NOT NULL CHECK(task_revision>=1),kind TEXT NOT NULL CHECK(kind IN ('copied','sent','reply')),evidence TEXT NOT NULL CHECK(length(trim(evidence))>0),occurred_at TEXT,
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,operation_id TEXT NOT NULL,
 FOREIGN KEY(workspace_id,task_id,gap_id) REFERENCES delivery_gaps(workspace_id,task_id,id),
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE gap_responses (
 workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,gap_id TEXT NOT NULL,delivery_id TEXT NOT NULL,version INTEGER NOT NULL,operation_id TEXT NOT NULL,
 PRIMARY KEY(workspace_id,task_id,gap_id,delivery_id,version),
 FOREIGN KEY(workspace_id,task_id,gap_id) REFERENCES delivery_gaps(workspace_id,task_id,id),
 FOREIGN KEY(workspace_id,task_id,delivery_id,version) REFERENCES delivery_versions(workspace_id,task_id,delivery_id,version),
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE professional_review_sources (
 workspace_id TEXT NOT NULL,review_task_id TEXT NOT NULL,task_id TEXT NOT NULL,delivery_id TEXT NOT NULL,version INTEGER NOT NULL,operation_id TEXT NOT NULL,
 PRIMARY KEY(workspace_id,review_task_id),CHECK(review_task_id<>task_id),FOREIGN KEY(workspace_id,review_task_id) REFERENCES tasks(workspace_id,id),
 FOREIGN KEY(workspace_id,task_id,delivery_id,version) REFERENCES delivery_versions(workspace_id,task_id,delivery_id,version),
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE review_opinions (
 review_id TEXT NOT NULL REFERENCES delivery_reviews(id),ordinal INTEGER NOT NULL,workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,
 delivery_id TEXT,version INTEGER,self_completion_id TEXT REFERENCES task_self_completions(id),PRIMARY KEY(review_id,ordinal),
 CHECK((delivery_id IS NOT NULL AND version IS NOT NULL AND self_completion_id IS NULL) OR (delivery_id IS NULL AND version IS NULL AND self_completion_id IS NOT NULL)),
 FOREIGN KEY(workspace_id,task_id,delivery_id,version) REFERENCES delivery_versions(workspace_id,task_id,delivery_id,version)
) STRICT;
CREATE TABLE acceptance_events (
 id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind='task'),subject_id TEXT NOT NULL,case_id TEXT,project_id TEXT,task_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),action TEXT NOT NULL CHECK(action IN ('delivery_reviewed','review_corrected','gap_communicated','review_task_created')),
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,operation_id TEXT NOT NULL,changes_json TEXT NOT NULL CHECK(json_valid(changes_json)),occurred_at TEXT NOT NULL,reason TEXT,
 UNIQUE(workspace_id,task_id,revision),CHECK(subject_id=task_id),FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id),
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id),FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE INDEX reviews_by_delivery ON delivery_reviews(workspace_id,task_id,delivery_id,version,task_revision);
CREATE TRIGGER review_corrects_scope BEFORE INSERT ON delivery_reviews WHEN NEW.corrects_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM delivery_reviews r WHERE r.id=NEW.corrects_id AND r.workspace_id=NEW.workspace_id AND r.task_id=NEW.task_id AND r.delivery_id=NEW.delivery_id AND r.version=NEW.version) BEGIN SELECT RAISE(ABORT,'invalid correction scope');END;
CREATE TRIGGER review_revision_scope BEFORE INSERT ON delivery_reviews WHEN NOT EXISTS(SELECT 1 FROM tasks t WHERE t.workspace_id=NEW.workspace_id AND t.id=NEW.task_id AND t.revision=NEW.task_revision AND t.status=NEW.after_status) OR NEW.corrects_id IS NOT (SELECT id FROM delivery_reviews r WHERE r.workspace_id=NEW.workspace_id AND r.task_id=NEW.task_id AND r.delivery_id=NEW.delivery_id AND r.version=NEW.version ORDER BY r.task_revision DESC LIMIT 1) BEGIN SELECT RAISE(ABORT,'invalid current review scope');END;
CREATE TRIGGER gap_review_scope BEFORE INSERT ON delivery_gaps WHEN NOT EXISTS(SELECT 1 FROM delivery_reviews r WHERE r.id=NEW.review_id AND r.decision='supplement' AND r.note=NEW.note AND r.basis_json=NEW.basis_json) BEGIN SELECT RAISE(ABORT,'invalid supplement scope');END;
CREATE TRIGGER review_opinion_scope BEFORE INSERT ON review_opinions WHEN NOT EXISTS(SELECT 1 FROM delivery_reviews r JOIN professional_review_sources s ON s.workspace_id=r.workspace_id AND s.task_id=r.task_id AND s.delivery_id=r.delivery_id AND s.version=r.version WHERE r.id=NEW.review_id AND r.workspace_id=NEW.workspace_id AND s.review_task_id=NEW.task_id) OR NEW.self_completion_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM task_self_completions f WHERE f.workspace_id=NEW.workspace_id AND f.task_id=NEW.task_id AND f.id=NEW.self_completion_id AND f.action='complete' AND NOT EXISTS(SELECT 1 FROM task_self_completions c WHERE c.corrects_id=f.id)) BEGIN SELECT RAISE(ABORT,'invalid accurate opinion scope');END;
${['delivery_reviews','delivery_gaps','gap_communications','gap_responses','professional_review_sources','review_opinions','acceptance_events'].map(t=>`CREATE TRIGGER ${t}_immutable BEFORE UPDATE ON ${t} BEGIN SELECT RAISE(ABORT,'immutable acceptance fact');END;
CREATE TRIGGER ${t}_no_delete BEFORE DELETE ON ${t} BEGIN SELECT RAISE(ABORT,'immutable acceptance fact');END;`).join('\n')}
`;
