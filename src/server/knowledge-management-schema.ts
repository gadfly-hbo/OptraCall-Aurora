/** Additive18→19. No backfilled events or changes to immutable content identity. */
export const KNOWLEDGE_MANAGEMENT_SCHEMA=`
CREATE TABLE knowledge_management_events (
 id TEXT PRIMARY KEY CHECK(length(id)=36),workspace_id TEXT NOT NULL,knowledge_id TEXT NOT NULL,
 asset_revision INTEGER NOT NULL CHECK(asset_revision BETWEEN 2 AND 9007199254740991),base_version INTEGER NOT NULL CHECK(base_version BETWEEN 1 AND 9007199254740991),
 action TEXT NOT NULL CHECK(action IN ('note','archive','unarchive','retire','restore')),text TEXT NOT NULL CHECK(action NOT IN ('note','retire') OR length(CAST(trim(text) AS BLOB))>0),
 archived INTEGER NOT NULL CHECK(archived IN (0,1)),retired INTEGER NOT NULL CHECK(retired IN (0,1)),retirement_note TEXT,
 actor_id TEXT NOT NULL CHECK(length(actor_id)>0),actor_name TEXT NOT NULL CHECK(length(actor_name)>0),recorded_at TEXT NOT NULL,operation_id TEXT NOT NULL,
 UNIQUE(workspace_id,knowledge_id,asset_revision),
 CHECK((retired=0 AND retirement_note IS NULL) OR (retired=1 AND retirement_note IS NOT NULL AND length(CAST(trim(retirement_note) AS BLOB))>0)),
 CHECK((action<>'archive' OR archived=1) AND (action<>'unarchive' OR archived=0) AND (action<>'retire' OR retired=1) AND (action<>'restore' OR retired=0)),
 FOREIGN KEY(workspace_id,knowledge_id) REFERENCES knowledge_assets(workspace_id,id),
 FOREIGN KEY(workspace_id,knowledge_id,base_version) REFERENCES knowledge_versions(workspace_id,knowledge_id,version),
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE INDEX knowledge_management_by_asset ON knowledge_management_events(workspace_id,knowledge_id,asset_revision DESC);
CREATE TRIGGER knowledge_management_revision BEFORE INSERT ON knowledge_management_events WHEN NOT EXISTS(SELECT 1 FROM knowledge_assets a WHERE a.workspace_id=NEW.workspace_id AND a.id=NEW.knowledge_id AND a.revision=NEW.asset_revision AND a.current_version>=NEW.base_version) BEGIN SELECT RAISE(ABORT,'management revision mismatch');END;
CREATE TRIGGER knowledge_management_immutable BEFORE UPDATE ON knowledge_management_events BEGIN SELECT RAISE(ABORT,'immutable knowledge management');END;
CREATE TRIGGER knowledge_management_no_delete BEFORE DELETE ON knowledge_management_events BEGIN SELECT RAISE(ABORT,'immutable knowledge management');END;
`;

// Typed extension of an immutable management entry. No backfill of old notes.
export const KNOWLEDGE_OUTBOUND_SCHEMA=`
CREATE TABLE knowledge_outbound_events (
 event_id TEXT PRIMARY KEY REFERENCES knowledge_management_events(id),
 blocked INTEGER NOT NULL CHECK(blocked IN (0,1))
) STRICT;
CREATE TRIGGER knowledge_outbound_immutable BEFORE UPDATE ON knowledge_outbound_events BEGIN SELECT RAISE(ABORT,'immutable knowledge outbound');END;
CREATE TRIGGER knowledge_outbound_no_delete BEFORE DELETE ON knowledge_outbound_events BEGIN SELECT RAISE(ABORT,'immutable knowledge outbound');END;
`;
