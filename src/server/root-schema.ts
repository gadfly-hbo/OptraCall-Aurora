import {GSA_DECISION_SCHEMA} from './gsa-decision-schema.ts';
import {GSA_DRAFT_SCHEMA} from './gsa-draft-schema.ts';
import {MEMORY_SCHEMA} from './memory-schema.ts';
import {AGENT_MAIL_SCHEMA} from './agent-mail-schema.ts';
import {MARKET_SCHEMA} from './market-schema.ts';
import {PROVISION_SCHEMA,CLOUD_SCHEMA} from './cloud/schema.ts';
import {ASSISTANT_SCHEMA,ASSISTANCE_SCHEMA} from './assistant-schema.ts';
import {WORKSPACE_HUB_SCHEMA,LOCAL_SETTINGS_SCHEMA,MARKET_SETTINGS_SCHEMA,MODEL_SETTINGS_SCHEMA} from './workspace-hub-schema.ts';
import {BUSINESS_MATERIAL_SCHEMA} from './business-material-schema.ts';
import {MATERIAL_SCHEMA} from './material-schema.ts';
import {GOAL_MANAGEMENT_SCHEMA} from './goal-management-schema.ts';
import {KNOWLEDGE_RECEPTION_SCHEMA} from './knowledge-reception-schema.ts';
import {KNOWLEDGE_MANAGEMENT_SCHEMA,KNOWLEDGE_OUTBOUND_SCHEMA} from './knowledge-management-schema.ts';
import {migrateKnowledgePackageSchema} from './knowledge-package-schema.ts';
import {KNOWLEDGE_SCHEMA} from './knowledge-schema.ts';
import {KNOWLEDGE_SOURCE_SCHEMA} from './knowledge-source-schema.ts';
import {ACCEPTANCE_SCHEMA} from './acceptance-schema.ts';
import {DELIVERY_SCHEMA} from './delivery-schema.ts';
import {SELF_COMPLETION_SCHEMA} from './self-completion-schema.ts';
import {CASE_STRATEGY_SCHEMA} from './case-strategy-schema.ts';
import {GOAL_SCHEMA} from './goal-schema.ts';
import {CASE_PLANNING_SCHEMA} from './case-planning-schema.ts';
import {COLLABORATION_SCHEMA} from './collaboration-schema.ts';
import {CONTENT_SCHEMA} from './content-schema.ts';
import { BRIEF_SCHEMA } from './brief-schema.ts';
import { DatabaseSync } from 'node:sqlite';
import { PROJECT_RECORD_SCHEMA } from './project-record-schema.ts';
import { CASE_RECORD_SCHEMA } from './case-record-schema.ts';
import { TASK_SCHEMA } from './task-schema.ts';
import {migrateTaskAlignmentSchema} from './task-alignment-schema.ts';

export const SCHEMA_VERSION = 38;
export const WORKSPACE_SCHEMA = `CREATE TABLE workspaces (
  singleton INTEGER NOT NULL PRIMARY KEY CHECK (singleton = 1),
  id TEXT NOT NULL UNIQUE CHECK (length(id) > 0),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  created_at TEXT NOT NULL
) STRICT`;

const common = `
  id TEXT NOT NULL PRIMARY KEY CHECK(length(id)=36),
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
  code TEXT NOT NULL CHECK(length(code)>0),
  name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 200),
  creator_id TEXT NOT NULL CHECK(length(creator_id)>0),
  creator_name TEXT NOT NULL CHECK(length(creator_name)>0),
  owner_json TEXT CHECK(owner_json IS NULL OR json_valid(owner_json)),
  revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL`;
const identityConstraints = 'UNIQUE(workspace_id, id), UNIQUE(workspace_id, code)';

