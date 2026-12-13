import assert from 'node:assert/strict';
import {test} from 'node:test';
import {queryMail} from '../../src/shared/mail-contracts.ts';
import type {MailThread} from '../../src/shared/mail-contracts.ts';
import type {TaskRoot} from '../../src/shared/root-contracts.ts';
import {devicePreferences,saveDevicePreferences,validProductLocation} from '../../src/client/device-preferences.ts';

function thread(id:string,status:TaskRoot['status'],extra:Partial<MailThread>={}):MailThread {
 return {task:{item:{id,status,name:id,summary:'',code:id,caseId:null,updatedAt:'2026-12-09T00:00:00Z'} as TaskRoot,parent:{state:'none',item:null},references:[],project:null,followupOf:null,externalHistory:'never',externalConnection:'not_connected',contract:'aurora.task-detail/1'},collaboration:'ready',recipient:null,blocked:false,waitingLocal:false,...extra};
}
const query={folder:'all' as const,caseId:'',query:'',needs:false};
test('ML01: overlapping inbox/sent classification counts Tasks once, and Case/search drill-down share the same rows',()=>{
 const a=thread('external','running',{blocked:true,recipient:'研究伙伴'}),b=thread('new','draft'),c=thread('ended','terminated'),d=thread('review','review');
 const rows=[a,a,b,c,d];assert.equal(queryMail(rows,query).rows.length,4);
 assert.deepEqual(new Set(queryMail(rows,{...query,folder:'inbox'}).rows.map(t=>t.task.item.id)),new Set(['external','review']));
 assert.deepEqual(queryMail(rows,{...query,folder:'sent'}).rows.map(t=>t.task.item.id),['external']);
 assert.deepEqual(queryMail(rows,{...query,folder:'archive'}).rows.map(t=>t.task.item.id),['ended']);
 assert.deepEqual(queryMail(rows,{...query,query:'研究伙伴',caseId:'none'}).rows.map(t=>t.task.item.id),['external']);
 assert.equal(queryMail(rows,{...query,query:'研究伙伴',caseId:'other-case'}).rows.length,0);
});
test('ML01/07: unavailable or historically unknown collaboration does not become a complete zero inbox',()=>{
 for(const collaboration of ['unavailable','unknown'] as const)for(const status of ['draft','ready','queued','running'] as const){const rows=[thread('pending',status,{collaboration})];assert.deepEqual(queryMail(rows,{...query,folder:'inbox'}),{rows:[],complete:false});assert.equal(queryMail(rows,{...query,folder:'sent'}).complete,true);}
 assert.equal(queryMail([thread('ended','done',{collaboration:'unknown'})],{...query,folder:'inbox'}).complete,true);
 assert.equal(queryMail([thread('ready','ready',{blocked:true})],{...query,folder:'inbox'}).rows.length,1);
 assert.equal(queryMail([thread('ended','done',{blocked:true})],{...query,needs:true}).rows.length,0);
});
test('ML05: preference controls merge latest fields, preserve unknown fields, and explicitly report failed writes',()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),data=new Map<string,string>();
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v)}});
 try{
  assert.deepEqual(devicePreferences(),{theme:'light',collapsed:false});data.set('aurora.theme',JSON.stringify('dark'));assert.equal(devicePreferences().theme,'dark');
  data.set('aurora.device',JSON.stringify({language:'zh',future:{retained:true},theme:'light'}));assert.equal(saveDevicePreferences({collapsed:true}),true);assert.equal(saveDevicePreferences({theme:'system'}),true);
  assert.deepEqual(JSON.parse(data.get('aurora.device')!),{language:'zh',future:{retained:true},theme:'system',collapsed:true});
  data.set('aurora.device','not-json');assert.equal(saveDevicePreferences({collapsed:false}),false);assert.equal(data.get('aurora.device'),'not-json');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem(){throw Error('denied');},setItem(){throw Error('denied');}}});assert.equal(saveDevicePreferences({theme:'dark'}),false);assert.deepEqual(devicePreferences(),{theme:'light',collapsed:false});
 }finally{if(original)Object.defineProperty(globalThis,'localStorage',original);else Reflect.deleteProperty(globalThis,'localStorage');}
});
test('ML06: stored positions cannot navigate to external, script, filesystem or unknown application routes',()=>{
 for(const p of ['https://evil.test/mail','//evil.test/mail','javascript:alert(1)','/aurora.sqlite','/unknown','/mail-pretender'])assert.equal(validProductLocation(p),false,p);
 for(const p of ['/mail?folder=drafts','/cases','/tasks/12345678-1234-1234-1234-123456789012?tab=dispatch'])assert.equal(validProductLocation(p),true,p);
});

test('market mail delivery filter keeps unreadable counts explicit and respects scope',()=>{
 const delivered=thread('delivered','ready',{deliveries:{state:'ready',count:1}});
 const unknown=thread('unknown','queued',{deliveries:{state:'unavailable',count:null}});
 const found=queryMail([delivered,unknown],{...query,delivered:true});
 assert.deepEqual(found.rows,[delivered]);assert.equal(found.complete,false);
 assert.equal(queryMail([delivered,unknown],{...query,delivered:true,folder:'drafts'}).complete,true);
});
