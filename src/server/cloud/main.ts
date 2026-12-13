import {readFileSync} from 'node:fs';
import {openCloud} from './service.ts';

async function main(){
 process.umask(0o077);
 const directory=process.env.AURORA_CLOUD_DIR;
 if(!directory?.startsWith('/'))throw Error();
 const service=openCloud(directory);
 const command=process.argv[2];
 if(command==='serve'){
  await service.listen(18941);
  const stop=()=>{void service.close();};
  process.once('SIGTERM',stop);process.once('SIGINT',stop);
  return;
 }
 try{
  if(command==='grant')service.grant(JSON.parse(readFileSync(0,'utf8')));
  else if(command==='reader')service.reader(JSON.parse(readFileSync(0,'utf8')));
  else if(command==='revoke-reader'&&process.argv[3])service.revokeReader(process.argv[3]);
  else if(command==='subject')service.subject(JSON.parse(readFileSync(0,'utf8')));
  else if(command==='revoke'&&process.argv[3])service.revoke(process.argv[3]);
  else throw Error();
 }finally{await service.close();}
}
void main().catch(()=>{process.stderr.write('Cloud command failed.\n');process.exitCode=1;});
