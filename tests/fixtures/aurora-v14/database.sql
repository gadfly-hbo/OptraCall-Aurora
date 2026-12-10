BEGIN TRANSACTION;
CREATE TABLE brief_documents (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,case_id TEXT,
 current_version INTEGER NOT NULL CHECK(current_version>=1),
 UNIQUE(workspace_id,id),UNIQUE(workspace_id,task_id),
 FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,id,current_version) REFERENCES brief_versions(workspace_id,document_id,version) DEFERRABLE INITIALLY DEFERRED
,
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id) ON DELETE RESTRICT
) STRICT;
INSERT INTO "brief_documents" VALUES('74c81601-e62b-4356-972c-29db34a37c25','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','c3d222ba-953d-4733-8a57-7fb82cc25c4c','5b03872e-2c24-4154-b28b-05fcbb6f7010',2);
INSERT INTO "brief_documents" VALUES('9ef9e235-e8a0-4a1d-bde0-60030280fb6c','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','a83c1d69-ffb8-4e9b-895e-83eafe813453',NULL,1);
CREATE TABLE brief_drafts (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,case_id TEXT,
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>=1),
 base_version INTEGER NOT NULL CHECK(base_version>=0),base_task_revision INTEGER NOT NULL CHECK(base_task_revision>=1),
 body TEXT NOT NULL,references_json TEXT NOT NULL CHECK(json_valid(references_json) AND json_type(references_json)='array'),
 reason TEXT NOT NULL,provided_by TEXT NOT NULL,updated_at TEXT NOT NULL,
 UNIQUE(workspace_id,task_id,actor_id),
 FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id) ON DELETE RESTRICT
,
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id) ON DELETE RESTRICT
) STRICT;
INSERT INTO "brief_drafts" VALUES('21a39a81-4056-48c5-a309-d61e15dd181c','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','c3d222ba-953d-4733-8a57-7fb82cc25c4c','5b03872e-2c24-4154-b28b-05fcbb6f7010','synthetic:i04d-migration','历史本地登记者',2,2,2,'交付：迁移前成果。验收：保留原要求和原件。','[]','','','2026-12-10T14:40:47.068Z');
CREATE TABLE brief_events (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind='task'),subject_id TEXT NOT NULL,
 case_id TEXT,project_id TEXT,task_id TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>=1),
 action TEXT NOT NULL CHECK(action='brief_saved'),actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,
 operation_id TEXT NOT NULL,changes_json TEXT NOT NULL CHECK(json_valid(changes_json)),occurred_at TEXT NOT NULL,reason TEXT,
 CHECK(subject_id=task_id),
 FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
,
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id) ON DELETE RESTRICT,
 CHECK(project_id IS NULL OR case_id IS NOT NULL)
) STRICT;
INSERT INTO "brief_events" VALUES('10a99aed-d1c4-4d34-b8e8-6a27bee9813b','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','task','c3d222ba-953d-4733-8a57-7fb82cc25c4c','5b03872e-2c24-4154-b28b-05fcbb6f7010',NULL,'c3d222ba-953d-4733-8a57-7fb82cc25c4c',1,'brief_saved','synthetic:i04d-migration','历史本地登记者','670d4cc3-ee21-4cbf-9371-caa38f7608d0','{"brief":{"before":null,"after":{"id":"74c81601-e62b-4356-972c-29db34a37c25","version":1}}}','2026-12-10T14:40:47.055Z',NULL);
INSERT INTO "brief_events" VALUES('5f3f06af-46b0-41d4-805d-932b87b0c62d','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','task','c3d222ba-953d-4733-8a57-7fb82cc25c4c','5b03872e-2c24-4154-b28b-05fcbb6f7010',NULL,'c3d222ba-953d-4733-8a57-7fb82cc25c4c',2,'brief_saved','synthetic:i04d-migration','历史本地登记者','aa488b77-9f09-4a9c-9ee0-58ec5aafdf46','{"brief":{"before":{"id":"74c81601-e62b-4356-972c-29db34a37c25","version":1},"after":{"id":"74c81601-e62b-4356-972c-29db34a37c25","version":2}},"status":{"before":"draft","after":"ready"}}','2026-12-10T14:40:47.065Z',NULL);
INSERT INTO "brief_events" VALUES('a9cbc672-e2c9-48be-9f1d-3737feea0fb9','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','task','a83c1d69-ffb8-4e9b-895e-83eafe813453',NULL,NULL,'a83c1d69-ffb8-4e9b-895e-83eafe813453',1,'brief_saved','synthetic:i04d-migration','历史本地登记者','8449c357-f5e9-4c9d-8d74-d185d58de973','{"brief":{"before":null,"after":{"id":"9ef9e235-e8a0-4a1d-bde0-60030280fb6c","version":1}}}','2026-12-10T14:40:47.108Z',NULL);
CREATE TABLE brief_versions (
 workspace_id TEXT NOT NULL,document_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>=1),
 body TEXT NOT NULL,references_json TEXT NOT NULL CHECK(json_valid(references_json) AND json_type(references_json)='array'),
 reason TEXT NOT NULL,provided_by TEXT NOT NULL,saved_at TEXT NOT NULL,actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,
 PRIMARY KEY(workspace_id,document_id,version),
 FOREIGN KEY(workspace_id,document_id) REFERENCES brief_documents(workspace_id,id) ON DELETE RESTRICT
) STRICT;
INSERT INTO "brief_versions" VALUES('a09ea007-bd1b-49e4-b2e7-60cd9972c93e','74c81601-e62b-4356-972c-29db34a37c25',1,'','[]','','','2026-12-10T14:40:47.055Z','synthetic:i04d-migration','历史本地登记者');
INSERT INTO "brief_versions" VALUES('a09ea007-bd1b-49e4-b2e7-60cd9972c93e','74c81601-e62b-4356-972c-29db34a37c25',2,'交付：迁移前成果。验收：保留原要求和原件。','[]','','','2026-12-10T14:40:47.065Z','synthetic:i04d-migration','历史本地登记者');
INSERT INTO "brief_versions" VALUES('a09ea007-bd1b-49e4-b2e7-60cd9972c93e','9ef9e235-e8a0-4a1d-bde0-60030280fb6c',1,'','[]','','','2026-12-10T14:40:47.108Z','synthetic:i04d-migration','历史本地登记者');
CREATE TABLE case_goal_relations (id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,case_id TEXT NOT NULL,goal_id TEXT,version INTEGER,case_revision INTEGER NOT NULL CHECK(case_revision>=1),actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,operation_id TEXT NOT NULL,UNIQUE(workspace_id,case_id,case_revision),CHECK((goal_id IS NULL AND version IS NULL) OR (goal_id IS NOT NULL AND version IS NOT NULL)),FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id),FOREIGN KEY(workspace_id,goal_id,version) REFERENCES goal_definitions(workspace_id,goal_id,version),FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED) STRICT;
INSERT INTO "case_goal_relations" VALUES('d7ec976f-862a-4ebd-8f5e-bb8554ffb3bc','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','5b03872e-2c24-4154-b28b-05fcbb6f7010','196f48e9-a34d-4c7f-b206-6008d8d0f6a2',1,2,'synthetic:i04d-migration','历史本地登记者','2026-12-10T14:40:47.048Z','6a27dda2-3b6c-4888-9e39-d0692a7d8479');
CREATE TABLE case_plan_agreements (
 workspace_id TEXT NOT NULL,case_id TEXT NOT NULL,record_id TEXT NOT NULL,PRIMARY KEY(workspace_id,case_id),
 FOREIGN KEY(workspace_id,case_id,record_id) REFERENCES case_plan_records(workspace_id,case_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE case_plan_events (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind='case'),subject_id TEXT NOT NULL,case_id TEXT NOT NULL,
 project_id TEXT CHECK(project_id IS NULL),revision INTEGER NOT NULL CHECK(revision>=1),
 action TEXT NOT NULL CHECK(action IN ('milestone_created','milestone_changed','agreement_saved')),
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,operation_id TEXT NOT NULL,changes_json TEXT NOT NULL CHECK(json_valid(changes_json)),occurred_at TEXT NOT NULL,reason TEXT,record_id TEXT NOT NULL,
 CHECK(subject_id=case_id),UNIQUE(workspace_id,case_id,revision),
 FOREIGN KEY(workspace_id,case_id,record_id) REFERENCES case_plan_records(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE case_plan_records (
 id TEXT NOT NULL PRIMARY KEY CHECK(length(id)=36),workspace_id TEXT NOT NULL,case_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('milestone','agreement')),source_project_id TEXT,
 UNIQUE(workspace_id,case_id,id),
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,source_project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE case_plan_versions (
 workspace_id TEXT NOT NULL,case_id TEXT NOT NULL,record_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version BETWEEN 1 AND 9007199254740991),
 case_round INTEGER CHECK(case_round IS NULL OR case_round>=1),name TEXT NOT NULL CHECK(length(name)<=200),due_date TEXT CHECK(due_date IS NULL OR length(due_date)=10),
 content TEXT NOT NULL CHECK(length(content)<=20000),state TEXT CHECK(state IN ('pending','done','cancelled')),
 action TEXT NOT NULL CHECK(action IN ('create_node','edit_node','correct_node','complete_node','uncomplete_node','cancel_node','restore_node','save_agreement')),
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,reason TEXT,refs_json TEXT NOT NULL CHECK(json_valid(refs_json) AND json_type(refs_json)='array'),
 source_version INTEGER,source_round INTEGER,
 CHECK((case_round IS NOT NULL AND source_version IS NULL AND source_round IS NULL) OR (case_round IS NULL AND source_version IS NOT NULL AND source_round IS NOT NULL AND source_version=version AND source_round>=1)),
 PRIMARY KEY(workspace_id,case_id,record_id,version),
 FOREIGN KEY(workspace_id,case_id,record_id) REFERENCES case_plan_records(workspace_id,case_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE case_record_counters (
 workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
 kind TEXT NOT NULL CHECK(kind IN ('decision','feedback')),
 value INTEGER NOT NULL CHECK(value BETWEEN 1 AND 9007199254740991),
 PRIMARY KEY(workspace_id,kind)
) STRICT;
CREATE TABLE case_record_events (
 id TEXT NOT NULL PRIMARY KEY, workspace_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind='case'), subject_id TEXT NOT NULL, case_id TEXT NOT NULL,
 project_id TEXT CHECK(project_id IS NULL), revision INTEGER NOT NULL CHECK(revision>=1),
 action TEXT NOT NULL CHECK(action IN ('decision_created','decision_corrected','decision_replaced','decision_withdrawn','feedback_created','feedback_corrected','feedback_inactivated','summary_selected')),
 actor_id TEXT NOT NULL, actor_name TEXT NOT NULL, operation_id TEXT NOT NULL,
 changes_json TEXT NOT NULL CHECK(json_valid(changes_json)), occurred_at TEXT NOT NULL,
 reason TEXT, record_id TEXT NOT NULL,
 CHECK(subject_id=case_id), UNIQUE(workspace_id,case_id,revision),
 FOREIGN KEY(workspace_id,case_id,record_id) REFERENCES case_records(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE case_record_versions (
 workspace_id TEXT NOT NULL, case_id TEXT NOT NULL, record_id TEXT NOT NULL,
 version INTEGER NOT NULL CHECK(version BETWEEN 1 AND 9007199254740991),
 state TEXT NOT NULL CHECK(state IN ('active','replaced','withdrawn','inactive')),
 content TEXT NOT NULL CHECK(length(trim(content)) BETWEEN 1 AND 20000),
 detail TEXT NOT NULL, person TEXT NOT NULL CHECK(length(trim(person)) BETWEEN 1 AND 200),
 fact_at TEXT NOT NULL, recorded_at TEXT NOT NULL, actor_id TEXT NOT NULL, actor_name TEXT NOT NULL,
 change_kind TEXT NOT NULL CHECK(change_kind IN ('created','corrected','replaced','withdrawn','inactivated')),
 change_reason TEXT, supersedes_record_id TEXT, supersedes_version INTEGER, replaced_by_id TEXT,
 PRIMARY KEY(workspace_id,case_id,record_id,version),
 CHECK((supersedes_record_id IS NULL AND supersedes_version IS NULL) OR (supersedes_record_id IS NOT NULL AND supersedes_version IS NOT NULL)),
 FOREIGN KEY(workspace_id,case_id,record_id) REFERENCES case_records(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,supersedes_record_id,supersedes_version) REFERENCES case_record_versions(workspace_id,case_id,record_id,version) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,replaced_by_id) REFERENCES case_records(workspace_id,case_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE case_records (
 id TEXT NOT NULL PRIMARY KEY CHECK(length(id)=36), workspace_id TEXT NOT NULL,
 case_id TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('decision','feedback')),
 code TEXT NOT NULL, round INTEGER NOT NULL CHECK(round>=1),
 UNIQUE(workspace_id,case_id,id), UNIQUE(workspace_id,kind,code),
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE case_strategies (id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,case_id TEXT NOT NULL,code TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),UNIQUE(workspace_id,case_id,id),UNIQUE(workspace_id,case_id,code),FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id)) STRICT;
INSERT INTO "case_strategies" VALUES('37b71cbb-512c-493c-b688-658d0efea955','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','5b03872e-2c24-4154-b28b-05fcbb6f7010','S1',1);
CREATE TABLE case_strategy_versions (workspace_id TEXT NOT NULL,case_id TEXT NOT NULL,strategy_id TEXT NOT NULL,case_revision INTEGER NOT NULL CHECK(case_revision>=1),version INTEGER NOT NULL CHECK(version BETWEEN 1 AND 9007199254740991),name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 200),body TEXT NOT NULL CHECK(length(body)<=20000),state TEXT NOT NULL CHECK(state IN ('active','inactive')),action TEXT NOT NULL CHECK(action IN ('create','edit','correct','deactivate','restore')),reason TEXT,actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,operation_id TEXT NOT NULL,PRIMARY KEY(workspace_id,case_id,strategy_id,version),FOREIGN KEY(workspace_id,case_id,strategy_id) REFERENCES case_strategies(workspace_id,case_id,id),FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED) STRICT;
INSERT INTO "case_strategy_versions" VALUES('a09ea007-bd1b-49e4-b2e7-60cd9972c93e','5b03872e-2c24-4154-b28b-05fcbb6f7010','37b71cbb-512c-493c-b688-658d0efea955',3,1,'原策略','原版策略正文','active','create',NULL,'synthetic:i04d-migration','历史本地登记者','2026-12-10T14:40:47.051Z','c6366da9-5930-4182-812c-66a45f37d3c6');
CREATE TABLE case_summary_selections (
 id TEXT NOT NULL PRIMARY KEY, workspace_id TEXT NOT NULL, case_id TEXT NOT NULL,
 record_id TEXT NOT NULL, version INTEGER NOT NULL, previous_id TEXT,
 revision INTEGER NOT NULL CHECK(revision>=1), selected_at TEXT NOT NULL,
 actor_id TEXT NOT NULL, actor_name TEXT NOT NULL, reason TEXT,
 UNIQUE(workspace_id,case_id,id), UNIQUE(workspace_id,case_id,revision),
 FOREIGN KEY(workspace_id,case_id,record_id,version) REFERENCES case_record_versions(workspace_id,case_id,record_id,version) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,previous_id) REFERENCES case_summary_selections(workspace_id,case_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE case_task_reference_events (id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,case_id TEXT NOT NULL,task_id TEXT NOT NULL,case_revision INTEGER NOT NULL CHECK(case_revision>=1),action TEXT NOT NULL CHECK(action IN ('add','remove')),reason TEXT,actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,operation_id TEXT NOT NULL,UNIQUE(workspace_id,case_id,case_revision),FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id),FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id),FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED) STRICT;
CREATE TABLE cases (
  id TEXT NOT NULL PRIMARY KEY CHECK(length(id)=36),
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
  code TEXT NOT NULL CHECK(length(code)>0),
  name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 200),
  creator_id TEXT NOT NULL CHECK(length(creator_id)>0),
  creator_name TEXT NOT NULL CHECK(length(creator_name)>0),
  owner_json TEXT CHECK(owner_json IS NULL OR json_valid(owner_json)),
  revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  background TEXT NOT NULL, expected_outcome TEXT NOT NULL,
  priority TEXT NOT NULL CHECK(priority IN ('high','normal','low')),
  status TEXT NOT NULL CHECK(status IN ('active','observing','closed')),
  round INTEGER NOT NULL CHECK(round>=1), UNIQUE(workspace_id, id), UNIQUE(workspace_id, code)
) STRICT;
INSERT INTO "cases" VALUES('5b03872e-2c24-4154-b28b-05fcbb6f7010','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','C-000001','原14保全Case','synthetic:i04d-migration','历史本地登记者','{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}',4,'2026-12-10T14:40:47.037Z','2026-12-10T14:40:47.115Z','','','normal','closed',1);
CREATE TABLE collaboration_events (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind='task'),subject_id TEXT NOT NULL,
 case_id TEXT,project_id TEXT,task_id TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>=1),
 action TEXT NOT NULL CHECK(action='collaboration_changed'),actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,operation_id TEXT NOT NULL,
 changes_json TEXT NOT NULL CHECK(json_valid(changes_json)),occurred_at TEXT NOT NULL,reason TEXT,
 UNIQUE(workspace_id,task_id,revision),CHECK(subject_id=task_id),
 FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
