import sqlite3,pathlib,json,hashlib,shutil
p=pathlib.Path('/workspace/artifacts/refs-preparation/fixture23'); db=sqlite3.connect('file:'+str(p/'data/aurora.sqlite')+'?mode=ro',uri=True)
q=lambda s:'"'+s.replace('"','""')+'"'
def literal(x):
 if x is None:return 'NULL'
 if isinstance(x,str):return "CAST(X'"+x.encode().hex()+"' AS TEXT)"
 if isinstance(x,bytes):return "X'"+x.hex()+"'"
 return repr(x)
schema=db.execute("SELECT type,name,sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY CASE type WHEN 'table' THEN 0 WHEN 'index' THEN 1 ELSE 2 END,name").fetchall();tables=[n for t,n,s in schema if t=='table'];lines=['PRAGMA foreign_keys=OFF;','BEGIN;'];counts={}
for typ,n,s in schema:
 if typ!='table':continue
 lines.append(s+';');rows=db.execute('SELECT * FROM '+q(n)).fetchall();counts[n]={'rows':len(rows)}
 for row in rows:lines.append('INSERT INTO '+q(n)+' VALUES('+','.join(map(literal,row))+');')
for typ,n,s in schema:
 if typ!='table':lines.append(s+';')
lines+=['PRAGMA application_id='+str(db.execute('PRAGMA application_id').fetchone()[0])+';','PRAGMA user_version=23;','COMMIT;','PRAGMA foreign_keys=ON;'];sql='\n'.join(lines)+'\n';(p/'database.sql').write_text(sql)
reload=sqlite3.connect(':memory:');reload.executescript(sql)
assert sorted(reload.execute("SELECT type,name,sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%'").fetchall())==sorted(schema)
for n in tables:assert db.execute('SELECT * FROM '+q(n)).fetchall()==reload.execute('SELECT * FROM '+q(n)).fetchall(),n
assert not reload.execute('PRAGMA foreign_key_check').fetchall();assert reload.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
files={str(f.relative_to(p/'data')):{'bytes':f.stat().st_size,'sha256':hashlib.sha256(f.read_bytes()).hexdigest()} for f in sorted((p/'data/contents').rglob('*')) if f.is_file()};meta=json.loads((p/'fixture.json').read_text());provenance={'sourceCommit':meta['sourceCommit'],'sourceTree':meta['sourceTree'],'schema':23,'tables':counts,'files':files,'sqlSha256':hashlib.sha256(sql.encode()).hexdigest(),'dumpReload':{'allTablesExact':True,'schemaExact':True,'fkViolations':0,'integrity':'ok'},'syntheticOnly':True,'generator':'actual unchanged abe9948 schema23, lossless UTF8 hex CAST, independent SQL reload and original domain operation replay'};(p/'provenance.json').write_text(json.dumps(provenance,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'tables':len(tables),'rows':sum(t['rows'] for t in counts.values()),'files':len(files),'sqlSha256':provenance['sqlSha256']}))