export const ROOT_SCHEMA = `
CREATE TABLE cases (${common},
  background TEXT NOT NULL, expected_outcome TEXT NOT NULL,
  priority TEXT NOT NULL CHECK(priority IN ('high','normal','low')),
  status TEXT NOT NULL CHECK(status IN ('active','observing','closed')),
  round INTEGER NOT NULL CHECK(round>=1), ${identityConstraints}
) STRICT;
CREATE TABLE projects (${common},
  case_id TEXT NOT NULL,
  scope TEXT NOT NULL, expected_delivery TEXT NOT NULL,
  due_date TEXT CHECK(due_date IS NULL OR length(due_date)=10),
  status TEXT NOT NULL CHECK(status IN ('active','closed')),
  ${identityConstraints}, UNIQUE(workspace_id, case_id, id),
  FOREIGN KEY(workspace_id, case_id) REFERENCES cases(workspace_id, id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE tasks (${common},
  case_id TEXT NOT NULL, project_id TEXT,
  summary TEXT NOT NULL, purpose TEXT NOT NULL,
  due_date TEXT CHECK(due_date IS NULL OR length(due_date)=10),
  priority TEXT NOT NULL CHECK(priority IN ('high','normal','low')),
  status TEXT NOT NULL CHECK(status IN ('draft','ready','queued','running','review','changes','done','terminated')),
  ${identityConstraints}, UNIQUE(workspace_id,case_id,id),
  FOREIGN KEY(workspace_id, case_id) REFERENCES cases(workspace_id, id) ON DELETE RESTRICT,
  FOREIGN KEY(workspace_id, case_id, project_id) REFERENCES projects(workspace_id, case_id, id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE root_counters (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
  kind TEXT NOT NULL CHECK(kind IN ('case','project','task')),
  value INTEGER NOT NULL CHECK(value BETWEEN 1 AND 9007199254740991),
  PRIMARY KEY(workspace_id,kind)
) STRICT;
CREATE TABLE root_operations (
  id TEXT NOT NULL PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
  actor_id TEXT NOT NULL,
  request_digest TEXT NOT NULL CHECK(length(request_digest)=64),
  result_json TEXT NOT NULL CHECK(json_valid(result_json)),
  created_at TEXT NOT NULL,
  UNIQUE(workspace_id,id)
) STRICT;
CREATE TABLE root_events (
  id TEXT NOT NULL PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
  kind TEXT NOT NULL CHECK(kind IN ('case','project','task')),
  subject_id TEXT NOT NULL,
  case_id TEXT NOT NULL, project_id TEXT, task_id TEXT,
  revision INTEGER NOT NULL CHECK(revision>=1),
  action TEXT NOT NULL CHECK(action IN ('created','renamed')),
  actor_id TEXT NOT NULL, actor_name TEXT NOT NULL,
  operation_id TEXT NOT NULL,
  changes_json TEXT NOT NULL CHECK(json_valid(changes_json)),
  occurred_at TEXT NOT NULL,
  UNIQUE(workspace_id,kind,subject_id,revision),
  CHECK((kind='case' AND subject_id=case_id AND project_id IS NULL AND task_id IS NULL)
    OR (kind='project' AND subject_id=project_id AND task_id IS NULL)
    OR (kind='task' AND subject_id=task_id)),
  FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(workspace_id,case_id,task_id) REFERENCES tasks(workspace_id,case_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE INDEX projects_by_case ON projects(workspace_id,case_id);
CREATE INDEX tasks_by_case ON tasks(workspace_id,case_id);
CREATE INDEX tasks_by_project ON tasks(workspace_id,project_id);
CREATE INDEX root_events_by_case ON root_events(workspace_id,case_id,occurred_at,id);
${(['cases', 'projects', 'tasks'] as const).map(table => `
CREATE TRIGGER ${table}_identity BEFORE UPDATE OF id,workspace_id,code,creator_id,creator_name,created_at${table === 'cases' ? '' : ',case_id'} ON ${table}
BEGIN SELECT RAISE(ABORT,'immutable root identity'); END;
CREATE TRIGGER ${table}_no_delete BEFORE DELETE ON ${table}
BEGIN SELECT RAISE(ABORT,'formal roots cannot be deleted'); END;`).join('\n')}
${['root_events', 'root_operations'].map(table => `
CREATE TRIGGER ${table}_immutable BEFORE UPDATE ON ${table} BEGIN SELECT RAISE(ABORT,'immutable history'); END;
CREATE TRIGGER ${table}_no_delete BEFORE DELETE ON ${table} BEGIN SELECT RAISE(ABORT,'immutable history'); END;`).join('\n')}
`;

/** Additive v2→v3 migration: preserve all I01 roots, events and receipts verbatim. */
export const CASE_PROJECT_SCHEMA = `
ALTER TABLE projects ADD COLUMN round INTEGER NOT NULL DEFAULT 1 CHECK(round>=1);
CREATE TABLE cp_events (
 id TEXT NOT NULL PRIMARY KEY,
 workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
 kind TEXT NOT NULL CHECK(kind IN ('case','project')), subject_id TEXT NOT NULL,
 case_id TEXT NOT NULL, project_id TEXT,
 revision INTEGER NOT NULL CHECK(revision>=1),
 action TEXT NOT NULL CHECK(action IN ('updated','status_changed','closed','reopened')),
 actor_id TEXT NOT NULL, actor_name TEXT NOT NULL,
 operation_id TEXT NOT NULL, changes_json TEXT NOT NULL CHECK(json_valid(changes_json)),
 occurred_at TEXT NOT NULL, reason TEXT, record_id TEXT,
 UNIQUE(workspace_id,kind,subject_id,revision),
 CHECK((kind='case' AND subject_id=case_id AND project_id IS NULL) OR (kind='project' AND subject_id=project_id)),
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE INDEX cp_events_by_case ON cp_events(workspace_id,case_id,occurred_at,id);
CREATE TABLE root_closures (
 id TEXT NOT NULL PRIMARY KEY,
 workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
 kind TEXT NOT NULL CHECK(kind IN ('case','project')), root_id TEXT NOT NULL,
 case_id TEXT NOT NULL, project_id TEXT,
 round INTEGER NOT NULL CHECK(round>=1), revision INTEGER NOT NULL CHECK(revision>=1),
 outcome TEXT NOT NULL CHECK(outcome IN ('completed','terminated')),
 reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 5000),
 actor_id TEXT NOT NULL, actor_name TEXT NOT NULL, occurred_at TEXT NOT NULL,
 snapshot_json TEXT NOT NULL CHECK(json_valid(snapshot_json)),
 UNIQUE(workspace_id,id), UNIQUE(workspace_id,kind,root_id,round),
 CHECK((kind='case' AND root_id=case_id AND project_id IS NULL) OR (kind='project' AND root_id=project_id)),
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE root_reopens (
 id TEXT NOT NULL PRIMARY KEY,
 workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
 closure_id TEXT NOT NULL UNIQUE,
 new_round INTEGER NOT NULL CHECK(new_round>=2),
 reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 5000),
 actor_id TEXT NOT NULL, actor_name TEXT NOT NULL, occurred_at TEXT NOT NULL,
 FOREIGN KEY(workspace_id,closure_id) REFERENCES root_closures(workspace_id,id) ON DELETE RESTRICT
) STRICT;
${['cp_events', 'root_closures', 'root_reopens'].map(table => `
CREATE TRIGGER ${table}_immutable BEFORE UPDATE ON ${table} BEGIN SELECT RAISE(ABORT,'immutable history'); END;
CREATE TRIGGER ${table}_no_delete BEFORE DELETE ON ${table} BEGIN SELECT RAISE(ABORT,'immutable history'); END;`).join('\n')}
`;

