import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {uuid} from '../shared/cloud-knowledge.ts';

type Scope={workspace:string;actor:string;generation:string};
type Store=(op:'get'|'add'|'delete',key:string,body?:string)=>Promise<string|null>;
// Fixed program only. One local generic password per generation and grant.
// Neither the account selector nor the value appears in process arguments.
const program=`
ObjC.import('Foundation');
ObjC.import('Security');
ObjC.bindFunction('SecItemCopyMatching',['int',['id','id*']]);
function run(){
 const input=$.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile;
 const args=JSON.parse(ObjC.unwrap($.NSString.alloc.initWithDataEncoding(input,$.NSUTF8StringEncoding)));
 const key=value=>$( $.CFStringGetCStringPtr(value,$.kCFStringEncodingUTF8) );
 const query=$.NSMutableDictionary.alloc.init;
 query.setObjectForKey(key($.kSecClassGenericPassword),key($.kSecClass));
 query.setObjectForKey($('OptraCall.Aurora.Dispatch.v1'),key($.kSecAttrService));
 query.setObjectForKey($(args.key),key($.kSecAttrAccount));
 query.setObjectForKey($(false),key($.kSecAttrSynchronizable));
 const fields=ObjC.deepUnwrap(query);
 if(fields.class!=='genp'||fields.acct!==args.key||fields.svce!=='OptraCall.Aurora.Dispatch.v1'||fields.sync!==false)return 'failed';
 if(args.op==='add'){
  query.setObjectForKey($(args.body).dataUsingEncoding($.NSUTF8StringEncoding),key($.kSecValueData));
  return $.SecItemAdd(query,null)===0?'ok':'failed';
 }
 if(args.op==='delete'){
  const status=$.SecItemDelete(query);
  return status===0||status===-25300?'ok':'failed';
 }
 query.setObjectForKey(key($.kSecMatchLimitOne),key($.kSecMatchLimit));
 query.setObjectForKey($(true),key($.kSecReturnData));
 query.setObjectForKey($(true),key($.kSecReturnAttributes));
 const result=Ref();
 const status=$.SecItemCopyMatching(query,result);
 if(status===-25300)return 'missing';
 if(status!==0)return 'failed';
 const item=result[0];
 if(ObjC.unwrap(item.objectForKey(key($.kSecAttrAccount)))!==args.key||
    ObjC.unwrap(item.objectForKey(key($.kSecAttrService)))!==fields.svce)return 'failed';
 const bytes=item.objectForKey(key($.kSecValueData));
 return 'data:'+ObjC.unwrap($.NSString.alloc.initWithDataEncoding(bytes,$.NSUTF8StringEncoding));
}`;
const keychain:Store=async(op,key,body)=>{
 if(process.platform!=='darwin')throw Error('VAULT_UNAVAILABLE');
 const response=await new Promise<string>((resolve,reject)=>{
  const child=spawn('/usr/bin/osascript',['-l','JavaScript','-e',program],{
   cwd:'/',env:{PATH:'/usr/bin:/bin'},stdio:['pipe','pipe','ignore'],timeout:30000,
  });
  let result='';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data',(chunk:string)=>{result+=chunk;if(result.length>65536)child.kill();});
  child.on('error',reject);child.stdin.on('error',reject);child.stdout.on('error',reject);
  child.on('close',code=>code===0?resolve(result.replace(/\r?\n$/u,'')):reject(Error('VAULT_UNAVAILABLE')));
  child.stdin.end(JSON.stringify({op,key,body:body?Buffer.from(body).toString('base64'):undefined}));
 });
 if(op==='get'&&response.startsWith('data:')){
  const encoded=response.slice(5),text=Buffer.from(encoded,'base64').toString('utf8');
  if(!text||Buffer.from(text).toString('base64')!==encoded)throw Error('VAULT_UNAVAILABLE');
  return text;
 }
 if(response!==(op==='get'?'missing':'ok'))throw Error('VAULT_UNAVAILABLE');
 return null;
};
export function mailVault(scope:Scope,storage:Store=keychain){
 const {workspace,actor,generation}=scope;
 async function invoke(op:Parameters<Store>[0],account:string,grant:string,body?:string){
  if(!uuid(workspace)||!actor||!generation||!uuid(account)||!uuid(grant)||
    (op==='add'&&(!body||Buffer.byteLength(body)>32768||/[\r\n\0]/u.test(body))))throw Error('VAULT_UNAVAILABLE');
  const key=createHash('sha256').update(JSON.stringify([workspace,actor,generation,account,grant])).digest('hex');
  try{return await storage(op,key,body);}catch{throw Error('VAULT_UNAVAILABLE');}
 }
 return {
  async add(account:string,grant:string,secret:string){await invoke('add',account,grant,secret);},
  get:(account:string,grant:string)=>invoke('get',account,grant),
  async remove(account:string,grant:string){await invoke('delete',account,grant);},
 };
}
