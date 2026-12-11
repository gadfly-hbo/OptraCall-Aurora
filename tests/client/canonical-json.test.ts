import {test} from 'node:test';import assert from 'node:assert/strict';
import {canonicalJson} from '../../src/shared/canonical-json.ts';
test('KB06 RFC8785 public number/escaping vector and UTF16 key ordering preserve exact Unicode',()=>{
 assert.equal(canonicalJson({numbers:[333333333.33333329,1E30,4.50,2e-3,1e-27],string:'€$\u000f\nA\'B"\\"/',literals:[null,true,false]}),'{"literals":[null,true,false],"numbers":[333333333.3333333,1e+30,4.5,0.002,1e-27],"string":"€$\\u000f\\nA\'B\\\"\\\\\\\"/"}');
 assert.equal(canonicalJson({'\ue000':1,'😀':2,'\r':3,'1':4,'€':5,'ö':6,'דּ':7}),'{"\\r":3,"1":4,"ö":6,"€":5,"😀":2,"":1,"דּ":7}');
 assert.equal(canonicalJson([-0,1e-6,1e21]),'[0,0.000001,1e+21]');assert.notEqual(canonicalJson('é'),canonicalJson('e\u0301'));
});
test('KB06 canonicalization rejects non-JSON, invalid Unicode, nonfinite, cycles, sparse arrays and executable properties without invoking them',()=>{
 let invoked=0;const getter=Object.defineProperty({},'a',{enumerable:true,get(){invoked++;return 1;}}),cyclic:unknown[]=[];cyclic.push(cyclic);
 for(const value of [NaN,Infinity,-Infinity,undefined,1n,'\ud800',{'\udfff':1},cyclic,new Date(),[,1],Object.assign([1],{x:2}),getter,{toJSON(){invoked++;return 'x';}}])assert.throws(()=>canonicalJson(value));assert.equal(invoked,0);
 let deep:unknown={};for(let i=0;i<70;i++)deep={deep};assert.throws(()=>canonicalJson(deep));
});
