/** Only the edit baseline; the original workspaces row remains the name authority. */
export const WORKSPACE_HUB_SCHEMA=`
CREATE TABLE workspace_settings (workspace_id TEXT PRIMARY KEY REFERENCES workspaces(id),revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991)) STRICT;
INSERT INTO workspace_settings SELECT id,1 FROM workspaces;
CREATE TRIGGER workspace_settings_identity BEFORE UPDATE OF workspace_id ON workspace_settings BEGIN SELECT RAISE(ABORT,'immutable workspace identity');END;
CREATE TRIGGER workspace_settings_no_delete BEFORE DELETE ON workspace_settings BEGIN SELECT RAISE(ABORT,'workspace settings');END;
`;

export const LOCAL_SETTINGS_SCHEMA=`
CREATE TABLE local_settings (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  actor_id TEXT NOT NULL,
  assistant TEXT NOT NULL,
  recipient TEXT NOT NULL,
  channel TEXT NOT NULL CHECK(channel IN ('copy','manual')),
  revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),
  saved_at TEXT NOT NULL,
  PRIMARY KEY(workspace_id,actor_id)
) STRICT;
`;
