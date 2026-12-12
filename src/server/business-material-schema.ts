/** Additive23→24: references remain attached to original immutable domain versions. */
const relation=(name:string,owner:string,columns:string,keys:string)=>`CREATE TABLE ${name} (
 workspace_id TEXT NOT NULL,${columns},ordinal INTEGER NOT NULL CHECK(ordinal>=0),material_key TEXT NOT NULL,
 reference_json TEXT NOT NULL CHECK(json_valid(reference_json) AND json_type(reference_json)='object'),
 PRIMARY KEY(workspace_id,${keys},ordinal),UNIQUE(workspace_id,${keys},material_key),
 FOREIGN KEY(workspace_id,${keys}) REFERENCES ${owner}(workspace_id,${keys}) ON DELETE RESTRICT
) STRICT;`;
export const BUSINESS_MATERIAL_SCHEMA=`
${relation('case_record_materials','case_record_versions','case_id TEXT NOT NULL,record_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>=1)','case_id,record_id,version')}
${relation('case_plan_materials','case_plan_versions','case_id TEXT NOT NULL,record_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>=1)','case_id,record_id,version')}
${relation('knowledge_version_business_materials','knowledge_versions','knowledge_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>=1)','knowledge_id,version')}
CREATE TABLE case_material_versions (
 workspace_id TEXT NOT NULL,case_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>=1),
 case_revision INTEGER NOT NULL CHECK(case_revision>=1),actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,
 recorded_at TEXT NOT NULL,operation_id TEXT NOT NULL,
 PRIMARY KEY(workspace_id,case_id,version),UNIQUE(workspace_id,case_id,case_revision),
 FOREIGN KEY(workspace_id,case_id) REFERENCES cases(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,operation_id) REFERENCES root_operations(workspace_id,id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
${relation('case_material_references','case_material_versions','case_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>=1)','case_id,version')}
${['case_record_materials','case_plan_materials','knowledge_version_business_materials','case_material_versions','case_material_references'].map(table=>`CREATE TRIGGER ${table}_immutable BEFORE UPDATE ON ${table} BEGIN SELECT RAISE(ABORT,'immutable material reference history'); END;
CREATE TRIGGER ${table}_no_delete BEFORE DELETE ON ${table} BEGIN SELECT RAISE(ABORT,'immutable material reference history'); END;`).join('\n')}
`;
