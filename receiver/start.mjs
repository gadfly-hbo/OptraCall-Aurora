import {createHash,verify} from 'node:crypto';
import {lstatSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const dir=import.meta.dirname;
const hash=b=>createHash('sha256').update(b).digest('hex');
function read(name){
 const p=join(dir,name);
 assert(lstatSync(p).isFile(),'组件缺失或类型错误');
 return readFileSync(p);
}
const {key,files,signature}=JSON.parse(read('manifest.json'));
const bytes=Buffer.from(key,'base64url');
assert(hash(bytes)===process.argv[2]&&verify(null,Buffer.from(JSON.stringify(files)),{key:bytes,type:'spki',format:'der'},Buffer.from(signature,'base64url')),'请核对安装来源与签名');
for(const name of ['receiver.mjs','skills/aurora-task-receiver/SKILL.md','plugin.json','index.html','start.mjs',...(files.node?['node']:[])]){
 assert.equal(hash(read(name)),files[name],'组件校验失败 '+name);
}
if(process.argv[3]!=='--verify'){
 assert(process.platform==='darwin'&&process.arch==='arm64'&&Number(process.versions.node.split('.')[0])>=25,'需要 macOS arm64 版本');
 await import('./receiver.mjs');
}