,
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id) ON DELETE RESTRICT,
 CHECK(project_id IS NULL OR case_id IS NOT NULL)
) STRICT;
INSERT INTO "collaboration_events" VALUES('89fdaabd-4482-4521-afe6-51a102e84744','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','task','c3d222ba-953d-4733-8a57-7fb82cc25c4c','5b03872e-2c24-4154-b28b-05fcbb6f7010',NULL,'c3d222ba-953d-4733-8a57-7fb82cc25c4c',3,'collaboration_changed','synthetic:i04d-migration','历史本地登记者','c9092732-0fdb-40a8-9049-c95fe5894570','{"collaboration":{"before":{"revision":0},"after":{"revision":1,"action":"prepare","recordId":"51671f98-0b8b-4749-8337-bcd3a1b1e0cd","handoffId":"51671f98-0b8b-4749-8337-bcd3a1b1e0cd","label":"准备手工交接准确材料，尚未登记发送"}}}','2026-12-10T14:40:47.092Z','准备手工交接准确材料，尚未登记发送');
INSERT INTO "collaboration_events" VALUES('d46adbf9-05df-42df-9cb1-98fe1a97848c','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','task','c3d222ba-953d-4733-8a57-7fb82cc25c4c','5b03872e-2c24-4154-b28b-05fcbb6f7010',NULL,'c3d222ba-953d-4733-8a57-7fb82cc25c4c',4,'collaboration_changed','synthetic:i04d-migration','历史本地登记者','55367459-a83f-495f-8832-b4a684a148c9','{"collaboration":{"before":{"revision":1},"after":{"revision":2,"action":"fact","recordId":"ea3fc6f3-9e79-4fc5-a799-e54545cc10dc","handoffId":"51671f98-0b8b-4749-8337-bcd3a1b1e0cd","label":"人工交接记录：sent"}},"status":{"before":"ready","after":"queued"}}','2026-12-10T14:40:47.098Z','人工交接记录：sent');
INSERT INTO "collaboration_events" VALUES('a206e5dc-e251-4ba3-b350-95963a8c1181','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','task','c3d222ba-953d-4733-8a57-7fb82cc25c4c','5b03872e-2c24-4154-b28b-05fcbb6f7010',NULL,'c3d222ba-953d-4733-8a57-7fb82cc25c4c',5,'collaboration_changed','synthetic:i04d-migration','历史本地登记者','c3607dba-d66c-4409-9ae3-253dc7b9038d','{"collaboration":{"before":{"revision":2},"after":{"revision":3,"action":"fact","recordId":"4692c6aa-8e92-41f7-90f2-e8c3cb73382f","handoffId":"51671f98-0b8b-4749-8337-bcd3a1b1e0cd","label":"人工交接记录：accepted"}}}','2026-12-10T14:40:47.101Z','人工交接记录：accepted');
INSERT INTO "collaboration_events" VALUES('e75154c7-58ac-4f28-a7ff-74ac01996f53','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','task','c3d222ba-953d-4733-8a57-7fb82cc25c4c','5b03872e-2c24-4154-b28b-05fcbb6f7010',NULL,'c3d222ba-953d-4733-8a57-7fb82cc25c4c',6,'collaboration_changed','synthetic:i04d-migration','历史本地登记者','e988743c-231a-43ef-bcfb-69b7a007c5bf','{"collaboration":{"before":{"revision":3},"after":{"revision":4,"action":"fact","recordId":"9ca0fc0d-c503-45ee-98d7-042be22b3754","handoffId":"51671f98-0b8b-4749-8337-bcd3a1b1e0cd","label":"人工交接记录：started"}},"status":{"before":"queued","after":"running"}}','2026-12-10T14:40:47.106Z','人工交接记录：started');
CREATE TABLE collaboration_facts (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,handoff_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),kind TEXT NOT NULL,
 payload_json TEXT NOT NULL CHECK(json_valid(payload_json)),operation_id TEXT NOT NULL,
 UNIQUE(workspace_id,task_id,revision),
 FOREIGN KEY(workspace_id,task_id,handoff_id) REFERENCES handoffs(workspace_id,task_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
INSERT INTO "collaboration_facts" VALUES('ea3fc6f3-9e79-4fc5-a799-e54545cc10dc','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','c3d222ba-953d-4733-8a57-7fb82cc25c4c','51671f98-0b8b-4749-8337-bcd3a1b1e0cd',2,'sent','{"id":"ea3fc6f3-9e79-4fc5-a799-e54545cc10dc","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","handoffId":"51671f98-0b8b-4749-8337-bcd3a1b1e0cd","kind":"sent","revision":2,"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"source":"manual","evidence":"合成迁移前人工事实","occurredAt":null,"recordedAt":"2026-12-10T14:40:47.097Z","materialsProvided":true,"rightsDisposition":"","priorStateBasis":"","applied":true}','55367459-a83f-495f-8832-b4a684a148c9');
INSERT INTO "collaboration_facts" VALUES('4692c6aa-8e92-41f7-90f2-e8c3cb73382f','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','c3d222ba-953d-4733-8a57-7fb82cc25c4c','51671f98-0b8b-4749-8337-bcd3a1b1e0cd',3,'accepted','{"id":"4692c6aa-8e92-41f7-90f2-e8c3cb73382f","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","handoffId":"51671f98-0b8b-4749-8337-bcd3a1b1e0cd","kind":"accepted","revision":3,"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"source":"manual","evidence":"合成迁移前人工事实","occurredAt":null,"recordedAt":"2026-12-10T14:40:47.101Z","materialsProvided":true,"rightsDisposition":"","priorStateBasis":"","applied":true}','c3607dba-d66c-4409-9ae3-253dc7b9038d');
INSERT INTO "collaboration_facts" VALUES('9ca0fc0d-c503-45ee-98d7-042be22b3754','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','c3d222ba-953d-4733-8a57-7fb82cc25c4c','51671f98-0b8b-4749-8337-bcd3a1b1e0cd',4,'started','{"id":"9ca0fc0d-c503-45ee-98d7-042be22b3754","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","handoffId":"51671f98-0b8b-4749-8337-bcd3a1b1e0cd","kind":"started","revision":4,"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"source":"manual","evidence":"合成迁移前人工事实","occurredAt":null,"recordedAt":"2026-12-10T14:40:47.105Z","materialsProvided":true,"rightsDisposition":"","priorStateBasis":"","applied":true}','e988743c-231a-43ef-bcfb-69b7a007c5bf');
CREATE TABLE collaboration_heads (
 workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>=0),
 current_handoff_id TEXT,adopted_handoff_id TEXT,
 PRIMARY KEY(workspace_id,task_id),
 FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,task_id,current_handoff_id) REFERENCES handoffs(workspace_id,task_id,id) DEFERRABLE INITIALLY DEFERRED,
 FOREIGN KEY(workspace_id,task_id,adopted_handoff_id) REFERENCES handoffs(workspace_id,task_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
INSERT INTO "collaboration_heads" VALUES('a09ea007-bd1b-49e4-b2e7-60cd9972c93e','c3d222ba-953d-4733-8a57-7fb82cc25c4c',4,'51671f98-0b8b-4749-8337-bcd3a1b1e0cd','51671f98-0b8b-4749-8337-bcd3a1b1e0cd');
CREATE TABLE collaboration_request_events (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,request_id TEXT NOT NULL,
 action TEXT NOT NULL CHECK(action IN ('sent','cancel','answer')),response TEXT NOT NULL,occurred_at TEXT,
 recorded_at TEXT NOT NULL,actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>=1),operation_id TEXT NOT NULL,
 UNIQUE(workspace_id,task_id,revision),
 FOREIGN KEY(workspace_id,task_id,request_id) REFERENCES collaboration_requests(workspace_id,task_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE collaboration_requests (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,handoff_id TEXT NOT NULL,
 sequence INTEGER NOT NULL CHECK(sequence>=1),kind TEXT NOT NULL CHECK(kind IN ('stop','withdraw','clarification')),
 message TEXT NOT NULL,waiting_for TEXT NOT NULL CHECK(waiting_for IN ('local','external')),
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,created_at TEXT NOT NULL,operation_id TEXT NOT NULL,
 UNIQUE(workspace_id,id),UNIQUE(workspace_id,task_id,id),UNIQUE(workspace_id,handoff_id,sequence),
 FOREIGN KEY(workspace_id,task_id,handoff_id) REFERENCES handoffs(workspace_id,task_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE content_intents (
 operation_id TEXT NOT NULL PRIMARY KEY CHECK(length(operation_id)=36),
 workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
 actor_id TEXT NOT NULL, actor_name TEXT NOT NULL,
 request_digest TEXT NOT NULL CHECK(length(request_digest)=64),
 input_json TEXT NOT NULL CHECK(json_valid(input_json)),
 content_id TEXT NOT NULL UNIQUE CHECK(length(content_id)=36),
 started_at TEXT NOT NULL,
 UNIQUE(workspace_id,operation_id), UNIQUE(workspace_id,content_id), UNIQUE(workspace_id,operation_id,content_id)
) STRICT;
INSERT INTO "content_intents" VALUES('0fb69f53-6b37-4d80-aa47-2d5f4d31dfb1','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','synthetic:i04d-migration','历史本地登记者','b1e9daa0b9553b93a9266aa43dfd78aa7bc3c083da0eabe41cd628ff3a2ae763','{"workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","operationId":"0fb69f53-6b37-4d80-aa47-2d5f4d31dfb1","name":"原材料.txt","sizeBytes":50,"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","mediaType":"text/plain","representation":{"kind":"text","coverage":"full"}}','46e9e473-1d96-4641-a267-28a8a8f20fd9','2026-12-10T14:40:47.072Z');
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
INSERT INTO "cp_events" VALUES('1d18bdbe-344b-420b-a366-1f52c4ddde3b','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','case','5b03872e-2c24-4154-b28b-05fcbb6f7010','5b03872e-2c24-4154-b28b-05fcbb6f7010',NULL,4,'closed','synthetic:i04d-migration','历史本地登记者','07698e47-26db-48a7-8bed-8c3a682a8c0d','{"status":{"before":"active","after":"closed"},"round":{"before":1,"after":1}}','2026-12-10T14:40:47.115Z','原14轮次已结束，旧要求仍保留','2ab16cd6-4f3d-4ede-9d40-490add283f25');
CREATE TABLE goal_definitions (workspace_id TEXT NOT NULL,goal_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version BETWEEN 1 AND 9007199254740991),name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 200),purpose TEXT NOT NULL,criterion TEXT NOT NULL CHECK(length(trim(criterion)) BETWEEN 1 AND 20000),scope TEXT NOT NULL,period TEXT NOT NULL,actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,PRIMARY KEY(workspace_id,goal_id,version),FOREIGN KEY(workspace_id,goal_id) REFERENCES goals(workspace_id,id)) STRICT;
INSERT INTO "goal_definitions" VALUES('a09ea007-bd1b-49e4-b2e7-60cd9972c93e','196f48e9-a34d-4c7f-b206-6008d8d0f6a2',1,'原目标准确定义','原目的','原标准','原范围','原期间','synthetic:i04d-migration','历史本地登记者','2026-12-10T14:40:47.045Z');
CREATE TABLE goals (id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL REFERENCES workspaces(id),code TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),UNIQUE(workspace_id,id),UNIQUE(workspace_id,code)) STRICT;
INSERT INTO "goals" VALUES('196f48e9-a34d-4c7f-b206-6008d8d0f6a2','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','GOAL-001',1);
CREATE TABLE handoff_contents (
 workspace_id TEXT NOT NULL,handoff_id TEXT NOT NULL,content_id TEXT NOT NULL,
 PRIMARY KEY(workspace_id,handoff_id,content_id),
 FOREIGN KEY(workspace_id,handoff_id) REFERENCES handoffs(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,content_id) REFERENCES stored_contents(workspace_id,id) ON DELETE RESTRICT
) STRICT;
INSERT INTO "handoff_contents" VALUES('a09ea007-bd1b-49e4-b2e7-60cd9972c93e','51671f98-0b8b-4749-8337-bcd3a1b1e0cd','46e9e473-1d96-4641-a267-28a8a8f20fd9');
CREATE TABLE handoffs (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,case_id TEXT,project_id TEXT,
 sequence INTEGER NOT NULL CHECK(sequence>=1),kind TEXT NOT NULL CHECK(kind IN ('initial','update','reassign')),predecessor_id TEXT,
 brief_id TEXT NOT NULL,brief_version INTEGER NOT NULL CHECK(brief_version>=1),
 recipient TEXT NOT NULL CHECK(length(recipient) BETWEEN 1 AND 200),visibility TEXT NOT NULL CHECK(visibility IN ('restricted','public')),
 public_summary TEXT NOT NULL,note TEXT NOT NULL,snapshot_json TEXT NOT NULL CHECK(json_valid(snapshot_json)),
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,prepared_at TEXT NOT NULL,operation_id TEXT NOT NULL,
 UNIQUE(workspace_id,task_id,id),UNIQUE(workspace_id,id),UNIQUE(workspace_id,task_id,sequence),UNIQUE(workspace_id,operation_id),
 FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,task_id,predecessor_id) REFERENCES handoffs(workspace_id,task_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,brief_id,brief_version) REFERENCES brief_versions(workspace_id,document_id,version) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
,
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id) ON DELETE RESTRICT,
 CHECK(project_id IS NULL OR case_id IS NOT NULL)
) STRICT;
INSERT INTO "handoffs" VALUES('51671f98-0b8b-4749-8337-bcd3a1b1e0cd','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','c3d222ba-953d-4733-8a57-7fb82cc25c4c','5b03872e-2c24-4154-b28b-05fcbb6f7010',NULL,1,'initial',NULL,'74c81601-e62b-4356-972c-29db34a37c25',2,'合成原协作者','restricted','','原14交接','{"task":{"id":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","code":"T-000001","name":"原外部任务","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","projectId":null},"brief":{"id":"74c81601-e62b-4356-972c-29db34a37c25","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","version":2,"body":"交付：迁移前成果。验收：保留原要求和原件。","references":[],"reason":"","providedBy":"","savedAt":"2026-12-10T14:40:47.065Z","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"references":[],"contents":[{"id":"46e9e473-1d96-4641-a267-28a8a8f20fd9","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","operationId":"0fb69f53-6b37-4d80-aa47-2d5f4d31dfb1","name":"原材料.txt","sizeBytes":50,"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","mediaType":"text/plain","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"savedAt":"2026-12-10T14:40:47.084Z"}]}','synthetic:i04d-migration','历史本地登记者','2026-12-10T14:40:47.090Z','c9092732-0fdb-40a8-9049-c95fe5894570');
CREATE TABLE project_record_events (
 id TEXT NOT NULL PRIMARY KEY, workspace_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind='project'), subject_id TEXT NOT NULL, case_id TEXT NOT NULL,
 project_id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>=1),
 action TEXT NOT NULL CHECK(action IN ('milestone_created','milestone_changed','agreement_saved')),
 actor_id TEXT NOT NULL, actor_name TEXT NOT NULL, operation_id TEXT NOT NULL,
 changes_json TEXT NOT NULL CHECK(json_valid(changes_json)), occurred_at TEXT NOT NULL, reason TEXT, record_id TEXT NOT NULL,
 CHECK(subject_id=project_id), UNIQUE(workspace_id,project_id,revision),
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,project_id,record_id) REFERENCES project_records(workspace_id,project_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE project_record_versions (
 workspace_id TEXT NOT NULL, project_id TEXT NOT NULL, record_id TEXT NOT NULL,
 version INTEGER NOT NULL CHECK(version BETWEEN 1 AND 9007199254740991),
 round INTEGER NOT NULL CHECK(round>=1),
 name TEXT NOT NULL CHECK(length(name)<=200), due_date TEXT CHECK(due_date IS NULL OR length(due_date)=10),
 content TEXT NOT NULL CHECK(length(content)<=20000),
 state TEXT CHECK(state IN ('pending','done','cancelled')),
 action TEXT NOT NULL CHECK(action IN ('create_node','edit_node','correct_node','complete_node','uncomplete_node','cancel_node','restore_node','save_agreement')),
 actor_id TEXT NOT NULL, actor_name TEXT NOT NULL, recorded_at TEXT NOT NULL, reason TEXT,
 PRIMARY KEY(workspace_id,project_id,record_id,version),
 FOREIGN KEY(workspace_id,project_id,record_id) REFERENCES project_records(workspace_id,project_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE project_records (
 id TEXT NOT NULL PRIMARY KEY CHECK(length(id)=36), workspace_id TEXT NOT NULL,
 case_id TEXT NOT NULL, project_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('milestone','agreement')),
 UNIQUE(workspace_id,project_id,id),
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE projects (
  id TEXT NOT NULL PRIMARY KEY CHECK(length(id)=36),
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
  code TEXT NOT NULL CHECK(length(code)>0),
  name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 200),
  creator_id TEXT NOT NULL CHECK(length(creator_id)>0),
  creator_name TEXT NOT NULL CHECK(length(creator_name)>0),
  owner_json TEXT CHECK(owner_json IS NULL OR json_valid(owner_json)),
  revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  case_id TEXT NOT NULL,
  scope TEXT NOT NULL, expected_delivery TEXT NOT NULL,
  due_date TEXT CHECK(due_date IS NULL OR length(due_date)=10),
  status TEXT NOT NULL CHECK(status IN ('active','closed')), round INTEGER NOT NULL DEFAULT 1 CHECK(round>=1),
  UNIQUE(workspace_id, id), UNIQUE(workspace_id, code), UNIQUE(workspace_id, case_id, id),
  FOREIGN KEY(workspace_id, case_id) REFERENCES cases(workspace_id, id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE retired_project_sources (
 workspace_id TEXT NOT NULL,case_id TEXT NOT NULL,project_id TEXT NOT NULL,original_json TEXT NOT NULL CHECK(json_valid(original_json) AND json_type(original_json)='object'),
 PRIMARY KEY(workspace_id,project_id),
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT
) STRICT;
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
INSERT INTO "root_closures" VALUES('2ab16cd6-4f3d-4ede-9d40-490add283f25','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','case','5b03872e-2c24-4154-b28b-05fcbb6f7010','5b03872e-2c24-4154-b28b-05fcbb6f7010',NULL,1,4,'completed','原14轮次已结束，旧要求仍保留','synthetic:i04d-migration','历史本地登记者','2026-12-10T14:40:47.115Z','{"unfinishedTasks":1,"unfinishedProjects":0,"milestones":[],"summaryRef":null}');
CREATE TABLE root_counters (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
  kind TEXT NOT NULL CHECK(kind IN ('case','project','task')),
  value INTEGER NOT NULL CHECK(value BETWEEN 1 AND 9007199254740991),
  PRIMARY KEY(workspace_id,kind)
) STRICT;
INSERT INTO "root_counters" VALUES('a09ea007-bd1b-49e4-b2e7-60cd9972c93e','case',1);
INSERT INTO "root_counters" VALUES('a09ea007-bd1b-49e4-b2e7-60cd9972c93e','task',2);
CREATE TABLE root_events (
  id TEXT NOT NULL PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
  kind TEXT NOT NULL CHECK(kind IN ('case','project','task')),
  subject_id TEXT NOT NULL,
  case_id TEXT, project_id TEXT, task_id TEXT,
  revision INTEGER NOT NULL CHECK(revision>=1),
  action TEXT NOT NULL CHECK(action IN ('created','renamed')),
  actor_id TEXT NOT NULL, actor_name TEXT NOT NULL,
  operation_id TEXT NOT NULL,
  changes_json TEXT NOT NULL CHECK(json_valid(changes_json)),
  occurred_at TEXT NOT NULL,
  UNIQUE(workspace_id,kind,subject_id,revision),
  CHECK((kind='case' AND case_id IS NOT NULL AND subject_id=case_id AND project_id IS NULL AND task_id IS NULL)
    OR (kind='project' AND case_id IS NOT NULL AND project_id IS NOT NULL AND subject_id=project_id AND task_id IS NULL)
    OR (kind='task' AND task_id IS NOT NULL AND subject_id=task_id)),
  FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
,
 CHECK(project_id IS NULL OR case_id IS NOT NULL)
) STRICT;
INSERT INTO "root_events" VALUES('206cc529-ee8f-4765-b152-d1a091a9f8b0','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','case','5b03872e-2c24-4154-b28b-05fcbb6f7010','5b03872e-2c24-4154-b28b-05fcbb6f7010',NULL,NULL,1,'created','synthetic:i04d-migration','历史本地登记者','d4a779bf-c79c-4c52-9736-8cd8db719ee4','{"name":{"before":null,"after":"原14保全Case"}}','2026-12-10T14:40:47.037Z');
INSERT INTO "root_events" VALUES('4cb070f8-559e-4c69-b9ce-b40e2f04d0c6','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','task','c3d222ba-953d-4733-8a57-7fb82cc25c4c','5b03872e-2c24-4154-b28b-05fcbb6f7010',NULL,'c3d222ba-953d-4733-8a57-7fb82cc25c4c',1,'created','synthetic:i04d-migration','历史本地登记者','670d4cc3-ee21-4cbf-9371-caa38f7608d0','{"name":{"before":null,"after":"原外部任务"},"strategy":{"before":null,"after":{"caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","strategyId":"37b71cbb-512c-493c-b688-658d0efea955","version":1}},"owner":{"before":null,"after":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"dueDate":{"before":null,"after":null},"priority":{"before":null,"after":"normal"},"summary":{"before":null,"after":""},"purpose":{"before":null,"after":""},"status":{"before":null,"after":"draft"}}','2026-12-10T14:40:47.055Z');
INSERT INTO "root_events" VALUES('78007e1b-7291-4a5e-b2e9-b0ecaa3b711f','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','task','a83c1d69-ffb8-4e9b-895e-83eafe813453',NULL,NULL,'a83c1d69-ffb8-4e9b-895e-83eafe813453',1,'created','synthetic:i04d-migration','历史本地登记者','8449c357-f5e9-4c9d-8d74-d185d58de973','{"name":{"before":null,"after":"原自办任务"},"owner":{"before":null,"after":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"dueDate":{"before":null,"after":null},"priority":{"before":null,"after":"normal"},"summary":{"before":null,"after":""},"purpose":{"before":null,"after":""},"status":{"before":null,"after":"draft"}}','2026-12-10T14:40:47.108Z');
CREATE TABLE root_operations (
  id TEXT NOT NULL PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
  actor_id TEXT NOT NULL,
  request_digest TEXT NOT NULL CHECK(length(request_digest)=64),
  result_json TEXT NOT NULL CHECK(json_valid(result_json)),
  created_at TEXT NOT NULL,
  UNIQUE(workspace_id,id)
) STRICT;
INSERT INTO "root_operations" VALUES('d4a779bf-c79c-4c52-9736-8cd8db719ee4','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','synthetic:i04d-migration','82c5ff72335d974e1dddef8c18c175fc20cffd1aa50e386dfdc2b88b9e2701bc','{"kind":"case","id":"5b03872e-2c24-4154-b28b-05fcbb6f7010","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","code":"C-000001","name":"原14保全Case","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":1,"createdAt":"2026-12-10T14:40:47.037Z","updatedAt":"2026-12-10T14:40:47.037Z","background":"","expectedOutcome":"","priority":"normal","status":"active","round":1}','2026-12-10T14:40:47.039Z');
INSERT INTO "root_operations" VALUES('74207492-22a5-4fde-90d5-6536185a1808','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','synthetic:i04d-migration','24357cb0de02364d6787319a1b035d53df6088415ddc2731c5ccdf40e87b22ff','{"contract":"aurora.goal-mutation/1","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","operationId":"74207492-22a5-4fde-90d5-6536185a1808","definition":{"id":"196f48e9-a34d-4c7f-b206-6008d8d0f6a2","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","code":"GOAL-001","version":1,"revision":1,"name":"原目标准确定义","purpose":"原目的","criterion":"原标准","scope":"原范围","period":"原期间","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"recordedAt":"2026-12-10T14:40:47.045Z"}}','2026-12-10T14:40:47.045Z');
INSERT INTO "root_operations" VALUES('6a27dda2-3b6c-4888-9e39-d0692a7d8479','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','synthetic:i04d-migration','1ef139e5315caa8aecce9e220aa024335f4c78f75cb4a4c75626aabae0cba40d','{"contract":"aurora.goal-link/1","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","operationId":"6a27dda2-3b6c-4888-9e39-d0692a7d8479","item":{"kind":"case","id":"5b03872e-2c24-4154-b28b-05fcbb6f7010","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","code":"C-000001","name":"原14保全Case","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":2,"createdAt":"2026-12-10T14:40:47.037Z","updatedAt":"2026-12-10T14:40:47.048Z","background":"","expectedOutcome":"","priority":"normal","status":"active","round":1},"relation":{"id":"d7ec976f-862a-4ebd-8f5e-bb8554ffb3bc","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","goalId":"196f48e9-a34d-4c7f-b206-6008d8d0f6a2","version":1,"caseRevision":2,"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"recordedAt":"2026-12-10T14:40:47.048Z"}}','2026-12-10T14:40:47.048Z');
INSERT INTO "root_operations" VALUES('c6366da9-5930-4182-812c-66a45f37d3c6','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','synthetic:i04d-migration','e2626d5807b5a151145d98a38d2b74aed20864ba9fe8bbb44766e7340c6cf677','{"contract":"aurora.case-strategy-mutation/1","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","operationId":"c6366da9-5930-4182-812c-66a45f37d3c6","item":{"kind":"case","id":"5b03872e-2c24-4154-b28b-05fcbb6f7010","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","code":"C-000001","name":"原14保全Case","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":3,"createdAt":"2026-12-10T14:40:47.037Z","updatedAt":"2026-12-10T14:40:47.051Z","background":"","expectedOutcome":"","priority":"normal","status":"active","round":1},"strategy":{"id":"37b71cbb-512c-493c-b688-658d0efea955","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","code":"S1","caseRevision":3,"revision":1,"version":1,"name":"原策略","body":"原版策略正文","state":"active","action":"create","reason":null,"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"recordedAt":"2026-12-10T14:40:47.051Z"}}','2026-12-10T14:40:47.052Z');
INSERT INTO "root_operations" VALUES('670d4cc3-ee21-4cbf-9371-caa38f7608d0','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','synthetic:i04d-migration','f6039f96b0177797d9cd743be282d799351ad217391377bb1e1b93288560a249','{"kind":"task","id":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","code":"T-000001","name":"原外部任务","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":1,"createdAt":"2026-12-10T14:40:47.055Z","updatedAt":"2026-12-10T14:40:47.055Z","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"draft"}','2026-12-10T14:40:47.058Z');
INSERT INTO "root_operations" VALUES('8c5a2bfe-5a4e-4187-bf71-1890780a8f37','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','synthetic:i04d-migration','ccb0128ec2d93e3e0332c72b16d4a6d931df390e073b24e9d575cc81b7b7fc2b','{"contract":"aurora.brief-draft-mutation/1","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","operationId":"8c5a2bfe-5a4e-4187-bf71-1890780a8f37","item":{"kind":"task","id":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","code":"T-000001","name":"原外部任务","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":1,"createdAt":"2026-12-10T14:40:47.055Z","updatedAt":"2026-12-10T14:40:47.055Z","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"draft"},"current":{"id":"74c81601-e62b-4356-972c-29db34a37c25","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","version":1,"body":"","references":[],"reason":"","providedBy":"","savedAt":"2026-12-10T14:40:47.055Z","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"draft":{"id":"21a39a81-4056-48c5-a309-d61e15dd181c","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":1,"baseVersion":1,"baseTaskRevision":1,"body":"交付：迁移前成果。验收：保留原要求和原件。","references":[],"reason":"","providedBy":"","updatedAt":"2026-12-10T14:40:47.062Z"},"changed":true}','2026-12-10T14:40:47.063Z');
INSERT INTO "root_operations" VALUES('aa488b77-9f09-4a9c-9ee0-58ec5aafdf46','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','synthetic:i04d-migration','ad2109c3ca3af2c3cb5abcf1b27287e2e865f3697d6ce32969258da5e199a3df','{"contract":"aurora.brief-mutation/1","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","operationId":"aa488b77-9f09-4a9c-9ee0-58ec5aafdf46","item":{"kind":"task","id":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","code":"T-000001","name":"原外部任务","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":2,"createdAt":"2026-12-10T14:40:47.055Z","updatedAt":"2026-12-10T14:40:47.065Z","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"ready"},"current":{"id":"74c81601-e62b-4356-972c-29db34a37c25","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","version":2,"body":"交付：迁移前成果。验收：保留原要求和原件。","references":[],"reason":"","providedBy":"","savedAt":"2026-12-10T14:40:47.065Z","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"draft":{"id":"21a39a81-4056-48c5-a309-d61e15dd181c","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":2,"baseVersion":2,"baseTaskRevision":2,"body":"交付：迁移前成果。验收：保留原要求和原件。","references":[],"reason":"","providedBy":"","updatedAt":"2026-12-10T14:40:47.068Z"},"changed":true}','2026-12-10T14:40:47.069Z');
INSERT INTO "root_operations" VALUES('0fb69f53-6b37-4d80-aa47-2d5f4d31dfb1','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','synthetic:i04d-migration','b1e9daa0b9553b93a9266aa43dfd78aa7bc3c083da0eabe41cd628ff3a2ae763','{"contract":"aurora.content-receipt/1","operationId":"0fb69f53-6b37-4d80-aa47-2d5f4d31dfb1","content":{"id":"46e9e473-1d96-4641-a267-28a8a8f20fd9","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","operationId":"0fb69f53-6b37-4d80-aa47-2d5f4d31dfb1","name":"原材料.txt","sizeBytes":50,"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","mediaType":"text/plain","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"savedAt":"2026-12-10T14:40:47.084Z"}}','2026-12-10T14:40:47.085Z');
INSERT INTO "root_operations" VALUES('c9092732-0fdb-40a8-9049-c95fe5894570','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','synthetic:i04d-migration','919622b929c5817815f3ce9c683454b322748feedcc7b247efacc485a2ff7e35','{"contract":"aurora.collaboration-mutation/1","operationId":"c9092732-0fdb-40a8-9049-c95fe5894570","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","item":{"kind":"task","id":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","code":"T-000001","name":"原外部任务","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":3,"createdAt":"2026-12-10T14:40:47.055Z","updatedAt":"2026-12-10T14:40:47.092Z","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"ready"},"revision":1,"action":"prepare","handoff":{"id":"51671f98-0b8b-4749-8337-bcd3a1b1e0cd","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","projectId":null,"sequence":1,"kind":"initial","predecessorId":null,"recipient":"合成原协作者","visibility":"restricted","publicSummary":"","note":"原14交接","snapshot":{"task":{"id":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","code":"T-000001","name":"原外部任务","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","projectId":null},"brief":{"id":"74c81601-e62b-4356-972c-29db34a37c25","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","version":2,"body":"交付：迁移前成果。验收：保留原要求和原件。","references":[],"reason":"","providedBy":"","savedAt":"2026-12-10T14:40:47.065Z","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"references":[],"contents":[{"id":"46e9e473-1d96-4641-a267-28a8a8f20fd9","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","operationId":"0fb69f53-6b37-4d80-aa47-2d5f4d31dfb1","name":"原材料.txt","sizeBytes":50,"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","mediaType":"text/plain","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"savedAt":"2026-12-10T14:40:47.084Z"}]},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"preparedAt":"2026-12-10T14:40:47.090Z"},"recordId":"51671f98-0b8b-4749-8337-bcd3a1b1e0cd","changed":true}','2026-12-10T14:40:47.092Z');
INSERT INTO "root_operations" VALUES('55367459-a83f-495f-8832-b4a684a148c9','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','synthetic:i04d-migration','eaf36979674cbb086471121de530e26bc9470582f69ed501341507456f973463','{"contract":"aurora.collaboration-mutation/1","operationId":"55367459-a83f-495f-8832-b4a684a148c9","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","item":{"kind":"task","id":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","code":"T-000001","name":"原外部任务","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":4,"createdAt":"2026-12-10T14:40:47.055Z","updatedAt":"2026-12-10T14:40:47.098Z","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"queued"},"revision":2,"action":"fact","handoff":{"id":"51671f98-0b8b-4749-8337-bcd3a1b1e0cd","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","projectId":null,"sequence":1,"kind":"initial","predecessorId":null,"recipient":"合成原协作者","visibility":"restricted","publicSummary":"","note":"原14交接","snapshot":{"task":{"id":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","code":"T-000001","name":"原外部任务","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","projectId":null},"brief":{"id":"74c81601-e62b-4356-972c-29db34a37c25","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","version":2,"body":"交付：迁移前成果。验收：保留原要求和原件。","references":[],"reason":"","providedBy":"","savedAt":"2026-12-10T14:40:47.065Z","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"references":[],"contents":[{"id":"46e9e473-1d96-4641-a267-28a8a8f20fd9","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","operationId":"0fb69f53-6b37-4d80-aa47-2d5f4d31dfb1","name":"原材料.txt","sizeBytes":50,"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","mediaType":"text/plain","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"savedAt":"2026-12-10T14:40:47.084Z"}]},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"preparedAt":"2026-12-10T14:40:47.090Z"},"recordId":"ea3fc6f3-9e79-4fc5-a799-e54545cc10dc","changed":true}','2026-12-10T14:40:47.098Z');
INSERT INTO "root_operations" VALUES('c3607dba-d66c-4409-9ae3-253dc7b9038d','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','synthetic:i04d-migration','7296e06024af6acad65def797f22ec43ed369b5dab9b64880a63ecc424cd5531','{"contract":"aurora.collaboration-mutation/1","operationId":"c3607dba-d66c-4409-9ae3-253dc7b9038d","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","item":{"kind":"task","id":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","code":"T-000001","name":"原外部任务","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":5,"createdAt":"2026-12-10T14:40:47.055Z","updatedAt":"2026-12-10T14:40:47.101Z","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"queued"},"revision":3,"action":"fact","handoff":{"id":"51671f98-0b8b-4749-8337-bcd3a1b1e0cd","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","projectId":null,"sequence":1,"kind":"initial","predecessorId":null,"recipient":"合成原协作者","visibility":"restricted","publicSummary":"","note":"原14交接","snapshot":{"task":{"id":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","code":"T-000001","name":"原外部任务","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","projectId":null},"brief":{"id":"74c81601-e62b-4356-972c-29db34a37c25","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","version":2,"body":"交付：迁移前成果。验收：保留原要求和原件。","references":[],"reason":"","providedBy":"","savedAt":"2026-12-10T14:40:47.065Z","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"references":[],"contents":[{"id":"46e9e473-1d96-4641-a267-28a8a8f20fd9","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","operationId":"0fb69f53-6b37-4d80-aa47-2d5f4d31dfb1","name":"原材料.txt","sizeBytes":50,"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","mediaType":"text/plain","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"savedAt":"2026-12-10T14:40:47.084Z"}]},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"preparedAt":"2026-12-10T14:40:47.090Z"},"recordId":"4692c6aa-8e92-41f7-90f2-e8c3cb73382f","changed":true}','2026-12-10T14:40:47.102Z');
INSERT INTO "root_operations" VALUES('e988743c-231a-43ef-bcfb-69b7a007c5bf','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','synthetic:i04d-migration','e428e01739772b2d674809a1c334222759b399e8f491bbf2051c066ffe530481','{"contract":"aurora.collaboration-mutation/1","operationId":"e988743c-231a-43ef-bcfb-69b7a007c5bf","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","item":{"kind":"task","id":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","code":"T-000001","name":"原外部任务","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":6,"createdAt":"2026-12-10T14:40:47.055Z","updatedAt":"2026-12-10T14:40:47.106Z","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"running"},"revision":4,"action":"fact","handoff":{"id":"51671f98-0b8b-4749-8337-bcd3a1b1e0cd","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","projectId":null,"sequence":1,"kind":"initial","predecessorId":null,"recipient":"合成原协作者","visibility":"restricted","publicSummary":"","note":"原14交接","snapshot":{"task":{"id":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","code":"T-000001","name":"原外部任务","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","projectId":null},"brief":{"id":"74c81601-e62b-4356-972c-29db34a37c25","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","taskId":"c3d222ba-953d-4733-8a57-7fb82cc25c4c","caseId":"5b03872e-2c24-4154-b28b-05fcbb6f7010","version":2,"body":"交付：迁移前成果。验收：保留原要求和原件。","references":[],"reason":"","providedBy":"","savedAt":"2026-12-10T14:40:47.065Z","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"references":[],"contents":[{"id":"46e9e473-1d96-4641-a267-28a8a8f20fd9","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","operationId":"0fb69f53-6b37-4d80-aa47-2d5f4d31dfb1","name":"原材料.txt","sizeBytes":50,"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","mediaType":"text/plain","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"savedAt":"2026-12-10T14:40:47.084Z"}]},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"preparedAt":"2026-12-10T14:40:47.090Z"},"recordId":"9ca0fc0d-c503-45ee-98d7-042be22b3754","changed":true}','2026-12-10T14:40:47.106Z');
INSERT INTO "root_operations" VALUES('8449c357-f5e9-4c9d-8d74-d185d58de973','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','synthetic:i04d-migration','e859201c68063a917db4e9fae8e169c52a1e2a30b7b1b5983db9869bf9ff21d0','{"kind":"task","id":"a83c1d69-ffb8-4e9b-895e-83eafe813453","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","code":"T-000002","name":"原自办任务","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":1,"createdAt":"2026-12-10T14:40:47.108Z","updatedAt":"2026-12-10T14:40:47.108Z","caseId":null,"projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"draft"}','2026-12-10T14:40:47.109Z');
INSERT INTO "root_operations" VALUES('4f68638a-bf7e-4f50-931d-0b99a6397691','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','synthetic:i04d-migration','1f66251f0bc632d4b78c194787899df3dd0dd10e4b04f35bb46696293cf6f68a','{"contract":"aurora.self-completion-mutation/1","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","operationId":"4f68638a-bf7e-4f50-931d-0b99a6397691","item":{"kind":"task","id":"a83c1d69-ffb8-4e9b-895e-83eafe813453","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","code":"T-000002","name":"原自办任务","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":2,"createdAt":"2026-12-10T14:40:47.108Z","updatedAt":"2026-12-10T14:40:47.112Z","caseId":null,"projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"done"},"record":{"id":"7bbf80af-05bc-4d45-b117-64ab2479b2e5","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","taskId":"a83c1d69-ffb8-4e9b-895e-83eafe813453","caseId":null,"projectId":null,"taskRevision":2,"action":"complete","originalStatus":"draft","note":"原14完成事实","reason":null,"correctsId":null,"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"recordedAt":"2026-12-10T14:40:47.112Z","operationId":"4f68638a-bf7e-4f50-931d-0b99a6397691"}}','2026-12-10T14:40:47.113Z');
INSERT INTO "root_operations" VALUES('07698e47-26db-48a7-8bed-8c3a682a8c0d','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','synthetic:i04d-migration','7c2af0565c3052fa5c819c44d87c4ab697f5b0abfdb648fc83c3134b1afd7946','{"kind":"case","id":"5b03872e-2c24-4154-b28b-05fcbb6f7010","workspaceId":"a09ea007-bd1b-49e4-b2e7-60cd9972c93e","code":"C-000001","name":"原14保全Case","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":4,"createdAt":"2026-12-10T14:40:47.037Z","updatedAt":"2026-12-10T14:40:47.115Z","background":"","expectedOutcome":"","priority":"normal","status":"closed","round":1}','2026-12-10T14:40:47.117Z');
CREATE TABLE root_reopens (
 id TEXT NOT NULL PRIMARY KEY,
 workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
 closure_id TEXT NOT NULL UNIQUE,
 new_round INTEGER NOT NULL CHECK(new_round>=2),
 reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 5000),
 actor_id TEXT NOT NULL, actor_name TEXT NOT NULL, occurred_at TEXT NOT NULL,
 FOREIGN KEY(workspace_id,closure_id) REFERENCES root_closures(workspace_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE stored_contents (
 id TEXT NOT NULL PRIMARY KEY CHECK(length(id)=36),
 workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
 operation_id TEXT NOT NULL UNIQUE,
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 255),
 size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 0 AND 26214400),
 sha256 TEXT NOT NULL CHECK(length(sha256)=64), media_type TEXT NOT NULL,
 representation TEXT NOT NULL CHECK(representation IN ('original_bytes','text')),
 coverage TEXT CHECK(coverage IN ('full','excerpt','summary')),
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,saved_at TEXT NOT NULL,
 CHECK((representation='original_bytes' AND coverage IS NULL) OR (representation='text' AND coverage IS NOT NULL)),
 UNIQUE(workspace_id,id),
 FOREIGN KEY(workspace_id,operation_id,id) REFERENCES content_intents(workspace_id,operation_id,content_id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES content_intents(workspace_id,operation_id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
INSERT INTO "stored_contents" VALUES('46e9e473-1d96-4641-a267-28a8a8f20fd9','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','0fb69f53-6b37-4d80-aa47-2d5f4d31dfb1','原材料.txt',50,'fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b','text/plain','text','full','synthetic:i04d-migration','历史本地登记者','2026-12-10T14:40:47.084Z');
CREATE TABLE task_agreement_refs (
 workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,case_id TEXT NOT NULL,project_id TEXT NOT NULL,record_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>=1),
 PRIMARY KEY(workspace_id,task_id),
 FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,project_id,record_id,version) REFERENCES project_record_versions(workspace_id,project_id,record_id,version) ON DELETE RESTRICT
,
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id) ON DELETE RESTRICT,
 CHECK(project_id IS NULL OR case_id IS NOT NULL)
) STRICT;
CREATE TABLE task_case_agreement_refs (
 workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,case_id TEXT NOT NULL,record_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>=1),
 PRIMARY KEY(workspace_id,task_id),FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,record_id,version) REFERENCES case_plan_versions(workspace_id,case_id,record_id,version) ON DELETE RESTRICT
) STRICT;
CREATE TABLE task_decision_refs (
 workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,case_id TEXT NOT NULL,record_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>=1),
 PRIMARY KEY(workspace_id,task_id),
 FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,record_id,version) REFERENCES case_record_versions(workspace_id,case_id,record_id,version) ON DELETE RESTRICT
