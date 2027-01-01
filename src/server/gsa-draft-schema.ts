export const GSA_DRAFT_SCHEMA=`
CREATE TABLE gsa_drafts(
 id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, actor_id TEXT NOT NULL, generation TEXT NOT NULL,
 conversation TEXT NOT NULL, target TEXT NOT NULL, binding TEXT NOT NULL,
 head INTEGER NOT NULL CHECK(head>0),
 discarded INTEGER NOT NULL DEFAULT 0 CHECK(discarded IN (0,1)),
 UNIQUE(workspace_id,actor_id,generation,conversation)
) STRICT;
CREATE TABLE gsa_revisions(
 draft_id TEXT NOT NULL REFERENCES gsa_drafts(id), revision INTEGER NOT NULL CHECK(revision>0),
 restored_from INTEGER, metadata TEXT NOT NULL, content TEXT NOT NULL, digest TEXT NOT NULL, created_at TEXT NOT NULL,
 PRIMARY KEY(draft_id,revision),
 FOREIGN KEY(draft_id,restored_from) REFERENCES gsa_revisions(draft_id,revision)
) STRICT;
CREATE TABLE gsa_conflicts(
 id INTEGER PRIMARY KEY, draft_id TEXT NOT NULL, base INTEGER NOT NULL, content TEXT NOT NULL,
 digest TEXT NOT NULL, created_at TEXT NOT NULL,
 FOREIGN KEY(draft_id,base) REFERENCES gsa_revisions(draft_id,revision)
) STRICT;`;
