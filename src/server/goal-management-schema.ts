/** Additive schema22. Original schema21 tables/definitions/receipts stay byte-for-byte intact. */
export const GOAL_MANAGEMENT_SCHEMA=`
CREATE TABLE goal_definition_details (
 workspace_id TEXT NOT NULL,goal_id TEXT NOT NULL,version INTEGER NOT NULL,
 definition_revision INTEGER NOT NULL CHECK(definition_revision>=version),
 details_json TEXT NOT NULL CHECK(json_valid(details_json)),reason TEXT NOT NULL,operation_id TEXT NOT NULL,
 PRIMARY KEY(workspace_id,goal_id,version),
 FOREIGN KEY(workspace_id,goal_id,version) REFERENCES goal_definitions(workspace_id,goal_id,version),
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TRIGGER goal_prior_source_scope BEFORE INSERT ON goal_definition_details WHEN json_type(NEW.details_json,'$.priorGoal') IS NOT NULL BEGIN
 SELECT CASE WHEN json_type(NEW.details_json,'$.priorGoal')<>'object' OR json_type(NEW.details_json,'$.priorGoal.version')<>'integer' OR NOT EXISTS(SELECT 1 FROM goal_definitions d WHERE d.workspace_id=NEW.workspace_id AND d.goal_id=json_extract(NEW.details_json,'$.priorGoal.goalId') AND d.version=json_extract(NEW.details_json,'$.priorGoal.version')) THEN RAISE(ABORT,'Goal prior source scope') END;
END;
CREATE TABLE goal_records (
 id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,goal_id TEXT NOT NULL,goal_version INTEGER NOT NULL,
 revision INTEGER NOT NULL CHECK(revision BETWEEN 2 AND 9007199254740991),round INTEGER NOT NULL CHECK(round>=1),
 kind TEXT NOT NULL CHECK(kind IN ('observation','note','judgement','tracking','archive','summary')),
 action TEXT NOT NULL,target_id TEXT,reason TEXT NOT NULL,data_json TEXT NOT NULL CHECK(json_valid(data_json)),
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,operation_id TEXT NOT NULL,
 UNIQUE(workspace_id,goal_id,revision),UNIQUE(workspace_id,goal_id,goal_version,id),UNIQUE(workspace_id,goal_id,id),
 CHECK((kind IN ('observation','note','judgement') AND ((action='record' AND target_id IS NULL) OR (action='correct' AND target_id IS NOT NULL) OR (kind='observation' AND action='withdraw' AND target_id IS NOT NULL))) OR (kind='tracking' AND action IN ('end','restore') AND target_id IS NULL) OR (kind='archive' AND action IN ('archive','unarchive') AND target_id IS NULL) OR (kind='summary' AND action IN ('select','automatic') AND target_id IS NULL)),
 FOREIGN KEY(workspace_id,goal_id,goal_version) REFERENCES goal_definitions(workspace_id,goal_id,version),
 FOREIGN KEY(workspace_id,goal_id,goal_version,target_id) REFERENCES goal_records(workspace_id,goal_id,goal_version,id),
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE INDEX goal_records_by_goal ON goal_records(workspace_id,goal_id,revision DESC);
CREATE TABLE goal_definition_sources (
 workspace_id TEXT NOT NULL,goal_id TEXT NOT NULL,version INTEGER NOT NULL,ordinal INTEGER NOT NULL CHECK(ordinal>=0),snapshot_json TEXT NOT NULL CHECK(json_valid(snapshot_json)),
 PRIMARY KEY(workspace_id,goal_id,version,ordinal),FOREIGN KEY(workspace_id,goal_id,version) REFERENCES goal_definition_details(workspace_id,goal_id,version)
) STRICT;
CREATE TABLE goal_record_sources (
 workspace_id TEXT NOT NULL,goal_id TEXT NOT NULL,record_id TEXT NOT NULL,ordinal INTEGER NOT NULL CHECK(ordinal>=0),snapshot_json TEXT NOT NULL CHECK(json_valid(snapshot_json)),
 PRIMARY KEY(workspace_id,goal_id,record_id,ordinal),FOREIGN KEY(workspace_id,goal_id,record_id) REFERENCES goal_records(workspace_id,goal_id,id)
) STRICT;
CREATE TRIGGER goal_record_correction_scope BEFORE INSERT ON goal_records WHEN NEW.target_id IS NOT NULL BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM goal_records r WHERE r.workspace_id=NEW.workspace_id AND r.goal_id=NEW.goal_id AND r.goal_version=NEW.goal_version AND r.id=NEW.target_id AND r.kind=NEW.kind AND r.action<>'withdraw') OR EXISTS(SELECT 1 FROM goal_records r WHERE r.workspace_id=NEW.workspace_id AND r.target_id=NEW.target_id) THEN RAISE(ABORT,'Goal correction scope') END;
END;
${['goal_definition_details','goal_records','goal_definition_sources','goal_record_sources'].map(t=>`CREATE TRIGGER ${t}_immutable BEFORE UPDATE ON ${t} BEGIN SELECT RAISE(ABORT,'immutable Goal management history');END;CREATE TRIGGER ${t}_no_delete BEFORE DELETE ON ${t} BEGIN SELECT RAISE(ABORT,'formal Goal management history');END;`).join('\n')}
`;