,
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id) ON DELETE RESTRICT
) STRICT;
CREATE TABLE task_events (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind='task'),subject_id TEXT NOT NULL,
 case_id TEXT,project_id TEXT,task_id TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>=1),
 action TEXT NOT NULL CHECK(action IN ('updated','renamed','task_organized','task_terminated','task_restored')),
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,operation_id TEXT NOT NULL,changes_json TEXT NOT NULL CHECK(json_valid(changes_json)),occurred_at TEXT NOT NULL,reason TEXT,
 UNIQUE(workspace_id,task_id,revision),CHECK(subject_id=task_id),
 FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
,
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id) ON DELETE RESTRICT,
 CHECK(project_id IS NULL OR case_id IS NOT NULL)
) STRICT;
CREATE TABLE task_origins (
 workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,case_id TEXT,followup_of TEXT,
 PRIMARY KEY(workspace_id,task_id),
 FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,followup_of) REFERENCES tasks(workspace_id,id) ON DELETE RESTRICT
,
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id) ON DELETE RESTRICT
) STRICT;
INSERT INTO "task_origins" VALUES('a09ea007-bd1b-49e4-b2e7-60cd9972c93e','c3d222ba-953d-4733-8a57-7fb82cc25c4c','5b03872e-2c24-4154-b28b-05fcbb6f7010',NULL);
INSERT INTO "task_origins" VALUES('a09ea007-bd1b-49e4-b2e7-60cd9972c93e','a83c1d69-ffb8-4e9b-895e-83eafe813453',NULL,NULL);
CREATE TABLE task_self_completions (
 id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,case_id TEXT,project_id TEXT,
 task_revision INTEGER NOT NULL CHECK(task_revision BETWEEN 1 AND 9007199254740991),
 action TEXT NOT NULL CHECK(action IN ('complete','correct')),original_status TEXT NOT NULL CHECK(original_status IN ('draft','ready')),
 note TEXT,reason TEXT,corrects_id TEXT,actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,operation_id TEXT NOT NULL,
 changes_json TEXT NOT NULL CHECK(json_valid(changes_json)),
 UNIQUE(workspace_id,task_id,id),UNIQUE(workspace_id,task_id,task_revision),UNIQUE(workspace_id,task_id,corrects_id),
 CHECK((action='complete' AND note IS NOT NULL AND length(trim(note)) BETWEEN 1 AND 20000 AND reason IS NULL AND corrects_id IS NULL)
 OR (action='correct' AND note IS NULL AND reason IS NOT NULL AND length(trim(reason)) BETWEEN 1 AND 5000 AND corrects_id IS NOT NULL)),
 FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id),
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id),
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id),
 FOREIGN KEY(workspace_id,task_id,corrects_id) REFERENCES task_self_completions(workspace_id,task_id,id),
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
INSERT INTO "task_self_completions" VALUES('7bbf80af-05bc-4d45-b117-64ab2479b2e5','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','a83c1d69-ffb8-4e9b-895e-83eafe813453',NULL,NULL,2,'complete','draft','原14完成事实',NULL,NULL,'synthetic:i04d-migration','历史本地登记者','2026-12-10T14:40:47.112Z','4f68638a-bf7e-4f50-931d-0b99a6397691','{"status":{"before":"draft","after":"done"},"selfCompletion":{"before":null,"after":{"recordId":"7bbf80af-05bc-4d45-b117-64ab2479b2e5","action":"complete","correctsId":null}}}');
CREATE TABLE task_strategy_links (workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,task_revision INTEGER NOT NULL CHECK(task_revision>=1),case_id TEXT NOT NULL,strategy_id TEXT,strategy_revision INTEGER,actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,operation_id TEXT NOT NULL,PRIMARY KEY(workspace_id,task_id,task_revision),CHECK((strategy_id IS NULL AND strategy_revision IS NULL) OR (strategy_id IS NOT NULL AND strategy_revision IS NOT NULL)),FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id),FOREIGN KEY(workspace_id,case_id,strategy_id,strategy_revision) REFERENCES case_strategy_versions(workspace_id,case_id,strategy_id,version),FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED) STRICT;
INSERT INTO "task_strategy_links" VALUES('a09ea007-bd1b-49e4-b2e7-60cd9972c93e','c3d222ba-953d-4733-8a57-7fb82cc25c4c',1,'5b03872e-2c24-4154-b28b-05fcbb6f7010','37b71cbb-512c-493c-b688-658d0efea955',1,'synthetic:i04d-migration','历史本地登记者','2026-12-10T14:40:47.055Z','670d4cc3-ee21-4cbf-9371-caa38f7608d0');
CREATE TABLE tasks (
  id TEXT NOT NULL PRIMARY KEY CHECK(length(id)=36),
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
  code TEXT NOT NULL CHECK(length(code)>0),
  name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 200),
  creator_id TEXT NOT NULL CHECK(length(creator_id)>0),
  creator_name TEXT NOT NULL CHECK(length(creator_name)>0),
  owner_json TEXT CHECK(owner_json IS NULL OR json_valid(owner_json)),
  revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  case_id TEXT, project_id TEXT,
  summary TEXT NOT NULL, purpose TEXT NOT NULL,
  due_date TEXT CHECK(due_date IS NULL OR length(due_date)=10),
  priority TEXT NOT NULL CHECK(priority IN ('high','normal','low')),
  status TEXT NOT NULL CHECK(status IN ('draft','ready','queued','running','review','changes','done','terminated')),
  UNIQUE(workspace_id, id), UNIQUE(workspace_id, code), UNIQUE(workspace_id,case_id,id),
  FOREIGN KEY(workspace_id, case_id) REFERENCES cases(workspace_id, id) ON DELETE RESTRICT,
  FOREIGN KEY(workspace_id, case_id, project_id) REFERENCES projects(workspace_id, case_id, id) ON DELETE RESTRICT
