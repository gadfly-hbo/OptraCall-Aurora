import {build} from 'esbuild';
import {mkdir,copyFile,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';

const dir=resolve(process.argv[2]),embedded=process.argv[3]!=='--host-runtime';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const skill='skills/aurora-task-receiver/SKILL.md';
await mkdir(dir,{mode:0o700});
await mkdir(join(dir,'skills/aurora-task-receiver'),{recursive:true});
const result=await build({entryPoints:['receiver/main.mjs'],bundle:true,platform:'node',format:'esm',metafile:true,
 // These modules only supply the complete product's adapters. Exclude unused module initializers.
 plugins:[{name:'receiver-boundary',setup(api){
  api.onResolve({filter:/^\..*\/(?:market-store|device-task|market-agent|agent-mail-engineering(?:-git|-check)?)\.ts$/},
   args=>({path:resolve(args.resolveDir,args.path),sideEffects:false}));
 }}],
 target:'node25',outfile:join(dir,'receiver.mjs')});
const inputs=Object.keys(Object.values(result.metafile.outputs)[0].inputs);
for(const file of inputs)if(/node_modules|src\/client|server\/(pi\/|root-commands|agent-mail-engineering|local-host|device-task|market-store|database)/.test(file))throw Error('Non-portable dependency '+file);
for(const file of [skill,'index.html','start.mjs','plugin.json'])await copyFile(join('receiver',file),join(dir,file));
if(embedded)await copyFile(process.execPath,join(dir,'node'));
const files={};
for(const file of ['start.mjs','receiver.mjs',skill,'plugin.json','index.html',...(embedded?['node']:[])])files[file]=hash(await readFile(join(dir,file)));
// Private candidate signing. The build operator delivers the public pin through the separate installation channel.
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const key=publicKey.export({type:'spki',format:'der'});
const signature=sign(null,Buffer.from(JSON.stringify(files)),privateKey).toString('base64url');
await writeFile(join(dir,'manifest.json'),JSON.stringify({files,key:key.toString('base64url'),signature}));
console.log(hash(key));
