BEGIN TRANSACTION;
CREATE TABLE acceptance_events (
 id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind='task'),subject_id TEXT NOT NULL,case_id TEXT,project_id TEXT,task_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),action TEXT NOT NULL CHECK(action IN ('delivery_reviewed','review_corrected','gap_communicated','review_task_created')),
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,operation_id TEXT NOT NULL,changes_json TEXT NOT NULL CHECK(json_valid(changes_json)),occurred_at TEXT NOT NULL,reason TEXT,
 UNIQUE(workspace_id,task_id,revision),CHECK(subject_id=task_id),FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id),
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id),FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
INSERT INTO "acceptance_events" VALUES('4847fd5b-820c-40c2-98b5-f078af1e266c','bdb612a0-f7a7-4260-ac86-40cee7577e82','task','906fbc50-d3f3-4f84-a002-c3c56d457f06',NULL,NULL,'906fbc50-d3f3-4f84-a002-c3c56d457f06',3,'delivery_reviewed','synthetic:kbase-schema16','合成本地接收人','e5b73d6a-a334-4640-bdca-322e9bb7f44e','{"status":{"before":"review","after":"done"},"acceptance":{"before":null,"after":{"reviewId":"30dc3576-3431-443f-b94f-ce3b7b83541a","deliveryId":"a9545867-315a-4f98-bbd2-14e5e2362436","version":1,"decision":"accepted","correctsId":null,"gapId":null}}}','2026-12-11T03:12:33.706Z','合成准确结论');
CREATE TABLE brief_documents (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,case_id TEXT,
 current_version INTEGER NOT NULL CHECK(current_version>=1),
 UNIQUE(workspace_id,id),UNIQUE(workspace_id,task_id),
 FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,id,current_version) REFERENCES brief_versions(workspace_id,document_id,version) DEFERRABLE INITIALLY DEFERRED