,
 CHECK(project_id IS NULL OR case_id IS NOT NULL)
) STRICT;
INSERT INTO "tasks" VALUES('c3d222ba-953d-4733-8a57-7fb82cc25c4c','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','T-000001','原外部任务','synthetic:i04d-migration','历史本地登记者','{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}',6,'2026-12-10T14:40:47.055Z','2026-12-10T14:40:47.106Z','5b03872e-2c24-4154-b28b-05fcbb6f7010',NULL,'','',NULL,'normal','running');
INSERT INTO "tasks" VALUES('a83c1d69-ffb8-4e9b-895e-83eafe813453','a09ea007-bd1b-49e4-b2e7-60cd9972c93e','T-000002','原自办任务','synthetic:i04d-migration','历史本地登记者','{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}',2,'2026-12-10T14:40:47.108Z','2026-12-10T14:40:47.112Z',NULL,NULL,'','',NULL,'normal','done');
CREATE TABLE workspaces (
  singleton INTEGER NOT NULL PRIMARY KEY CHECK (singleton = 1),
  id TEXT NOT NULL UNIQUE CHECK (length(id) > 0),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  created_at TEXT NOT NULL
) STRICT;
INSERT INTO "workspaces" VALUES(1,'a09ea007-bd1b-49e4-b2e7-60cd9972c93e','Aurora','2026-12-10T14:40:46.930Z');
CREATE INDEX projects_by_case ON projects(workspace_id,case_id);
CREATE TRIGGER cases_identity BEFORE UPDATE OF id,workspace_id,code,creator_id,creator_name,created_at ON cases
BEGIN SELECT RAISE(ABORT,'immutable root identity'); END;
CREATE TRIGGER cases_no_delete BEFORE DELETE ON cases
BEGIN SELECT RAISE(ABORT,'formal roots cannot be deleted'); END;
CREATE TRIGGER projects_identity BEFORE UPDATE OF id,workspace_id,code,creator_id,creator_name,created_at,case_id ON projects
BEGIN SELECT RAISE(ABORT,'immutable root identity'); END;
CREATE TRIGGER projects_no_delete BEFORE DELETE ON projects
BEGIN SELECT RAISE(ABORT,'formal roots cannot be deleted'); END;
CREATE TRIGGER root_operations_immutable BEFORE UPDATE ON root_operations BEGIN SELECT RAISE(ABORT,'immutable history'); END;
CREATE TRIGGER root_operations_no_delete BEFORE DELETE ON root_operations BEGIN SELECT RAISE(ABORT,'immutable history'); END;
CREATE INDEX cp_events_by_case ON cp_events(workspace_id,case_id,occurred_at,id);
CREATE TRIGGER cp_events_immutable BEFORE UPDATE ON cp_events BEGIN SELECT RAISE(ABORT,'immutable history'); END;
CREATE TRIGGER cp_events_no_delete BEFORE DELETE ON cp_events BEGIN SELECT RAISE(ABORT,'immutable history'); END;
CREATE TRIGGER root_closures_immutable BEFORE UPDATE ON root_closures BEGIN SELECT RAISE(ABORT,'immutable history'); END;
CREATE TRIGGER root_closures_no_delete BEFORE DELETE ON root_closures BEGIN SELECT RAISE(ABORT,'immutable history'); END;
CREATE TRIGGER root_reopens_immutable BEFORE UPDATE ON root_reopens BEGIN SELECT RAISE(ABORT,'immutable history'); END;
CREATE TRIGGER root_reopens_no_delete BEFORE DELETE ON root_reopens BEGIN SELECT RAISE(ABORT,'immutable history'); END;
CREATE INDEX case_records_by_case ON case_records(workspace_id,case_id,kind);
CREATE INDEX case_record_events_by_case ON case_record_events(workspace_id,case_id,occurred_at,id);
CREATE TRIGGER case_record_kind BEFORE INSERT ON case_record_versions
WHEN EXISTS (SELECT 1 FROM case_records r WHERE r.workspace_id=NEW.workspace_id AND r.case_id=NEW.case_id AND r.id=NEW.record_id
 AND ((r.kind='decision' AND NEW.state='inactive') OR (r.kind='feedback' AND (NEW.state NOT IN ('active','inactive') OR length(trim(NEW.detail))=0 OR NEW.supersedes_record_id IS NOT NULL OR NEW.replaced_by_id IS NOT NULL))))
