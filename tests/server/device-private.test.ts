import {test} from 'node:test';
import assert from 'node:assert/strict';
import {privateIP,call,listen} from './legacy-dispatch/device-link.ts';
import type {Identity} from './legacy-dispatch/device-link.ts';

test('D21 only private overlay addresses can be used for invites and listeners',async()=>{
 assert.ok(privateIP('100.64.0.1')&&privateIP('100.127.255.254'));
 for(const ip of ['100.63.255.255','100.128.0.1','192.168.1.10','10.0.0.1','127.0.0.1','0.0.0.0','::']){
  assert.ok(!privateIP(ip));
  await assert.rejects(listen({} as Identity,ip,0,()=>false,()=>({})));
  await assert.rejects(call({} as Identity,{ip,port:12345,cert:''},{}));
 }
});

import {packResult} from './legacy-dispatch/device-execute.ts';
test('D25 a model process exit alone never means a successful delivery',()=>{
 assert.equal(packResult('已生成文件。',undefined,false).status,'stopped');
 assert.ok(packResult('已生成文件。',undefined,false).detail.includes('交付格式'));
 assert.equal(packResult('【交付】\n两家门店分别售出三十三件与九件，合计四十二件。',undefined,false).status,'finished');
});
