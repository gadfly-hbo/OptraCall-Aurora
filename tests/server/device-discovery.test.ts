import {test} from 'node:test';
import assert from 'node:assert/strict';
import {onNetwork,advertised,endpoint,paths} from '../../src/server/device-discovery.ts';

const link={name:'en1',ip:'192.168.51.32',mask:'255.255.255.0'};
const label='Aurora-1234567890abcdef';
test('D21 only explicit LAN, temporary instance and protocol version',()=>{
 assert.ok(onNetwork(link,'192.168.51.7'));
 for(const ip of ['192.168.52.1','127.0.0.1','192.168.51.255','192.168.51.0','0.0.0.0','100.100.1.2','8.8.8.8'])assert.ok(!onNetwork(link,ip));
 assert.deepEqual(advertised('13:12:10.314 Add 2 15 local. _aurora-dv._tcp. '+label+'\nAdd 2 15 local. _aurora-dv._tcp. Some-Mac'),[label]);
 const srv=label+'._aurora-dv._tcp.local. can be reached at '+label+'.local.:53421 (interface 15)\n v=1\n';
 const address='12:12 Add 2 15 '+label+'.local.   192.168.51.10 240';
 assert.deepEqual(endpoint(link,label,srv,address),{ip:'192.168.51.10',port:53421});
 assert.throws(()=>endpoint(link,label,srv.replace('v=1','v=0'),address));
 assert.throws(()=>endpoint(link,label,srv,address.replace('51.10','55.10')));
});
test('D22/25 switch only within explicitly confirmed paths and original certificate',()=>{
 const to={ip:'100.76.2.5',cert:'pin',port:58323},lan='192.168.51.8';
 assert.deepEqual(paths(to,lan,link).map(p=>p.ip),[lan,to.ip]);
 assert.deepEqual(paths(to,lan,undefined),[to]);
 assert.deepEqual(paths({...to,ip:lan},lan,undefined),[]);
 assert.deepEqual(paths({...to,ip:lan},lan,link),[{...to,ip:lan}]);
});

import {packResult} from '../../src/server/device-execute.ts';
test('D25 a model process exit alone never means a successful delivery',()=>{
 assert.equal(packResult('已生成文件。',undefined,false).status,'stopped');
 assert.ok(packResult('已生成文件。',undefined,false).detail.includes('交付格式'));
 assert.equal(packResult('【交付】\n两家门店分别售出三十三件与九件，合计四十二件。',undefined,false).status,'finished');
});

import {sameNetwork,signature} from '../../src/server/device-discovery.ts';
test('D21 equal private address ranges alone do not authorize a different network',()=>{
 const state=(name:string,router:string)=>'<dictionary> {\n  InterfaceName : '+name+'\n  NetworkSignature : '+router+'\n}';
 const one=signature(state('en0','wrong')+'\n'+state('en1','original'),link.name);
 assert.equal(one?.length,64);
 assert.ok(sameNetwork({...link,signature:one!},{...link,ip:'192.168.51.79',signature:one!}));
 assert.ok(!sameNetwork({...link,signature:one!},{...link,signature:signature(state('en1','other'),link.name)!}));
 assert.ok(!sameNetwork(link,link));
 assert.equal(signature(state('en2','other'),link.name),undefined);
});

import {lanFailure} from '../../src/server/device-discovery.ts';
test('D21 unreachable LAN invitations explain connectivity without exposing addresses or treating pin failures as reachability',()=>{
 for(const code of ['EHOSTUNREACH','EHOSTDOWN','ENETUNREACH','ETIMEDOUT','ABORT_ERR']){
  const error=lanFailure(Object.assign(new Error('sensitive host'),{code}));
  assert.match(String(error),/局域网.*隔离/);
  assert.doesNotMatch(String(error),/sensitive host/);
 }
 assert.match(String(lanFailure({code:'EPERM'})),/本地网络/);
 assert.match(String(lanFailure({code:'ECONNREFUSED'})),/邀请/);
 const mismatch=Error('身份不符');
 assert.equal(lanFailure(mismatch),mismatch);
});