BEGIN SELECT RAISE(ABORT,'invalid record kind or content'); END;
CREATE TRIGGER case_summary_feedback BEFORE INSERT ON case_summary_selections
WHEN NOT EXISTS (SELECT 1 FROM case_records r JOIN case_record_versions v
 ON v.workspace_id=r.workspace_id AND v.case_id=r.case_id AND v.record_id=r.id
 WHERE r.workspace_id=NEW.workspace_id AND r.case_id=NEW.case_id AND r.id=NEW.record_id
 AND r.kind='feedback' AND v.version=NEW.version AND v.state='active'
 AND (SELECT state FROM case_record_versions WHERE workspace_id=r.workspace_id AND case_id=r.case_id AND record_id=r.id ORDER BY version DESC LIMIT 1)='active')
BEGIN SELECT RAISE(ABORT,'summary requires an active exact feedback'); END;
CREATE TRIGGER case_records_immutable BEFORE UPDATE ON case_records BEGIN SELECT RAISE(ABORT,'immutable Case record'); END;
CREATE TRIGGER case_records_no_delete BEFORE DELETE ON case_records BEGIN SELECT RAISE(ABORT,'immutable Case record'); END;
CREATE TRIGGER case_record_versions_immutable BEFORE UPDATE ON case_record_versions BEGIN SELECT RAISE(ABORT,'immutable Case record'); END;
CREATE TRIGGER case_record_versions_no_delete BEFORE DELETE ON case_record_versions BEGIN SELECT RAISE(ABORT,'immutable Case record'); END;
CREATE TRIGGER case_summary_selections_immutable BEFORE UPDATE ON case_summary_selections BEGIN SELECT RAISE(ABORT,'immutable Case record'); END;
CREATE TRIGGER case_summary_selections_no_delete BEFORE DELETE ON case_summary_selections BEGIN SELECT RAISE(ABORT,'immutable Case record'); END;
CREATE TRIGGER case_record_events_immutable BEFORE UPDATE ON case_record_events BEGIN SELECT RAISE(ABORT,'immutable Case record'); END;
CREATE TRIGGER case_record_events_no_delete BEFORE DELETE ON case_record_events BEGIN SELECT RAISE(ABORT,'immutable Case record'); END;
CREATE UNIQUE INDEX project_one_agreement ON project_records(workspace_id,project_id) WHERE kind='agreement';
CREATE TRIGGER project_record_kind BEFORE INSERT ON project_record_versions
WHEN NOT EXISTS (SELECT 1 FROM project_records r WHERE r.workspace_id=NEW.workspace_id AND r.project_id=NEW.project_id AND r.id=NEW.record_id
 AND ((r.kind='milestone' AND length(trim(NEW.name))>0 AND NEW.state IS NOT NULL AND NEW.action!='save_agreement')
 OR (r.kind='agreement' AND NEW.name='' AND NEW.state IS NULL AND NEW.due_date IS NULL AND NEW.action='save_agreement')))