,
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id) ON DELETE RESTRICT
) STRICT;
INSERT INTO "brief_documents" VALUES('b6db6ca0-b2a3-4617-9890-b65880e8226e','bdb612a0-f7a7-4260-ac86-40cee7577e82','8967aedf-a773-4429-a3cd-736f4465063a','7f81eeb1-3386-4b9c-9526-5b8d006a3e45',2);
INSERT INTO "brief_documents" VALUES('79eccf24-53e2-42ca-a232-9a0781a0eae2','bdb612a0-f7a7-4260-ac86-40cee7577e82','d94f6664-fdd4-47d5-9886-7ac8d1392f3a',NULL,1);
INSERT INTO "brief_documents" VALUES('b2268704-1996-4dc3-a221-b516d6ebada2','bdb612a0-f7a7-4260-ac86-40cee7577e82','906fbc50-d3f3-4f84-a002-c3c56d457f06',NULL,1);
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
INSERT INTO "brief_drafts" VALUES('9161b38c-1fa9-4a78-bf0c-a97cc3e880bc','bdb612a0-f7a7-4260-ac86-40cee7577e82','8967aedf-a773-4429-a3cd-736f4465063a','7f81eeb1-3386-4b9c-9526-5b8d006a3e45','synthetic:i04d-migration','历史本地登记者',2,2,2,'交付：迁移前成果。验收：保留原要求和原件。','[]','','','2026-12-10T16:13:00.088Z');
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
INSERT INTO "brief_events" VALUES('82464acc-7c04-49d1-b9f5-93c26612d02d','bdb612a0-f7a7-4260-ac86-40cee7577e82','task','8967aedf-a773-4429-a3cd-736f4465063a','7f81eeb1-3386-4b9c-9526-5b8d006a3e45',NULL,'8967aedf-a773-4429-a3cd-736f4465063a',1,'brief_saved','synthetic:i04d-migration','历史本地登记者','df695c21-1542-4a00-8c76-71158d4e2003','{"brief":{"before":null,"after":{"id":"b6db6ca0-b2a3-4617-9890-b65880e8226e","version":1}}}','2026-12-10T16:13:00.079Z',NULL);
INSERT INTO "brief_events" VALUES('cbc87d7a-23f7-4ba4-bacf-221d27bc822d','bdb612a0-f7a7-4260-ac86-40cee7577e82','task','8967aedf-a773-4429-a3cd-736f4465063a','7f81eeb1-3386-4b9c-9526-5b8d006a3e45',NULL,'8967aedf-a773-4429-a3cd-736f4465063a',2,'brief_saved','synthetic:i04d-migration','历史本地登记者','803e2a93-eccd-4a16-a130-b9a1d9e5e8cf','{"brief":{"before":{"id":"b6db6ca0-b2a3-4617-9890-b65880e8226e","version":1},"after":{"id":"b6db6ca0-b2a3-4617-9890-b65880e8226e","version":2}},"status":{"before":"draft","after":"ready"}}','2026-12-10T16:13:00.087Z',NULL);
INSERT INTO "brief_events" VALUES('0c292f65-e4c2-4072-9dec-5ca7b91dc0c1','bdb612a0-f7a7-4260-ac86-40cee7577e82','task','d94f6664-fdd4-47d5-9886-7ac8d1392f3a',NULL,NULL,'d94f6664-fdd4-47d5-9886-7ac8d1392f3a',1,'brief_saved','synthetic:i04d-migration','历史本地登记者','e51c656f-a280-4801-bd66-333fd834364f','{"brief":{"before":null,"after":{"id":"79eccf24-53e2-42ca-a232-9a0781a0eae2","version":1}}}','2026-12-10T16:13:00.126Z',NULL);
INSERT INTO "brief_events" VALUES('ec8cdd70-7991-4df8-bb79-2d30136dcab9','bdb612a0-f7a7-4260-ac86-40cee7577e82','task','906fbc50-d3f3-4f84-a002-c3c56d457f06',NULL,NULL,'906fbc50-d3f3-4f84-a002-c3c56d457f06',1,'brief_saved','synthetic:kbase-schema16','合成本地接收人','326c515e-c0b9-44b1-86c4-523e00058bef','{"brief":{"before":null,"after":{"id":"b2268704-1996-4dc3-a221-b516d6ebada2","version":1}}}','2026-12-11T03:12:33.650Z',NULL);
CREATE TABLE brief_versions (
 workspace_id TEXT NOT NULL,document_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>=1),
 body TEXT NOT NULL,references_json TEXT NOT NULL CHECK(json_valid(references_json) AND json_type(references_json)='array'),
 reason TEXT NOT NULL,provided_by TEXT NOT NULL,saved_at TEXT NOT NULL,actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,
 PRIMARY KEY(workspace_id,document_id,version),
 FOREIGN KEY(workspace_id,document_id) REFERENCES brief_documents(workspace_id,id) ON DELETE RESTRICT
) STRICT;
INSERT INTO "brief_versions" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','b6db6ca0-b2a3-4617-9890-b65880e8226e',1,'','[]','','','2026-12-10T16:13:00.079Z','synthetic:i04d-migration','历史本地登记者');
INSERT INTO "brief_versions" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','b6db6ca0-b2a3-4617-9890-b65880e8226e',2,'交付：迁移前成果。验收：保留原要求和原件。','[]','','','2026-12-10T16:13:00.087Z','synthetic:i04d-migration','历史本地登记者');
INSERT INTO "brief_versions" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','79eccf24-53e2-42ca-a232-9a0781a0eae2',1,'','[]','','','2026-12-10T16:13:00.126Z','synthetic:i04d-migration','历史本地登记者');
INSERT INTO "brief_versions" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','b2268704-1996-4dc3-a221-b516d6ebada2',1,'原要求：保全schema16原件与准确结论。','[]','','','2026-12-11T03:12:33.650Z','synthetic:kbase-schema16','合成本地接收人');
CREATE TABLE case_goal_relations (id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,case_id TEXT NOT NULL,goal_id TEXT,version INTEGER,case_revision INTEGER NOT NULL CHECK(case_revision>=1),actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,operation_id TEXT NOT NULL,UNIQUE(workspace_id,case_id,case_revision),CHECK((goal_id IS NULL AND version IS NULL) OR (goal_id IS NOT NULL AND version IS NOT NULL)),FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id),FOREIGN KEY(workspace_id,goal_id,version) REFERENCES goal_definitions(workspace_id,goal_id,version),FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED) STRICT;
INSERT INTO "case_goal_relations" VALUES('c8a48240-62b5-4684-a648-97bf227ed55f','bdb612a0-f7a7-4260-ac86-40cee7577e82','7f81eeb1-3386-4b9c-9526-5b8d006a3e45','8a07fd1e-7e36-4f50-8132-ad2bbf182c3d',1,2,'synthetic:i04d-migration','历史本地登记者','2026-12-10T16:13:00.074Z','bf27973e-532e-4b6f-a19e-f725ba23d755');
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
INSERT INTO "case_strategies" VALUES('5dc73c04-1e11-4182-9a55-c04676baf4df','bdb612a0-f7a7-4260-ac86-40cee7577e82','7f81eeb1-3386-4b9c-9526-5b8d006a3e45','S1',1);
CREATE TABLE case_strategy_versions (workspace_id TEXT NOT NULL,case_id TEXT NOT NULL,strategy_id TEXT NOT NULL,case_revision INTEGER NOT NULL CHECK(case_revision>=1),version INTEGER NOT NULL CHECK(version BETWEEN 1 AND 9007199254740991),name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 200),body TEXT NOT NULL CHECK(length(body)<=20000),state TEXT NOT NULL CHECK(state IN ('active','inactive')),action TEXT NOT NULL CHECK(action IN ('create','edit','correct','deactivate','restore')),reason TEXT,actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,operation_id TEXT NOT NULL,PRIMARY KEY(workspace_id,case_id,strategy_id,version),FOREIGN KEY(workspace_id,case_id,strategy_id) REFERENCES case_strategies(workspace_id,case_id,id),FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED) STRICT;
INSERT INTO "case_strategy_versions" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','7f81eeb1-3386-4b9c-9526-5b8d006a3e45','5dc73c04-1e11-4182-9a55-c04676baf4df',3,1,'原策略','原版策略正文','active','create',NULL,'synthetic:i04d-migration','历史本地登记者','2026-12-10T16:13:00.077Z','d805cb70-96f5-4d17-b26a-402f6d38f165');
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
INSERT INTO "cases" VALUES('7f81eeb1-3386-4b9c-9526-5b8d006a3e45','bdb612a0-f7a7-4260-ac86-40cee7577e82','C-000001','原14保全Case','synthetic:i04d-migration','历史本地登记者','{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}',4,'2026-12-10T16:13:00.069Z','2026-12-10T16:13:00.155Z','','','normal','closed',1);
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
INSERT INTO "collaboration_events" VALUES('1557d557-50bc-42ad-b673-7aaf707b3a82','bdb612a0-f7a7-4260-ac86-40cee7577e82','task','8967aedf-a773-4429-a3cd-736f4465063a','7f81eeb1-3386-4b9c-9526-5b8d006a3e45',NULL,'8967aedf-a773-4429-a3cd-736f4465063a',3,'collaboration_changed','synthetic:i04d-migration','历史本地登记者','47662abc-623d-408b-9ece-39d0e8c6ca1d','{"collaboration":{"before":{"revision":0},"after":{"revision":1,"action":"prepare","recordId":"05f0f06a-3194-40dc-8275-b89b0686c6b3","handoffId":"05f0f06a-3194-40dc-8275-b89b0686c6b3","label":"准备手工交接准确材料，尚未登记发送"}}}','2026-12-10T16:13:00.111Z','准备手工交接准确材料，尚未登记发送');
INSERT INTO "collaboration_events" VALUES('baf5fd3a-7964-44c9-8ecc-3f237ad99d8b','bdb612a0-f7a7-4260-ac86-40cee7577e82','task','8967aedf-a773-4429-a3cd-736f4465063a','7f81eeb1-3386-4b9c-9526-5b8d006a3e45',NULL,'8967aedf-a773-4429-a3cd-736f4465063a',4,'collaboration_changed','synthetic:i04d-migration','历史本地登记者','326e7676-947a-45ff-8346-d56d8374a5d8','{"collaboration":{"before":{"revision":1},"after":{"revision":2,"action":"fact","recordId":"e68aa904-5d64-46ae-aea3-d9bdffa01ef3","handoffId":"05f0f06a-3194-40dc-8275-b89b0686c6b3","label":"人工交接记录：sent"}},"status":{"before":"ready","after":"queued"}}','2026-12-10T16:13:00.118Z','人工交接记录：sent');
INSERT INTO "collaboration_events" VALUES('df017a4b-a788-4610-ac7f-35de932d47d0','bdb612a0-f7a7-4260-ac86-40cee7577e82','task','8967aedf-a773-4429-a3cd-736f4465063a','7f81eeb1-3386-4b9c-9526-5b8d006a3e45',NULL,'8967aedf-a773-4429-a3cd-736f4465063a',5,'collaboration_changed','synthetic:i04d-migration','历史本地登记者','8ea7bd9c-65ce-4827-a237-e55662a28665','{"collaboration":{"before":{"revision":2},"after":{"revision":3,"action":"fact","recordId":"435c8060-7882-46b0-a7c5-71e5987d9a64","handoffId":"05f0f06a-3194-40dc-8275-b89b0686c6b3","label":"人工交接记录：accepted"}}}','2026-12-10T16:13:00.121Z','人工交接记录：accepted');
INSERT INTO "collaboration_events" VALUES('49268efa-bac6-446f-9c22-dca7b93f86d7','bdb612a0-f7a7-4260-ac86-40cee7577e82','task','8967aedf-a773-4429-a3cd-736f4465063a','7f81eeb1-3386-4b9c-9526-5b8d006a3e45',NULL,'8967aedf-a773-4429-a3cd-736f4465063a',6,'collaboration_changed','synthetic:i04d-migration','历史本地登记者','845ce02a-2b7f-4b97-a5cf-43c668f74d8d','{"collaboration":{"before":{"revision":3},"after":{"revision":4,"action":"fact","recordId":"555aed14-a938-4633-a544-4007af25f449","handoffId":"05f0f06a-3194-40dc-8275-b89b0686c6b3","label":"人工交接记录：started"}},"status":{"before":"queued","after":"running"}}','2026-12-10T16:13:00.124Z','人工交接记录：started');
CREATE TABLE collaboration_facts (
 id TEXT NOT NULL PRIMARY KEY,workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,handoff_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),kind TEXT NOT NULL,
 payload_json TEXT NOT NULL CHECK(json_valid(payload_json)),operation_id TEXT NOT NULL,
 UNIQUE(workspace_id,task_id,revision),
 FOREIGN KEY(workspace_id,task_id,handoff_id) REFERENCES handoffs(workspace_id,task_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
INSERT INTO "collaboration_facts" VALUES('e68aa904-5d64-46ae-aea3-d9bdffa01ef3','bdb612a0-f7a7-4260-ac86-40cee7577e82','8967aedf-a773-4429-a3cd-736f4465063a','05f0f06a-3194-40dc-8275-b89b0686c6b3',2,'sent','{"id":"e68aa904-5d64-46ae-aea3-d9bdffa01ef3","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","handoffId":"05f0f06a-3194-40dc-8275-b89b0686c6b3","kind":"sent","revision":2,"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"source":"manual","evidence":"合成迁移前人工事实","occurredAt":null,"recordedAt":"2026-12-10T16:13:00.117Z","materialsProvided":true,"rightsDisposition":"","priorStateBasis":"","applied":true}','326e7676-947a-45ff-8346-d56d8374a5d8');
INSERT INTO "collaboration_facts" VALUES('435c8060-7882-46b0-a7c5-71e5987d9a64','bdb612a0-f7a7-4260-ac86-40cee7577e82','8967aedf-a773-4429-a3cd-736f4465063a','05f0f06a-3194-40dc-8275-b89b0686c6b3',3,'accepted','{"id":"435c8060-7882-46b0-a7c5-71e5987d9a64","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","handoffId":"05f0f06a-3194-40dc-8275-b89b0686c6b3","kind":"accepted","revision":3,"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"source":"manual","evidence":"合成迁移前人工事实","occurredAt":null,"recordedAt":"2026-12-10T16:13:00.121Z","materialsProvided":true,"rightsDisposition":"","priorStateBasis":"","applied":true}','8ea7bd9c-65ce-4827-a237-e55662a28665');
INSERT INTO "collaboration_facts" VALUES('555aed14-a938-4633-a544-4007af25f449','bdb612a0-f7a7-4260-ac86-40cee7577e82','8967aedf-a773-4429-a3cd-736f4465063a','05f0f06a-3194-40dc-8275-b89b0686c6b3',4,'started','{"id":"555aed14-a938-4633-a544-4007af25f449","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","handoffId":"05f0f06a-3194-40dc-8275-b89b0686c6b3","kind":"started","revision":4,"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"source":"manual","evidence":"合成迁移前人工事实","occurredAt":null,"recordedAt":"2026-12-10T16:13:00.124Z","materialsProvided":true,"rightsDisposition":"","priorStateBasis":"","applied":true}','845ce02a-2b7f-4b97-a5cf-43c668f74d8d');
CREATE TABLE collaboration_heads (
 workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision>=0),
 current_handoff_id TEXT,adopted_handoff_id TEXT,
 PRIMARY KEY(workspace_id,task_id),
 FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,task_id,current_handoff_id) REFERENCES handoffs(workspace_id,task_id,id) DEFERRABLE INITIALLY DEFERRED,
 FOREIGN KEY(workspace_id,task_id,adopted_handoff_id) REFERENCES handoffs(workspace_id,task_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
INSERT INTO "collaboration_heads" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','8967aedf-a773-4429-a3cd-736f4465063a',4,'05f0f06a-3194-40dc-8275-b89b0686c6b3','05f0f06a-3194-40dc-8275-b89b0686c6b3');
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
INSERT INTO "content_intents" VALUES('185ebd5b-7004-40ee-817b-fd740b5cdba9','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:i04d-migration','历史本地登记者','f936b28d614674887370b4ba7fa6ba057d99c51acd1493fa9f3744d1ffe482a1','{"workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"185ebd5b-7004-40ee-817b-fd740b5cdba9","name":"原材料.txt","sizeBytes":50,"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","mediaType":"text/plain","representation":{"kind":"text","coverage":"full"}}','c8c16b2d-2684-42ba-b70a-cb6892500c37','2026-12-10T16:13:00.091Z');
INSERT INTO "content_intents" VALUES('d15aa86e-cb6f-4c42-b9da-6c8b48e9545b','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:kbase-schema16','合成本地接收人','d09508bcd69d962beb6857d5b7de0aa6a23309f8fb949f1680c08893191363b8','{"workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"d15aa86e-cb6f-4c42-b9da-6c8b48e9545b","name":"schema16原件.md","sizeBytes":35,"sha256":"032246146f28afed2ad83b1c506f5a01c6dd677781530b42065847ea7a214440","mediaType":"text/markdown","representation":{"kind":"text","coverage":"full"}}','6e35d37c-0179-4976-a522-dfcbd86e5e34','2026-12-11T03:12:33.655Z');
INSERT INTO "content_intents" VALUES('b6d55f75-e082-43f9-bdb3-603f6014278c','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:kbase-schema16','合成本地接收人','20875abc9fcc7c67296f3f36d34f78635956a27b81e330f819ace0fd00b5fc8d','{"workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"b6d55f75-e082-43f9-bdb3-603f6014278c","name":"合成来源.md","sizeBytes":36,"sha256":"7a56b085456e5684cf8e53ca3d32f9e6bf8cbd8e53fdb0ae8b04db4957219a0e","mediaType":"text/markdown","representation":{"kind":"original_bytes"}}','5b380c0e-070a-4c4f-ad02-b753706adcbf','2026-12-11T05:33:38.965Z');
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
INSERT INTO "cp_events" VALUES('033164f6-b61b-432b-b7ed-31d76847e21c','bdb612a0-f7a7-4260-ac86-40cee7577e82','case','7f81eeb1-3386-4b9c-9526-5b8d006a3e45','7f81eeb1-3386-4b9c-9526-5b8d006a3e45',NULL,4,'closed','synthetic:i04d-migration','历史本地登记者','98d0278f-620f-4d36-a320-80bbb46df4be','{"status":{"before":"active","after":"closed"},"round":{"before":1,"after":1}}','2026-12-10T16:13:00.155Z','原14轮次已结束，旧要求仍保留','755f3564-217a-403c-8b26-1ac4dda0ee5d');
CREATE TABLE deliveries (
 id TEXT PRIMARY KEY CHECK(length(id)=36),workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,created_at TEXT NOT NULL,
 UNIQUE(workspace_id,task_id,id),FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id)
) STRICT;
INSERT INTO "deliveries" VALUES('9961f9b9-efbd-41ea-b67a-13e16fda1224','bdb612a0-f7a7-4260-ac86-40cee7577e82','8967aedf-a773-4429-a3cd-736f4465063a','2026-12-10T16:13:00.136Z');
INSERT INTO "deliveries" VALUES('a9545867-315a-4f98-bbd2-14e5e2362436','bdb612a0-f7a7-4260-ac86-40cee7577e82','906fbc50-d3f3-4f84-a002-c3c56d457f06','2026-12-11T03:12:33.692Z');
CREATE TABLE delivery_events (
 id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind='task'),subject_id TEXT NOT NULL,case_id TEXT,project_id TEXT,task_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),action TEXT NOT NULL CHECK(action IN ('delivery_received','delivery_repaired')),
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,operation_id TEXT NOT NULL,changes_json TEXT NOT NULL CHECK(json_valid(changes_json)),occurred_at TEXT NOT NULL,reason TEXT,
 UNIQUE(workspace_id,task_id,revision),CHECK(subject_id=task_id),
 FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id),FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id),
 FOREIGN KEY(workspace_id,case_id,project_id) REFERENCES projects(workspace_id,case_id,id),
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
INSERT INTO "delivery_events" VALUES('1b79b288-704e-41c0-8373-bdd838dfb478','bdb612a0-f7a7-4260-ac86-40cee7577e82','task','8967aedf-a773-4429-a3cd-736f4465063a','7f81eeb1-3386-4b9c-9526-5b8d006a3e45',NULL,'8967aedf-a773-4429-a3cd-736f4465063a',7,'delivery_received','synthetic:i04d-migration','历史本地登记者','38152ea0-8779-4c2a-bcd5-abbf262a61be','{"status":{"before":"running","after":"review"},"delivery":{"before":null,"after":{"deliveryId":"9961f9b9-efbd-41ea-b67a-13e16fda1224","version":1}}}','2026-12-10T16:13:00.137Z','人工接收并核对本地交付材料；验收结论另记');
INSERT INTO "delivery_events" VALUES('6b90ba38-b239-4a0b-827b-aea05f32b15e','bdb612a0-f7a7-4260-ac86-40cee7577e82','task','8967aedf-a773-4429-a3cd-736f4465063a','7f81eeb1-3386-4b9c-9526-5b8d006a3e45',NULL,'8967aedf-a773-4429-a3cd-736f4465063a',8,'delivery_repaired','synthetic:i04d-migration','历史本地登记者','63e17227-1b0e-46c5-ac2b-3ef7a71a0bed','{"status":{"before":"review","after":"review"},"delivery":{"before":null,"after":{"deliveryId":"9961f9b9-efbd-41ea-b67a-13e16fda1224","version":1,"materialId":"d22998cd-9d06-477a-aa5b-0708291b2a97"}}}','2026-12-10T16:13:00.144Z','原15按指纹补收');
INSERT INTO "delivery_events" VALUES('a9ae235d-e6fb-41cd-8119-8e6715099040','bdb612a0-f7a7-4260-ac86-40cee7577e82','task','8967aedf-a773-4429-a3cd-736f4465063a','7f81eeb1-3386-4b9c-9526-5b8d006a3e45',NULL,'8967aedf-a773-4429-a3cd-736f4465063a',9,'delivery_received','synthetic:i04d-migration','历史本地登记者','75b3d3b8-b26a-41af-aa8b-4124a36c7362','{"status":{"before":"review","after":"review"},"delivery":{"before":null,"after":{"deliveryId":"9961f9b9-efbd-41ea-b67a-13e16fda1224","version":2}}}','2026-12-10T16:13:00.150Z','人工接收并核对本地交付材料；验收结论另记');
INSERT INTO "delivery_events" VALUES('e0e1a657-1b14-4a3b-907c-0456ad696e1b','bdb612a0-f7a7-4260-ac86-40cee7577e82','task','906fbc50-d3f3-4f84-a002-c3c56d457f06',NULL,NULL,'906fbc50-d3f3-4f84-a002-c3c56d457f06',2,'delivery_received','synthetic:kbase-schema16','合成本地接收人','fc5d7612-6584-4f6f-9a7a-fa870c47ec08','{"status":{"before":"draft","after":"review"},"delivery":{"before":null,"after":{"deliveryId":"a9545867-315a-4f98-bbd2-14e5e2362436","version":1}}}','2026-12-11T03:12:33.692Z','人工接收并核对本地交付材料；验收结论另记');
CREATE TABLE delivery_gaps (
 id TEXT PRIMARY KEY CHECK(length(id)=36),workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,delivery_id TEXT NOT NULL,version INTEGER NOT NULL,review_id TEXT NOT NULL UNIQUE,
 note TEXT NOT NULL CHECK(length(trim(note))>0),basis_json TEXT NOT NULL CHECK(json_valid(basis_json)),actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,
 UNIQUE(workspace_id,task_id,id),FOREIGN KEY(workspace_id,task_id,delivery_id,version,review_id) REFERENCES delivery_reviews(workspace_id,task_id,delivery_id,version,id)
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
INSERT INTO "delivery_material_receipts" VALUES('716242fc-6ce0-4d69-a68c-d3e275d3e2af','bdb612a0-f7a7-4260-ac86-40cee7577e82','8967aedf-a773-4429-a3cd-736f4465063a','9961f9b9-efbd-41ea-b67a-13e16fda1224',1,'d22998cd-9d06-477a-aa5b-0708291b2a97','c8c16b2d-2684-42ba-b70a-cb6892500c37','fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b',50,8,'原15按指纹补收','synthetic:i04d-migration','历史本地登记者','2026-12-10T16:13:00.144Z','63e17227-1b0e-46c5-ac2b-3ef7a71a0bed');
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
INSERT INTO "delivery_materials" VALUES('2c77bbff-8213-41ae-b75b-5187c790b6cf','bdb612a0-f7a7-4260-ac86-40cee7577e82','8967aedf-a773-4429-a3cd-736f4465063a','9961f9b9-efbd-41ea-b67a-13e16fda1224',1,0,'body','原材料.txt',1,NULL,'c8c16b2d-2684-42ba-b70a-cb6892500c37','fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b',50);
INSERT INTO "delivery_materials" VALUES('d22998cd-9d06-477a-aa5b-0708291b2a97','bdb612a0-f7a7-4260-ac86-40cee7577e82','8967aedf-a773-4429-a3cd-736f4465063a','9961f9b9-efbd-41ea-b67a-13e16fda1224',1,1,'missing','待补原件',1,NULL,NULL,'fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b',50);
INSERT INTO "delivery_materials" VALUES('16447411-c59b-4b93-a174-16b181abfd3d','bdb612a0-f7a7-4260-ac86-40cee7577e82','8967aedf-a773-4429-a3cd-736f4465063a','9961f9b9-efbd-41ea-b67a-13e16fda1224',2,0,'body','原材料.txt',1,NULL,'c8c16b2d-2684-42ba-b70a-cb6892500c37','fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b',50);
INSERT INTO "delivery_materials" VALUES('68a73057-af8c-4933-89d9-470acf77aee8','bdb612a0-f7a7-4260-ac86-40cee7577e82','906fbc50-d3f3-4f84-a002-c3c56d457f06','a9545867-315a-4f98-bbd2-14e5e2362436',1,0,'body','schema16原件.md',1,NULL,'6e35d37c-0179-4976-a522-dfcbd86e5e34','032246146f28afed2ad83b1c506f5a01c6dd677781530b42065847ea7a214440',35);
CREATE TABLE delivery_reviews (
 id TEXT PRIMARY KEY CHECK(length(id)=36),workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,delivery_id TEXT NOT NULL,version INTEGER NOT NULL,
 task_revision INTEGER NOT NULL,decision TEXT NOT NULL CHECK(decision IN ('accepted','supplement','rejected')),note TEXT NOT NULL,
 complete_task INTEGER NOT NULL CHECK(complete_task IN (0,1)),corrects_id TEXT REFERENCES delivery_reviews(id),correction_reason TEXT,
 state_effect TEXT NOT NULL CHECK(state_effect IN ('keep','reopen')),before_status TEXT NOT NULL,after_status TEXT NOT NULL,
 basis_json TEXT NOT NULL CHECK(json_valid(basis_json)),verified_json TEXT NOT NULL CHECK(json_valid(verified_json)),
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,operation_id TEXT NOT NULL,
 UNIQUE(workspace_id,task_id,task_revision),UNIQUE(workspace_id,task_id,delivery_id,version,id),
 CHECK(decision='accepted' OR length(trim(note))>0),CHECK(complete_task=0 OR decision='accepted'),
 CHECK((corrects_id IS NULL AND correction_reason IS NULL AND state_effect='keep') OR (corrects_id IS NOT NULL AND length(trim(correction_reason))>0)),
 FOREIGN KEY(workspace_id,task_id,delivery_id,version) REFERENCES delivery_versions(workspace_id,task_id,delivery_id,version),
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
INSERT INTO "delivery_reviews" VALUES('30dc3576-3431-443f-b94f-ce3b7b83541a','bdb612a0-f7a7-4260-ac86-40cee7577e82','906fbc50-d3f3-4f84-a002-c3c56d457f06','a9545867-315a-4f98-bbd2-14e5e2362436',1,3,'accepted','合成准确结论',1,NULL,NULL,'keep','review','done','{"kind":"local-assessment","handoffId":null,"adoptionFactId":null,"brief":{"id":"b2268704-1996-4dc3-a221-b516d6ebada2","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"906fbc50-d3f3-4f84-a002-c3c56d457f06","caseId":null,"version":1,"body":"原要求：保全schema16原件与准确结论。","references":[],"reason":"","providedBy":"","savedAt":"2026-12-11T03:12:33.650Z","actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"}},"references":[],"contents":[]}','[{"id":"68a73057-af8c-4933-89d9-470acf77aee8","contentId":"6e35d37c-0179-4976-a522-dfcbd86e5e34","state":"ready"}]','synthetic:kbase-schema16','合成本地接收人','2026-12-11T03:12:33.706Z','e5b73d6a-a334-4640-bdca-322e9bb7f44e');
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
INSERT INTO "delivery_versions" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','8967aedf-a773-4429-a3cd-736f4465063a','9961f9b9-efbd-41ea-b67a-13e16fda1224',1,'7f81eeb1-3386-4b9c-9526-5b8d006a3e45',NULL,7,'final','原15最终交付','原15摘要','原要求','','真实合成字节','','合成外部作者',NULL,'handoff','05f0f06a-3194-40dc-8275-b89b0686c6b3','435c8060-7882-46b0-a7c5-71e5987d9a64','b6db6ca0-b2a3-4617-9890-b65880e8226e',2,'{"kind":"handoff","handoffId":"05f0f06a-3194-40dc-8275-b89b0686c6b3","adoptionFactId":"435c8060-7882-46b0-a7c5-71e5987d9a64","brief":{"id":"b6db6ca0-b2a3-4617-9890-b65880e8226e","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","version":2,"body":"交付：迁移前成果。验收：保留原要求和原件。","references":[],"reason":"","providedBy":"","savedAt":"2026-12-10T16:13:00.087Z","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"references":[],"contents":[{"id":"c8c16b2d-2684-42ba-b70a-cb6892500c37","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"185ebd5b-7004-40ee-817b-fd740b5cdba9","name":"原材料.txt","sizeBytes":50,"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","mediaType":"text/plain","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"savedAt":"2026-12-10T16:13:00.103Z"}]}',NULL,NULL,'synthetic:i04d-migration','历史本地登记者','2026-12-10T16:13:00.137Z','38152ea0-8779-4c2a-bcd5-abbf262a61be');
INSERT INTO "delivery_versions" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','8967aedf-a773-4429-a3cd-736f4465063a','9961f9b9-efbd-41ea-b67a-13e16fda1224',2,'7f81eeb1-3386-4b9c-9526-5b8d006a3e45',NULL,9,'final','原15补交新版','保留前版','原要求','','真实合成字节','',NULL,NULL,'handoff','05f0f06a-3194-40dc-8275-b89b0686c6b3','435c8060-7882-46b0-a7c5-71e5987d9a64','b6db6ca0-b2a3-4617-9890-b65880e8226e',2,'{"kind":"handoff","handoffId":"05f0f06a-3194-40dc-8275-b89b0686c6b3","adoptionFactId":"435c8060-7882-46b0-a7c5-71e5987d9a64","brief":{"id":"b6db6ca0-b2a3-4617-9890-b65880e8226e","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","version":2,"body":"交付：迁移前成果。验收：保留原要求和原件。","references":[],"reason":"","providedBy":"","savedAt":"2026-12-10T16:13:00.087Z","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"references":[],"contents":[{"id":"c8c16b2d-2684-42ba-b70a-cb6892500c37","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"185ebd5b-7004-40ee-817b-fd740b5cdba9","name":"原材料.txt","sizeBytes":50,"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","mediaType":"text/plain","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"savedAt":"2026-12-10T16:13:00.103Z"}]}','9961f9b9-efbd-41ea-b67a-13e16fda1224',1,'synthetic:i04d-migration','历史本地登记者','2026-12-10T16:13:00.150Z','75b3d3b8-b26a-41af-aa8b-4124a36c7362');
INSERT INTO "delivery_versions" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','906fbc50-d3f3-4f84-a002-c3c56d457f06','a9545867-315a-4f98-bbd2-14e5e2362436',1,NULL,NULL,2,'final','schema16原始成果','合成迁移基线','保留真实原件','','','无真实业务数据',NULL,NULL,'local-assessment',NULL,NULL,'b2268704-1996-4dc3-a221-b516d6ebada2',1,'{"kind":"local-assessment","handoffId":null,"adoptionFactId":null,"brief":{"id":"b2268704-1996-4dc3-a221-b516d6ebada2","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"906fbc50-d3f3-4f84-a002-c3c56d457f06","caseId":null,"version":1,"body":"原要求：保全schema16原件与准确结论。","references":[],"reason":"","providedBy":"","savedAt":"2026-12-11T03:12:33.650Z","actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"}},"references":[],"contents":[]}',NULL,NULL,'synthetic:kbase-schema16','合成本地接收人','2026-12-11T03:12:33.692Z','fc5d7612-6584-4f6f-9a7a-fa870c47ec08');
CREATE TABLE gap_communications (
 id TEXT PRIMARY KEY CHECK(length(id)=36),workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,gap_id TEXT NOT NULL,
 task_revision INTEGER NOT NULL CHECK(task_revision>=1),kind TEXT NOT NULL CHECK(kind IN ('copied','sent','reply')),evidence TEXT NOT NULL CHECK(length(trim(evidence))>0),occurred_at TEXT,
 actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,operation_id TEXT NOT NULL,
 FOREIGN KEY(workspace_id,task_id,gap_id) REFERENCES delivery_gaps(workspace_id,task_id,id),
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE gap_responses (
 workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,gap_id TEXT NOT NULL,delivery_id TEXT NOT NULL,version INTEGER NOT NULL,operation_id TEXT NOT NULL,
 PRIMARY KEY(workspace_id,task_id,gap_id,delivery_id,version),
 FOREIGN KEY(workspace_id,task_id,gap_id) REFERENCES delivery_gaps(workspace_id,task_id,id),
 FOREIGN KEY(workspace_id,task_id,delivery_id,version) REFERENCES delivery_versions(workspace_id,task_id,delivery_id,version),
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE TABLE goal_definitions (workspace_id TEXT NOT NULL,goal_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version BETWEEN 1 AND 9007199254740991),name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 200),purpose TEXT NOT NULL,criterion TEXT NOT NULL CHECK(length(trim(criterion)) BETWEEN 1 AND 20000),scope TEXT NOT NULL,period TEXT NOT NULL,actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,PRIMARY KEY(workspace_id,goal_id,version),FOREIGN KEY(workspace_id,goal_id) REFERENCES goals(workspace_id,id)) STRICT;
INSERT INTO "goal_definitions" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','8a07fd1e-7e36-4f50-8132-ad2bbf182c3d',1,'原目标准确定义','原目的','原标准','原范围','原期间','synthetic:i04d-migration','历史本地登记者','2026-12-10T16:13:00.072Z');
CREATE TABLE goals (id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL REFERENCES workspaces(id),code TEXT NOT NULL,revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),UNIQUE(workspace_id,id),UNIQUE(workspace_id,code)) STRICT;
INSERT INTO "goals" VALUES('8a07fd1e-7e36-4f50-8132-ad2bbf182c3d','bdb612a0-f7a7-4260-ac86-40cee7577e82','GOAL-001',1);
CREATE TABLE handoff_contents (
 workspace_id TEXT NOT NULL,handoff_id TEXT NOT NULL,content_id TEXT NOT NULL,
 PRIMARY KEY(workspace_id,handoff_id,content_id),
 FOREIGN KEY(workspace_id,handoff_id) REFERENCES handoffs(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,content_id) REFERENCES stored_contents(workspace_id,id) ON DELETE RESTRICT
) STRICT;
INSERT INTO "handoff_contents" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','05f0f06a-3194-40dc-8275-b89b0686c6b3','c8c16b2d-2684-42ba-b70a-cb6892500c37');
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
INSERT INTO "handoffs" VALUES('05f0f06a-3194-40dc-8275-b89b0686c6b3','bdb612a0-f7a7-4260-ac86-40cee7577e82','8967aedf-a773-4429-a3cd-736f4465063a','7f81eeb1-3386-4b9c-9526-5b8d006a3e45',NULL,1,'initial',NULL,'b6db6ca0-b2a3-4617-9890-b65880e8226e',2,'合成原协作者','restricted','','原14交接','{"task":{"id":"8967aedf-a773-4429-a3cd-736f4465063a","code":"T-000001","name":"原外部任务","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null},"brief":{"id":"b6db6ca0-b2a3-4617-9890-b65880e8226e","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","version":2,"body":"交付：迁移前成果。验收：保留原要求和原件。","references":[],"reason":"","providedBy":"","savedAt":"2026-12-10T16:13:00.087Z","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"references":[],"contents":[{"id":"c8c16b2d-2684-42ba-b70a-cb6892500c37","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"185ebd5b-7004-40ee-817b-fd740b5cdba9","name":"原材料.txt","sizeBytes":50,"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","mediaType":"text/plain","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"savedAt":"2026-12-10T16:13:00.103Z"}]}','synthetic:i04d-migration','历史本地登记者','2026-12-10T16:13:00.110Z','47662abc-623d-408b-9ece-39d0e8c6ca1d');
CREATE TABLE knowledge_assets (id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL REFERENCES workspaces(id),revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),current_version INTEGER NOT NULL CHECK(current_version BETWEEN 1 AND 9007199254740991),created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(workspace_id,id)) STRICT;
INSERT INTO "knowledge_assets" VALUES('d62e893b-7203-43fd-b73c-0b8ddf40b626','bdb612a0-f7a7-4260-ac86-40cee7577e82',3,2,'2026-12-11T05:33:38.990Z','2026-12-11T11:26:16.715Z');
INSERT INTO "knowledge_assets" VALUES('449f438d-6ddd-4556-8176-e228f2930cd7','bdb612a0-f7a7-4260-ac86-40cee7577e82',2,2,'2026-12-11T07:10:28.460Z','2026-12-11T07:10:28.477Z');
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
INSERT INTO "knowledge_management_events" VALUES('c713cd3c-42e6-41e3-802b-12cc2a8d62a4','bdb612a0-f7a7-4260-ac86-40cee7577e82','d62e893b-7203-43fd-b73c-0b8ddf40b626',3,2,'note','KC3升级前实际schema19管理说明，必须原样保全。',0,0,NULL,'synthetic:kbase-schema16','合成本地接收人','2026-12-11T11:26:16.715Z','99999999-1111-4111-8111-111111111111');
CREATE TABLE knowledge_version_files (workspace_id TEXT NOT NULL,knowledge_id TEXT NOT NULL,version INTEGER NOT NULL,ordinal INTEGER NOT NULL CHECK(ordinal>=0),content_id TEXT NOT NULL,PRIMARY KEY(workspace_id,knowledge_id,version,ordinal),UNIQUE(workspace_id,knowledge_id,version,content_id),FOREIGN KEY(workspace_id,knowledge_id,version) REFERENCES knowledge_versions(workspace_id,knowledge_id,version),FOREIGN KEY(workspace_id,content_id) REFERENCES stored_contents(workspace_id,id)) STRICT;
INSERT INTO "knowledge_version_files" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','d62e893b-7203-43fd-b73c-0b8ddf40b626',1,0,'5b380c0e-070a-4c4f-ad02-b753706adcbf');
INSERT INTO "knowledge_version_files" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','d62e893b-7203-43fd-b73c-0b8ddf40b626',2,0,'5b380c0e-070a-4c4f-ad02-b753706adcbf');
CREATE TABLE knowledge_version_sources (
 workspace_id TEXT NOT NULL,knowledge_id TEXT NOT NULL,version INTEGER NOT NULL,ordinal INTEGER NOT NULL CHECK(ordinal BETWEEN 0 AND 63),
 source_kind TEXT NOT NULL CHECK(source_kind IN ('knowledge','delivery')),source_version INTEGER NOT NULL CHECK(source_version BETWEEN 1 AND 9007199254740991),
 source_knowledge_id TEXT,source_task_id TEXT,source_delivery_id TEXT,source_material_id TEXT,source_content_id TEXT,source_receipt_id TEXT,
 snapshot_json TEXT NOT NULL CHECK(json_valid(snapshot_json)),
 PRIMARY KEY(workspace_id,knowledge_id,version,ordinal),
 CHECK((source_kind='knowledge' AND source_knowledge_id IS NOT NULL AND source_task_id IS NULL AND source_delivery_id IS NULL AND source_material_id IS NULL AND source_content_id IS NULL AND source_receipt_id IS NULL)
 OR (source_kind='delivery' AND source_knowledge_id IS NULL AND source_task_id IS NOT NULL AND source_delivery_id IS NOT NULL AND source_material_id IS NOT NULL AND source_content_id IS NOT NULL)),
 FOREIGN KEY(workspace_id,knowledge_id,version) REFERENCES knowledge_versions(workspace_id,knowledge_id,version),
 FOREIGN KEY(workspace_id,source_knowledge_id,source_version) REFERENCES knowledge_versions(workspace_id,knowledge_id,version),
 FOREIGN KEY(workspace_id,source_task_id,source_delivery_id,source_version,source_material_id) REFERENCES delivery_materials(workspace_id,task_id,delivery_id,version,id),
 FOREIGN KEY(workspace_id,source_content_id) REFERENCES stored_contents(workspace_id,id),
 FOREIGN KEY(source_receipt_id) REFERENCES delivery_material_receipts(id)
) STRICT;
INSERT INTO "knowledge_version_sources" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','449f438d-6ddd-4556-8176-e228f2930cd7',1,0,'knowledge',1,'d62e893b-7203-43fd-b73c-0b8ddf40b626',NULL,NULL,NULL,NULL,NULL,'{"reference":{"kind":"knowledge","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","id":"d62e893b-7203-43fd-b73c-0b8ddf40b626","version":1,"fingerprint":"4c6f82536e592b242c370c0a6d134bf899ac675d0bd5d5f06a0e92e5f5faa90a"},"title":"schema17准确知识（合成）","representation":{"kind":"confirmed_body"},"content":null,"textSha256":"c5f0eb1390a4abff9dc03ebc26652378552aad45f69a613f512ea492e1467931","origin":{"kind":"knowledge","actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"recordedAt":"2026-12-11T05:33:38.990Z","operationId":"a3161e4d-b028-4ddb-8fac-47ff51a21421","sourceDeclaration":"","externalConfirmation":{"by":null,"at":null}}}');
INSERT INTO "knowledge_version_sources" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','449f438d-6ddd-4556-8176-e228f2930cd7',1,1,'delivery',1,NULL,'906fbc50-d3f3-4f84-a002-c3c56d457f06','a9545867-315a-4f98-bbd2-14e5e2362436','68a73057-af8c-4933-89d9-470acf77aee8','6e35d37c-0179-4976-a522-dfcbd86e5e34',NULL,'{"reference":{"kind":"delivery","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"906fbc50-d3f3-4f84-a002-c3c56d457f06","deliveryId":"a9545867-315a-4f98-bbd2-14e5e2362436","version":1,"materialId":"68a73057-af8c-4933-89d9-470acf77aee8","contentId":"6e35d37c-0179-4976-a522-dfcbd86e5e34","receiptId":null},"title":"schema16原件.md","representation":{"kind":"text","coverage":"full"},"content":{"id":"6e35d37c-0179-4976-a522-dfcbd86e5e34","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"d15aa86e-cb6f-4c42-b9da-6c8b48e9545b","name":"schema16原件.md","sizeBytes":35,"sha256":"032246146f28afed2ad83b1c506f5a01c6dd677781530b42065847ea7a214440","mediaType":"text/markdown","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"savedAt":"2026-12-11T03:12:33.678Z"},"textSha256":"032246146f28afed2ad83b1c506f5a01c6dd677781530b42065847ea7a214440","origin":{"kind":"delivery","actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"recordedAt":"2026-12-11T03:12:33.692Z","operationId":"fc5d7612-6584-4f6f-9a7a-fa870c47ec08","externalSource":{"author":null,"occurredAt":null},"materialReceipt":null}}');
INSERT INTO "knowledge_version_sources" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','449f438d-6ddd-4556-8176-e228f2930cd7',2,0,'knowledge',1,'d62e893b-7203-43fd-b73c-0b8ddf40b626',NULL,NULL,NULL,NULL,NULL,'{"reference":{"kind":"knowledge","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","id":"d62e893b-7203-43fd-b73c-0b8ddf40b626","version":1,"fingerprint":"4c6f82536e592b242c370c0a6d134bf899ac675d0bd5d5f06a0e92e5f5faa90a"},"title":"schema17准确知识（合成）","representation":{"kind":"confirmed_body"},"content":null,"textSha256":"c5f0eb1390a4abff9dc03ebc26652378552aad45f69a613f512ea492e1467931","origin":{"kind":"knowledge","actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"recordedAt":"2026-12-11T05:33:38.990Z","operationId":"a3161e4d-b028-4ddb-8fac-47ff51a21421","sourceDeclaration":"","externalConfirmation":{"by":null,"at":null}}}');
INSERT INTO "knowledge_version_sources" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','449f438d-6ddd-4556-8176-e228f2930cd7',2,1,'delivery',1,NULL,'906fbc50-d3f3-4f84-a002-c3c56d457f06','a9545867-315a-4f98-bbd2-14e5e2362436','68a73057-af8c-4933-89d9-470acf77aee8','6e35d37c-0179-4976-a522-dfcbd86e5e34',NULL,'{"reference":{"kind":"delivery","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"906fbc50-d3f3-4f84-a002-c3c56d457f06","deliveryId":"a9545867-315a-4f98-bbd2-14e5e2362436","version":1,"materialId":"68a73057-af8c-4933-89d9-470acf77aee8","contentId":"6e35d37c-0179-4976-a522-dfcbd86e5e34","receiptId":null},"title":"schema16原件.md","representation":{"kind":"text","coverage":"full"},"content":{"id":"6e35d37c-0179-4976-a522-dfcbd86e5e34","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"d15aa86e-cb6f-4c42-b9da-6c8b48e9545b","name":"schema16原件.md","sizeBytes":35,"sha256":"032246146f28afed2ad83b1c506f5a01c6dd677781530b42065847ea7a214440","mediaType":"text/markdown","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"savedAt":"2026-12-11T03:12:33.678Z"},"textSha256":"032246146f28afed2ad83b1c506f5a01c6dd677781530b42065847ea7a214440","origin":{"kind":"delivery","actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"recordedAt":"2026-12-11T03:12:33.692Z","operationId":"fc5d7612-6584-4f6f-9a7a-fa870c47ec08","externalSource":{"author":null,"occurredAt":null},"materialReceipt":null}}');
CREATE TABLE knowledge_versions (workspace_id TEXT NOT NULL,knowledge_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version BETWEEN 1 AND 9007199254740991),base_version INTEGER NOT NULL CHECK(base_version>=0 AND base_version<version),body TEXT NOT NULL,metadata_json TEXT NOT NULL CHECK(json_valid(metadata_json)),snapshot_hash TEXT NOT NULL CHECK(length(snapshot_hash)=64),fingerprint TEXT NOT NULL CHECK(length(fingerprint)=64),reason TEXT NOT NULL,actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,operation_id TEXT NOT NULL,PRIMARY KEY(workspace_id,knowledge_id,version),FOREIGN KEY(workspace_id,knowledge_id) REFERENCES knowledge_assets(workspace_id,id),FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED) STRICT;
INSERT INTO "knowledge_versions" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','d62e893b-7203-43fd-b73c-0b8ddf40b626',1,0,'# 原确认v1

仅合成迁移与来源验证。','{"name":"schema17准确知识（合成）","category":"未分类","summary":"","owner":null,"tags":[],"scope":"","conditions":"","validFrom":null,"validUntil":null,"source":"","externalConfirmation":{"by":null,"at":null},"semantics":{"concepts":"","aliases":"","entities":"","mappings":"","relations":"","note":"","rawJson":null},"originals":[{"id":"5b380c0e-070a-4c4f-ad02-b753706adcbf","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"b6d55f75-e082-43f9-bdb3-603f6014278c","name":"合成来源.md","sizeBytes":36,"sha256":"7a56b085456e5684cf8e53ca3d32f9e6bf8cbd8e53fdb0ae8b04db4957219a0e","mediaType":"text/markdown","representation":{"kind":"original_bytes"},"actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"savedAt":"2026-12-11T05:33:38.983Z"}]}','4716ba2b08eb6f5f775d9d677496b1500fdb28bbca492282af25a6039a26b7fa','4c6f82536e592b242c370c0a6d134bf899ac675d0bd5d5f06a0e92e5f5faa90a','','synthetic:kbase-schema16','合成本地接收人','2026-12-11T05:33:38.990Z','a3161e4d-b028-4ddb-8fac-47ff51a21421');
INSERT INTO "knowledge_versions" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','d62e893b-7203-43fd-b73c-0b8ddf40b626',2,1,'# 当前确认v2

原v1保持。','{"name":"schema17准确知识（合成）","category":"未分类","summary":"","owner":null,"tags":[],"scope":"","conditions":"","validFrom":null,"validUntil":null,"source":"","externalConfirmation":{"by":null,"at":null},"semantics":{"concepts":"","aliases":"","entities":"","mappings":"","relations":"","note":"","rawJson":null},"originals":[{"id":"5b380c0e-070a-4c4f-ad02-b753706adcbf","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"b6d55f75-e082-43f9-bdb3-603f6014278c","name":"合成来源.md","sizeBytes":36,"sha256":"7a56b085456e5684cf8e53ca3d32f9e6bf8cbd8e53fdb0ae8b04db4957219a0e","mediaType":"text/markdown","representation":{"kind":"original_bytes"},"actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"savedAt":"2026-12-11T05:33:38.983Z"}]}','ede042e72c99fa7d5e7dea2582dd3d53d490fd883d75880ca278f7af2110fc11','00ebc61636f38b66f1052cacf44dcf4f31b30a111a1605a3db07a1fd22df2444','合成修订','synthetic:kbase-schema16','合成本地接收人','2026-12-11T05:33:38.996Z','9d5d5810-f93e-4d8f-a8f4-b02ccf54e469');
INSERT INTO "knowledge_versions" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','449f438d-6ddd-4556-8176-e228f2930cd7',1,0,'# schema18原确认

准确来源及旧回执保全，仅合成验证。','{"name":"schema18来源知识（合成）","category":"未分类","summary":"","owner":null,"tags":[],"scope":"","conditions":"","validFrom":null,"validUntil":null,"source":"","externalConfirmation":{"by":null,"at":null},"semantics":{"concepts":"","aliases":"","entities":"","mappings":"","relations":"","note":"","rawJson":null},"originals":[]}','267683c0476a174434723d0bcb59984b9856d187e2d9609d025f9b5b128caba8','cbe823eb11a1444aedf62a4904eb78ac51b4156426567739f2e1838bfa6012ee','','synthetic:kbase-schema16','合成本地接收人','2026-12-11T07:10:28.460Z','76b1858c-d3e4-4fac-bff1-85ec675f5fad');
INSERT INTO "knowledge_versions" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','449f438d-6ddd-4556-8176-e228f2930cd7',2,1,'# schema18当前确认

原v1来源与指纹保留。','{"name":"schema18来源知识（合成）","category":"未分类","summary":"","owner":null,"tags":[],"scope":"","conditions":"","validFrom":null,"validUntil":null,"source":"","externalConfirmation":{"by":null,"at":null},"semantics":{"concepts":"","aliases":"","entities":"","mappings":"","relations":"","note":"","rawJson":null},"originals":[]}','ffef541877d2371354c33982046676dd1d25d9441094c93bf1b08d91d9a51665','d1a00a94bfca6772df796f29f38a35556fc7789f510090d63cc1e240ce7efa05','合成准确来源修订','synthetic:kbase-schema16','合成本地接收人','2026-12-11T07:10:28.477Z','ca119495-1bfa-4614-bd76-bf474e465229');
CREATE TABLE professional_review_sources (
 workspace_id TEXT NOT NULL,review_task_id TEXT NOT NULL,task_id TEXT NOT NULL,delivery_id TEXT NOT NULL,version INTEGER NOT NULL,operation_id TEXT NOT NULL,
 PRIMARY KEY(workspace_id,review_task_id),CHECK(review_task_id<>task_id),FOREIGN KEY(workspace_id,review_task_id) REFERENCES tasks(workspace_id,id),
 FOREIGN KEY(workspace_id,task_id,delivery_id,version) REFERENCES delivery_versions(workspace_id,task_id,delivery_id,version),
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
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
CREATE TABLE review_opinions (
 review_id TEXT NOT NULL REFERENCES delivery_reviews(id),ordinal INTEGER NOT NULL,workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,
 delivery_id TEXT,version INTEGER,self_completion_id TEXT REFERENCES task_self_completions(id),PRIMARY KEY(review_id,ordinal),
 CHECK((delivery_id IS NOT NULL AND version IS NOT NULL AND self_completion_id IS NULL) OR (delivery_id IS NULL AND version IS NULL AND self_completion_id IS NOT NULL)),
 FOREIGN KEY(workspace_id,task_id,delivery_id,version) REFERENCES delivery_versions(workspace_id,task_id,delivery_id,version)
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
INSERT INTO "root_closures" VALUES('755f3564-217a-403c-8b26-1ac4dda0ee5d','bdb612a0-f7a7-4260-ac86-40cee7577e82','case','7f81eeb1-3386-4b9c-9526-5b8d006a3e45','7f81eeb1-3386-4b9c-9526-5b8d006a3e45',NULL,1,4,'completed','原14轮次已结束，旧要求仍保留','synthetic:i04d-migration','历史本地登记者','2026-12-10T16:13:00.155Z','{"unfinishedTasks":1,"unfinishedProjects":0,"milestones":[],"summaryRef":null}');
CREATE TABLE root_counters (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
  kind TEXT NOT NULL CHECK(kind IN ('case','project','task')),
  value INTEGER NOT NULL CHECK(value BETWEEN 1 AND 9007199254740991),
  PRIMARY KEY(workspace_id,kind)
) STRICT;
INSERT INTO "root_counters" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','case',1);
INSERT INTO "root_counters" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','task',3);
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
INSERT INTO "root_events" VALUES('6153d8b9-2e98-4bfd-b789-b8903d4ae08b','bdb612a0-f7a7-4260-ac86-40cee7577e82','case','7f81eeb1-3386-4b9c-9526-5b8d006a3e45','7f81eeb1-3386-4b9c-9526-5b8d006a3e45',NULL,NULL,1,'created','synthetic:i04d-migration','历史本地登记者','a0d98aaa-2183-402e-a74b-24fc1f30d5ba','{"name":{"before":null,"after":"原14保全Case"}}','2026-12-10T16:13:00.069Z');
INSERT INTO "root_events" VALUES('270bd731-b92f-44c0-827a-8d40b58d87f9','bdb612a0-f7a7-4260-ac86-40cee7577e82','task','8967aedf-a773-4429-a3cd-736f4465063a','7f81eeb1-3386-4b9c-9526-5b8d006a3e45',NULL,'8967aedf-a773-4429-a3cd-736f4465063a',1,'created','synthetic:i04d-migration','历史本地登记者','df695c21-1542-4a00-8c76-71158d4e2003','{"name":{"before":null,"after":"原外部任务"},"strategy":{"before":null,"after":{"caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","strategyId":"5dc73c04-1e11-4182-9a55-c04676baf4df","version":1}},"owner":{"before":null,"after":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"dueDate":{"before":null,"after":null},"priority":{"before":null,"after":"normal"},"summary":{"before":null,"after":""},"purpose":{"before":null,"after":""},"status":{"before":null,"after":"draft"}}','2026-12-10T16:13:00.079Z');
INSERT INTO "root_events" VALUES('e847bdab-a6fe-49d4-888c-e18a3c9f4a63','bdb612a0-f7a7-4260-ac86-40cee7577e82','task','d94f6664-fdd4-47d5-9886-7ac8d1392f3a',NULL,NULL,'d94f6664-fdd4-47d5-9886-7ac8d1392f3a',1,'created','synthetic:i04d-migration','历史本地登记者','e51c656f-a280-4801-bd66-333fd834364f','{"name":{"before":null,"after":"原自办任务"},"owner":{"before":null,"after":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"dueDate":{"before":null,"after":null},"priority":{"before":null,"after":"normal"},"summary":{"before":null,"after":""},"purpose":{"before":null,"after":""},"status":{"before":null,"after":"draft"}}','2026-12-10T16:13:00.126Z');
INSERT INTO "root_events" VALUES('1cf196c9-1d42-4a30-8ff6-a1b9b576fe82','bdb612a0-f7a7-4260-ac86-40cee7577e82','task','906fbc50-d3f3-4f84-a002-c3c56d457f06',NULL,NULL,'906fbc50-d3f3-4f84-a002-c3c56d457f06',1,'created','synthetic:kbase-schema16','合成本地接收人','326c515e-c0b9-44b1-86c4-523e00058bef','{"name":{"before":null,"after":"schema16不可改写的验收历史"},"owner":{"before":null,"after":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"}},"dueDate":{"before":null,"after":null},"priority":{"before":null,"after":"normal"},"summary":{"before":null,"after":""},"purpose":{"before":null,"after":""},"status":{"before":null,"after":"draft"}}','2026-12-11T03:12:33.650Z');
CREATE TABLE root_operations (
  id TEXT NOT NULL PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
  actor_id TEXT NOT NULL,
  request_digest TEXT NOT NULL CHECK(length(request_digest)=64),
  result_json TEXT NOT NULL CHECK(json_valid(result_json)),
  created_at TEXT NOT NULL,
  UNIQUE(workspace_id,id)
) STRICT;
INSERT INTO "root_operations" VALUES('a0d98aaa-2183-402e-a74b-24fc1f30d5ba','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:i04d-migration','201cbb90305eb5325902ca29d59c8ac3f1d78ff6b946fb06bca9c4520e594caf','{"kind":"case","id":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","code":"C-000001","name":"原14保全Case","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":1,"createdAt":"2026-12-10T16:13:00.069Z","updatedAt":"2026-12-10T16:13:00.069Z","background":"","expectedOutcome":"","priority":"normal","status":"active","round":1}','2026-12-10T16:13:00.070Z');
INSERT INTO "root_operations" VALUES('90fa6766-eeec-404a-9cf1-415da5590d66','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:i04d-migration','b10bcdfcc1e4237f95e4c01ccdbe18ab57d802c75034847986db89703bf30a71','{"contract":"aurora.goal-mutation/1","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"90fa6766-eeec-404a-9cf1-415da5590d66","definition":{"id":"8a07fd1e-7e36-4f50-8132-ad2bbf182c3d","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","code":"GOAL-001","version":1,"revision":1,"name":"原目标准确定义","purpose":"原目的","criterion":"原标准","scope":"原范围","period":"原期间","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"recordedAt":"2026-12-10T16:13:00.072Z"}}','2026-12-10T16:13:00.072Z');
INSERT INTO "root_operations" VALUES('bf27973e-532e-4b6f-a19e-f725ba23d755','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:i04d-migration','c43696ab66ffc8608a43953b8bc0bfa8264384e1089f3633eb2c198a97d286e2','{"contract":"aurora.goal-link/1","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"bf27973e-532e-4b6f-a19e-f725ba23d755","item":{"kind":"case","id":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","code":"C-000001","name":"原14保全Case","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":2,"createdAt":"2026-12-10T16:13:00.069Z","updatedAt":"2026-12-10T16:13:00.074Z","background":"","expectedOutcome":"","priority":"normal","status":"active","round":1},"relation":{"id":"c8a48240-62b5-4684-a648-97bf227ed55f","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","goalId":"8a07fd1e-7e36-4f50-8132-ad2bbf182c3d","version":1,"caseRevision":2,"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"recordedAt":"2026-12-10T16:13:00.074Z"}}','2026-12-10T16:13:00.075Z');
INSERT INTO "root_operations" VALUES('d805cb70-96f5-4d17-b26a-402f6d38f165','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:i04d-migration','733647c95cbaae06e4b97eb808dff2715b0b72b329c89ebf2b7e8b7fd6967648','{"contract":"aurora.case-strategy-mutation/1","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"d805cb70-96f5-4d17-b26a-402f6d38f165","item":{"kind":"case","id":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","code":"C-000001","name":"原14保全Case","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":3,"createdAt":"2026-12-10T16:13:00.069Z","updatedAt":"2026-12-10T16:13:00.077Z","background":"","expectedOutcome":"","priority":"normal","status":"active","round":1},"strategy":{"id":"5dc73c04-1e11-4182-9a55-c04676baf4df","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","code":"S1","caseRevision":3,"revision":1,"version":1,"name":"原策略","body":"原版策略正文","state":"active","action":"create","reason":null,"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"recordedAt":"2026-12-10T16:13:00.077Z"}}','2026-12-10T16:13:00.077Z');
INSERT INTO "root_operations" VALUES('df695c21-1542-4a00-8c76-71158d4e2003','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:i04d-migration','af104cb97bedb3de086d81df31a676a866a5b08cf57ee0e1b8f5ecdc9c8ed042','{"kind":"task","id":"8967aedf-a773-4429-a3cd-736f4465063a","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","code":"T-000001","name":"原外部任务","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":1,"createdAt":"2026-12-10T16:13:00.079Z","updatedAt":"2026-12-10T16:13:00.079Z","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"draft"}','2026-12-10T16:13:00.082Z');
INSERT INTO "root_operations" VALUES('73e5b42f-c60a-4e7e-a02a-d52161e20ea0','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:i04d-migration','2f4c37492fc235af152b9b6b723059d07c61879ee03bad033af7e08c26267ee1','{"contract":"aurora.brief-draft-mutation/1","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","operationId":"73e5b42f-c60a-4e7e-a02a-d52161e20ea0","item":{"kind":"task","id":"8967aedf-a773-4429-a3cd-736f4465063a","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","code":"T-000001","name":"原外部任务","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":1,"createdAt":"2026-12-10T16:13:00.079Z","updatedAt":"2026-12-10T16:13:00.079Z","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"draft"},"current":{"id":"b6db6ca0-b2a3-4617-9890-b65880e8226e","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","version":1,"body":"","references":[],"reason":"","providedBy":"","savedAt":"2026-12-10T16:13:00.079Z","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"draft":{"id":"9161b38c-1fa9-4a78-bf0c-a97cc3e880bc","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":1,"baseVersion":1,"baseTaskRevision":1,"body":"交付：迁移前成果。验收：保留原要求和原件。","references":[],"reason":"","providedBy":"","updatedAt":"2026-12-10T16:13:00.085Z"},"changed":true}','2026-12-10T16:13:00.085Z');
INSERT INTO "root_operations" VALUES('803e2a93-eccd-4a16-a130-b9a1d9e5e8cf','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:i04d-migration','b3ce17795255dc2a1aa33d89eef4291993f9e63468413d6490c73ec3285e759e','{"contract":"aurora.brief-mutation/1","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","operationId":"803e2a93-eccd-4a16-a130-b9a1d9e5e8cf","item":{"kind":"task","id":"8967aedf-a773-4429-a3cd-736f4465063a","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","code":"T-000001","name":"原外部任务","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":2,"createdAt":"2026-12-10T16:13:00.079Z","updatedAt":"2026-12-10T16:13:00.087Z","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"ready"},"current":{"id":"b6db6ca0-b2a3-4617-9890-b65880e8226e","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","version":2,"body":"交付：迁移前成果。验收：保留原要求和原件。","references":[],"reason":"","providedBy":"","savedAt":"2026-12-10T16:13:00.087Z","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"draft":{"id":"9161b38c-1fa9-4a78-bf0c-a97cc3e880bc","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":2,"baseVersion":2,"baseTaskRevision":2,"body":"交付：迁移前成果。验收：保留原要求和原件。","references":[],"reason":"","providedBy":"","updatedAt":"2026-12-10T16:13:00.088Z"},"changed":true}','2026-12-10T16:13:00.088Z');
INSERT INTO "root_operations" VALUES('185ebd5b-7004-40ee-817b-fd740b5cdba9','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:i04d-migration','f936b28d614674887370b4ba7fa6ba057d99c51acd1493fa9f3744d1ffe482a1','{"contract":"aurora.content-receipt/1","operationId":"185ebd5b-7004-40ee-817b-fd740b5cdba9","content":{"id":"c8c16b2d-2684-42ba-b70a-cb6892500c37","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"185ebd5b-7004-40ee-817b-fd740b5cdba9","name":"原材料.txt","sizeBytes":50,"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","mediaType":"text/plain","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"savedAt":"2026-12-10T16:13:00.103Z"}}','2026-12-10T16:13:00.104Z');
INSERT INTO "root_operations" VALUES('47662abc-623d-408b-9ece-39d0e8c6ca1d','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:i04d-migration','1ed4256373cb1a795991728ddf81f06256e96611aee858a204b6cc7eef669881','{"contract":"aurora.collaboration-mutation/1","operationId":"47662abc-623d-408b-9ece-39d0e8c6ca1d","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","item":{"kind":"task","id":"8967aedf-a773-4429-a3cd-736f4465063a","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","code":"T-000001","name":"原外部任务","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":3,"createdAt":"2026-12-10T16:13:00.079Z","updatedAt":"2026-12-10T16:13:00.111Z","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"ready"},"revision":1,"action":"prepare","handoff":{"id":"05f0f06a-3194-40dc-8275-b89b0686c6b3","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null,"sequence":1,"kind":"initial","predecessorId":null,"recipient":"合成原协作者","visibility":"restricted","publicSummary":"","note":"原14交接","snapshot":{"task":{"id":"8967aedf-a773-4429-a3cd-736f4465063a","code":"T-000001","name":"原外部任务","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null},"brief":{"id":"b6db6ca0-b2a3-4617-9890-b65880e8226e","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","version":2,"body":"交付：迁移前成果。验收：保留原要求和原件。","references":[],"reason":"","providedBy":"","savedAt":"2026-12-10T16:13:00.087Z","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"references":[],"contents":[{"id":"c8c16b2d-2684-42ba-b70a-cb6892500c37","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"185ebd5b-7004-40ee-817b-fd740b5cdba9","name":"原材料.txt","sizeBytes":50,"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","mediaType":"text/plain","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"savedAt":"2026-12-10T16:13:00.103Z"}]},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"preparedAt":"2026-12-10T16:13:00.110Z"},"recordId":"05f0f06a-3194-40dc-8275-b89b0686c6b3","changed":true}','2026-12-10T16:13:00.112Z');
INSERT INTO "root_operations" VALUES('326e7676-947a-45ff-8346-d56d8374a5d8','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:i04d-migration','81265dcbbd456f773d37f7c89b381f3cf344f3bae2e880b86b2b54b89a7434cd','{"contract":"aurora.collaboration-mutation/1","operationId":"326e7676-947a-45ff-8346-d56d8374a5d8","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","item":{"kind":"task","id":"8967aedf-a773-4429-a3cd-736f4465063a","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","code":"T-000001","name":"原外部任务","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":4,"createdAt":"2026-12-10T16:13:00.079Z","updatedAt":"2026-12-10T16:13:00.118Z","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"queued"},"revision":2,"action":"fact","handoff":{"id":"05f0f06a-3194-40dc-8275-b89b0686c6b3","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null,"sequence":1,"kind":"initial","predecessorId":null,"recipient":"合成原协作者","visibility":"restricted","publicSummary":"","note":"原14交接","snapshot":{"task":{"id":"8967aedf-a773-4429-a3cd-736f4465063a","code":"T-000001","name":"原外部任务","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null},"brief":{"id":"b6db6ca0-b2a3-4617-9890-b65880e8226e","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","version":2,"body":"交付：迁移前成果。验收：保留原要求和原件。","references":[],"reason":"","providedBy":"","savedAt":"2026-12-10T16:13:00.087Z","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"references":[],"contents":[{"id":"c8c16b2d-2684-42ba-b70a-cb6892500c37","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"185ebd5b-7004-40ee-817b-fd740b5cdba9","name":"原材料.txt","sizeBytes":50,"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","mediaType":"text/plain","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"savedAt":"2026-12-10T16:13:00.103Z"}]},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"preparedAt":"2026-12-10T16:13:00.110Z"},"recordId":"e68aa904-5d64-46ae-aea3-d9bdffa01ef3","changed":true}','2026-12-10T16:13:00.118Z');
INSERT INTO "root_operations" VALUES('8ea7bd9c-65ce-4827-a237-e55662a28665','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:i04d-migration','a376777cd983f1abfe6152ba11d0dfa01110885098692d0f324d253d9a044cbb','{"contract":"aurora.collaboration-mutation/1","operationId":"8ea7bd9c-65ce-4827-a237-e55662a28665","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","item":{"kind":"task","id":"8967aedf-a773-4429-a3cd-736f4465063a","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","code":"T-000001","name":"原外部任务","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":5,"createdAt":"2026-12-10T16:13:00.079Z","updatedAt":"2026-12-10T16:13:00.121Z","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"queued"},"revision":3,"action":"fact","handoff":{"id":"05f0f06a-3194-40dc-8275-b89b0686c6b3","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null,"sequence":1,"kind":"initial","predecessorId":null,"recipient":"合成原协作者","visibility":"restricted","publicSummary":"","note":"原14交接","snapshot":{"task":{"id":"8967aedf-a773-4429-a3cd-736f4465063a","code":"T-000001","name":"原外部任务","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null},"brief":{"id":"b6db6ca0-b2a3-4617-9890-b65880e8226e","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","version":2,"body":"交付：迁移前成果。验收：保留原要求和原件。","references":[],"reason":"","providedBy":"","savedAt":"2026-12-10T16:13:00.087Z","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"references":[],"contents":[{"id":"c8c16b2d-2684-42ba-b70a-cb6892500c37","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"185ebd5b-7004-40ee-817b-fd740b5cdba9","name":"原材料.txt","sizeBytes":50,"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","mediaType":"text/plain","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"savedAt":"2026-12-10T16:13:00.103Z"}]},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"preparedAt":"2026-12-10T16:13:00.110Z"},"recordId":"435c8060-7882-46b0-a7c5-71e5987d9a64","changed":true}','2026-12-10T16:13:00.121Z');
INSERT INTO "root_operations" VALUES('845ce02a-2b7f-4b97-a5cf-43c668f74d8d','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:i04d-migration','9a586bddf061d222855279d6e7889e72ab4d3edfbec56a57361d12c297155bfd','{"contract":"aurora.collaboration-mutation/1","operationId":"845ce02a-2b7f-4b97-a5cf-43c668f74d8d","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","item":{"kind":"task","id":"8967aedf-a773-4429-a3cd-736f4465063a","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","code":"T-000001","name":"原外部任务","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":6,"createdAt":"2026-12-10T16:13:00.079Z","updatedAt":"2026-12-10T16:13:00.124Z","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"running"},"revision":4,"action":"fact","handoff":{"id":"05f0f06a-3194-40dc-8275-b89b0686c6b3","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null,"sequence":1,"kind":"initial","predecessorId":null,"recipient":"合成原协作者","visibility":"restricted","publicSummary":"","note":"原14交接","snapshot":{"task":{"id":"8967aedf-a773-4429-a3cd-736f4465063a","code":"T-000001","name":"原外部任务","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null},"brief":{"id":"b6db6ca0-b2a3-4617-9890-b65880e8226e","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","version":2,"body":"交付：迁移前成果。验收：保留原要求和原件。","references":[],"reason":"","providedBy":"","savedAt":"2026-12-10T16:13:00.087Z","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"references":[],"contents":[{"id":"c8c16b2d-2684-42ba-b70a-cb6892500c37","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"185ebd5b-7004-40ee-817b-fd740b5cdba9","name":"原材料.txt","sizeBytes":50,"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","mediaType":"text/plain","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"savedAt":"2026-12-10T16:13:00.103Z"}]},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"preparedAt":"2026-12-10T16:13:00.110Z"},"recordId":"555aed14-a938-4633-a544-4007af25f449","changed":true}','2026-12-10T16:13:00.124Z');
INSERT INTO "root_operations" VALUES('e51c656f-a280-4801-bd66-333fd834364f','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:i04d-migration','f9b51b6dd6c12967930a29efe72a2f21a150d0b529be3e7e1a81caf7d861b766','{"kind":"task","id":"d94f6664-fdd4-47d5-9886-7ac8d1392f3a","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","code":"T-000002","name":"原自办任务","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":1,"createdAt":"2026-12-10T16:13:00.126Z","updatedAt":"2026-12-10T16:13:00.126Z","caseId":null,"projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"draft"}','2026-12-10T16:13:00.127Z');
INSERT INTO "root_operations" VALUES('65ce77fa-1a10-4a99-bebe-423fcedaf30c','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:i04d-migration','a6072e871f1bfac03756162fb07837978a4161c67d4c50bcc68dc90f15abdf4c','{"contract":"aurora.self-completion-mutation/1","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"65ce77fa-1a10-4a99-bebe-423fcedaf30c","item":{"kind":"task","id":"d94f6664-fdd4-47d5-9886-7ac8d1392f3a","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","code":"T-000002","name":"原自办任务","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":2,"createdAt":"2026-12-10T16:13:00.126Z","updatedAt":"2026-12-10T16:13:00.130Z","caseId":null,"projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"done"},"record":{"id":"10e56956-4805-468c-84fa-79cc7417e894","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"d94f6664-fdd4-47d5-9886-7ac8d1392f3a","caseId":null,"projectId":null,"taskRevision":2,"action":"complete","originalStatus":"draft","note":"原14完成事实","reason":null,"correctsId":null,"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"recordedAt":"2026-12-10T16:13:00.130Z","operationId":"65ce77fa-1a10-4a99-bebe-423fcedaf30c"}}','2026-12-10T16:13:00.130Z');
INSERT INTO "root_operations" VALUES('38152ea0-8779-4c2a-bcd5-abbf262a61be','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:i04d-migration','7ae9f237ef5390eb43269281b2e8cdba86e5e8f466c25d933d7c237f8a3d2e17','{"contract":"aurora.delivery-mutation/1","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"38152ea0-8779-4c2a-bcd5-abbf262a61be","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","item":{"kind":"task","id":"8967aedf-a773-4429-a3cd-736f4465063a","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","code":"T-000001","name":"原外部任务","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":7,"createdAt":"2026-12-10T16:13:00.079Z","updatedAt":"2026-12-10T16:13:00.137Z","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"review"},"action":"receive","repair":null,"delivery":{"id":"9961f9b9-efbd-41ea-b67a-13e16fda1224","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null,"version":1,"taskRevision":7,"kind":"final","title":"原15最终交付","summary":"原15摘要","done":"原要求","notDone":"","evidence":"真实合成字节","limits":"","source":{"author":"合成外部作者","occurredAt":null},"basis":{"kind":"handoff","handoffId":"05f0f06a-3194-40dc-8275-b89b0686c6b3","adoptionFactId":"435c8060-7882-46b0-a7c5-71e5987d9a64","brief":{"id":"b6db6ca0-b2a3-4617-9890-b65880e8226e","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","version":2,"body":"交付：迁移前成果。验收：保留原要求和原件。","references":[],"reason":"","providedBy":"","savedAt":"2026-12-10T16:13:00.087Z","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"references":[],"contents":[{"id":"c8c16b2d-2684-42ba-b70a-cb6892500c37","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"185ebd5b-7004-40ee-817b-fd740b5cdba9","name":"原材料.txt","sizeBytes":50,"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","mediaType":"text/plain","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"savedAt":"2026-12-10T16:13:00.103Z"}]},"replaces":null,"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"recordedAt":"2026-12-10T16:13:00.137Z","operationId":"38152ea0-8779-4c2a-bcd5-abbf262a61be","materials":[{"id":"2c77bbff-8213-41ae-b75b-5187c790b6cf","kind":"body","name":"原材料.txt","required":true,"url":null,"originalContentId":"c8c16b2d-2684-42ba-b70a-cb6892500c37","expected":{"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","sizeBytes":50}},{"id":"d22998cd-9d06-477a-aa5b-0708291b2a97","kind":"missing","name":"待补原件","required":true,"url":null,"originalContentId":null,"expected":{"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","sizeBytes":50}}]},"changed":true}','2026-12-10T16:13:00.138Z');
INSERT INTO "root_operations" VALUES('63e17227-1b0e-46c5-ac2b-3ef7a71a0bed','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:i04d-migration','b0b3622f7df02774bcb08fd9a40c412e1509946ec0e76bdc802939e253f5fc62','{"contract":"aurora.delivery-mutation/1","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"63e17227-1b0e-46c5-ac2b-3ef7a71a0bed","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","item":{"kind":"task","id":"8967aedf-a773-4429-a3cd-736f4465063a","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","code":"T-000001","name":"原外部任务","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":8,"createdAt":"2026-12-10T16:13:00.079Z","updatedAt":"2026-12-10T16:13:00.144Z","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"review"},"action":"repair","repair":{"materialId":"d22998cd-9d06-477a-aa5b-0708291b2a97","contentId":"c8c16b2d-2684-42ba-b70a-cb6892500c37","reason":"原15按指纹补收"},"delivery":{"id":"9961f9b9-efbd-41ea-b67a-13e16fda1224","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null,"version":1,"taskRevision":7,"kind":"final","title":"原15最终交付","summary":"原15摘要","done":"原要求","notDone":"","evidence":"真实合成字节","limits":"","source":{"author":"合成外部作者","occurredAt":null},"basis":{"kind":"handoff","handoffId":"05f0f06a-3194-40dc-8275-b89b0686c6b3","adoptionFactId":"435c8060-7882-46b0-a7c5-71e5987d9a64","brief":{"id":"b6db6ca0-b2a3-4617-9890-b65880e8226e","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","version":2,"body":"交付：迁移前成果。验收：保留原要求和原件。","references":[],"reason":"","providedBy":"","savedAt":"2026-12-10T16:13:00.087Z","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"references":[],"contents":[{"id":"c8c16b2d-2684-42ba-b70a-cb6892500c37","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"185ebd5b-7004-40ee-817b-fd740b5cdba9","name":"原材料.txt","sizeBytes":50,"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","mediaType":"text/plain","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"savedAt":"2026-12-10T16:13:00.103Z"}]},"replaces":null,"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"recordedAt":"2026-12-10T16:13:00.137Z","operationId":"38152ea0-8779-4c2a-bcd5-abbf262a61be","materials":[{"id":"2c77bbff-8213-41ae-b75b-5187c790b6cf","kind":"body","name":"原材料.txt","required":true,"url":null,"originalContentId":"c8c16b2d-2684-42ba-b70a-cb6892500c37","expected":{"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","sizeBytes":50}},{"id":"d22998cd-9d06-477a-aa5b-0708291b2a97","kind":"missing","name":"待补原件","required":true,"url":null,"originalContentId":null,"expected":{"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","sizeBytes":50}}]},"changed":true}','2026-12-10T16:13:00.145Z');
INSERT INTO "root_operations" VALUES('75b3d3b8-b26a-41af-aa8b-4124a36c7362','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:i04d-migration','dd24782b58cbd698ec8b33d4905c5d4c688e3c37118982b4edfadc64704fd102','{"contract":"aurora.delivery-mutation/1","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"75b3d3b8-b26a-41af-aa8b-4124a36c7362","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","item":{"kind":"task","id":"8967aedf-a773-4429-a3cd-736f4465063a","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","code":"T-000001","name":"原外部任务","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":9,"createdAt":"2026-12-10T16:13:00.079Z","updatedAt":"2026-12-10T16:13:00.150Z","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"review"},"action":"receive","repair":null,"delivery":{"id":"9961f9b9-efbd-41ea-b67a-13e16fda1224","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","projectId":null,"version":2,"taskRevision":9,"kind":"final","title":"原15补交新版","summary":"保留前版","done":"原要求","notDone":"","evidence":"真实合成字节","limits":"","source":{"author":null,"occurredAt":null},"basis":{"kind":"handoff","handoffId":"05f0f06a-3194-40dc-8275-b89b0686c6b3","adoptionFactId":"435c8060-7882-46b0-a7c5-71e5987d9a64","brief":{"id":"b6db6ca0-b2a3-4617-9890-b65880e8226e","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"8967aedf-a773-4429-a3cd-736f4465063a","caseId":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","version":2,"body":"交付：迁移前成果。验收：保留原要求和原件。","references":[],"reason":"","providedBy":"","savedAt":"2026-12-10T16:13:00.087Z","actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}},"references":[],"contents":[{"id":"c8c16b2d-2684-42ba-b70a-cb6892500c37","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"185ebd5b-7004-40ee-817b-fd740b5cdba9","name":"原材料.txt","sizeBytes":50,"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","mediaType":"text/plain","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"savedAt":"2026-12-10T16:13:00.103Z"}]},"replaces":{"deliveryId":"9961f9b9-efbd-41ea-b67a-13e16fda1224","version":1},"actor":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"recordedAt":"2026-12-10T16:13:00.150Z","operationId":"75b3d3b8-b26a-41af-aa8b-4124a36c7362","materials":[{"id":"16447411-c59b-4b93-a174-16b181abfd3d","kind":"body","name":"原材料.txt","required":true,"url":null,"originalContentId":"c8c16b2d-2684-42ba-b70a-cb6892500c37","expected":{"sha256":"fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b","sizeBytes":50}}]},"changed":true}','2026-12-10T16:13:00.151Z');
INSERT INTO "root_operations" VALUES('98d0278f-620f-4d36-a320-80bbb46df4be','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:i04d-migration','a000d7f53cfb5d12fa5ec53cffcb4ef48f7c670a4ad94f49c69ccc6ca59d4de5','{"kind":"case","id":"7f81eeb1-3386-4b9c-9526-5b8d006a3e45","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","code":"C-000001","name":"原14保全Case","creator":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"owner":{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"},"revision":4,"createdAt":"2026-12-10T16:13:00.069Z","updatedAt":"2026-12-10T16:13:00.155Z","background":"","expectedOutcome":"","priority":"normal","status":"closed","round":1}','2026-12-10T16:13:00.156Z');
INSERT INTO "root_operations" VALUES('326c515e-c0b9-44b1-86c4-523e00058bef','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:kbase-schema16','9759287ce8255a8a6a81dc3ff5b61aca440778ce1a70ae6a09fa120b460a691d','{"kind":"task","id":"906fbc50-d3f3-4f84-a002-c3c56d457f06","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","code":"T-000003","name":"schema16不可改写的验收历史","creator":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"owner":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"revision":1,"createdAt":"2026-12-11T03:12:33.650Z","updatedAt":"2026-12-11T03:12:33.650Z","caseId":null,"projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"draft"}','2026-12-11T03:12:33.652Z');
INSERT INTO "root_operations" VALUES('d15aa86e-cb6f-4c42-b9da-6c8b48e9545b','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:kbase-schema16','d09508bcd69d962beb6857d5b7de0aa6a23309f8fb949f1680c08893191363b8','{"contract":"aurora.content-receipt/1","operationId":"d15aa86e-cb6f-4c42-b9da-6c8b48e9545b","content":{"id":"6e35d37c-0179-4976-a522-dfcbd86e5e34","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"d15aa86e-cb6f-4c42-b9da-6c8b48e9545b","name":"schema16原件.md","sizeBytes":35,"sha256":"032246146f28afed2ad83b1c506f5a01c6dd677781530b42065847ea7a214440","mediaType":"text/markdown","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"savedAt":"2026-12-11T03:12:33.678Z"}}','2026-12-11T03:12:33.679Z');
INSERT INTO "root_operations" VALUES('fc5d7612-6584-4f6f-9a7a-fa870c47ec08','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:kbase-schema16','b34c96c1e7a8214195bd372b80f689aabbe118084dc6b9a1bf0a5b7401b92e1e','{"contract":"aurora.delivery-mutation/1","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"fc5d7612-6584-4f6f-9a7a-fa870c47ec08","taskId":"906fbc50-d3f3-4f84-a002-c3c56d457f06","item":{"kind":"task","id":"906fbc50-d3f3-4f84-a002-c3c56d457f06","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","code":"T-000003","name":"schema16不可改写的验收历史","creator":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"owner":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"revision":2,"createdAt":"2026-12-11T03:12:33.650Z","updatedAt":"2026-12-11T03:12:33.692Z","caseId":null,"projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"review"},"action":"receive","response":null,"repair":null,"delivery":{"id":"a9545867-315a-4f98-bbd2-14e5e2362436","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"906fbc50-d3f3-4f84-a002-c3c56d457f06","caseId":null,"projectId":null,"version":1,"taskRevision":2,"kind":"final","title":"schema16原始成果","summary":"合成迁移基线","done":"保留真实原件","notDone":"","evidence":"","limits":"无真实业务数据","source":{"author":null,"occurredAt":null},"basis":{"kind":"local-assessment","handoffId":null,"adoptionFactId":null,"brief":{"id":"b2268704-1996-4dc3-a221-b516d6ebada2","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"906fbc50-d3f3-4f84-a002-c3c56d457f06","caseId":null,"version":1,"body":"原要求：保全schema16原件与准确结论。","references":[],"reason":"","providedBy":"","savedAt":"2026-12-11T03:12:33.650Z","actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"}},"references":[],"contents":[]},"replaces":null,"actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"recordedAt":"2026-12-11T03:12:33.692Z","operationId":"fc5d7612-6584-4f6f-9a7a-fa870c47ec08","materials":[{"id":"68a73057-af8c-4933-89d9-470acf77aee8","kind":"body","name":"schema16原件.md","required":true,"url":null,"originalContentId":"6e35d37c-0179-4976-a522-dfcbd86e5e34","expected":{"sha256":"032246146f28afed2ad83b1c506f5a01c6dd677781530b42065847ea7a214440","sizeBytes":35}}]},"changed":true}','2026-12-11T03:12:33.694Z');
INSERT INTO "root_operations" VALUES('e5b73d6a-a334-4640-bdca-322e9bb7f44e','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:kbase-schema16','8ddefa3bb462fbc66535ca899e87e949bdfaa71185b8d0897f12724cd07c6152','{"contract":"aurora.acceptance-mutation/1","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"e5b73d6a-a334-4640-bdca-322e9bb7f44e","taskId":"906fbc50-d3f3-4f84-a002-c3c56d457f06","item":{"kind":"task","id":"906fbc50-d3f3-4f84-a002-c3c56d457f06","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","code":"T-000003","name":"schema16不可改写的验收历史","creator":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"owner":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"revision":3,"createdAt":"2026-12-11T03:12:33.650Z","updatedAt":"2026-12-11T03:12:33.706Z","caseId":null,"projectId":null,"summary":"","purpose":"","dueDate":null,"priority":"normal","status":"done"},"record":{"id":"30dc3576-3431-443f-b94f-ce3b7b83541a","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"906fbc50-d3f3-4f84-a002-c3c56d457f06","deliveryId":"a9545867-315a-4f98-bbd2-14e5e2362436","version":1,"taskRevision":3,"decision":"accepted","note":"合成准确结论","completeTask":true,"correctsId":null,"correctionReason":null,"stateEffect":"keep","beforeStatus":"review","afterStatus":"done","basis":{"kind":"local-assessment","handoffId":null,"adoptionFactId":null,"brief":{"id":"b2268704-1996-4dc3-a221-b516d6ebada2","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"906fbc50-d3f3-4f84-a002-c3c56d457f06","caseId":null,"version":1,"body":"原要求：保全schema16原件与准确结论。","references":[],"reason":"","providedBy":"","savedAt":"2026-12-11T03:12:33.650Z","actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"}},"references":[],"contents":[]},"verifiedMaterials":[{"id":"68a73057-af8c-4933-89d9-470acf77aee8","contentId":"6e35d37c-0179-4976-a522-dfcbd86e5e34","state":"ready"}],"actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"recordedAt":"2026-12-11T03:12:33.706Z","operationId":"e5b73d6a-a334-4640-bdca-322e9bb7f44e","opinions":[]},"gap":null,"communication":null}','2026-12-11T03:12:33.708Z');
INSERT INTO "root_operations" VALUES('b6d55f75-e082-43f9-bdb3-603f6014278c','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:kbase-schema16','20875abc9fcc7c67296f3f36d34f78635956a27b81e330f819ace0fd00b5fc8d','{"contract":"aurora.content-receipt/1","operationId":"b6d55f75-e082-43f9-bdb3-603f6014278c","content":{"id":"5b380c0e-070a-4c4f-ad02-b753706adcbf","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"b6d55f75-e082-43f9-bdb3-603f6014278c","name":"合成来源.md","sizeBytes":36,"sha256":"7a56b085456e5684cf8e53ca3d32f9e6bf8cbd8e53fdb0ae8b04db4957219a0e","mediaType":"text/markdown","representation":{"kind":"original_bytes"},"actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"savedAt":"2026-12-11T05:33:38.983Z"}}','2026-12-11T05:33:38.984Z');
INSERT INTO "root_operations" VALUES('a3161e4d-b028-4ddb-8fac-47ff51a21421','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:kbase-schema16','301610e6eae95a14f4f911a18fa72c9302a83efbeeef6de7733a12864fdb7f0c','{"contract":"aurora.knowledge-receipt/1","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"a3161e4d-b028-4ddb-8fac-47ff51a21421","id":"d62e893b-7203-43fd-b73c-0b8ddf40b626","action":"confirm","expectedRevision":0,"expectedVersion":0,"baseVersion":0,"changed":true,"item":{"id":"d62e893b-7203-43fd-b73c-0b8ddf40b626","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","revision":1,"currentVersion":1,"createdAt":"2026-12-11T05:33:38.990Z","updatedAt":"2026-12-11T05:33:38.990Z"},"version":{"id":"d62e893b-7203-43fd-b73c-0b8ddf40b626","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","version":1,"baseVersion":0,"snapshot":{"name":"schema17准确知识（合成）","category":"未分类","summary":"","owner":null,"tags":[],"scope":"","conditions":"","validFrom":null,"validUntil":null,"source":"","externalConfirmation":{"by":null,"at":null},"semantics":{"concepts":"","aliases":"","entities":"","mappings":"","relations":"","note":"","rawJson":null},"originals":[{"id":"5b380c0e-070a-4c4f-ad02-b753706adcbf","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"b6d55f75-e082-43f9-bdb3-603f6014278c","name":"合成来源.md","sizeBytes":36,"sha256":"7a56b085456e5684cf8e53ca3d32f9e6bf8cbd8e53fdb0ae8b04db4957219a0e","mediaType":"text/markdown","representation":{"kind":"original_bytes"},"actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"savedAt":"2026-12-11T05:33:38.983Z"}],"body":"# 原确认v1\n\n仅合成迁移与来源验证。"},"snapshotHash":"4716ba2b08eb6f5f775d9d677496b1500fdb28bbca492282af25a6039a26b7fa","fingerprint":"4c6f82536e592b242c370c0a6d134bf899ac675d0bd5d5f06a0e92e5f5faa90a","reason":"","actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"recordedAt":"2026-12-11T05:33:38.990Z","operationId":"a3161e4d-b028-4ddb-8fac-47ff51a21421"}}','2026-12-11T05:33:38.992Z');
INSERT INTO "root_operations" VALUES('9d5d5810-f93e-4d8f-a8f4-b02ccf54e469','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:kbase-schema16','a032394e635ff330371d02d27466ad804996f1f1f767967ed686c0c025db7da6','{"contract":"aurora.knowledge-receipt/1","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"9d5d5810-f93e-4d8f-a8f4-b02ccf54e469","id":"d62e893b-7203-43fd-b73c-0b8ddf40b626","action":"confirm","expectedRevision":1,"expectedVersion":1,"baseVersion":1,"changed":true,"item":{"id":"d62e893b-7203-43fd-b73c-0b8ddf40b626","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","revision":2,"currentVersion":2,"createdAt":"2026-12-11T05:33:38.990Z","updatedAt":"2026-12-11T05:33:38.996Z"},"version":{"id":"d62e893b-7203-43fd-b73c-0b8ddf40b626","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","version":2,"baseVersion":1,"snapshot":{"name":"schema17准确知识（合成）","category":"未分类","summary":"","owner":null,"tags":[],"scope":"","conditions":"","validFrom":null,"validUntil":null,"source":"","externalConfirmation":{"by":null,"at":null},"semantics":{"concepts":"","aliases":"","entities":"","mappings":"","relations":"","note":"","rawJson":null},"originals":[{"id":"5b380c0e-070a-4c4f-ad02-b753706adcbf","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"b6d55f75-e082-43f9-bdb3-603f6014278c","name":"合成来源.md","sizeBytes":36,"sha256":"7a56b085456e5684cf8e53ca3d32f9e6bf8cbd8e53fdb0ae8b04db4957219a0e","mediaType":"text/markdown","representation":{"kind":"original_bytes"},"actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"savedAt":"2026-12-11T05:33:38.983Z"}],"body":"# 当前确认v2\n\n原v1保持。"},"snapshotHash":"ede042e72c99fa7d5e7dea2582dd3d53d490fd883d75880ca278f7af2110fc11","fingerprint":"00ebc61636f38b66f1052cacf44dcf4f31b30a111a1605a3db07a1fd22df2444","reason":"合成修订","actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"recordedAt":"2026-12-11T05:33:38.996Z","operationId":"9d5d5810-f93e-4d8f-a8f4-b02ccf54e469"}}','2026-12-11T05:33:38.997Z');
INSERT INTO "root_operations" VALUES('76b1858c-d3e4-4fac-bff1-85ec675f5fad','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:kbase-schema16','126fd98d8680ef97f2f9cb1601a04e0b252d53b8710be016f943d049ef0c85d7','{"contract":"aurora.knowledge-receipt/1","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"76b1858c-d3e4-4fac-bff1-85ec675f5fad","id":"449f438d-6ddd-4556-8176-e228f2930cd7","action":"confirm","expectedRevision":0,"expectedVersion":0,"baseVersion":0,"changed":true,"item":{"id":"449f438d-6ddd-4556-8176-e228f2930cd7","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","revision":1,"currentVersion":1,"createdAt":"2026-12-11T07:10:28.460Z","updatedAt":"2026-12-11T07:10:28.460Z"},"version":{"id":"449f438d-6ddd-4556-8176-e228f2930cd7","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","version":1,"baseVersion":0,"snapshot":{"name":"schema18来源知识（合成）","category":"未分类","summary":"","owner":null,"tags":[],"scope":"","conditions":"","validFrom":null,"validUntil":null,"source":"","externalConfirmation":{"by":null,"at":null},"semantics":{"concepts":"","aliases":"","entities":"","mappings":"","relations":"","note":"","rawJson":null},"originals":[],"body":"# schema18原确认\n\n准确来源及旧回执保全，仅合成验证。","sources":[{"reference":{"kind":"knowledge","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","id":"d62e893b-7203-43fd-b73c-0b8ddf40b626","version":1,"fingerprint":"4c6f82536e592b242c370c0a6d134bf899ac675d0bd5d5f06a0e92e5f5faa90a"},"title":"schema17准确知识（合成）","representation":{"kind":"confirmed_body"},"content":null,"textSha256":"c5f0eb1390a4abff9dc03ebc26652378552aad45f69a613f512ea492e1467931","origin":{"kind":"knowledge","actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"recordedAt":"2026-12-11T05:33:38.990Z","operationId":"a3161e4d-b028-4ddb-8fac-47ff51a21421","sourceDeclaration":"","externalConfirmation":{"by":null,"at":null}}},{"reference":{"kind":"delivery","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"906fbc50-d3f3-4f84-a002-c3c56d457f06","deliveryId":"a9545867-315a-4f98-bbd2-14e5e2362436","version":1,"materialId":"68a73057-af8c-4933-89d9-470acf77aee8","contentId":"6e35d37c-0179-4976-a522-dfcbd86e5e34","receiptId":null},"title":"schema16原件.md","representation":{"kind":"text","coverage":"full"},"content":{"id":"6e35d37c-0179-4976-a522-dfcbd86e5e34","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"d15aa86e-cb6f-4c42-b9da-6c8b48e9545b","name":"schema16原件.md","sizeBytes":35,"sha256":"032246146f28afed2ad83b1c506f5a01c6dd677781530b42065847ea7a214440","mediaType":"text/markdown","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"savedAt":"2026-12-11T03:12:33.678Z"},"textSha256":"032246146f28afed2ad83b1c506f5a01c6dd677781530b42065847ea7a214440","origin":{"kind":"delivery","actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"recordedAt":"2026-12-11T03:12:33.692Z","operationId":"fc5d7612-6584-4f6f-9a7a-fa870c47ec08","externalSource":{"author":null,"occurredAt":null},"materialReceipt":null}}]},"snapshotHash":"267683c0476a174434723d0bcb59984b9856d187e2d9609d025f9b5b128caba8","fingerprint":"cbe823eb11a1444aedf62a4904eb78ac51b4156426567739f2e1838bfa6012ee","reason":"","actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"recordedAt":"2026-12-11T07:10:28.460Z","operationId":"76b1858c-d3e4-4fac-bff1-85ec675f5fad"}}','2026-12-11T07:10:28.464Z');
INSERT INTO "root_operations" VALUES('ca119495-1bfa-4614-bd76-bf474e465229','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:kbase-schema16','7bbf6f8433321dde9b2b1bd5bfd97d332a193559af601645d6f4bf0dc4953bb8','{"contract":"aurora.knowledge-receipt/1","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"ca119495-1bfa-4614-bd76-bf474e465229","id":"449f438d-6ddd-4556-8176-e228f2930cd7","action":"confirm","expectedRevision":1,"expectedVersion":1,"baseVersion":1,"changed":true,"item":{"id":"449f438d-6ddd-4556-8176-e228f2930cd7","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","revision":2,"currentVersion":2,"createdAt":"2026-12-11T07:10:28.460Z","updatedAt":"2026-12-11T07:10:28.477Z"},"version":{"id":"449f438d-6ddd-4556-8176-e228f2930cd7","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","version":2,"baseVersion":1,"snapshot":{"name":"schema18来源知识（合成）","category":"未分类","summary":"","owner":null,"tags":[],"scope":"","conditions":"","validFrom":null,"validUntil":null,"source":"","externalConfirmation":{"by":null,"at":null},"semantics":{"concepts":"","aliases":"","entities":"","mappings":"","relations":"","note":"","rawJson":null},"originals":[],"body":"# schema18当前确认\n\n原v1来源与指纹保留。","sources":[{"reference":{"kind":"knowledge","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","id":"d62e893b-7203-43fd-b73c-0b8ddf40b626","version":1,"fingerprint":"4c6f82536e592b242c370c0a6d134bf899ac675d0bd5d5f06a0e92e5f5faa90a"},"title":"schema17准确知识（合成）","representation":{"kind":"confirmed_body"},"content":null,"textSha256":"c5f0eb1390a4abff9dc03ebc26652378552aad45f69a613f512ea492e1467931","origin":{"kind":"knowledge","actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"recordedAt":"2026-12-11T05:33:38.990Z","operationId":"a3161e4d-b028-4ddb-8fac-47ff51a21421","sourceDeclaration":"","externalConfirmation":{"by":null,"at":null}}},{"reference":{"kind":"delivery","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","taskId":"906fbc50-d3f3-4f84-a002-c3c56d457f06","deliveryId":"a9545867-315a-4f98-bbd2-14e5e2362436","version":1,"materialId":"68a73057-af8c-4933-89d9-470acf77aee8","contentId":"6e35d37c-0179-4976-a522-dfcbd86e5e34","receiptId":null},"title":"schema16原件.md","representation":{"kind":"text","coverage":"full"},"content":{"id":"6e35d37c-0179-4976-a522-dfcbd86e5e34","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","operationId":"d15aa86e-cb6f-4c42-b9da-6c8b48e9545b","name":"schema16原件.md","sizeBytes":35,"sha256":"032246146f28afed2ad83b1c506f5a01c6dd677781530b42065847ea7a214440","mediaType":"text/markdown","representation":{"kind":"text","coverage":"full"},"actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"savedAt":"2026-12-11T03:12:33.678Z"},"textSha256":"032246146f28afed2ad83b1c506f5a01c6dd677781530b42065847ea7a214440","origin":{"kind":"delivery","actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"recordedAt":"2026-12-11T03:12:33.692Z","operationId":"fc5d7612-6584-4f6f-9a7a-fa870c47ec08","externalSource":{"author":null,"occurredAt":null},"materialReceipt":null}}]},"snapshotHash":"ffef541877d2371354c33982046676dd1d25d9441094c93bf1b08d91d9a51665","fingerprint":"d1a00a94bfca6772df796f29f38a35556fc7789f510090d63cc1e240ce7efa05","reason":"合成准确来源修订","actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"recordedAt":"2026-12-11T07:10:28.477Z","operationId":"ca119495-1bfa-4614-bd76-bf474e465229"}}','2026-12-11T07:10:28.479Z');
INSERT INTO "root_operations" VALUES('99999999-1111-4111-8111-111111111111','bdb612a0-f7a7-4260-ac86-40cee7577e82','synthetic:kbase-schema16','8f10442364b7a5a2ff6d3f8a7d869ab3934fdb06f0a0fbc868943387c2dd8090','{"contract":"aurora.knowledge-management-receipt/1","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","id":"d62e893b-7203-43fd-b73c-0b8ddf40b626","operationId":"99999999-1111-4111-8111-111111111111","action":"note","expectedRevision":2,"expectedVersion":2,"baseVersion":2,"text":"KC3升级前实际schema19管理说明，必须原样保全。","changed":true,"item":{"id":"d62e893b-7203-43fd-b73c-0b8ddf40b626","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","revision":3,"currentVersion":2,"createdAt":"2026-12-11T05:33:38.990Z","updatedAt":"2026-12-11T11:26:16.715Z"},"state":{"archived":false,"retired":false,"retirementNote":null},"event":{"id":"c713cd3c-42e6-41e3-802b-12cc2a8d62a4","workspaceId":"bdb612a0-f7a7-4260-ac86-40cee7577e82","knowledgeId":"d62e893b-7203-43fd-b73c-0b8ddf40b626","revision":3,"version":2,"action":"note","text":"KC3升级前实际schema19管理说明，必须原样保全。","state":{"archived":false,"retired":false,"retirementNote":null},"actor":{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"},"recordedAt":"2026-12-11T11:26:16.715Z","operationId":"99999999-1111-4111-8111-111111111111"}}','2026-12-11T11:26:16.716Z');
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
INSERT INTO "stored_contents" VALUES('c8c16b2d-2684-42ba-b70a-cb6892500c37','bdb612a0-f7a7-4260-ac86-40cee7577e82','185ebd5b-7004-40ee-817b-fd740b5cdba9','原材料.txt',50,'fa324952b450669dbec2581b71aec49152c7f982695811119f11ece612ad734b','text/plain','text','full','synthetic:i04d-migration','历史本地登记者','2026-12-10T16:13:00.103Z');
INSERT INTO "stored_contents" VALUES('6e35d37c-0179-4976-a522-dfcbd86e5e34','bdb612a0-f7a7-4260-ac86-40cee7577e82','d15aa86e-cb6f-4c42-b9da-6c8b48e9545b','schema16原件.md',35,'032246146f28afed2ad83b1c506f5a01c6dd677781530b42065847ea7a214440','text/markdown','text','full','synthetic:kbase-schema16','合成本地接收人','2026-12-11T03:12:33.678Z');
INSERT INTO "stored_contents" VALUES('5b380c0e-070a-4c4f-ad02-b753706adcbf','bdb612a0-f7a7-4260-ac86-40cee7577e82','b6d55f75-e082-43f9-bdb3-603f6014278c','合成来源.md',36,'7a56b085456e5684cf8e53ca3d32f9e6bf8cbd8e53fdb0ae8b04db4957219a0e','text/markdown','original_bytes',NULL,'synthetic:kbase-schema16','合成本地接收人','2026-12-11T05:33:38.983Z');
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
INSERT INTO "task_origins" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','8967aedf-a773-4429-a3cd-736f4465063a','7f81eeb1-3386-4b9c-9526-5b8d006a3e45',NULL);
INSERT INTO "task_origins" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','d94f6664-fdd4-47d5-9886-7ac8d1392f3a',NULL,NULL);
INSERT INTO "task_origins" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','906fbc50-d3f3-4f84-a002-c3c56d457f06',NULL,NULL);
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
INSERT INTO "task_self_completions" VALUES('10e56956-4805-468c-84fa-79cc7417e894','bdb612a0-f7a7-4260-ac86-40cee7577e82','d94f6664-fdd4-47d5-9886-7ac8d1392f3a',NULL,NULL,2,'complete','draft','原14完成事实',NULL,NULL,'synthetic:i04d-migration','历史本地登记者','2026-12-10T16:13:00.130Z','65ce77fa-1a10-4a99-bebe-423fcedaf30c','{"status":{"before":"draft","after":"done"},"selfCompletion":{"before":null,"after":{"recordId":"10e56956-4805-468c-84fa-79cc7417e894","action":"complete","correctsId":null}}}');
CREATE TABLE task_strategy_links (workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,task_revision INTEGER NOT NULL CHECK(task_revision>=1),case_id TEXT NOT NULL,strategy_id TEXT,strategy_revision INTEGER,actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,recorded_at TEXT NOT NULL,operation_id TEXT NOT NULL,PRIMARY KEY(workspace_id,task_id,task_revision),CHECK((strategy_id IS NULL AND strategy_revision IS NULL) OR (strategy_id IS NOT NULL AND strategy_revision IS NOT NULL)),FOREIGN KEY(workspace_id,task_id) REFERENCES tasks(workspace_id,id),FOREIGN KEY(workspace_id,case_id,strategy_id,strategy_revision) REFERENCES case_strategy_versions(workspace_id,case_id,strategy_id,version),FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED) STRICT;
INSERT INTO "task_strategy_links" VALUES('bdb612a0-f7a7-4260-ac86-40cee7577e82','8967aedf-a773-4429-a3cd-736f4465063a',1,'7f81eeb1-3386-4b9c-9526-5b8d006a3e45','5dc73c04-1e11-4182-9a55-c04676baf4df',1,'synthetic:i04d-migration','历史本地登记者','2026-12-10T16:13:00.079Z','df695c21-1542-4a00-8c76-71158d4e2003');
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
INSERT INTO "tasks" VALUES('8967aedf-a773-4429-a3cd-736f4465063a','bdb612a0-f7a7-4260-ac86-40cee7577e82','T-000001','原外部任务','synthetic:i04d-migration','历史本地登记者','{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}',9,'2026-12-10T16:13:00.079Z','2026-12-10T16:13:00.150Z','7f81eeb1-3386-4b9c-9526-5b8d006a3e45',NULL,'','',NULL,'normal','review');
INSERT INTO "tasks" VALUES('d94f6664-fdd4-47d5-9886-7ac8d1392f3a','bdb612a0-f7a7-4260-ac86-40cee7577e82','T-000002','原自办任务','synthetic:i04d-migration','历史本地登记者','{"kind":"local","id":"synthetic:i04d-migration","name":"历史本地登记者"}',2,'2026-12-10T16:13:00.126Z','2026-12-10T16:13:00.130Z',NULL,NULL,'','',NULL,'normal','done');
INSERT INTO "tasks" VALUES('906fbc50-d3f3-4f84-a002-c3c56d457f06','bdb612a0-f7a7-4260-ac86-40cee7577e82','T-000003','schema16不可改写的验收历史','synthetic:kbase-schema16','合成本地接收人','{"kind":"local","id":"synthetic:kbase-schema16","name":"合成本地接收人"}',3,'2026-12-11T03:12:33.650Z','2026-12-11T03:12:33.706Z',NULL,NULL,'','',NULL,'normal','done');
CREATE TABLE workspaces (
  singleton INTEGER NOT NULL PRIMARY KEY CHECK (singleton = 1),
  id TEXT NOT NULL UNIQUE CHECK (length(id) > 0),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  created_at TEXT NOT NULL
) STRICT;
INSERT INTO "workspaces" VALUES(1,'bdb612a0-f7a7-4260-ac86-40cee7577e82','Aurora','2026-12-10T16:12:59.962Z');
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
CREATE INDEX deliveries_by_task ON delivery_versions(workspace_id,task_id,recorded_at,delivery_id,version);
CREATE INDEX delivery_receipts_by_item ON delivery_material_receipts(workspace_id,task_id,delivery_id,version,material_id,task_revision);
CREATE TRIGGER delivery_version_scope BEFORE INSERT ON delivery_versions WHEN NOT EXISTS(
 SELECT 1 FROM tasks t JOIN brief_documents b ON b.workspace_id=t.workspace_id AND b.task_id=t.id
 WHERE t.workspace_id=NEW.workspace_id AND t.id=NEW.task_id AND t.case_id IS NEW.case_id AND t.project_id IS NEW.project_id AND t.revision=NEW.task_revision AND b.id=NEW.brief_id
) BEGIN SELECT RAISE(ABORT,'invalid delivery Task or Brief scope');END;
CREATE TRIGGER delivery_adoption_scope BEFORE INSERT ON delivery_versions WHEN NEW.basis_kind='handoff' AND NOT EXISTS(SELECT 1 FROM collaboration_facts f JOIN handoffs h ON h.workspace_id=f.workspace_id AND h.task_id=f.task_id AND h.id=f.handoff_id WHERE f.id=NEW.adoption_fact_id AND f.workspace_id=NEW.workspace_id AND f.task_id=NEW.task_id AND f.handoff_id=NEW.handoff_id AND f.kind IN ('accepted','adopted') AND json_extract(f.payload_json,'$.applied')=1 AND h.brief_version=NEW.brief_version AND h.brief_id=NEW.brief_id) BEGIN SELECT RAISE(ABORT,'invalid delivery adoption scope');END;
CREATE TRIGGER delivery_version_sequence BEFORE INSERT ON delivery_versions WHEN NEW.version!=(SELECT coalesce(max(version),0)+1 FROM delivery_versions WHERE workspace_id=NEW.workspace_id AND task_id=NEW.task_id AND delivery_id=NEW.delivery_id)
 BEGIN SELECT RAISE(ABORT,'delivery version must advance once');END;
CREATE TRIGGER deliveries_immutable BEFORE UPDATE ON deliveries BEGIN SELECT RAISE(ABORT,'immutable delivery record');END;
CREATE TRIGGER deliveries_no_delete BEFORE DELETE ON deliveries BEGIN SELECT RAISE(ABORT,'immutable delivery record');END;
CREATE TRIGGER delivery_versions_immutable BEFORE UPDATE ON delivery_versions BEGIN SELECT RAISE(ABORT,'immutable delivery record');END;
CREATE TRIGGER delivery_versions_no_delete BEFORE DELETE ON delivery_versions BEGIN SELECT RAISE(ABORT,'immutable delivery record');END;
CREATE TRIGGER delivery_materials_immutable BEFORE UPDATE ON delivery_materials BEGIN SELECT RAISE(ABORT,'immutable delivery record');END;
CREATE TRIGGER delivery_materials_no_delete BEFORE DELETE ON delivery_materials BEGIN SELECT RAISE(ABORT,'immutable delivery record');END;
CREATE TRIGGER delivery_material_receipts_immutable BEFORE UPDATE ON delivery_material_receipts BEGIN SELECT RAISE(ABORT,'immutable delivery record');END;
CREATE TRIGGER delivery_material_receipts_no_delete BEFORE DELETE ON delivery_material_receipts BEGIN SELECT RAISE(ABORT,'immutable delivery record');END;
CREATE TRIGGER delivery_events_immutable BEFORE UPDATE ON delivery_events BEGIN SELECT RAISE(ABORT,'immutable delivery record');END;
CREATE TRIGGER delivery_events_no_delete BEFORE DELETE ON delivery_events BEGIN SELECT RAISE(ABORT,'immutable delivery record');END;
CREATE INDEX reviews_by_delivery ON delivery_reviews(workspace_id,task_id,delivery_id,version,task_revision);
CREATE TRIGGER review_corrects_scope BEFORE INSERT ON delivery_reviews WHEN NEW.corrects_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM delivery_reviews r WHERE r.id=NEW.corrects_id AND r.workspace_id=NEW.workspace_id AND r.task_id=NEW.task_id AND r.delivery_id=NEW.delivery_id AND r.version=NEW.version) BEGIN SELECT RAISE(ABORT,'invalid correction scope');END;
CREATE TRIGGER review_revision_scope BEFORE INSERT ON delivery_reviews WHEN NOT EXISTS(SELECT 1 FROM tasks t WHERE t.workspace_id=NEW.workspace_id AND t.id=NEW.task_id AND t.revision=NEW.task_revision AND t.status=NEW.after_status) OR NEW.corrects_id IS NOT (SELECT id FROM delivery_reviews r WHERE r.workspace_id=NEW.workspace_id AND r.task_id=NEW.task_id AND r.delivery_id=NEW.delivery_id AND r.version=NEW.version ORDER BY r.task_revision DESC LIMIT 1) BEGIN SELECT RAISE(ABORT,'invalid current review scope');END;
CREATE TRIGGER gap_review_scope BEFORE INSERT ON delivery_gaps WHEN NOT EXISTS(SELECT 1 FROM delivery_reviews r WHERE r.id=NEW.review_id AND r.decision='supplement' AND r.note=NEW.note AND r.basis_json=NEW.basis_json) BEGIN SELECT RAISE(ABORT,'invalid supplement scope');END;
CREATE TRIGGER review_opinion_scope BEFORE INSERT ON review_opinions WHEN NOT EXISTS(SELECT 1 FROM delivery_reviews r JOIN professional_review_sources s ON s.workspace_id=r.workspace_id AND s.task_id=r.task_id AND s.delivery_id=r.delivery_id AND s.version=r.version WHERE r.id=NEW.review_id AND r.workspace_id=NEW.workspace_id AND s.review_task_id=NEW.task_id) OR NEW.self_completion_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM task_self_completions f WHERE f.workspace_id=NEW.workspace_id AND f.task_id=NEW.task_id AND f.id=NEW.self_completion_id AND f.action='complete' AND NOT EXISTS(SELECT 1 FROM task_self_completions c WHERE c.corrects_id=f.id)) BEGIN SELECT RAISE(ABORT,'invalid accurate opinion scope');END;
CREATE TRIGGER delivery_reviews_immutable BEFORE UPDATE ON delivery_reviews BEGIN SELECT RAISE(ABORT,'immutable acceptance fact');END;
CREATE TRIGGER delivery_reviews_no_delete BEFORE DELETE ON delivery_reviews BEGIN SELECT RAISE(ABORT,'immutable acceptance fact');END;
CREATE TRIGGER delivery_gaps_immutable BEFORE UPDATE ON delivery_gaps BEGIN SELECT RAISE(ABORT,'immutable acceptance fact');END;
CREATE TRIGGER delivery_gaps_no_delete BEFORE DELETE ON delivery_gaps BEGIN SELECT RAISE(ABORT,'immutable acceptance fact');END;
CREATE TRIGGER gap_communications_immutable BEFORE UPDATE ON gap_communications BEGIN SELECT RAISE(ABORT,'immutable acceptance fact');END;
CREATE TRIGGER gap_communications_no_delete BEFORE DELETE ON gap_communications BEGIN SELECT RAISE(ABORT,'immutable acceptance fact');END;
CREATE TRIGGER gap_responses_immutable BEFORE UPDATE ON gap_responses BEGIN SELECT RAISE(ABORT,'immutable acceptance fact');END;
CREATE TRIGGER gap_responses_no_delete BEFORE DELETE ON gap_responses BEGIN SELECT RAISE(ABORT,'immutable acceptance fact');END;
CREATE TRIGGER professional_review_sources_immutable BEFORE UPDATE ON professional_review_sources BEGIN SELECT RAISE(ABORT,'immutable acceptance fact');END;
CREATE TRIGGER professional_review_sources_no_delete BEFORE DELETE ON professional_review_sources BEGIN SELECT RAISE(ABORT,'immutable acceptance fact');END;
CREATE TRIGGER review_opinions_immutable BEFORE UPDATE ON review_opinions BEGIN SELECT RAISE(ABORT,'immutable acceptance fact');END;
CREATE TRIGGER review_opinions_no_delete BEFORE DELETE ON review_opinions BEGIN SELECT RAISE(ABORT,'immutable acceptance fact');END;
CREATE TRIGGER acceptance_events_immutable BEFORE UPDATE ON acceptance_events BEGIN SELECT RAISE(ABORT,'immutable acceptance fact');END;
CREATE TRIGGER acceptance_events_no_delete BEFORE DELETE ON acceptance_events BEGIN SELECT RAISE(ABORT,'immutable acceptance fact');END;
CREATE INDEX knowledge_by_change ON knowledge_assets(workspace_id,updated_at DESC,id);
CREATE TRIGGER knowledge_asset_identity BEFORE UPDATE OF id,workspace_id,created_at ON knowledge_assets BEGIN SELECT RAISE(ABORT,'immutable knowledge identity');END;
CREATE TRIGGER knowledge_assets_no_delete BEFORE DELETE ON knowledge_assets BEGIN SELECT RAISE(ABORT,'formal knowledge');END;
CREATE TRIGGER knowledge_versions_immutable BEFORE UPDATE ON knowledge_versions BEGIN SELECT RAISE(ABORT,'immutable knowledge version');END;
CREATE TRIGGER knowledge_versions_no_delete BEFORE DELETE ON knowledge_versions BEGIN SELECT RAISE(ABORT,'immutable knowledge version');END;
CREATE TRIGGER knowledge_version_files_immutable BEFORE UPDATE ON knowledge_version_files BEGIN SELECT RAISE(ABORT,'immutable knowledge version');END;
CREATE TRIGGER knowledge_version_files_no_delete BEFORE DELETE ON knowledge_version_files BEGIN SELECT RAISE(ABORT,'immutable knowledge version');END;
CREATE INDEX knowledge_sources_by_knowledge ON knowledge_version_sources(workspace_id,source_knowledge_id,source_version);
CREATE INDEX knowledge_sources_by_delivery ON knowledge_version_sources(workspace_id,source_task_id,source_delivery_id,source_version,source_material_id);
CREATE TRIGGER knowledge_source_scope BEFORE INSERT ON knowledge_version_sources WHEN
 json_extract(NEW.snapshot_json,'$.reference.workspaceId') IS NOT NEW.workspace_id
 OR json_extract(NEW.snapshot_json,'$.reference.kind') IS NOT NEW.source_kind
 OR json_extract(NEW.snapshot_json,'$.reference.version') IS NOT NEW.source_version
 OR (NEW.source_kind='knowledge' AND json_extract(NEW.snapshot_json,'$.reference.id') IS NOT NEW.source_knowledge_id)
 OR (NEW.source_kind='delivery' AND (json_extract(NEW.snapshot_json,'$.reference.taskId') IS NOT NEW.source_task_id
 OR json_extract(NEW.snapshot_json,'$.reference.deliveryId') IS NOT NEW.source_delivery_id
 OR json_extract(NEW.snapshot_json,'$.reference.materialId') IS NOT NEW.source_material_id
 OR json_extract(NEW.snapshot_json,'$.reference.contentId') IS NOT NEW.source_content_id
 OR json_extract(NEW.snapshot_json,'$.reference.receiptId') IS NOT NEW.source_receipt_id))
 BEGIN SELECT RAISE(ABORT,'source snapshot scope mismatch');END;
CREATE TRIGGER knowledge_source_delivery_receipt BEFORE INSERT ON knowledge_version_sources WHEN NEW.source_kind='delivery' AND
 ((NEW.source_receipt_id IS NULL AND NOT EXISTS(SELECT 1 FROM delivery_materials m WHERE m.workspace_id=NEW.workspace_id AND m.task_id=NEW.source_task_id AND m.delivery_id=NEW.source_delivery_id AND m.version=NEW.source_version AND m.id=NEW.source_material_id AND m.original_content_id=NEW.source_content_id))
 OR (NEW.source_receipt_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM delivery_material_receipts r WHERE r.id=NEW.source_receipt_id AND r.workspace_id=NEW.workspace_id AND r.task_id=NEW.source_task_id AND r.delivery_id=NEW.source_delivery_id AND r.version=NEW.source_version AND r.material_id=NEW.source_material_id AND r.content_id=NEW.source_content_id)))
 BEGIN SELECT RAISE(ABORT,'source receipt scope mismatch');END;
CREATE TRIGGER knowledge_version_sources_immutable BEFORE UPDATE ON knowledge_version_sources BEGIN SELECT RAISE(ABORT,'immutable knowledge source');END;
CREATE TRIGGER knowledge_version_sources_no_delete BEFORE DELETE ON knowledge_version_sources BEGIN SELECT RAISE(ABORT,'immutable knowledge source');END;
CREATE INDEX knowledge_management_by_asset ON knowledge_management_events(workspace_id,knowledge_id,asset_revision DESC);
CREATE TRIGGER knowledge_management_revision BEFORE INSERT ON knowledge_management_events WHEN NOT EXISTS(SELECT 1 FROM knowledge_assets a WHERE a.workspace_id=NEW.workspace_id AND a.id=NEW.knowledge_id AND a.revision=NEW.asset_revision AND a.current_version>=NEW.base_version) BEGIN SELECT RAISE(ABORT,'management revision mismatch');END;
CREATE TRIGGER knowledge_management_immutable BEFORE UPDATE ON knowledge_management_events BEGIN SELECT RAISE(ABORT,'immutable knowledge management');END;
CREATE TRIGGER knowledge_management_no_delete BEFORE DELETE ON knowledge_management_events BEGIN SELECT RAISE(ABORT,'immutable knowledge management');END;
COMMIT;
PRAGMA application_id=1096110657;
PRAGMA user_version=19;
