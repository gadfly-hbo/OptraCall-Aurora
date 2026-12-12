/** Additive22→23. Each source belongs to the original Brief version/draft. */
export const MATERIAL_SCHEMA=`
CREATE TABLE brief_version_materials (
 workspace_id TEXT NOT NULL,document_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>=1),
 ordinal INTEGER NOT NULL CHECK(ordinal>=0),material_key TEXT NOT NULL,
 reference_json TEXT NOT NULL CHECK(json_valid(reference_json) AND json_type(reference_json)='object'),
 PRIMARY KEY(workspace_id,document_id,version,ordinal),UNIQUE(workspace_id,document_id,version,material_key),
 FOREIGN KEY(workspace_id,document_id,version) REFERENCES brief_versions(workspace_id,document_id,version) ON DELETE RESTRICT
) STRICT;
CREATE TABLE brief_draft_materials (
 workspace_id TEXT NOT NULL,task_id TEXT NOT NULL,actor_id TEXT NOT NULL,
 ordinal INTEGER NOT NULL CHECK(ordinal>=0),material_key TEXT NOT NULL,
 reference_json TEXT NOT NULL CHECK(json_valid(reference_json) AND json_type(reference_json)='object'),
 PRIMARY KEY(workspace_id,task_id,actor_id,ordinal),UNIQUE(workspace_id,task_id,actor_id,material_key),
 FOREIGN KEY(workspace_id,task_id,actor_id) REFERENCES brief_drafts(workspace_id,task_id,actor_id) ON DELETE RESTRICT
) STRICT;
CREATE TRIGGER brief_version_materials_immutable BEFORE UPDATE ON brief_version_materials BEGIN SELECT RAISE(ABORT,'immutable Brief material history'); END;
CREATE TRIGGER brief_version_materials_no_delete BEFORE DELETE ON brief_version_materials BEGIN SELECT RAISE(ABORT,'immutable Brief material history'); END;
`;