BEGIN SELECT RAISE(ABORT,'invalid Project record kind'); END;
CREATE INDEX project_record_events_by_case ON project_record_events(workspace_id,case_id,occurred_at,id);
CREATE TRIGGER project_records_immutable BEFORE UPDATE ON project_records BEGIN SELECT RAISE(ABORT,'immutable Project record'); END;
CREATE TRIGGER project_records_no_delete BEFORE DELETE ON project_records BEGIN SELECT RAISE(ABORT,'immutable Project record'); END;
CREATE TRIGGER project_record_versions_immutable BEFORE UPDATE ON project_record_versions BEGIN SELECT RAISE(ABORT,'immutable Project record'); END;
CREATE TRIGGER project_record_versions_no_delete BEFORE DELETE ON project_record_versions BEGIN SELECT RAISE(ABORT,'immutable Project record'); END;
CREATE TRIGGER project_record_events_immutable BEFORE UPDATE ON project_record_events BEGIN SELECT RAISE(ABORT,'immutable Project record'); END;
CREATE TRIGGER project_record_events_no_delete BEFORE DELETE ON project_record_events BEGIN SELECT RAISE(ABORT,'immutable Project record'); END;
CREATE TRIGGER brief_versions_immutable BEFORE UPDATE ON brief_versions BEGIN SELECT RAISE(ABORT,'immutable Brief history'); END;
CREATE TRIGGER brief_versions_no_delete BEFORE DELETE ON brief_versions BEGIN SELECT RAISE(ABORT,'immutable Brief history'); END;
CREATE INDEX content_intents_by_actor ON content_intents(workspace_id,actor_id,started_at);
CREATE TRIGGER content_intents_no_collision BEFORE INSERT ON content_intents
 WHEN EXISTS(SELECT 1 FROM root_operations WHERE id=NEW.operation_id)
 BEGIN SELECT RAISE(ABORT,'operation identity already used');END;
