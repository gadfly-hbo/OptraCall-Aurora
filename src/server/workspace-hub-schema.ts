/** Only the edit baseline; the original workspaces row remains the name authority. */
export const WORKSPACE_HUB_SCHEMA=`
CREATE TABLE workspace_settings (workspace_id TEXT PRIMARY KEY REFERENCES workspaces(id),revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991)) STRICT;
INSERT INTO workspace_settings SELECT id,1 FROM workspaces;
CREATE TRIGGER workspace_settings_identity BEFORE UPDATE OF workspace_id ON workspace_settings BEGIN SELECT RAISE(ABORT,'immutable workspace identity');END;
CREATE TRIGGER workspace_settings_no_delete BEFORE DELETE ON workspace_settings BEGIN SELECT RAISE(ABORT,'workspace settings');END;
`;

function localSettingsSchema(channels:string){return `
CREATE TABLE local_settings (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  actor_id TEXT NOT NULL,
  assistant TEXT NOT NULL,
  recipient TEXT NOT NULL,
  channel TEXT NOT NULL CHECK(channel IN (${channels})),
  revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),
  saved_at TEXT NOT NULL,
  PRIMARY KEY(workspace_id,actor_id)
) STRICT;
`;}
export const LOCAL_SETTINGS_SCHEMA=localSettingsSchema("'copy','manual'");
export const MARKET_SETTINGS_SCHEMA=`
ALTER TABLE local_settings RENAME TO previous_local_settings;
${localSettingsSchema("'copy','manual','directed','open'")}
INSERT INTO local_settings SELECT * FROM previous_local_settings;
DROP TABLE previous_local_settings;
`;

export const MODEL_SETTINGS_SCHEMA=`
CREATE TABLE model_settings (
 workspace_id TEXT NOT NULL REFERENCES workspaces(id), actor_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),
 operation_id TEXT NOT NULL UNIQUE,
 provider TEXT NOT NULL, model TEXT NOT NULL, route TEXT NOT NULL, saved_at TEXT NOT NULL,
 PRIMARY KEY(workspace_id,actor_id,revision)
) STRICT;
CREATE TABLE model_checks (
 sequence INTEGER PRIMARY KEY,
 workspace_id TEXT NOT NULL, actor_id TEXT NOT NULL, revision INTEGER NOT NULL,
 operation_id TEXT UNIQUE NOT NULL, started_at TEXT NOT NULL, finished_at TEXT, usage TEXT,
 state TEXT NOT NULL CHECK(state IN ('balance','organization','summary','parameter','unknown','verified','credential','auth','model','quota','network','cancelled','failed')),
 CHECK((finished_at IS NULL)=(state='unknown')),
 FOREIGN KEY(workspace_id,actor_id,revision) REFERENCES model_settings(workspace_id,actor_id,revision)
) STRICT;
CREATE INDEX model_check_history ON model_checks(workspace_id,actor_id,revision,sequence);
`;
