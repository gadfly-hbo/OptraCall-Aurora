// Keep the original operation as the only receipt. This index pins revision and owner.
export const CLOUD_SCHEMA='CREATE TABLE cloud_connections ('+
 'workspace_id TEXT NOT NULL REFERENCES workspaces(id), actor_id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>0),'+
 'operation_id TEXT NOT NULL UNIQUE REFERENCES root_operations(id) DEFERRABLE INITIALLY DEFERRED,'+
 'PRIMARY KEY(workspace_id,actor_id,revision)) STRICT;';

export const PROVISION_SCHEMA='CREATE TABLE cloud_catalogues(workspace_id TEXT,actor_id TEXT,route TEXT,catalogue TEXT NOT NULL,PRIMARY KEY(workspace_id,actor_id,route)) STRICT;'+
 'CREATE TABLE cloud_knowledge(operation_id TEXT PRIMARY KEY REFERENCES root_operations(id) DEFERRABLE INITIALLY DEFERRED,'+
 'workspace_id TEXT NOT NULL,actor_id TEXT NOT NULL,route TEXT NOT NULL,asset_id TEXT NOT NULL,selection TEXT NOT NULL,'+
 'destination TEXT NOT NULL,payload TEXT NOT NULL,phase TEXT NOT NULL,reason TEXT NOT NULL,updated_at TEXT NOT NULL,receipt TEXT) STRICT;'+
 'CREATE INDEX cloud_knowledge_owner ON cloud_knowledge(workspace_id,actor_id,route,asset_id);';
