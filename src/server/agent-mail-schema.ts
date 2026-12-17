export const AGENT_MAIL_SCHEMA = `
CREATE TABLE agent_mail_records (
 workspace_id TEXT NOT NULL,
 actor TEXT NOT NULL,
 kind TEXT NOT NULL,
 id TEXT NOT NULL,
 task_id TEXT,
 payload TEXT NOT NULL,
 PRIMARY KEY(workspace_id,actor,kind,id)
) STRICT;
CREATE INDEX agent_mail_by_task ON agent_mail_records(workspace_id,actor,task_id,kind);
`;
