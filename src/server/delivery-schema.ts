import type {DatabaseSync} from 'node:sqlite';
/** Additive14→15. Originals remain immutable; later material bindings append facts. */
export const DELIVERY_SCHEMA=`
CREATE TABLE deliveries (
 id TEXT PRIMARY KEY CHECK(length(id)=36),workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,created_at TEXT NOT NULL,
 UNIQUE(workspace_id,task_id,id),FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id)
) STRICT;
CREATE TABLE delivery_versions (
 workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,delivery_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version BETWEEN 1 AND 9007199254740991),
 case_id TEXT,project_id TEXT,task_revision INTEGER NOT NULL CHECK(task_revision>=1),kind TEXT NOT NULL CHECK(kind IN ('stage','final')),
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 200),summary TEXT NOT NULL,done TEXT NOT NULL,not_done TEXT NOT NULL,evidence TEXT NOT NULL,limits TEXT NOT NULL,
 source_author TEXT,source_occurred_at TEXT,basis_kind TEXT NOT NULL CHECK(basis_kind IN ('handoff','local-assessment')),
 handoff_id TEXT,adoption_fact_id TEXT,brief_id TEXT NOT NULL,brief_version INTEGER NOT NULL CHECK(brief_version>=1),basis_json TEXT NOT NULL CHECK(json_valid(basis_json)),
 replaces_id TEXT,replaces_version INTEGER,actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,operation_id TEXT NOT NULL,
 PRIMARY KEY(workspace_id,task_id,delivery_id,version),UNIQUE(workspace_id,task_id,task_revision),
 CHECK((basis_kind='handoff' AND handoff_id IS NOT NULL AND adoption_fact_id IS NOT NULL) OR (basis_kind='local-assessment' AND handoff_id IS NULL AND adoption_fact_id IS NULL)),
 CHECK((replaces_id IS NULL AND replaces_version IS NULL) OR (replaces_id IS NOT NULL AND replaces_version IS NOT NULL)),
 FOREIGN KEY(workspace_id,task_id,delivery_id) REFERENCES deliveries(workspace_id,task_id,id),
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id),
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id),
 FOREIGN KEY(workspace_id,task_id,handoff_id) REFERENCES handoffs(workspace_id,task_id,id),
 FOREIGN KEY(adoption_fact_id) REFERENCES collaboration_facts(id),
 FOREIGN KEY(workspace_id,brief_id,brief_version) REFERENCES brief_versions(workspace_id,document_id,version),
 FOREIGN KEY(workspace_id,task_id,replaces_id,replaces_version) REFERENCES delivery_versions(workspace_id,task_id,delivery_id,version),
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE delivery_materials (
 id TEXT PRIMARY KEY CHECK(length(id)=36),workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,delivery_id TEXT NOT NULL,version INTEGER NOT NULL,
 ordinal INTEGER NOT NULL CHECK(ordinal>=0),kind TEXT NOT NULL CHECK(kind IN ('body','file','link','missing')),name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 255),
 required INTEGER NOT NULL CHECK(required IN (0,1)),url TEXT,original_content_id TEXT,expected_sha256 TEXT,expected_size INTEGER,
 UNIQUE(workspace_id,task_id,delivery_id,version,id),UNIQUE(workspace_id,task_id,delivery_id,version,ordinal),
 CHECK((expected_sha256 IS NULL AND expected_size IS NULL) OR (expected_sha256 IS NOT NULL AND expected_size IS NOT NULL AND length(expected_sha256)=64 AND expected_size>=0)),
 CHECK((kind IN ('body','file') AND original_content_id IS NOT NULL AND url IS NULL AND expected_sha256 IS NOT NULL)
 OR (kind='link' AND original_content_id IS NULL AND required=0 AND url IS NOT NULL AND expected_sha256 IS NULL)
 OR (kind='missing' AND original_content_id IS NULL AND url IS NULL)),
 FOREIGN KEY(workspace_id,task_id,delivery_id,version) REFERENCES delivery_versions(workspace_id,task_id,delivery_id,version),
 FOREIGN KEY(workspace_id,original_content_id) REFERENCES stored_contents(workspace_id,id)
) STRICT;
CREATE TABLE delivery_material_receipts (
 id TEXT PRIMARY KEY CHECK(length(id)=36),workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,delivery_id TEXT NOT NULL,version INTEGER NOT NULL,material_id TEXT NOT NULL,
 content_id TEXT NOT NULL,sha256 TEXT NOT NULL CHECK(length(sha256)=64),size_bytes INTEGER NOT NULL CHECK(size_bytes>=0),task_revision INTEGER NOT NULL,
 reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 5000),actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,operation_id TEXT NOT NULL,
 UNIQUE(workspace_id,task_id,task_revision),
 FOREIGN KEY(workspace_id,task_id,delivery_id,version,material_id) REFERENCES delivery_materials(workspace_id,task_id,delivery_id,version,id),
 FOREIGN KEY(workspace_id,content_id) REFERENCES stored_contents(workspace_id,id),
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE delivery_events (
 id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind='task'),subject_id TEXT NOT NULL,case_id TEXT,project_id TEXT,task_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),action TEXT NOT NULL CHECK(action IN ('delivery_received','delivery_repaired')),
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,operation_id TEXT NOT NULL,changes_json TEXT NOT NULL CHECK(json_valid(changes_json)),occurred_at TEXT NOT NULL,reason TEXT,
 UNIQUE(workspace_id,task_id,revision),CHECK(subject_id=task_id),
 FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id),FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id),
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id),
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE INDEX deliveries_by_task ON delivery_versions(workspace_id,task_id,recorded_at,delivery_id,version);
CREATE INDEX delivery_receipts_by_item ON delivery_material_receipts(workspace_id,task_id,delivery_id,version,material_id,task_revision);
CREATE TRIGGER delivery_version_scope BEFORE INSERT ON delivery_versions WHEN NOT EXISTS(
 SELECT 1 FROM tasks t JOIN brief_documents b ON b.workspace_id=t.workspace_id AND b.task_id=t.id
 WHERE t.workspace_id=NEW.workspace_id AND t.id=NEW.task_id AND t.case_id IS NEW.case_id AND t.project_id IS NEW.project_id AND t.revision=NEW.task_revision AND b.id=NEW.brief_id
) BEGIN SELECT RAISE(ABORT,'invalid delivery Task or Brief scope');END;
CREATE TRIGGER delivery_adoption_scope BEFORE INSERT ON delivery_versions WHEN NEW.basis_kind='handoff' AND NOT EXISTS(SELECT 1 FROM collaboration_facts f JOIN handoffs h ON h.workspace_id=f.workspace_id AND h.task_id=f.task_id AND h.id=f.handoff_id WHERE f.id=NEW.adoption_fact_id AND f.workspace_id=NEW.workspace_id AND f.task_id=NEW.task_id AND f.handoff_id=NEW.handoff_id AND f.kind IN ('accepted','adopted') AND json_extract(f.payload_json,'$.applied')=1 AND h.brief_version=NEW.brief_version AND h.brief_id=NEW.brief_id) BEGIN SELECT RAISE(ABORT,'invalid delivery adoption scope');END;
CREATE TRIGGER delivery_version_sequence BEFORE INSERT ON delivery_versions WHEN NEW.version!=(SELECT coalesce(max(version),0)+1 FROM delivery_versions WHERE workspace_id=NEW.workspace_id AND task_id=NEW.task_id AND delivery_id=NEW.delivery_id)
 BEGIN SELECT RAISE(ABORT,'delivery version must advance once');END;
${['deliveries','delivery_versions','delivery_materials','delivery_material_receipts','delivery_events'].map(t=>`CREATE TRIGGER ${t}_immutable BEFORE UPDATE ON ${t} BEGIN SELECT RAISE(ABORT,'immutable delivery record');END;
CREATE TRIGGER ${t}_no_delete BEFORE DELETE ON ${t} BEGIN SELECT RAISE(ABORT,'immutable delivery record');END;`).join('\n')}
`;
export function deliveryTableExists(db:Pick<DatabaseSync,'prepare'>):boolean{return !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='delivery_versions'").get();}