CREATE TRIGGER content_receipt_identity BEFORE INSERT ON root_operations
 WHEN EXISTS(SELECT 1 FROM content_intents WHERE operation_id=NEW.id AND
 (workspace_id<>NEW.workspace_id OR actor_id<>NEW.actor_id OR request_digest<>NEW.request_digest))
 BEGIN SELECT RAISE(ABORT,'operation identity reserved');END;
CREATE TRIGGER content_intents_immutable BEFORE UPDATE ON content_intents BEGIN SELECT RAISE(ABORT,'immutable content');END;
CREATE TRIGGER content_intents_no_delete BEFORE DELETE ON content_intents BEGIN SELECT RAISE(ABORT,'immutable content');END;
CREATE TRIGGER stored_contents_immutable BEFORE UPDATE ON stored_contents BEGIN SELECT RAISE(ABORT,'immutable content');END;
CREATE TRIGGER stored_contents_no_delete BEFORE DELETE ON stored_contents BEGIN SELECT RAISE(ABORT,'immutable content');END;
CREATE INDEX collaboration_facts_by_handoff ON collaboration_facts(workspace_id,handoff_id,revision);
CREATE TRIGGER handoff_contents_immutable BEFORE UPDATE ON handoff_contents BEGIN SELECT RAISE(ABORT,'immutable collaboration history');END;
CREATE TRIGGER handoff_contents_no_delete BEFORE DELETE ON handoff_contents BEGIN SELECT RAISE(ABORT,'immutable collaboration history');END;
CREATE TRIGGER collaboration_facts_immutable BEFORE UPDATE ON collaboration_facts BEGIN SELECT RAISE(ABORT,'immutable collaboration history');END;
CREATE TRIGGER collaboration_facts_no_delete BEFORE DELETE ON collaboration_facts BEGIN SELECT RAISE(ABORT,'immutable collaboration history');END;
CREATE TRIGGER collaboration_requests_immutable BEFORE UPDATE ON collaboration_requests BEGIN SELECT RAISE(ABORT,'immutable collaboration history');END;
CREATE TRIGGER collaboration_requests_no_delete BEFORE DELETE ON collaboration_requests BEGIN SELECT RAISE(ABORT,'immutable collaboration history');END;
CREATE TRIGGER collaboration_request_events_immutable BEFORE UPDATE ON collaboration_request_events BEGIN SELECT RAISE(ABORT,'immutable collaboration history');END;
CREATE TRIGGER collaboration_request_events_no_delete BEFORE DELETE ON collaboration_request_events BEGIN SELECT RAISE(ABORT,'immutable collaboration history');END;
CREATE INDEX brief_events_by_task ON brief_events(workspace_id,task_id,revision,id);
CREATE INDEX collaboration_events_by_task ON collaboration_events(workspace_id,task_id,occurred_at,id);
CREATE INDEX handoffs_by_task ON handoffs(workspace_id,task_id,sequence);
CREATE INDEX root_events_by_case ON root_events(workspace_id,case_id,occurred_at,id);
CREATE INDEX task_events_by_task ON task_events(workspace_id,task_id,occurred_at,id);
CREATE INDEX task_root_events_by_task ON root_events(workspace_id,task_id,occurred_at,id);
CREATE INDEX tasks_by_case ON tasks(workspace_id,case_id);
CREATE INDEX tasks_by_project ON tasks(workspace_id,project_id);
CREATE TRIGGER brief_document_identity BEFORE UPDATE OF id,workspace_id,task_id,case_id ON brief_documents BEGIN SELECT RAISE(ABORT,'immutable Brief identity'); END;
CREATE TRIGGER brief_document_monotonic BEFORE UPDATE OF current_version ON brief_documents WHEN NEW.current_version!=OLD.current_version+1 BEGIN SELECT RAISE(ABORT,'Brief head advances by one saved version'); END;
CREATE TRIGGER brief_document_no_delete BEFORE DELETE ON brief_documents BEGIN SELECT RAISE(ABORT,'formal Brief retained'); END;
CREATE TRIGGER brief_draft_identity BEFORE UPDATE OF id,workspace_id,task_id,case_id,actor_id ON brief_drafts BEGIN SELECT RAISE(ABORT,'immutable Brief draft identity'); END;
CREATE TRIGGER brief_events_immutable BEFORE UPDATE ON brief_events BEGIN SELECT RAISE(ABORT,'immutable Brief history'); END;
CREATE TRIGGER brief_events_no_delete BEFORE DELETE ON brief_events BEGIN SELECT RAISE(ABORT,'immutable Brief history'); END;
CREATE TRIGGER collaboration_events_immutable BEFORE UPDATE ON collaboration_events BEGIN SELECT RAISE(ABORT,'immutable collaboration history');END;
CREATE TRIGGER collaboration_events_no_delete BEFORE DELETE ON collaboration_events BEGIN SELECT RAISE(ABORT,'immutable collaboration history');END;
CREATE TRIGGER handoffs_immutable BEFORE UPDATE ON handoffs BEGIN SELECT RAISE(ABORT,'immutable collaboration history');END;
CREATE TRIGGER handoffs_no_delete BEFORE DELETE ON handoffs BEGIN SELECT RAISE(ABORT,'immutable collaboration history');END;
CREATE TRIGGER root_events_immutable BEFORE UPDATE ON root_events BEGIN SELECT RAISE(ABORT,'immutable history'); END;
CREATE TRIGGER root_events_no_delete BEFORE DELETE ON root_events BEGIN SELECT RAISE(ABORT,'immutable history'); END;
CREATE TRIGGER task_agreement_kind BEFORE INSERT ON task_agreement_refs WHEN NOT EXISTS (
 SELECT 1 FROM project_records WHERE workspace_id=NEW.workspace_id AND case_id=NEW.case_id AND project_id=NEW.project_id AND id=NEW.record_id AND kind='agreement'
) BEGIN SELECT RAISE(ABORT,'invalid Task agreement reference'); END;
CREATE TRIGGER task_agreement_refs_immutable BEFORE UPDATE ON task_agreement_refs BEGIN SELECT RAISE(ABORT,'immutable Task source history'); END;
CREATE TRIGGER task_agreement_refs_no_delete BEFORE DELETE ON task_agreement_refs BEGIN SELECT RAISE(ABORT,'immutable Task source history'); END;
CREATE TRIGGER task_decision_kind BEFORE INSERT ON task_decision_refs WHEN NOT EXISTS (
 SELECT 1 FROM case_records WHERE workspace_id=NEW.workspace_id AND case_id=NEW.case_id AND id=NEW.record_id AND kind='decision'
) BEGIN SELECT RAISE(ABORT,'invalid Task decision reference'); END;
CREATE TRIGGER task_decision_refs_immutable BEFORE UPDATE ON task_decision_refs BEGIN SELECT RAISE(ABORT,'immutable Task source history'); END;
CREATE TRIGGER task_decision_refs_no_delete BEFORE DELETE ON task_decision_refs BEGIN SELECT RAISE(ABORT,'immutable Task source history'); END;
CREATE TRIGGER task_events_immutable BEFORE UPDATE ON task_events BEGIN SELECT RAISE(ABORT,'immutable Task source history'); END;
CREATE TRIGGER task_events_no_delete BEFORE DELETE ON task_events BEGIN SELECT RAISE(ABORT,'immutable Task source history'); END;
CREATE TRIGGER task_origins_immutable BEFORE UPDATE ON task_origins BEGIN SELECT RAISE(ABORT,'immutable Task source history'); END;
CREATE TRIGGER task_origins_no_delete BEFORE DELETE ON task_origins BEGIN SELECT RAISE(ABORT,'immutable Task source history'); END;
CREATE TRIGGER tasks_identity BEFORE UPDATE OF id,workspace_id,code,creator_id,creator_name,created_at ON tasks
BEGIN SELECT RAISE(ABORT,'immutable root identity'); END;
CREATE TRIGGER tasks_no_delete BEFORE DELETE ON tasks
BEGIN SELECT RAISE(ABORT,'formal roots cannot be deleted'); END;
CREATE TRIGGER tasks_primary_case BEFORE UPDATE OF case_id ON tasks
 WHEN OLD.case_id IS NOT NULL OR NEW.case_id IS NULL
 BEGIN SELECT RAISE(ABORT,'immutable Task primary Case'); END;
