import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {identifier,isIdentity,type CloudIdentity} from '../../shared/cloud.ts';

// This process never opens an Aurora local workspace. Provisioning is offline, not an HTTP capability.
export function openCloud(directory:string){
 const db=new DatabaseSync(join(directory,'cloud.sqlite'));
 db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;');
 db.exec('CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY) STRICT;'+
  'CREATE TABLE IF NOT EXISTS spaces(id TEXT PRIMARY KEY) STRICT;'+
  'CREATE TABLE IF NOT EXISTS memberships(account TEXT REFERENCES accounts(id),space TEXT REFERENCES spaces(id),PRIMARY KEY(account,space)) STRICT;'+
  'CREATE TABLE IF NOT EXISTS grants(id TEXT PRIMARY KEY,account TEXT NOT NULL,space TEXT NOT NULL,hash TEXT NOT NULL UNIQUE,issued_at TEXT NOT NULL,revoked_at TEXT,FOREIGN KEY(account,space) REFERENCES memberships(account,space)) STRICT;');
 function grant(input:CloudIdentity&{hash:string}){
  if(!isIdentity(input)||typeof input.hash!=='string'||!/^[0-9a-f]{64}$/u.test(input.hash))throw Error('INVALID_GRANT');
  db.exec('BEGIN IMMEDIATE');
  try{
   db.prepare('INSERT OR IGNORE INTO accounts VALUES (?)').run(input.account);
   db.prepare('INSERT OR IGNORE INTO spaces VALUES (?)').run(input.space);
   db.prepare('INSERT OR IGNORE INTO memberships VALUES (?,?)').run(input.account,input.space);
   db.prepare('INSERT INTO grants VALUES (?,?,?,?,?,NULL)').run(input.grant,input.account,input.space,input.hash,new Date().toISOString());
   db.exec('COMMIT');
  }catch{db.exec('ROLLBACK');throw Error('GRANT_CONFLICT');}
 }
 function revoke(id:string){
  if(!identifier(id)||!db.prepare('UPDATE grants SET revoked_at=COALESCE(revoked_at,?) WHERE id=?').run(new Date().toISOString(),id).changes)throw Error('UNKNOWN_GRANT');
 }
 const find=db.prepare('SELECT account,space,id AS "grant" FROM grants JOIN memberships USING(account,space) WHERE hash=? AND revoked_at IS NULL');
 const server=createServer({maxHeaderSize:8192,requestTimeout:10000,headersTimeout:8000},(req,res)=>{
  req.on('error',()=>{});req.resume();
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type','application/json; charset=utf-8');
  function send(status:number,data:object){res.writeHead(status);res.end(JSON.stringify(data));}
  try{
   const token=req.headersDistinct.authorization?.length===1&&req.headers.authorization?.match(/^Bearer ([0-9a-f]{64})$/u)?.[1];
   const principal=token&&find.get(createHash('sha256').update(token).digest('hex'));
   if(!principal)return send(401,{error:'UNAUTHORIZED'});
   if(req.method==='GET'&&req.url==='/v1/identity')return send(200,{contract:'aurora.cloud-identity/1',...principal});
   return send(404,{error:'NOT_FOUND'});
  }catch{return send(503,{error:'UNAVAILABLE'});}
 });
 server.maxConnections=48;
 return {grant,revoke,
  async listen(port:number){
   await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>{server.off('error',reject);resolve();});});
   const a=server.address();if(!a||typeof a==='string')throw Error('LISTEN');
   return 'http://127.0.0.1:'+a.port;
  },
  async close(){
   if(server.listening)await new Promise<void>(resolve=>server.close(()=>resolve()));
   if(db.isOpen)db.close();
  }};
}
