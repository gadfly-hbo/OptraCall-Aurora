-- main 9736d0e, populated aurora-v24 upgraded by openWorkspaceStore. Apply after aurora-v24/database.sql.
CREATE TABLE workspace_settings (workspace_id TEXT PRIMARY KEY REFERENCES workspaces(id),revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991)) STRICT;
CREATE TRIGGER workspace_settings_identity BEFORE UPDATE OF workspace_id ON workspace_settings BEGIN SELECT RAISE(ABORT,'immutable workspace identity');END;
CREATE TRIGGER workspace_settings_no_delete BEFORE DELETE ON workspace_settings BEGIN SELECT RAISE(ABORT,'workspace settings');END;
INSERT INTO workspace_settings VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82',1);
PRAGMA user_version=25;