function signature(db: DatabaseSync): string {
  return JSON.stringify(db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*' ORDER BY type,name").all()
    .map(row => ({ ...row, sql: String(row.sql).replace(/\s+/gu, ' ').trim() })));
}
const expected = new Map<number, string>();
/** Verify executable schema too: an unexpected trigger must never run on upgrade. */
export function hasExpectedSchema(db: DatabaseSync, version: number): boolean {
  if (!expected.has(version)) {
    const reference = new DatabaseSync(':memory:');
    try {
      reference.exec(WORKSPACE_SCHEMA);
      if (version >= 2) reference.exec(ROOT_SCHEMA);
      if (version >= 3) reference.exec(CASE_PROJECT_SCHEMA);
      if (version >= 4) reference.exec(CASE_RECORD_SCHEMA);
      if (version >= 5) reference.exec(PROJECT_RECORD_SCHEMA);
      if (version >= 6) reference.exec(TASK_SCHEMA);
      if (version >= 7) reference.exec(BRIEF_SCHEMA);
      if (version >= 8) reference.exec(CONTENT_SCHEMA);
      if (version >= 9) reference.exec(COLLABORATION_SCHEMA);
      if (version >= 10) {
        reference.exec('PRAGMA foreign_keys = OFF; BEGIN IMMEDIATE');
        migrateTaskAlignmentSchema(reference);
        reference.exec('COMMIT');
      }
      if(version>=11)reference.exec(CASE_PLANNING_SCHEMA);
      if(version>=12)reference.exec(GOAL_SCHEMA);
      if(version>=13)reference.exec(CASE_STRATEGY_SCHEMA);
      if(version>=14)reference.exec(SELF_COMPLETION_SCHEMA);
      if(version>=15)reference.exec(DELIVERY_SCHEMA);
      if(version>=16)reference.exec(ACCEPTANCE_SCHEMA);
      if(version>=17)reference.exec(KNOWLEDGE_SCHEMA);
      if(version>=18)reference.exec(KNOWLEDGE_SOURCE_SCHEMA);
      if(version>=19)reference.exec(KNOWLEDGE_MANAGEMENT_SCHEMA);
      if(version>=20)migrateKnowledgePackageSchema(reference);
      if(version>=21)reference.exec(KNOWLEDGE_RECEPTION_SCHEMA);
      if(version>=22)reference.exec(GOAL_MANAGEMENT_SCHEMA);
      if(version>=23)reference.exec(MATERIAL_SCHEMA);
      if(version>=24)reference.exec(BUSINESS_MATERIAL_SCHEMA);
      if(version>=25)reference.exec(WORKSPACE_HUB_SCHEMA);
      if(version>=26)reference.exec(LOCAL_SETTINGS_SCHEMA);
      if(version>=27)reference.exec(MODEL_SETTINGS_SCHEMA);
      if(version>=28)reference.exec(ASSISTANT_SCHEMA);
      if(version>=29)reference.exec(CLOUD_SCHEMA);
      if(version>=30)reference.exec(PROVISION_SCHEMA);
      if(version>=31)reference.exec(MARKET_SCHEMA);
      if(version>=32)reference.exec(KNOWLEDGE_OUTBOUND_SCHEMA);
      if(version>=33)reference.exec(MARKET_SETTINGS_SCHEMA);
      if(version>=34)reference.exec(AGENT_MAIL_SCHEMA);
      if(version>=35)reference.exec(ASSISTANCE_SCHEMA);
      if(version>=36)reference.exec(MEMORY_SCHEMA);
      if(version>=37)reference.exec(GSA_DRAFT_SCHEMA);
      if(version>=38)reference.exec(GSA_DECISION_SCHEMA);
      expected.set(version, signature(reference));
    } finally { reference.close(); }
  }
  return signature(db) === expected.get(version);
}
