import sys,json,base64,hashlib,gzip
from pathlib import Path
source=Path(sys.argv[1]);dest=Path(sys.argv[2]);dest.mkdir(parents=True,exist_ok=True)
marker=sys.argv[3] if len(sys.argv)>3 else 'AURORA_REFS_READING'
raw=gzip.decompress(source.read_bytes()) if source.suffix=='.gz' else source.read_bytes()
frames={};chunks={}
for line in raw.decode().splitlines():
 if marker+' ' not in line:continue
 x=json.loads(line.split(marker+' ',1)[1]);name=x['name']
 if all(k in x for k in ['sha256','parts','bytes']):frames[name]=x
 elif x['kind']=='png':chunks.setdefault(name,{})[x['index']]=x['data']
for name,frame in frames.items():
 parts=chunks[name];assert len(parts)==frame['parts'],name
 data=base64.b64decode(''.join(parts[k] for k in sorted(parts)))
 assert len(data)==frame['bytes'] and hashlib.sha256(data).hexdigest()==frame['sha256'],name
 (dest/(name+'.png')).write_bytes(data)
(dest/'frames.json').write_text(json.dumps(list(frames.values()),ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'rawBytes':len(raw),'rawSha256':hashlib.sha256(raw).hexdigest(),'frames':len(frames)}))