CREATE TRIGGER task_decision_refs_task_case BEFORE INSERT ON task_decision_refs
 WHEN NOT EXISTS(SELECT 1 FROM tasks WHERE workspace_id=NEW.workspace_id AND id=NEW.task_id AND case_id=NEW.case_id)
 BEGIN SELECT RAISE(ABORT,'invalid Task source Case'); END;
CREATE TRIGGER task_agreement_refs_task_case BEFORE INSERT ON task_agreement_refs
 WHEN NOT EXISTS(SELECT 1 FROM tasks WHERE workspace_id=NEW.workspace_id AND id=NEW.task_id AND case_id=NEW.case_id)
 BEGIN SELECT RAISE(ABORT,'invalid Task source Case'); END;
CREATE TRIGGER case_plan_version_kind BEFORE INSERT ON case_plan_versions
WHEN NOT EXISTS(SELECT 1 FROM case_plan_records r WHERE r.workspace_id=NEW.workspace_id AND r.case_id=NEW.case_id AND r.id=NEW.record_id
 AND ((r.kind='milestone' AND length(trim(NEW.name))>0 AND NEW.state IS NOT NULL AND NEW.action!='save_agreement')
 OR (r.kind='agreement' AND NEW.name='' AND NEW.state IS NULL AND NEW.due_date IS NULL AND NEW.action='save_agreement')))
BEGIN SELECT RAISE(ABORT,'invalid Case plan kind');END;
CREATE TRIGGER case_plan_exact_origin BEFORE INSERT ON case_plan_versions
WHEN NEW.source_version IS NOT NULL AND NOT EXISTS(SELECT 1 FROM case_plan_records r JOIN project_record_versions v ON v.workspace_id=r.workspace_id AND v.project_id=r.source_project_id AND v.record_id=r.id
 WHERE r.workspace_id=NEW.workspace_id AND r.case_id=NEW.case_id AND r.id=NEW.record_id AND v.version=NEW.source_version AND v.round=NEW.source_round
 AND v.name=NEW.name AND v.due_date IS NEW.due_date AND v.content=NEW.content AND v.state IS NEW.state AND v.action=NEW.action AND v.actor_id=NEW.actor_id AND v.actor_name=NEW.actor_name AND v.recorded_at=NEW.recorded_at AND v.reason IS NEW.reason AND NEW.refs_json='[]')
BEGIN SELECT RAISE(ABORT,'invalid original Project version');END;
CREATE TRIGGER case_plan_current_agreement_kind BEFORE INSERT ON case_plan_agreements
WHEN NOT EXISTS(SELECT 1 FROM case_plan_records WHERE workspace_id=NEW.workspace_id AND case_id=NEW.case_id AND id=NEW.record_id AND kind='agreement')
BEGIN SELECT RAISE(ABORT,'invalid Case agreement head');END;
CREATE TRIGGER task_case_agreement_refs_scope BEFORE INSERT ON task_case_agreement_refs
WHEN NOT EXISTS(SELECT 1 FROM tasks t JOIN case_plan_records r ON r.workspace_id=t.workspace_id AND r.case_id=t.case_id
 WHERE t.workspace_id=NEW.workspace_id AND t.id=NEW.task_id AND t.case_id=NEW.case_id AND r.id=NEW.record_id AND r.kind='agreement')
BEGIN SELECT RAISE(ABORT,'invalid Task Case agreement');END;
CREATE INDEX case_plan_events_by_case ON case_plan_events(workspace_id,case_id,occurred_at,id);
CREATE TRIGGER task_case_agreement_refs_immutable BEFORE UPDATE ON task_case_agreement_refs BEGIN SELECT RAISE(ABORT,'immutable Case plan');END;
CREATE TRIGGER task_case_agreement_refs_no_delete BEFORE DELETE ON task_case_agreement_refs BEGIN SELECT RAISE(ABORT,'immutable Case plan');END;
CREATE TRIGGER retired_project_sources_immutable BEFORE UPDATE ON retired_project_sources BEGIN SELECT RAISE(ABORT,'immutable Case plan');END;
CREATE TRIGGER retired_project_sources_no_delete BEFORE DELETE ON retired_project_sources BEGIN SELECT RAISE(ABORT,'immutable Case plan');END;
CREATE TRIGGER case_plan_records_immutable BEFORE UPDATE ON case_plan_records BEGIN SELECT RAISE(ABORT,'immutable Case plan');END;
CREATE TRIGGER case_plan_records_no_delete BEFORE DELETE ON case_plan_records BEGIN SELECT RAISE(ABORT,'immutable Case plan');END;
CREATE TRIGGER case_plan_versions_immutable BEFORE UPDATE ON case_plan_versions BEGIN SELECT RAISE(ABORT,'immutable Case plan');END;
CREATE TRIGGER case_plan_versions_no_delete BEFORE DELETE ON case_plan_versions BEGIN SELECT RAISE(ABORT,'immutable Case plan');END;
CREATE TRIGGER case_plan_agreements_immutable BEFORE UPDATE ON case_plan_agreements BEGIN SELECT RAISE(ABORT,'immutable Case plan');END;
CREATE TRIGGER case_plan_agreements_no_delete BEFORE DELETE ON case_plan_agreements BEGIN SELECT RAISE(ABORT,'immutable Case plan');END;
CREATE TRIGGER case_plan_events_immutable BEFORE UPDATE ON case_plan_events BEGIN SELECT RAISE(ABORT,'immutable Case plan');END;
CREATE TRIGGER case_plan_events_no_delete BEFORE DELETE ON case_plan_events BEGIN SELECT RAISE(ABORT,'immutable Case plan');END;
CREATE TRIGGER goal_identity BEFORE UPDATE OF id,workspace_id,code ON goals BEGIN SELECT RAISE(ABORT,'immutable Goal identity');END;
CREATE TRIGGER goals_no_delete BEFORE DELETE ON goals BEGIN SELECT RAISE(ABORT,'formal Goal');END;
CREATE TRIGGER goal_definitions_immutable BEFORE UPDATE ON goal_definitions BEGIN SELECT RAISE(ABORT,'immutable Goal history');END;
CREATE TRIGGER goal_definitions_no_delete BEFORE DELETE ON goal_definitions BEGIN SELECT RAISE(ABORT,'immutable Goal history');END;
CREATE TRIGGER case_goal_relations_immutable BEFORE UPDATE ON case_goal_relations BEGIN SELECT RAISE(ABORT,'immutable Goal history');END;
CREATE TRIGGER case_goal_relations_no_delete BEFORE DELETE ON case_goal_relations BEGIN SELECT RAISE(ABORT,'immutable Goal history');END;
CREATE TRIGGER task_strategy_scope BEFORE INSERT ON task_strategy_links WHEN NOT EXISTS(SELECT 1 FROM tasks t WHERE t.workspace_id=NEW.workspace_id AND t.id=NEW.task_id AND t.case_id=NEW.case_id AND t.revision=NEW.task_revision) BEGIN SELECT RAISE(ABORT,'Task strategy scope mismatch');END;
CREATE TRIGGER case_strategy_identity BEFORE UPDATE OF id,workspace_id,case_id,code ON case_strategies BEGIN SELECT RAISE(ABORT,'immutable Case Strategy identity');END;
CREATE TRIGGER case_strategies_no_delete BEFORE DELETE ON case_strategies BEGIN SELECT RAISE(ABORT,'formal Case Strategy');END;
CREATE TRIGGER case_strategy_versions_immutable BEFORE UPDATE ON case_strategy_versions BEGIN SELECT RAISE(ABORT,'immutable Strategy history');END;
CREATE TRIGGER case_strategy_versions_no_delete BEFORE DELETE ON case_strategy_versions BEGIN SELECT RAISE(ABORT,'immutable Strategy history');END;
CREATE TRIGGER task_strategy_links_immutable BEFORE UPDATE ON task_strategy_links BEGIN SELECT RAISE(ABORT,'immutable Strategy history');END;
CREATE TRIGGER task_strategy_links_no_delete BEFORE DELETE ON task_strategy_links BEGIN SELECT RAISE(ABORT,'immutable Strategy history');END;
CREATE TRIGGER case_task_reference_events_immutable BEFORE UPDATE ON case_task_reference_events BEGIN SELECT RAISE(ABORT,'immutable Strategy history');END;
CREATE TRIGGER case_task_reference_events_no_delete BEFORE DELETE ON case_task_reference_events BEGIN SELECT RAISE(ABORT,'immutable Strategy history');END;
CREATE INDEX self_completions_by_task ON task_self_completions(workspace_id,task_id,task_revision);
CREATE TRIGGER self_completion_task_scope BEFORE INSERT ON task_self_completions WHEN NOT EXISTS(
 SELECT 1 FROM tasks WHERE workspace_id=NEW.workspace_id AND id=NEW.task_id AND case_id IS NEW.case_id AND project_id IS NEW.project_id AND revision=NEW.task_revision AND status=CASE NEW.action WHEN 'complete' THEN 'done' ELSE NEW.original_status END
) BEGIN SELECT RAISE(ABORT,'invalid Task completion scope');END;
CREATE TRIGGER self_completion_correction BEFORE INSERT ON task_self_completions WHEN NEW.action='correct' AND NOT EXISTS(
 SELECT 1 FROM task_self_completions WHERE workspace_id=NEW.workspace_id AND task_id=NEW.task_id AND id=NEW.corrects_id AND action='complete' AND original_status=NEW.original_status
) BEGIN SELECT RAISE(ABORT,'invalid original self completion');END;
CREATE TRIGGER self_completion_immutable BEFORE UPDATE ON task_self_completions BEGIN SELECT RAISE(ABORT,'immutable local completion fact');END;
CREATE TRIGGER self_completion_no_delete BEFORE DELETE ON task_self_completions BEGIN SELECT RAISE(ABORT,'immutable local completion fact');END;
COMMIT;
PRAGMA application_id = 1096110657;
PRAGMA user_version = 14;
